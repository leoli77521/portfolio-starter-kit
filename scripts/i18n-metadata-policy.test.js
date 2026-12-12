const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {createRequire} = require('node:module')
const test = require('node:test')
const ts = require('typescript')
const {resolveRobots} = require('next/dist/lib/metadata/resolvers/resolve-basics')
const paths = require('../app/lib/i18n-paths')

const root = path.join(__dirname, '..')
const baseUrl = 'https://tolearn.blog'
const untranslatedPaths = [
  '/categories', '/tags', '/topics', '/guides', '/templates', '/solutions',
  '/about', '/contact', '/privacy', '/terms',
]

function loadTypeScript(relativePath, dependencies, stubViewImports = false) {
  const filename = path.join(root, relativePath)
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
    Response,
    require: (specifier) => {
      if (Object.hasOwn(dependencies, specifier)) return dependencies[specifier]
      // Metadata tests execute the real page exports and metadata helper, while
      // component-only imports stay unused and don't load the article bundle.
      if (stubViewImports && (specifier.startsWith('app/') || specifier === 'next/link')) return {}
      return requireFromFile(specifier)
    },
  }, {filename})
  return module.exports
}

function metadataHelper(locale) {
  return loadTypeScript('app/lib/i18n-metadata.ts', {
    'next-intl/server': {getLocale: async () => locale},
    './constants': {baseUrl},
    './i18n-paths': paths,
  })
}

test('real page metadata gives untranslated copies English canonicals and noindex,follow', async () => {
  for (const locale of paths.locales) {
    const helper = metadataHelper(locale)
    for (const pathname of untranslatedPaths) {
      const page = loadTypeScript(`app${pathname}/page.tsx`, {
        'app/lib/i18n-metadata': helper,
        'app/sitemap': {baseUrl},
        '@/data/pseo_data.json': require('../data/pseo_data.json'),
      }, true)
      const actualPage = locale === paths.defaultLocale
        ? page
        : loadTypeScript(`app/[locale]${pathname}/page.tsx`, {
          [`../..${pathname}/page`]: page,
        })
      const metadata = await actualPage.generateMetadata()
      assert.equal(metadata.alternates.canonical, `${baseUrl}${pathname}`, `${locale}${pathname}`)
      assert.deepEqual(metadata.alternates.languages, {
        'en-US': `${baseUrl}${pathname}`,
        'x-default': `${baseUrl}${pathname}`,
      }, `${locale}${pathname}`)
      if (locale === paths.defaultLocale) {
        assert.equal(Object.hasOwn(metadata, 'robots'), false, 'English pages must keep inherited indexing')
      } else {
        const robots = resolveRobots(metadata.robots)
        assert.equal(robots.basic, 'noindex, follow')
        assert.equal(robots.googleBot, 'noindex, follow')
      }
    }
  }
})

test('untranslated SEO policy leaves language URLs available and other alternates unchanged', async () => {
  for (const pathname of untranslatedPaths) {
    for (const locale of paths.locales.filter((value) => value !== paths.defaultLocale)) {
      const localized = `/${locale}${pathname}`
      assert.equal(paths.localizePath(pathname, locale), localized)
      assert.equal(paths.shouldUseLocaleRouting(localized), true)
      assert.equal(paths.isUntranslatedStaticPath(`${localized}?utm_source=google`), true)
      assert.deepEqual(paths.getLocalizedAlternates(localized), {
        'en-US': pathname,
        'x-default': pathname,
      })
    }
  }
  for (const pathname of ['/', '/blog', '/blog/example-post']) {
    assert.equal(paths.isUntranslatedStaticPath(pathname), false)
    assert.equal(Object.keys(paths.getLocalizedAlternates(pathname)).length, 7)
    const metadata = await metadataHelper('pt').withLocalizedMetadata(pathname, {title: 'Localized page'})
    assert.equal(metadata.alternates.canonical, `${baseUrl}${paths.localizePath(pathname, 'pt')}`)
    assert.equal(Object.hasOwn(metadata, 'robots'), false)
    assert.equal(Object.keys(metadata.alternates.languages).length, 7)
  }
})

test('all five real language sitemap responses exclude untranslated pages and keep reviewed articles', async () => {
  const articleSlug = '2026-03-09-gpt-5-4-codex-agent-stack'
  const {buildLocalizedSitemap} = loadTypeScript('app/lib/localized-sitemap.ts', {
    'app/lib/i18n-paths': paths,
    'app/lib/constants': {baseUrl},
    'app/blog/utils': {getBlogPosts: () => [
      {slug: articleSlug, isTranslated: true, metadata: {publishedAt: '2026-03-09'}},
      {slug: 'unreviewed-post', isTranslated: true, metadata: {publishedAt: '2026-03-10'}},
    ]},
    'app/lib/blog-i18n': {
      getArticlePath: (slug, locale) => paths.localizePath(`/blog/${slug}`, locale),
      isPostTranslationReviewed: (slug) => slug === articleSlug,
    },
  })
  for (const locale of paths.locales.filter((value) => value !== paths.defaultLocale)) {
    const response = buildLocalizedSitemap(locale)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'), 'application/xml; charset=utf-8')
    const xml = await response.text()
    const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
    assert.deepEqual(locations, [
      `${baseUrl}/${locale}`,
      `${baseUrl}/${locale}/blog`,
      `${baseUrl}/${locale}/blog/${articleSlug}`,
    ])
    for (const pathname of untranslatedPaths) {
      assert.equal(locations.includes(`${baseUrl}/${locale}${pathname}`), false)
    }
    assert.equal(locations.some((location) => location.includes('unreviewed-post')), false)
  }
})
