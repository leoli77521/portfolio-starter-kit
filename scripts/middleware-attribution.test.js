const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const os = require('node:os')
const {execFileSync} = require('node:child_process')
const {createRequire} = require('node:module')
const test = require('node:test')
const ts = require('typescript')
const {NextRequest, NextResponse} = require('next/server')

const root = path.join(__dirname, '..')

function loadTypeScript(relativePath, dependencies = {}) {
  const filename = path.isAbsolute(relativePath) ? relativePath : path.join(root, relativePath)
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  })
  const module = {exports: {}}
  const requireFromFile = createRequire(filename)
  vm.runInNewContext(compiled.outputText, {
    module,
    exports: module.exports,
    require: (specifier) => Object.hasOwn(dependencies, specifier)
      ? dependencies[specifier]
      : requireFromFile(specifier),
    Headers,
    URL,
    URLSearchParams,
    process: {env: {NODE_ENV: 'test'}},
  }, {filename})
  return module.exports
}

const formatters = loadTypeScript('app/lib/formatters.ts')
const tagUtils = loadTypeScript('app/lib/tag-utils.ts', { 'app/lib/formatters': formatters })
const translationManifest = require('../app/lib/blog-translation-manifest')
const legacyRedirects = require('../app/lib/legacy-blog-redirects')

function loadBlogUtils() {
  return loadTypeScript('app/blog/utils.ts', {
    'app/lib/blog-index.generated.json': require('../app/lib/blog-index.generated.json'),
    '@/app/lib/formatters': formatters,
    'app/lib/tag-utils': tagUtils,
    'app/lib/i18n-paths': require('../app/lib/i18n-paths'),
    'app/lib/blog-i18n': require('../app/lib/blog-i18n'),
  })
}

function loadMiddleware(manifest = translationManifest) {
  return loadTypeScript('middleware.ts', {
    './i18n/routing': loadTypeScript('i18n/routing.ts'),
    './app/lib/formatters': formatters,
    './app/lib/tag-utils': tagUtils,
    './app/lib/blog-translation-manifest': manifest,
  // next-intl's ESM imports next/server without an extension, which standalone
  // Node cannot resolve. Record the real request handed to that dependency;
  // all project routing helpers and Next request/response objects stay real.
    'next-intl/middleware': () => (request) => {
      const response = NextResponse.next()
      response.headers.set('X-Test-Intl-Request-URL', request.url)
      return response
    },
  }).middleware
}

const middleware = loadMiddleware()

const attributionQuery = [
  'gclid=google%2Bclick',
  'gbraid=ios-braid',
  'wbraid=web-braid',
  'utm_source=google',
  'utm_medium=cpc',
  'utm_campaign=AI%20agents',
  'utm_term=tools%2Bagents',
  'utm_content=first',
  'utm_content=second',
  'UTM_Source=mixed-case',
  'fbclid=facebook-click',
  'msclkid=microsoft-click',
  'igshid=instagram-click',
  'ref=partner+launch',
  'ref_src=newsletter',
  'source=directory',
  'landing=docs%3Ftab%3Dagent%26mode%3Dfull%23section',
  'q=agent+tools',
  'page=2',
].join('&')

function requestFor(pathname) {
  return new NextRequest(`https://tolearn.blog${pathname}?${attributionQuery}`)
}

function loadOpenNextRedirectMatcher() {
  const openNextRequire = createRequire(require.resolve('@opennextjs/cloudflare'))
  const utils = loadTypeScript(openNextRequire.resolve('@opennextjs/aws/core/routing/util.js'), {
    '../../adapters/config/index.js': {NextConfig: {}},
    '../../http/openNextResponse.js': {},
    '../../http/util.js': {},
    '../../adapters/logger.js': {debug() {}, error() {}},
    '../../utils/binary.js': {},
    './i18n/index.js': {},
    './queue.js': {},
  })
  const matcher = loadTypeScript(openNextRequire.resolve('@opennextjs/aws/core/routing/matcher.js'), {
    '../../adapters/config/index': {NextConfig: {}},
    '../../utils/normalize-path': {},
    '../../utils/stream': {emptyReadableStream: () => ''},
    '../../adapters/logger': {debug() {}},
    './i18n': {localizePath: (event) => event.rawPath, handleLocaleRedirect: () => false},
    './routeMatcher': {},
    './util': utils,
  })
  return {
    redirect(request, routes) {
      const {buildCustomRoute} = require('next/dist/lib/build-custom-route')
      const response = matcher.handleRedirects({
        type: 'core',
        method: 'GET',
        rawPath: request.nextUrl.pathname,
        url: request.url,
        headers: {host: request.nextUrl.host},
        cookies: {},
        query: utils.convertToQuery(request.nextUrl.search),
      }, routes.map((route) => buildCustomRoute('redirect', route)))
      if (response) {
        response.headers.Location = utils.normalizeLocationHeader(response.headers.Location, request.url, true)
      }
      return response
    },
  }
}

test('the installed Cloudflare adapter reproduces encoding corruption in the former config redirects', () => {
  const openNext = loadOpenNextRedirectMatcher()
  for (const pathname of [
    '/topics/ai-model-comparisons',
    '/fr/blog/2026-03-09-claude-firefox-ai-bug-hunters',
    '/index.html', '/index.php', '/index.htm', '/sitemap',
  ]) {
    const request = requestFor(pathname)
    const previous = openNext.redirect(request, [
      ...legacyRedirects.getLegacyBlogRedirects(),
      ...legacyRedirects.legacyStaticRedirects.map((route) => ({...route, permanent: true})),
    ])
    assert.equal(previous.statusCode, 308, pathname)
    const destination = new URL(previous.headers.Location, request.url)
    assert.notEqual(destination.search, request.nextUrl.search, pathname)
    assert.notEqual(destination.searchParams.get('gclid'), request.nextUrl.searchParams.get('gclid'),
      'a literal plus in the click ID was interpreted as a space')
    assert.notEqual(destination.searchParams.get('landing'), request.nextUrl.searchParams.get('landing'),
      'an encoded ampersand was interpreted as a parameter delimiter')
  }
})

test('real failed routes reach middleware before any config redirect and retain encoded attribution', async () => {
  const openNext = loadOpenNextRedirectMatcher()
  const nextConfig = loadTypeScript('next.config.js', {'next-intl/plugin': () => (config) => config})
  const configRoutes = await nextConfig.redirects?.() || []
  for (const [pathname, expectedPath] of [
    ['/topics/ai-model-comparisons', '/ai-models'],
    ['/fr/blog/2026-03-09-claude-firefox-ai-bug-hunters', '/fr/blog/2026-03-09-gpt-5-4-codex-agent-stack'],
    ['/index.html', '/'], ['/index.php', '/'], ['/index.htm', '/'], ['/sitemap', '/sitemap.xml'],
  ]) {
    const request = requestFor(pathname)
    assert.equal(openNext.redirect(request, configRoutes), undefined,
      'the adapter must not redirect this request before the project middleware')
    const response = middleware(request)
    assert.equal(response.status, 308, pathname)
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=31536000, immutable', pathname)
    const destination = new URL(response.headers.get('Location'))
    assert.equal(destination.pathname, expectedPath, pathname)
    assert.equal(destination.search, request.nextUrl.search, pathname)
    assert.deepEqual([...destination.searchParams], [...request.nextUrl.searchParams], pathname)
    assert.equal(middleware(new NextRequest(destination)).headers.get('Location'), null,
      'the canonical destination must not introduce another redirect or a loop')
  }
})

test('every configured legacy article variant keeps its permanent destination in middleware', () => {
  const cases = legacyRedirects.getLegacyBlogRedirects().flatMap(({source, destination}) =>
    source.startsWith('/:locale(')
      ? ['zh', 'de', 'fr', 'th', 'pt'].map((locale) => [
          source.replace(/^\/:locale\([^)]*\)/, `/${locale}`),
          destination.replace(':locale', locale),
        ])
      : [[source, destination]])
  assert.equal(cases.length, 306, 'all old prefixes, suffixes and language variants are represented')
  for (const [pathname, expectedPath] of cases) {
    const request = requestFor(pathname)
    const response = middleware(request)
    const destination = new URL(response.headers.get('Location'))
    assert.equal(response.status, 308, pathname)
    assert.equal(destination.pathname, expectedPath, pathname)
    assert.equal(destination.search, request.nextUrl.search, pathname)
    assert.equal(middleware(new NextRequest(destination)).headers.get('Location'), null, pathname)
  }
  for (const pathname of [
    '/en/blog/claude-ai-now-executes-code',
    '/fr//posts/2026-03-09-claude-firefox-ai-bug-hunters.htm/',
  ]) {
    const response = middleware(requestFor(pathname))
    const destination = new URL(response.headers.get('Location'))
    assert.equal(response.status, 308)
    assert.equal(destination.pathname, pathname.startsWith('/en/')
      ? '/blog/2026-03-09-gpt-5-4-codex-agent-stack'
      : '/fr/blog/2026-03-09-gpt-5-4-codex-agent-stack')
    assert.equal(destination.search, `?${attributionQuery}`)
  }
  for (const [pathname, expectedPath] of [
    ['/INDEX.HTML', '/'],
    ['/BLOG/CLAUDE-AI-NOW-EXECUTES-CODE', '/blog/2026-03-09-gpt-5-4-codex-agent-stack'],
    ['/fr/BLOG/2026-03-09-CLAUDE-FIREFOX-AI-BUG-HUNTERS.ASPX', '/fr/blog/2026-03-09-gpt-5-4-codex-agent-stack'],
  ]) {
    const response = middleware(requestFor(pathname))
    const destination = new URL(response.headers.get('Location'))
    assert.equal(response.status, 308)
    assert.equal(destination.pathname, expectedPath)
    assert.equal(destination.search, `?${attributionQuery}`)
  }
})

test('valid landing pages keep attribution without a cleanup redirect', () => {
  for (const pathname of [
    '/',
    '/blog',
    '/blog/ai-agent-tools-comparison-2026',
    '/guides/seo-optimization-complete-guide',
    '/search',
    '/ads.txt',
  ]) {
    const request = requestFor(pathname)
    const response = middleware(request)

    assert.equal(response.status, 200, pathname)
    assert.equal(response.headers.get('Location'), null, pathname)
    assert.equal(request.nextUrl.search, `?${attributionQuery}`, pathname)
    assert.equal(response.headers.get('X-Redirect-Reason'), null, pathname)
  }
})

test('localized landing pages pass the full attribution query to locale routing', () => {
  const untranslatedPages = ['zh', 'de', 'fr', 'th', 'pt'].flatMap((locale) =>
    ['about', 'contact', 'privacy', 'terms'].map((page) => `/${locale}/${page}`))
  for (const pathname of ['/zh', '/zh/blog/ai-agent-tools-comparison-2026', ...untranslatedPages]) {
    const request = requestFor(pathname)
    const response = middleware(request)

    assert.equal(response.status, 200, pathname)
    assert.equal(response.headers.get('Location'), null, pathname)
    assert.equal(response.headers.get('X-Test-Intl-Request-URL'), request.url, pathname)
    assert.equal(new URL(response.headers.get('X-Test-Intl-Request-URL')).search,
      `?${attributionQuery}`, pathname)
  }
})

test('existing path redirects retain their status, destination, and attribution', () => {
  const cases = [
    ['/home', '/', 308, 'url-structure-normalization'],
    ['/posts/ai-agent-tools-comparison-2026', '/blog/ai-agent-tools-comparison-2026', 308, 'posts-to-blog'],
    ['/articles/ai-agent-tools-comparison-2026', '/blog/ai-agent-tools-comparison-2026', 308, 'articles-to-blog'],
    ['/blog/ai-agent-tools-comparison-2026.html', '/blog/ai-agent-tools-comparison-2026', 308, 'html-extension-removal'],
    ['/blog/ai-agent-tools-comparison-2026/', '/blog/ai-agent-tools-comparison-2026', 308, 'trailing-slash-removal'],
    ['/en/blog/ai-agent-tools-comparison-2026', '/blog/ai-agent-tools-comparison-2026', 308, 'default-locale-prefix-removal'],
    ['/blog//ai-agent-tools-comparison-2026', '/blog/ai-agent-tools-comparison-2026', 308, 'double-slash-cleanup'],
    ['/tag/AI%20Agents', '/tags/ai-agents', 308, 'tag-route-normalization'],
    ['/category/AI%20Technology', '/categories/ai-technology', 308, 'category-route-normalization'],
    ['/zh/blog/post-without-a-translation', '/blog/post-without-a-translation', 302, 'localized-article-fallback'],
    ['/zh/guides/seo-optimization-complete-guide', '/guides/seo-optimization-complete-guide', 302, 'localized-route-fallback'],
    ['/wp-admin', '/', 308, 'wp-admin-block'],
  ]

  for (const [pathname, destination, status, reason] of cases) {
    const request = requestFor(pathname)
    const response = middleware(request)
    const location = new URL(response.headers.get('Location'))

    assert.equal(response.status, status, pathname)
    assert.equal(location.origin, 'https://tolearn.blog', pathname)
    assert.equal(location.pathname, destination, pathname)
    assert.equal(location.search, `?${attributionQuery}`, pathname)
    assert.equal(response.headers.get('X-Redirect-Reason'), reason, pathname)
    assert.equal(request.nextUrl.pathname, pathname, 'normalization must only change the clone')
  }
})

test('attribution survives multiple normalizations through the final landing page', () => {
  let request = requestFor('/en/posts/ai-agent-tools-comparison-2026.html')
  let redirectCount = 0

  while (redirectCount < 5) {
    const response = middleware(request)
    const location = response.headers.get('Location')
    if (!location) {
      assert.equal(response.status, 200)
      assert.equal(request.nextUrl.pathname, '/blog/ai-agent-tools-comparison-2026')
      assert.equal(request.nextUrl.search, `?${attributionQuery}`)
      assert.equal(redirectCount, 2)
      return
    }

    const nextUrl = new URL(location)
    assert.equal(nextUrl.search, `?${attributionQuery}`)
    assert.equal(response.status, 308)
    request = new NextRequest(nextUrl)
    redirectCount += 1
  }

  assert.fail('normalization did not reach a landing page')
})

test('article aliases, case and encoded canonical slugs are resolved before the page redirect', () => {
  const cases = [
    ['/blog/seo', '/blog/seo-optimization-guide'],
    ['/blog/SEO', '/blog/seo-optimization-guide'],
    ['/posts/seo', '/blog/seo-optimization-guide'],
    ['/blog/AI-AGENT-TOOLS-COMPARISON-2026', '/blog/ai-agent-tools-comparison-2026'],
    ['/blog/%61i-agent-tools-comparison-2026', '/blog/ai-agent-tools-comparison-2026'],
    ['/zh/blog/seo', '/zh/blog/seo-optimization-guide'],
  ]
  for (const [pathname, destination] of cases) {
    const response = middleware(requestFor(pathname))
    const location = new URL(response.headers.get('Location'))
    assert.equal(response.status, 308, pathname)
    assert.equal(location.pathname, destination, pathname)
    assert.equal(location.search, `?${attributionQuery}`, pathname)
    const slug = decodeURIComponent(location.pathname.split('/').at(-1))
    assert.equal(translationManifest.resolveKnownPostSlug(slug), slug)
    assert.equal(middleware(new NextRequest(location)).headers.get('Location'), null, pathname)
  }
})

test('tag aliases use the page canonicalizer and preserve query parameters', () => {
  for (const [pathname, destination] of [
    ['/tags/ai', '/tags/artificial-intelligence'],
    ['/tags/seo', '/tags/seo-optimization'],
    ['/tags/AI%20Technology', '/tags/artificial-intelligence'],
    ['/tag/AI%20Coding%20Assistant', '/tags/ai-programming'],
    ['/zh/tags/seo', '/tags/seo-optimization'],
  ]) {
    const response = middleware(requestFor(pathname))
    const location = new URL(response.headers.get('Location'))
    assert.equal(response.status, 308, pathname)
    assert.equal(location.pathname, destination, pathname)
    assert.equal(location.search, `?${attributionQuery}`, pathname)
    assert.equal(tagUtils.normalizeTagSlug(location.pathname.split('/').at(-1)),
      location.pathname.split('/').at(-1), 'the page must not need another tag redirect')
    assert.equal(middleware(new NextRequest(location)).headers.get('Location'), null, pathname)
  }
})

test('overencoded tag paths return 404 without inventing another tag slug', async () => {
  for (const pathname of ['/tags/%2561i', '/tag/%2561i', '/zh/tags/%252Fai', '/tags/%252561i']) {
    const request = requestFor(pathname)
    const response = middleware(request)
    assert.equal(response.status, 404, pathname)
    assert.equal(response.headers.get('Location'), null, pathname)
    assert.equal(await response.text(), 'Not Found', pathname)
    assert.equal(request.nextUrl.pathname, pathname, pathname)
    assert.equal(request.nextUrl.search, `?${attributionQuery}`, pathname)
  }
})

test('overencoded articles remain outside known-slug normalization', () => {
  // Production returns 404 for these routes. This middleware fixture checks
  // that we preserve that boundary instead of claiming a page-level outcome.
  for (const pathname of ['/blog/%2561i-agent-tools-comparison-2026', '/blog/%2553EO']) {
    const request = requestFor(pathname)
    const response = middleware(request)
    assert.equal(response.headers.get('Location'), null, pathname)
    assert.equal(translationManifest.resolveKnownPostSlug(decodeURIComponent(pathname.split('/').at(-1))), null)
    assert.equal(request.nextUrl.pathname, pathname)
    assert.equal(request.nextUrl.search, `?${attributionQuery}`)
  }
})

test('real category year URLs keep their hierarchy and clean page metadata', async () => {
  const categories = loadTypeScript('app/lib/categories.ts', {'@/app/lib/formatters': formatters})
  const pageDependencies = {
    'app/blog/utils': loadBlogUtils(),
    'app/lib/categories': categories,
    'app/lib/category-descriptions': loadTypeScript('app/lib/category-descriptions.ts'),
    'app/components/post-card': {},
    'app/sitemap': {baseUrl: 'https://tolearn.blog'},
    'next/link': {},
    'app/lib/schemas': {},
    'app/lib/formatters': formatters,
    'next/navigation': {notFound: () => { throw Object.assign(new Error('Not found'), {status: 404}) }},
  }
  const yearPage = loadTypeScript('app/categories/[slug]/[year]/page.tsx', pageDependencies)
  const categoryPage = loadTypeScript('app/categories/[slug]/page.tsx', pageDependencies)
  const realStaticParams = await yearPage.generateStaticParams()
  for (const [slug, year] of [
    ['ai-technology', '2025'], ['ai-technology', '2026'], ['seo-and-marketing', '2025'],
  ]) {
    const pathname = `/categories/${slug}/${year}`
    const request = requestFor(pathname)
    const response = middleware(request)
    assert.equal(response.status, 200, pathname)
    assert.equal(response.headers.get('Location'), null, pathname)
    assert.equal(request.nextUrl.search, `?${attributionQuery}`, pathname)
    assert.ok(realStaticParams.some((params) => params.slug === slug && params.year === year),
      'the actual year page has enough real posts for this archive')
    const metadata = await yearPage.generateMetadata({params: {slug, year}})
    assert.equal(metadata.alternates.canonical, `https://tolearn.blog${pathname}`)
    assert.equal(metadata.openGraph.url, metadata.alternates.canonical)
    assert.match(metadata.title, new RegExp(year))
  }
  for (const [slug, title] of [['ai-technology', 'AI Technology'], ['seo-and-marketing', 'SEO & Marketing']]) {
    const pathname = `/categories/${slug}`
    assert.equal(middleware(requestFor(pathname)).headers.get('Location'), null)
    const metadata = await categoryPage.generateMetadata({params: {slug}})
    assert.equal(metadata.title, title)
    assert.equal(metadata.alternates.canonical, `https://tolearn.blog${pathname}`)
    assert.equal(metadata.openGraph.url, metadata.alternates.canonical)
  }
  assert.throws(() => yearPage.default({params: {slug: 'not-a-category', year: '2026'}}),
    (error) => error.status === 404)
  for (const year of ['2025junk', '2025.5', '02025', '+2025', '2025 ', ' 2025', '25', '', '２０２５']) {
    const params = {slug: 'ai-technology', year}
    assert.throws(() => yearPage.default({params}), (error) => error.status === 404,
      `the actual archive page must reject malformed year ${JSON.stringify(year)}`)
    await assert.rejects(yearPage.generateMetadata({params}), (error) => error.status === 404,
      `the actual metadata function must reject malformed year ${JSON.stringify(year)}`)
  }
})

test('category year aliases normalize one category segment and retain the year', () => {
  for (const [pathname, destination] of [
    ['/category/ai-technology/2025', '/categories/ai-technology/2025'],
    ['/blog/category/ai-technology/2026', '/categories/ai-technology/2026'],
    ['/category/seo-and-marketing/2025', '/categories/seo-and-marketing/2025'],
    ['/categories/AI%20Technology/2026', '/categories/ai-technology/2026'],
    ['/blog/category/SEO%20%26%20Marketing/2025', '/categories/seo-and-marketing/2025'],
    ['/en/categories/ai-technology/2026', '/categories/ai-technology/2026'],
    ['/zh/category/ai-technology/2026', '/categories/ai-technology/2026'],
  ]) {
    const response = middleware(requestFor(pathname))
    const location = new URL(response.headers.get('Location'))
    assert.equal(response.status, 308, pathname)
    assert.equal(location.pathname, destination, pathname)
    assert.equal(location.search, `?${attributionQuery}`, pathname)
    assert.equal(middleware(new NextRequest(location)).headers.get('Location'), null, pathname)
  }
  for (const pathname of [
    '/categories/ai-technology/2026/extra', '/category/ai-technology/2026/extra',
    '/blog/category/ai-technology/2026/extra',
  ]) {
    assert.equal(middleware(requestFor(pathname)).headers.get('Location'), null,
      'extra hierarchy must not be flattened into a new category slug')
  }
})

test('unknown article slugs are left for the existing not-found handling', async () => {
  const blogUtils = loadBlogUtils()
  const pageDependencies = Object.fromEntries([
    'next/image', 'next/link', 'next-intl/server', 'lucide-react', 'app/components/mdx', 'app/components/toc',
    'app/sitemap', 'app/components/related-posts', 'app/components/SocialShare',
    'app/components/AdUnit', 'app/components/comments', 'app/components/article-sections',
    'app/lib/article-helpers', 'app/lib/categories', 'app/lib/seo', 'app/lib/pseo-content',
    'app/lib/topic-hubs', 'app/lib/tags',
  ].map((name) => [name, {}]))
  pageDependencies['app/blog/utils'] = blogUtils
  pageDependencies['app/lib/i18n-paths'] = require('../app/lib/i18n-paths')
  pageDependencies['app/lib/blog-i18n'] = require('../app/lib/blog-i18n')
  pageDependencies['next/navigation'] = {
    notFound: () => { throw Object.assign(new Error('Not found'), {status: 404}) },
    permanentRedirect: (destination) => { throw new Error(`Unexpected redirect: ${destination}`) },
  }
  const articlePage = loadTypeScript('app/blog/[slug]/page.tsx', pageDependencies).default
  for (const slug of ['not-a-real-post', 'NOT-A-REAL-POST', 'seo-not-a-real-post']) {
    const response = middleware(requestFor(`/blog/${slug}`))
    assert.equal(response.headers.get('Location'), null)
    assert.equal(translationManifest.resolveKnownPostSlug(slug), null)
    assert.equal(blogUtils.getBlogPost(slug), null)
    await assert.rejects(() => articlePage({params: {slug}}),
      (error) => error.status === 404, 'the actual article page must invoke notFound, not redirect')
  }
})

test('generated lightweight freshness data keeps missing and stale translation fallback statuses', () => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-routing-manifest-'))
  try {
    const postDirectory = path.join(fixture, 'app/blog/posts')
    const translationDirectory = path.join(fixture, 'app/blog/translations/zh')
    const libraryDirectory = path.join(fixture, 'app/lib')
    fs.mkdirSync(postDirectory, {recursive: true})
    fs.mkdirSync(translationDirectory, {recursive: true})
    fs.mkdirSync(libraryDirectory, {recursive: true})
    for (const slug of ['SEO', 'fresh-post', 'legacy-post', 'missing-post']) {
      fs.writeFileSync(path.join(postDirectory, `${slug}.mdx`),
        '---\npublishedAt: "2026-08-01"\nupdatedAt: "2026-09-01"\n---\nArticle body.\n')
    }
    fs.writeFileSync(path.join(translationDirectory, 'seo-optimization-guide.mdx'),
      '---\nsourceUpdatedAt: "2026-08-01"\n---\nStale translation.\n')
    fs.writeFileSync(path.join(translationDirectory, 'fresh-post.mdx'),
      '---\nsourceUpdatedAt: "2026-09-01"\n---\nFresh translation.\n')
    fs.writeFileSync(path.join(translationDirectory, 'legacy-post.mdx'),
      '---\ntitle: "Legacy"\n---\nTranslation without a freshness marker.\n')
    fs.writeFileSync(path.join(translationDirectory, 'orphan-post.mdx'),
      '---\nsourceUpdatedAt: "2026-09-01"\n---\nNo matching English source.\n')
    execFileSync(process.execPath, [path.join(root, 'scripts/generate-blog-translation-manifest.js')], {cwd: fixture})
    const generated = require(path.join(libraryDirectory, 'blog-translation-manifest.js'))
    const routeFixture = loadMiddleware(generated)
    assert.equal(generated.hasKnownPostTranslation('orphan-post', 'zh'), false)
    assert.equal(generated.resolveKnownPostSlug('orphan-post'), null)
    assert.equal(generated.hasFreshPostTranslation('legacy-post', 'zh'), true)
    assert.equal(generated.hasFreshPostTranslation('fresh-post', 'zh'), true)
    assert.equal(generated.hasKnownPostTranslation('seo-optimization-guide', 'zh'), true)
    assert.equal(generated.hasFreshPostTranslation('seo-optimization-guide', 'zh'), false)

    for (const [pathname, destination, status, reason] of [
      ['/zh/blog/missing-post', '/blog/missing-post', 302, 'localized-article-fallback'],
      ['/zh/blog/seo-optimization-guide', '/blog/seo-optimization-guide', 302, 'stale-translation-fallback'],
      ['/zh/blog/seo', '/blog/seo-optimization-guide', 302, 'stale-translation-fallback'],
    ]) {
      const response = routeFixture(requestFor(pathname))
      const location = new URL(response.headers.get('Location'))
      assert.equal(response.status, status, pathname)
      assert.equal(location.pathname, destination, pathname)
      assert.equal(location.search, `?${attributionQuery}`, pathname)
      assert.equal(response.headers.get('X-Redirect-Reason'), reason, pathname)
      assert.equal(response.headers.get('Cache-Control'), reason === 'stale-translation-fallback'
        ? 'private, no-store' : null, pathname)
      assert.equal(routeFixture(new NextRequest(location)).headers.get('Location'), null)
    }
    for (const slug of ['fresh-post', 'legacy-post']) {
      assert.equal(routeFixture(requestFor(`/zh/blog/${slug}`)).headers.get('Location'), null)
    }
    fs.writeFileSync(path.join(translationDirectory, 'seo-optimization-guide.mdx'),
      '---\nsourceUpdatedAt: "2026-09-01"\n---\nUpdated translation.\n')
    execFileSync(process.execPath, [path.join(root, 'scripts/generate-blog-translation-manifest.js')], {cwd: fixture})
    const manifestPath = path.join(libraryDirectory, 'blog-translation-manifest.js')
    delete require.cache[require.resolve(manifestPath)]
    const recoveredMiddleware = loadMiddleware(require(manifestPath))
    const recovered = recoveredMiddleware(requestFor('/zh/blog/seo-optimization-guide'))
    assert.equal(recovered.status, 200, 'a refreshed translation becomes readable at the same URL again')
    assert.equal(recovered.headers.get('Location'), null)
    assert.equal(recovered.headers.get('Cache-Control'), null)
  } finally {
    fs.rmSync(fixture, {recursive: true, force: true})
  }
})
