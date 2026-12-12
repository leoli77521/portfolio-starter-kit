const fs = require('node:fs')
const path = require('node:path')
const {locales, defaultLocale} = require('../app/lib/i18n-paths')
const {
  createCleanSlug,
  extractHeadings,
  countWords,
  calculateReadingTime,
} = require('../app/lib/slug-utils')

const root = path.join(process.cwd(), 'app', 'blog')

function readMdxWithSourceFiles(directory, normalizeKeys = false) {
  if (!fs.existsSync(directory)) return {posts: {}, sourceFiles: {}}
  const posts = {}
  const sourceFiles = {}
  for (const file of fs.readdirSync(directory).filter((item) => item.endsWith('.mdx')).sort()) {
    const rawSlug = file.slice(0, -4)
    const key = normalizeKeys ? createCleanSlug(rawSlug) : rawSlug
    posts[key] = fs.readFileSync(path.join(directory, file), 'utf8')
    if (normalizeKeys) {
      sourceFiles[key] = rawSlug
    }
  }
  return {posts, sourceFiles}
}

function parseTagList(value) {
  const normalizedValue = String(value || '').trim()
  if (!normalizedValue) return []

  if (normalizedValue.startsWith('[') && normalizedValue.endsWith(']')) {
    try {
      const parsed = JSON.parse(normalizedValue)
      if (Array.isArray(parsed)) {
        return parsed.map((tag) => String(tag).trim()).filter(Boolean)
      }
    } catch {
      return normalizedValue
        .slice(1, -1)
        .split(',')
        .map((tag) => tag.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean)
    }
  }

  return normalizedValue
    .split(',')
    .map((tag) => tag.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
}

function parseFrontmatterFull(raw) {
  const match = /---\s*([\s\S]*?)\s*---/.exec(raw)
  const content = match ? raw.replace(/---\s*([\s\S]*?)\s*---/, '').trim() : raw.trim()
  if (!match) return {metadata: {}, rawMetadata: {}, content}

  const rawMetadata = {}
  const metadata = {}
  for (const line of match[1].trim().split('\n')) {
    const [key, ...valueArr] = line.split(': ')
    const trimmedKey = key.trim()
    if (!trimmedKey) continue
    const value = valueArr.join(': ').trim().replace(/^['"](.*)['"]$/, '$1')
    rawMetadata[trimmedKey] = value
    metadata[trimmedKey] = trimmedKey === 'tags' ? parseTagList(value) : value
  }
  return {metadata, rawMetadata, content}
}

function toCompactExcerpt(content, maxLength = 1400) {
  return String(content || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

const TRANSLATABLE_METADATA_KEYS = new Set([
  'title',
  'summary',
  'seoTitle',
  'seoDescription',
  'faq',
  'howto',
  'sourceUpdatedAt',
  'translatedAt',
  'reviewStatus',
])

function buildIndexEntry(raw, includeAuditFields = false) {
  const {metadata, content} = parseFrontmatterFull(raw)
  const storedMetadata = includeAuditFields
    ? metadata
    : Object.fromEntries(
        Object.entries(metadata).filter(([key]) => TRANSLATABLE_METADATA_KEYS.has(key))
      )
  const entry = {
    metadata: storedMetadata,
    readingTime: calculateReadingTime(content),
    wordCount: countWords(content),
    headings: extractHeadings(content),
    excerpt: toCompactExcerpt(content, includeAuditFields ? 1200 : 240),
  }
  if (includeAuditFields) {
    const contentLinks = content.match(/\/(?:blog|topics|guides|categories|tags)\//g) || []
    entry.internalLinkCount = contentLinks.length
  }
  return entry
}

const sourceData = readMdxWithSourceFiles(path.join(root, 'posts'), true)
const bundle = {
  sources: sourceData.posts,
  translations: Object.fromEntries(
    locales.filter((locale) => locale !== defaultLocale)
      .map((locale) => [locale, readMdxWithSourceFiles(path.join(root, 'translations', locale), false).posts])
  ),
}

const libraryDirectory = path.join(root, '..', 'lib')

const metadata = {
  sourceFiles: sourceData.sourceFiles,
  sources: Object.fromEntries(
    Object.entries(bundle.sources).map(([slug, raw]) => [slug, parseFrontmatterFull(raw).rawMetadata])
  ),
  translations: Object.fromEntries(
    Object.entries(bundle.translations).map(([locale, posts]) => [
      locale,
      Object.fromEntries(
        Object.entries(posts).map(([slug, raw]) => [slug, parseFrontmatterFull(raw).rawMetadata])
      ),
    ])
  ),
}

const blogIndex = {
  sources: Object.fromEntries(
    Object.entries(bundle.sources).map(([slug, raw]) => [slug, buildIndexEntry(raw, true)])
  ),
  translations: Object.fromEntries(
    Object.entries(bundle.translations).map(([locale, posts]) => [
      locale,
      Object.fromEntries(
        Object.entries(posts).map(([slug, raw]) => [slug, buildIndexEntry(raw, false)])
      ),
    ])
  ),
}

fs.writeFileSync(path.join(libraryDirectory, 'blog-index.generated.json'), JSON.stringify(blogIndex))
fs.writeFileSync(path.join(libraryDirectory, 'blog-content.generated.json'), JSON.stringify(bundle))
fs.writeFileSync(path.join(libraryDirectory, 'blog-source.generated.json'), JSON.stringify(bundle.sources))
fs.writeFileSync(path.join(libraryDirectory, 'blog-translation-metadata.generated.json'), JSON.stringify(metadata))
for (const [locale, posts] of Object.entries(bundle.translations)) {
  fs.writeFileSync(path.join(libraryDirectory, `blog-translations-${locale}.generated.json`), JSON.stringify(posts))
}
console.log(`Bundled ${Object.keys(bundle.sources).length} source posts and ${Object.values(bundle.translations).reduce((count, posts) => count + Object.keys(posts).length, 0)} translations.`)
