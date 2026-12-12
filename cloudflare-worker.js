import nextWorker from './.open-next/worker.js'
import { EDGE_CACHE_VERSION } from './app/lib/cache-version.generated.js'

export {
  DOQueueHandler,
  DOShardedTagCache,
  BucketCachePurge,
} from './.open-next/worker.js'

const TRACKING_QUERY_PARAMS = new Set([
  'gclid',
  'gbraid',
  'wbraid',
  'fbclid',
  'msclkid',
  'igshid',
  'ref',
  'ref_src',
  'mc_cid',
  'mc_eid',
])

const BYPASS_CACHE_PREFIXES = [
  '/api/',
  '/_next/',
  '/search',
  '/seo-audit',
  '/seo-dashboard',
]

function isTrackingParam(name) {
  const lower = name.toLowerCase()
  return lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)
}

function buildEdgeCacheKey(request, url) {
  if (request.method !== 'GET') return null
  if (BYPASS_CACHE_PREFIXES.some((prefix) => url.pathname === prefix || url.pathname.startsWith(prefix))) {
    return null
  }
  if (
    request.headers.get('rsc') ||
    request.headers.get('next-router-prefetch') ||
    request.headers.get('next-action') ||
    request.headers.get('next-router-state-tree')
  ) {
    return null
  }

  for (const key of url.searchParams.keys()) {
    if (!isTrackingParam(key)) {
      return null
    }
  }

  const keyUrl = new URL(url.origin + url.pathname)
  keyUrl.searchParams.set('_cv', EDGE_CACHE_VERSION)
  return new Request(keyUrl.toString(), { method: 'GET' })
}

function isCacheableHtmlResponse(response) {
  if (response.status !== 200) return false
  if (response.headers.get('set-cookie')) return false
  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  return contentType.includes('text/html')
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    let shouldRedirect = false
    if (url.hostname === 'www.tolearn.blog') {
      url.hostname = 'tolearn.blog'
      shouldRedirect = true
    }

    // OpenNext reserializes query strings on its slash redirects, which can
    // truncate long queries. Normalize first using URL.pathname only so the
    // complete original search, including click IDs, reaches the landing page.
    const normalizedPath = url.pathname.replace(/\/+/g, '/')
    const isApiPath = normalizedPath.startsWith('/api/')
    const canonicalPath = !isApiPath && normalizedPath !== '/'
      ? normalizedPath.replace(/\/$/, '')
      : normalizedPath
    if (canonicalPath !== url.pathname) {
      url.pathname = canonicalPath
      shouldRedirect = true
    }

    // Block OpenNext's dev-only /cdn-cgi/image proxy (raw or percent-encoded)
    // before delegating to the adapter, neutralizing path-normalization SSRF
    // while images.unoptimized is enabled in Next.js.
    let decodedPath = normalizedPath
    try {
      decodedPath = decodeURIComponent(normalizedPath)
    } catch {
      // Ignore malformed escapes; still check raw normalizedPath below.
    }
    const normalizedDecodedPath = decodedPath.replace(/[\\/]+/g, '/')
    if (
      normalizedPath.toLowerCase().includes('/cdn-cgi/image') ||
      normalizedDecodedPath.toLowerCase().includes('/cdn-cgi/image')
    ) {
      return new Response('Not Found', { status: 404 })
    }

    if (shouldRedirect) {
      return Response.redirect(url, 308)
    }

    const edgeCache = typeof caches !== 'undefined' && caches?.default ? caches.default : null
    const cacheKey = edgeCache ? buildEdgeCacheKey(request, url) : null

    if (edgeCache && cacheKey) {
      const cached = await edgeCache.match(cacheKey)
      if (cached) {
        const hitHeaders = new Headers(cached.headers)
        hitHeaders.set('X-Edge-Cache', 'HIT')
        return new Response(cached.body, {
          status: cached.status,
          statusText: cached.statusText,
          headers: hitHeaders,
        })
      }
    }

    const response = await nextWorker.fetch(request, env, ctx)

    if (edgeCache && cacheKey && isCacheableHtmlResponse(response)) {
      const headers = new Headers(response.headers)
      headers.set('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
      headers.set('X-Edge-Cache', 'MISS')
      const cacheable = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      })
      if (typeof ctx?.waitUntil === 'function') {
        ctx.waitUntil(edgeCache.put(cacheKey, cacheable.clone()))
      }
      return cacheable
    }

    return response
  },
  async scheduled(_event, env, ctx) {
    if (!env.CRON_SECRET) {
      console.error('Missing CRON_SECRET for scheduled SEO monitoring')
      return
    }

    ctx.waitUntil((async () => {
      const response = await nextWorker.fetch(
        new Request('https://tolearn.blog/api/cron/seo-monitor', {
          headers: {authorization: `Bearer ${env.CRON_SECRET}`},
        }),
        env,
        ctx
      )
      if (!response.ok) {
        console.error('Scheduled SEO monitoring failed:', response.status, await response.text())
      }
    })())
  },
}
