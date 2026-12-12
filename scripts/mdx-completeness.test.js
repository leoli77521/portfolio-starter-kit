const assert = require('node:assert/strict')
const path = require('node:path')
const test = require('node:test')
const React = require('react')
const {renderToStaticMarkup} = require('react-dom/server')
const {pathToFileURL} = require('node:url')

const root = path.join(__dirname, '..')

test('every English blog article resolves a non-null compiled MDX module and renders body content', async () => {
  const blogIndex = require('../app/lib/blog-index.generated.json')
  const {getCompiledMdx} = await import(
    pathToFileURL(path.join(root, 'app', 'lib', 'mdx-generated', 'index.js')).href
  )

  const slugs = Object.keys(blogIndex.sources)
  assert.ok(slugs.length >= 47, `Expected at least 47 source posts, got ${slugs.length}`)

  const previouslyBrokenSlugs = [
    'seo-optimization-guide',
    'gpt-5-for-coding',
    'ai-generated-presentations',
    'ai-epic-failures',
    'ai-detectors-flag-declaration-independence',
    'ai-revolution-american-workplaces',
    'ai-revolution-finance',
    'ai-search-vs-traditional-search-reliability',
    'ai-tools-seo-optimization',
  ]

  for (const slug of previouslyBrokenSlugs) {
    assert.ok(slugs.includes(slug), `Expected clean slug ${slug} in blog-index.generated.json`)
  }

  for (const slug of slugs) {
    const Component = await getCompiledMdx(slug, 'en', true)
    assert.equal(typeof Component, 'function', `Missing compiled MDX module for en/${slug}`)

    const html = renderToStaticMarkup(
      React.createElement(Component, {
        components: {
          InArticleAdPlacement: () => null,
          Table: () => null,
          Image: () => null,
        },
      })
    )
    assert.ok(html.length > 200, `Rendered HTML for en/${slug} is unexpectedly empty (${html.length} chars)`)
  }
})

test('getPostSourcePath resolves every clean slug to an existing source MDX file on disk', () => {
  const fs = require('node:fs')
  const blogIndex = require('../app/lib/blog-index.generated.json')
  const {getPostSourcePath} = require('../app/lib/blog-i18n')

  for (const slug of Object.keys(blogIndex.sources)) {
    const filePath = getPostSourcePath(slug)
    assert.ok(fs.existsSync(filePath), `Source file for ${slug} does not exist at ${filePath}`)
  }
})

test('word count and reading time handle English, CJK, and Thai content accurately', () => {
  const {countWords, calculateReadingTime} = require('../app/lib/slug-utils')

  assert.equal(countWords('one two three four five'), 5)
  assert.equal(calculateReadingTime('word '.repeat(450)), 2)

  // Chinese text without spaces should not collapse to a single word
  const chineseSample = '人工智能系统正在改变软件工程的工作流与代码审查标准。'.repeat(40)
  assert.ok(countWords(chineseSample) >= 900)
  assert.ok(calculateReadingTime(chineseSample) >= 2)

  // Thai text without spaces should also estimate meaningfully
  const thaiSample = 'ระบบปัญญาประดิษฐ์ช่วยพัฒนาซอฟต์แวร์ได้อย่างมีประสิทธิภาพ'.repeat(40)
  assert.ok(countWords(thaiSample) >= 400)
  assert.ok(calculateReadingTime(thaiSample) >= 2)
})
