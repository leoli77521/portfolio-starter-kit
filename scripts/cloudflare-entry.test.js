const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {createRequire} = require('node:module')
const test = require('node:test')
const ts = require('typescript')

const root = path.join(__dirname, '..')
const attributionQuery = 'gclid=google%2Bclick&utm_content=first&ref=partner+launch&utm_content=second&landing=x%26y%23z'

function loadModule(filename, dependencies = {}, extraGlobals = {}) {
  const module = {exports: {}}
  const requireFromFile = createRequire(filename)
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  })
  vm.runInNewContext(compiled.outputText, {
    module,
    exports: module.exports,
    require: (specifier) => Object.hasOwn(dependencies, specifier)
      ? dependencies[specifier] : requireFromFile(specifier),
    Request,
    Response,
    Headers,
    URL,
    URLSearchParams,
    console: {error() {}},
    ...extraGlobals,
  }, {filename})
  return module.exports
}

function loadWorker(fetch = () => new Response('delegated'), extraGlobals = {}) {
  const calls = []
  const nextWorker = {fetch: (...args) => {calls.push(args); return fetch(...args)}}
  const exports = loadModule(path.join(root, 'cloudflare-worker.js'), {
    './.open-next/worker.js': {__esModule: true, default: nextWorker},
    './app/lib/cache-version.generated.js': {EDGE_CACHE_VERSION: 'testv1'},
  }, extraGlobals)
  return {worker: exports.default, calls}
}

function loadAdapterFetch() {
  const openNextRequire = createRequire(require.resolve('@opennextjs/cloudflare'))
  const config = {NextConfig: {trailingSlash: false}}
  const utils = loadModule(openNextRequire.resolve('@opennextjs/aws/core/routing/util.js'), {
    '../../adapters/config/index.js': config,
    '../../http/openNextResponse.js': {},
    '../../http/util.js': {},
    '../../adapters/logger.js': {debug() {}, error() {}},
    '../../utils/binary.js': {},
    './i18n/index.js': {},
    './queue.js': {},
  })
  const matcher = loadModule(openNextRequire.resolve('@opennextjs/aws/core/routing/matcher.js'), {
    '../../adapters/config/index': config,
    '../../utils/normalize-path': loadModule(openNextRequire.resolve('@opennextjs/aws/utils/normalize-path.js')),
    '../../utils/stream': {emptyReadableStream: () => ''},
    '../../adapters/logger': {debug() {}},
    './i18n': {localizePath: (event) => event.rawPath, handleLocaleRedirect: () => false},
    './routeMatcher': {},
    './util': utils,
  })
  return (request) => {
    const url = new URL(request.url)
    const redirect = matcher.handleRedirects({
      type: 'core', method: request.method, rawPath: url.pathname, url: request.url,
      headers: {host: url.host}, cookies: {}, query: utils.convertToQuery(url.search),
    }, [])
    return redirect
      ? new Response(null, {status: redirect.statusCode, headers: {
          Location: utils.normalizeLocationHeader(redirect.headers.Location, request.url, true),
        }})
      : new Response('adapter reached the canonical route')
  }
}

test('Worker handles slash redirects before the adapter while preserving the complete raw search', async () => {
  const {worker, calls} = loadWorker(loadAdapterFetch())
  for (const [pathname, canonicalPath] of [
    ['/en/blog/ai-agent-tools-comparison-2026/', '/en/blog/ai-agent-tools-comparison-2026'],
    ['/blog//ai-agent-tools-comparison-2026/', '/blog/ai-agent-tools-comparison-2026'],
    ['//blog///ai-agent-tools-comparison-2026//', '/blog/ai-agent-tools-comparison-2026'],
    ['/tags/ai/', '/tags/ai'],
    ['/ads.txt/', '/ads.txt'],
    ['/sitemap.xml/', '/sitemap.xml'],
    ['/images//hero.webp/', '/images/hero.webp'],
    ['/_next//static/chunk.js/', '/_next/static/chunk.js'],
  ]) {
    const request = new Request(`https://tolearn.blog${pathname}?${attributionQuery}`)
    const callsBefore = calls.length
    const response = await worker.fetch(request, {}, {})
    assert.equal(response.status, 308, pathname)
    assert.equal(calls.length, callsBefore, 'the original noncanonical URL must not reach OpenNext')
    const location = new URL(response.headers.get('Location'))
    assert.equal(location.origin, 'https://tolearn.blog')
    assert.equal(location.pathname, canonicalPath, pathname)
    assert.equal(location.search, new URL(request.url).search, pathname)
    assert.deepEqual([...location.searchParams], [...new URL(request.url).searchParams], pathname)
    const canonicalResponse = await worker.fetch(new Request(location), {}, {})
    assert.equal(canonicalResponse.status, 200, 'the actual adapter has no further slash redirect')
    assert.equal(canonicalResponse.headers.get('Location'), null)
  }
})

test('a 4KB query retains a click ID after the adapter parser limit', async () => {
  const adapterFetch = loadAdapterFetch()
  const query = Array.from({length: 1000}, () => 'x=1').join('&') + '&gclid=google%2Bclick'
  assert.ok(Buffer.byteLength(query) >= 4000)
  for (const pathname of ['/blog/ai-agent-tools-comparison-2026/', '/blog//ai-agent-tools-comparison-2026/']) {
    const request = new Request(`https://tolearn.blog${pathname}?${query}`)
    const priorAdapterResponse = adapterFetch(request)
    const priorLocation = new URL(priorAdapterResponse.headers.get('Location'), request.url)
    assert.equal(priorAdapterResponse.status, 308)
    assert.equal(priorLocation.searchParams.get('gclid'), null,
      'the actual adapter reproduces truncation at its query parser limit')

    const {worker, calls} = loadWorker(adapterFetch)
    const response = await worker.fetch(request, {}, {})
    const location = new URL(response.headers.get('Location'))
    assert.equal(response.status, 308)
    assert.equal(calls.length, 0)
    assert.equal(location.search, `?${query}`)
    assert.equal(location.searchParams.getAll('x').length, 1000)
    assert.equal(location.searchParams.get('gclid'), 'google+click')
    const finalResponse = await worker.fetch(new Request(location), {}, {})
    assert.equal(finalResponse.status, 200)
    assert.equal(finalResponse.headers.get('Location'), null)
    assert.equal(new URL(calls[0][0].url).search, `?${query}`)
  }
})

test('canonical API and asset requests retain their existing delegation semantics', async () => {
  const {worker, calls} = loadWorker()
  const env = {fixture: 'environment'}
  const ctx = {fixture: 'context'}
  for (const [pathname, method] of [
    ['/api/cron/seo-monitor/', 'POST'], ['/api/', 'GET'], ['/api', 'GET'],
    ['/ads.txt', 'GET'], ['/sitemap.xml', 'GET'], ['/images/hero.webp', 'GET'],
    ['/_next/static/chunk.js', 'GET'], ['/_next/image', 'GET'], ['/', 'GET'],
    ['/tags/%2561i', 'GET'], ['/blog/%2553EO', 'GET'],
  ]) {
    const request = new Request(`https://tolearn.blog${pathname}?${attributionQuery}`,
      method === 'POST' ? {method, body: 'fixture body'} : {method})
    const response = await worker.fetch(request, env, ctx)
    assert.equal(response.status, 200, pathname)
    assert.equal(response.headers.get('Location'), null, pathname)
    const args = calls.at(-1)
    assert.equal(args[0], request, 'method, body and headers are passed through on the same request')
    assert.equal(args[1], env)
    assert.equal(args[2], ctx)
    assert.equal(new URL(args[0].url).search, `?${attributionQuery}`)
  }
})

test('API duplicate slashes normalize while its final slash stays intact', async () => {
  const {worker, calls} = loadWorker(loadAdapterFetch())
  const response = await worker.fetch(new Request(`https://tolearn.blog/api//cron/seo-monitor//?${attributionQuery}`), {}, {})
  const location = new URL(response.headers.get('Location'))
  assert.equal(response.status, 308)
  assert.equal(location.pathname, '/api/cron/seo-monitor/')
  assert.equal(location.search, `?${attributionQuery}`)
  assert.equal(calls.length, 0)
  const apiResponse = await worker.fetch(new Request(location), {}, {})
  assert.equal(apiResponse.status, 200)
  assert.equal(apiResponse.headers.get('Location'), null)
})

test('www and slash normalization combine into one same-site redirect without decoding path escapes', async () => {
  const {worker, calls} = loadWorker()
  const response = await worker.fetch(new Request(`https://www.tolearn.blog/blog//%2561i-agent-tools-comparison-2026/?${attributionQuery}`), {}, {})
  const location = new URL(response.headers.get('Location'))
  assert.equal(response.status, 308)
  assert.equal(location.origin, 'https://tolearn.blog')
  assert.equal(location.pathname, '/blog/%2561i-agent-tools-comparison-2026')
  assert.equal(location.search, `?${attributionQuery}`)
  assert.equal(calls.length, 0)
  assert.equal((await worker.fetch(new Request(location), {}, {})).headers.get('Location'), null)
})

test('Worker edge-caches public HTML pages across tracking queries and bypasses RSC/API/search', async () => {
  const store = new Map()
  const mockCaches = {
    default: {
      async match(req) {
        const hit = store.get(req.url)
        return hit ? hit.clone() : undefined
      },
      async put(req, res) {
        store.set(req.url, res.clone())
      },
    },
  }
  const pending = []
  const ctx = {waitUntil: (promise) => pending.push(promise)}
  const {worker, calls} = loadWorker(
    () => new Response('<html><body>Hello</body></html>', {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-cache, no-store, max-age=0, must-revalidate',
      },
    }),
    {caches: mockCaches}
  )

  const first = await worker.fetch(
    new Request('https://tolearn.blog/blog/seo-optimization-guide?gclid=abc&utm_source=google'),
    {},
    ctx
  )
  await Promise.all(pending)
  assert.equal(first.headers.get('X-Edge-Cache'), 'MISS')
  assert.equal(calls.length, 1)

  const second = await worker.fetch(
    new Request('https://tolearn.blog/blog/seo-optimization-guide?fbclid=xyz'),
    {},
    ctx
  )
  assert.equal(second.headers.get('X-Edge-Cache'), 'HIT')
  assert.equal(calls.length, 1, 'cached HTML response must skip OpenNext Worker execution')

  // RSC flight requests must never receive cached HTML
  await worker.fetch(
    new Request('https://tolearn.blog/blog/seo-optimization-guide', {headers: {rsc: '1'}}),
    {},
    ctx
  )
  assert.equal(calls.length, 2)

  // Dynamic search query bypasses edge cache
  await worker.fetch(new Request('https://tolearn.blog/search?q=agents'), {}, ctx)
  assert.equal(calls.length, 3)
})

test('Worker blocks /cdn-cgi/image SSRF attempts including encoded bypasses before OpenNext', async () => {
  const {worker, calls} = loadWorker()
  for (const pathname of [
    '/cdn-cgi/image/width=100/https://example.com/secret',
    '/%63dn-cgi/image/width=100/https://example.com/secret',
    '/cdn-cgi//image/width=100/https://example.com/secret',
    '/prefix/cdn-cgi/image/width=100/https://example.com/secret',
  ]) {
    const res = await worker.fetch(new Request(`https://tolearn.blog${pathname}`), {}, {})
    assert.equal(res.status, 404, pathname)
  }
  assert.equal(calls.length, 0, 'SSRF probe must never reach the OpenNext adapter')
})
