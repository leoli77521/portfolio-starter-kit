const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {createRequire} = require('node:module')
const test = require('node:test')
const ts = require('typescript')
const React = require('react')
const {renderToStaticMarkup} = require('react-dom/server')

const root = path.join(__dirname, '..')
const baseUrl = 'https://tolearn.blog'

function loadTypeScript(relativePath, dependencies = {}, stubViews = false) {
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
    process,
    Response,
    require: (specifier) => {
      if (Object.hasOwn(dependencies, specifier)) return dependencies[specifier]
      if (stubViews && (specifier.startsWith('app/') || specifier === 'next/link')) return {}
      return requireFromFile(specifier)
    },
  }, {filename})
  return module.exports
}

const formatters = loadTypeScript('app/lib/formatters.ts')
const tagUtils = loadTypeScript('app/lib/tag-utils.ts', {'app/lib/formatters': formatters})
const paths = require('../app/lib/i18n-paths')
const blogUtils = loadTypeScript('app/blog/utils.ts', {
  'app/lib/blog-index.generated.json': require('../app/lib/blog-index.generated.json'),
  '@/app/lib/formatters': formatters,
  'app/lib/tag-utils': tagUtils,
  'app/lib/i18n-paths': paths,
  'app/lib/blog-i18n': require('../app/lib/blog-i18n'),
})
const tags = loadTags(blogUtils)
const categories = loadTypeScript('app/lib/categories.ts', {'@/app/lib/formatters': formatters})
const guides = loadTypeScript('app/lib/guides.ts')

function loadTags(posts) {
  return loadTypeScript('app/lib/tags.ts', {
    'app/blog/utils': posts,
    'app/lib/tag-utils': tagUtils,
  })
}

function loadSitemap(posts, tagPolicy = tags) {
  return loadTypeScript('app/sitemap.ts', {
    '@/data/pseo_data.json': {technologies: [], roles: [], features: []},
    'app/lib/ai-directories': {aiDirectories: []},
    'app/blog/utils': posts,
    'app/lib/categories': categories,
    'app/lib/constants': {baseUrl},
    'app/lib/guides': {guides: []},
    'app/lib/i18n-paths': paths,
    'app/lib/blog-i18n': require('../app/lib/blog-i18n'),
    'app/lib/seo': loadTypeScript('app/lib/seo.ts', {'./constants': {baseUrl}}),
    'app/lib/tags': tagPolicy,
    'app/lib/topic-hubs': {topicHubs: []},
    'app/lib/seo-indexing-policy': {shouldIndexTemplate: () => false},
  }).default
}

test('tag counts combine case variants and aliases once per article, preserving a display label', () => {
  const posts = [
    {slug: 'first', metadata: {tags: ['AI Regulation', 'AI regulation', 'SEO', 'SEO Strategy', '']}},
    {slug: 'second', metadata: {tags: ['AI regulation']}},
  ]
  const policy = loadTags({getBlogPosts: () => posts, getBlogPostsMetadata: () => posts})
  assert.deepEqual({...policy.getTagCounts()}, {'AI Regulation': 2, 'SEO Optimization': 1})
  assert.equal(policy.getDisplayTag('ai-regulation', policy.getAllTags()), 'AI Regulation')
  assert.equal(policy.getTagCountBySlug('ai-regulation'), 2)
  assert.equal(policy.getTagCountBySlug('seo-optimization'), 1)
  assert.equal(policy.getPostsForTag('ai-regulation').length, 2)
})

test('real article tag metadata and sitemap agree on indexability, including GSC regression samples', async () => {
  const posts = blogUtils.getBlogPosts()
  const slugs = new Set(posts.flatMap((post) => (post.metadata.tags || []).map(tagUtils.toTagSlug)))
  assert.equal(new Set(tags.getAllTags().map(tagUtils.toTagSlug)).size, tags.getAllTags().length)
  for (const slug of slugs) {
    assert.equal(tags.getTagCountBySlug(slug), tags.getPostsForTag(slug).length, slug)
  }

  const page = loadTypeScript('app/tags/[tag]/page.tsx', {
    'app/lib/tags': tags,
    'app/sitemap': {baseUrl},
    'app/lib/tag-descriptions': {getTagDescription: () => undefined},
  }, true)
  const sitemap = await loadSitemap(blogUtils)()
  const sitemapTags = new Set(sitemap.filter((route) => route.url.includes('/tags/')).map((route) => route.url))
  for (const slug of slugs) {
    const metadata = await page.generateMetadata({params: {tag: slug}})
    const shouldIndex = tags.getPostsForTag(slug).length >= 2
    assert.equal(metadata.robots.index, shouldIndex, slug)
    assert.equal(metadata.robots.googleBot.index, shouldIndex, slug)
    assert.equal(sitemapTags.has(`${baseUrl}/tags/${slug}`), shouldIndex, slug)
  }
  for (const slug of ['ai-regulation', 'local-ai']) {
    assert.equal(tags.getTagCountBySlug(slug), 2, slug)
    const metadata = await page.generateMetadata({params: {tag: slug}})
    assert.equal(metadata.robots.index, true, slug)
    assert.equal(metadata.alternates.canonical, `${baseUrl}/tags/${slug}`)
  }
})

test('sitemap counts one article once even when it contains duplicate tags or aliases', async () => {
  const posts = [
    {slug: 'first', metadata: {publishedAt: '2026-01-01', tags: ['SEO', 'SEO Strategy', 'SEO', 'AI Regulation', 'AI regulation']}},
    {slug: 'second', metadata: {publishedAt: '2026-01-02', tags: ['AI regulation']}},
  ]
  const source = {getBlogPosts: () => posts, getBlogPostsMetadata: () => posts}
  const sitemap = await loadSitemap(source, loadTags(source))()
  const tagUrls = sitemap.filter((route) => route.url.includes('/tags/')).map((route) => route.url)
  assert.deepEqual(Array.from(tagUrls), [`${baseUrl}/tags/ai-regulation`])
})

test('the current pending translations leave exactly home and blog in each language sitemap', async () => {
  const {buildLocalizedSitemap} = loadTypeScript('app/lib/localized-sitemap.ts', {
    'app/lib/i18n-paths': paths,
    'app/lib/constants': {baseUrl},
    'app/blog/utils': blogUtils,
    'app/lib/blog-i18n': require('../app/lib/blog-i18n'),
  })
  for (const locale of paths.locales.filter((value) => value !== paths.defaultLocale)) {
    const response = buildLocalizedSitemap(locale)
    const xml = await response.text()
    const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
    assert.deepEqual(locations, [`${baseUrl}/${locale}`, `${baseUrl}/${locale}/blog`], locale)
  }
})

test('all four guides render real tag archives as links and missing archives as readable labels', () => {
  const Link = ({children, ...props}) => React.createElement('a', props, children)
  const {default: GuidePage} = loadTypeScript('app/guides/[slug]/page.tsx', {
    'app/lib/guides': guides,
    'app/blog/utils': blogUtils,
    'app/sitemap': {baseUrl},
    'app/lib/tags': tags,
    'app/lib/categories': categories,
    'app/components/post-card': {PostCard: () => null},
    'app/lib/schemas': {
      generateBreadcrumbSchema: () => ({}),
      generateCourseSchema: () => ({}),
      schemaToJsonLd: JSON.stringify,
    },
    'next/link': Link,
  })
  let missingLabels = 0
  for (const guide of guides.guides) {
    const html = renderToStaticMarkup(GuidePage({params: {slug: guide.slug}}))
    const covered = html.match(/Topics covered<\/p><div[^>]*>([\s\S]*?)<\/div>/)?.[1]
    assert.ok(covered, guide.slug)
    const linkedSlugs = [...covered.matchAll(/href="\/tags\/([^\"]+)"/g)].map((match) => match[1])
    const expectedSlugs = guide.relatedTags.filter((tag) => tags.getPostsForTag(tagUtils.toTagSlug(tag)).length > 0)
      .map(tagUtils.toTagSlug)
    assert.deepEqual(linkedSlugs, Array.from(expectedSlugs), guide.slug)
    const labels = [...covered.matchAll(/<span[^>]*>([^<]+)<\/span>/g)].map((match) => match[1])
    const missingTags = guide.relatedTags.filter((tag) => tags.getPostsForTag(tagUtils.toTagSlug(tag)).length === 0)
    assert.deepEqual(labels, Array.from(missingTags), guide.slug)
    missingLabels += labels.length
    for (const slug of linkedSlugs) assert.ok(tags.getPostsForTag(slug).length > 0, `${guide.slug}/${slug}`)
  }
  assert.equal(missingLabels, 8, 'the eight dead links from production should remain readable labels')
})
