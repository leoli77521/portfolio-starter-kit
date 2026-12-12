import createMiddleware from 'next-intl/middleware'
import { NextRequest, NextResponse } from 'next/server'
import { routing } from './i18n/routing'
import { slugify } from './app/lib/formatters'
import { normalizeTagSlug } from './app/lib/tag-utils'
import { resolveLegacyRedirect } from './app/lib/legacy-blog-redirects'
import {
  defaultLocale,
  getContentPath,
  isArticlePath,
  localizePath,
  shouldUseLocaleRouting,
  stripLocaleFromPath,
} from './app/lib/i18n-paths'
import {
  hasFreshPostTranslation,
  hasKnownPostTranslation,
  resolveKnownPostSlug,
} from './app/lib/blog-translation-manifest'

const intlMiddleware = createMiddleware(routing)
const NEXT_INTL_LOCALE_HEADER = 'X-NEXT-INTL-LOCALE'

function logRedirect(from: string, to: string, statusCode: number) {
  if (process.env.NODE_ENV === 'development') {
    console.log(`SEO Redirect: ${from} -> ${to} (${statusCode})`)
  }
}

function shouldSkipMiddleware(pathname: string) {
  return (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/static/') ||
    (pathname.includes('.') &&
      !pathname.endsWith('.html') &&
      !pathname.endsWith('.php') &&
      !pathname.endsWith('.htm')) ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/robots') ||
    pathname.startsWith('/sitemap') ||
    pathname.startsWith('/manifest') ||
    pathname.startsWith('/ads.txt') ||
    pathname.startsWith('/llms.txt')
  )
}

function normalizeSlug(value: string) {
  let decoded = value
  try {
    decoded = decodeURIComponent(value)
  } catch {
    // Keep raw segment when decoding fails.
  }
  const slug = slugify(decoded)
  if (slug) {
    return slug
  }
  return decoded.trim().toLowerCase().replace(/\s+/g, '-')
}

function hasNestedEncoding(value: string) {
  try {
    return /%[0-9a-f]{2}/i.test(decodeURIComponent(value))
  } catch {
    return false
  }
}

function localizedRedirectPath(pathname: string, locale: string) {
  if (pathname === '/rss') {
    return '/rss'
  }

  return getContentPath(pathname, locale)
}

function redirectTo(url: URL, from: string, to: string, reasons: string[], status = 308) {
  // A NextURL can retain the source path's trailingSlash formatting even after
  // pathname changes. A plain URL preserves search without restoring that slash.
  const destination = new URL(url.href)
  destination.pathname = to
  logRedirect(from, to, status)

  const response = NextResponse.redirect(destination, status)
  response.headers.set('Cache-Control', 'public, max-age=31536000, immutable')

  if (reasons.length > 0) {
    response.headers.set('X-Redirect-Reason', reasons.join(','))
  }

  return response
}

export function middleware(request: NextRequest) {
  const url = request.nextUrl.clone()
  const pathname = url.pathname

  // Resolve these before the extension skip and article translation checks:
  // old .aspx aliases and localized deleted articles must keep their existing
  // permanent destination while retaining the complete original query.
  const legacyPath = pathname.replace(/\/+/g, '/').replace(/\/$/, '') || '/'
  const legacyDestination = resolveLegacyRedirect(legacyPath)
  if (legacyDestination) {
    return redirectTo(url, pathname, legacyDestination, ['legacy-url-redirect'])
  }

  if (shouldSkipMiddleware(pathname)) {
    return NextResponse.next()
  }

  let shouldRedirect = false
  let newPathname = pathname
  let pathAlreadyModified = false
  const redirectReasons: string[] = []

  // Keep click IDs and campaign parameters through every redirect so Google
  // tags can read them on the landing page. Page metadata supplies clean
  // canonical URLs without discarding attribution before the tags load.

  if (pathname !== '/' && pathname.endsWith('/')) {
    newPathname = pathname.slice(0, -1)
    shouldRedirect = true
    pathAlreadyModified = true
    redirectReasons.push('trailing-slash-removal')
  }

  if (pathname.includes('//')) {
    newPathname = pathname.replace(/\/+/g, '/')
    shouldRedirect = true
    pathAlreadyModified = true
    redirectReasons.push('double-slash-cleanup')
  }

  if (newPathname !== '/' && newPathname.endsWith('/')) {
    newPathname = newPathname.slice(0, -1)
    shouldRedirect = true
    pathAlreadyModified = true
    redirectReasons.push('trailing-slash-removal')
  }

  const pathToNormalize = pathAlreadyModified ? newPathname : pathname
  const strippedPath = stripLocaleFromPath(pathToNormalize)
  const activeLocale = strippedPath.locale
  const contentPath = strippedPath.pathname

  const blogRedirects: Record<string, string> = {
    '/posts': '/blog',
    '/articles': '/blog',
    '/article': '/blog',
    '/blog/posts': '/blog',
    '/blog/articles': '/blog',
    '/home': '/',
    '/index': '/',
    '/feed': '/rss',
    '/rss.xml': '/rss',
    '/feed.xml': '/rss',
  }

  if (!pathAlreadyModified && blogRedirects[contentPath]) {
    newPathname = localizedRedirectPath(blogRedirects[contentPath], activeLocale)
    shouldRedirect = true
    pathAlreadyModified = true
    redirectReasons.push('url-structure-normalization')
  }

  if (!pathAlreadyModified) {
    const blogPostPatterns = [
      { pattern: /^\/posts\/(.+)$/, replacement: '/blog/$1', reason: 'posts-to-blog' },
      { pattern: /^\/articles\/(.+)$/, replacement: '/blog/$1', reason: 'articles-to-blog' },
      { pattern: /^\/article\/(.+)$/, replacement: '/blog/$1', reason: 'article-to-blog' },
      { pattern: /^\/blog\/post\/(.+)$/, replacement: '/blog/$1', reason: 'blog-post-cleanup' },
      { pattern: /^\/blog\/(.+)\.html$/, replacement: '/blog/$1', reason: 'html-extension-removal' },
      { pattern: /^\/blog\/(.+)\.php$/, replacement: '/blog/$1', reason: 'php-extension-removal' },
      { pattern: /^\/blog\/(.+)\.aspx$/, replacement: '/blog/$1', reason: 'aspx-extension-removal' },
    ]

    for (const { pattern, replacement, reason } of blogPostPatterns) {
      if (pattern.test(contentPath)) {
        newPathname = localizedRedirectPath(contentPath.replace(pattern, replacement), activeLocale)
        shouldRedirect = true
        pathAlreadyModified = true
        redirectReasons.push(reason)
        break
      }
    }
  }

  const nextPathToNormalize = pathAlreadyModified ? newPathname : pathToNormalize
  const nextStrippedPath = stripLocaleFromPath(nextPathToNormalize)
  const nextContentPath = nextStrippedPath.pathname
  const nextLocale = nextStrippedPath.locale

  if (isArticlePath(nextContentPath)) {
    const articleMatch = nextContentPath.match(/^\/blog\/([^/]+)$/)
    let slug = articleMatch?.[1] || ''

    try {
      slug = decodeURIComponent(slug)
    } catch {
      // Leave malformed or unknown slugs to the page's not-found handling.
    }

    const canonicalSlug = resolveKnownPostSlug(slug)
    const translationSlug = canonicalSlug || slug
    const canonicalArticlePath = canonicalSlug
      ? `/blog/${encodeURIComponent(canonicalSlug)}`
      : nextContentPath

    if (nextLocale !== defaultLocale) {
      if (!hasKnownPostTranslation(translationSlug, nextLocale)) {
        url.pathname = canonicalArticlePath
        logRedirect(pathname, canonicalArticlePath, 302)
        const response = NextResponse.redirect(url, 302)
        response.headers.set('X-Redirect-Reason', 'localized-article-fallback')
        return response
      }

      if (!hasFreshPostTranslation(translationSlug, nextLocale)) {
        const response = redirectTo(url, pathname, canonicalArticlePath,
          [...redirectReasons, 'stale-translation-fallback'], 302)
        // A translation can become current again after the next content update.
        response.headers.set('Cache-Control', 'private, no-store')
        return response
      }
    }

    // The article page also canonicalizes aliases and case. Do it here while
    // the complete query is available instead of dropping it in a page redirect.
    if (canonicalSlug && canonicalArticlePath !== nextContentPath) {
      newPathname = getContentPath(canonicalArticlePath, nextLocale)
      shouldRedirect = true
      pathAlreadyModified = true
      redirectReasons.push('article-slug-normalization')
    }
  }

  const legacyTagMatch = nextContentPath.match(/^\/tag\/(.+)$/)
  if (legacyTagMatch) {
    if (hasNestedEncoding(legacyTagMatch[1])) {
      return new NextResponse('Not Found', {status: 404})
    }
    const normalizedTag = normalizeTagSlug(legacyTagMatch[1])
    if (normalizedTag) {
      const canonicalPath = localizePath(`/tags/${normalizedTag}`, nextLocale)
      if (canonicalPath !== nextPathToNormalize) {
        newPathname = canonicalPath
        shouldRedirect = true
        pathAlreadyModified = true
        redirectReasons.push('tag-route-normalization')
      }
    }
  }

  const tagMatch = nextContentPath.match(/^\/tags\/(.+)$/)
  if (tagMatch) {
    if (hasNestedEncoding(tagMatch[1])) {
      return new NextResponse('Not Found', {status: 404})
    }
    const normalizedTag = normalizeTagSlug(tagMatch[1])
    if (normalizedTag) {
      const canonicalPath = localizePath(`/tags/${normalizedTag}`, nextLocale)
      if (canonicalPath !== nextPathToNormalize) {
        newPathname = canonicalPath
        shouldRedirect = true
        pathAlreadyModified = true
        redirectReasons.push('tag-slug-normalization')
      }
    }
  }

  const legacyCategoryMatch =
    nextContentPath.match(/^\/category\/([^/]+)(?:\/(\d{4}))?$/) ||
    nextContentPath.match(/^\/blog\/category\/([^/]+)(?:\/(\d{4}))?$/)

  if (legacyCategoryMatch) {
    const normalizedCategory = normalizeSlug(legacyCategoryMatch[1])
    if (normalizedCategory) {
      const yearSuffix = legacyCategoryMatch[2] ? `/${legacyCategoryMatch[2]}` : ''
      const canonicalPath = localizePath(`/categories/${normalizedCategory}${yearSuffix}`, nextLocale)
      if (canonicalPath !== nextPathToNormalize) {
        newPathname = canonicalPath
        shouldRedirect = true
        pathAlreadyModified = true
        redirectReasons.push('category-route-normalization')
      }
    }
  }

  const categoryMatch = nextContentPath.match(/^\/categories\/([^/]+)(?:\/(\d{4}))?$/)
  if (categoryMatch) {
    const normalizedCategory = normalizeSlug(categoryMatch[1])
    if (normalizedCategory) {
      const yearSuffix = categoryMatch[2] ? `/${categoryMatch[2]}` : ''
      const canonicalPath = localizePath(`/categories/${normalizedCategory}${yearSuffix}`, nextLocale)
      if (canonicalPath !== nextPathToNormalize) {
        newPathname = canonicalPath
        shouldRedirect = true
        pathAlreadyModified = true
        redirectReasons.push('category-slug-normalization')
      }
    }
  }

  if (!pathAlreadyModified) {
    const blockPatterns = [
      { pattern: /^\/wp-admin/, reason: 'wp-admin-block' },
      { pattern: /^\/wp-content/, reason: 'wp-content-block' },
      { pattern: /^\/wp-includes/, reason: 'wp-includes-block' },
      { pattern: /^\/admin/, reason: 'admin-block' },
      { pattern: /^\/login/, reason: 'login-block' },
      { pattern: /^\/register/, reason: 'register-block' },
    ]

    for (const { pattern, reason } of blockPatterns) {
      if (pattern.test(nextContentPath)) {
        newPathname = localizePath('/', nextLocale)
        shouldRedirect = true
        pathAlreadyModified = true
        redirectReasons.push(reason)
        break
      }
    }
  }

  if (shouldRedirect) {
    return redirectTo(url, pathname, newPathname, redirectReasons)
  }

  const canonicalPath = stripLocaleFromPath(pathname).pathname
  const hasDefaultLocalePrefix = pathname === `/${defaultLocale}` || pathname.startsWith(`/${defaultLocale}/`)

  if (hasDefaultLocalePrefix && shouldUseLocaleRouting(canonicalPath)) {
    return redirectTo(url, pathname, canonicalPath, ['default-locale-prefix-removal'])
  }

  if (canonicalPath !== pathname && !shouldUseLocaleRouting(canonicalPath)) {
    url.pathname = canonicalPath
    logRedirect(pathname, canonicalPath, 302)

    const response = NextResponse.redirect(url, 302)
    response.headers.set('X-Redirect-Reason', 'localized-route-fallback')
    return response
  }

  if (!shouldUseLocaleRouting(canonicalPath)) {
    const response = NextResponse.next()
    response.headers.set('X-Canonical-Path', canonicalPath)
    response.headers.set('X-SEO-Processed', 'true')
    return response
  }

  if (pathname === canonicalPath) {
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set(NEXT_INTL_LOCALE_HEADER, defaultLocale)
    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    })
    response.headers.set('X-Canonical-Path', canonicalPath)
    response.headers.set('X-SEO-Processed', 'true')
    return response
  }

  const response = intlMiddleware(request)

  response.headers.set('X-Canonical-Path', canonicalPath)
  response.headers.set('X-SEO-Processed', 'true')

  return response
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|manifest.json|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js)$).*)',
  ],
}
