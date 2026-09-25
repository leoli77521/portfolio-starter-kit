const path = require('path')
const metadataBundle = require('./blog-translation-metadata.generated.json')
const {
  defaultLocale,
  isLocale,
  locales,
  localeLanguageTags,
  localizePath,
} = require('./i18n-paths')
const { translatedPostSlugsByLocale } = require('./blog-translation-manifest')

const blogPostsDirectory = path.join(process.cwd(), 'app', 'blog', 'posts')
const blogTranslationsDirectory = path.join(process.cwd(), 'app', 'blog', 'translations')

const featuredTranslatedPostSlugs = Object.freeze([...translatedPostSlugsByLocale.zh])

function createCleanSlug(filename) {
  const slug = filename.replace(/\.[^/.]+$/, '')
  const slugMappings = {
    SEO: 'seo-optimization-guide',
    'AI生成PPT': 'ai-generated-presentations',
    'AI-Revolution-Finance': 'ai-revolution-finance',
    'AI-Revolution-American-Workplaces': 'ai-revolution-american-workplaces',
  }

  if (slugMappings[slug]) {
    return slugMappings[slug]
  }

  return slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

function normalizeSlug(value) {
  return String(value || '').trim()
}

function getSourcePostMap() {
  return new Map(
    Object.keys(metadataBundle.sources)
      .map((slug) => [createCleanSlug(slug), path.join(blogPostsDirectory, `${slug}.mdx`)])
  )
}

function getPostSourcePath(slug) {
  return getSourcePostMap().get(normalizeSlug(slug)) || path.join(blogPostsDirectory, `${normalizeSlug(slug)}.mdx`)
}

function getTranslationDirectory(locale) {
  return path.join(blogTranslationsDirectory, locale)
}

function getPostTranslationPath(slug, locale) {
  return path.join(getTranslationDirectory(locale), `${normalizeSlug(slug)}.mdx`)
}

function hasSourcePost(slug) {
  return getSourcePostMap().has(normalizeSlug(slug))
}

function hasPostTranslation(slug, locale) {
  if (!isLocale(locale) || locale === defaultLocale) {
    return false
  }

  return Object.hasOwn(metadataBundle.translations[locale] || {}, normalizeSlug(slug))
}

function isPostTranslationFresh(slug, locale) {
  if (!hasPostTranslation(slug, locale)) {
    return false
  }

  const sourceMetadata = readMetadata(getPostSourcePath(slug))
  const translationMetadata = readMetadata(getPostTranslationPath(slug, locale))
  const sourceUpdatedAt = sourceMetadata.updatedAt || sourceMetadata.publishedAt
  const translationSourceUpdatedAt = translationMetadata.sourceUpdatedAt

  // Legacy translations without a sourceUpdatedAt marker remain available
  // until they are explicitly audited. A known mismatch, however, is not a
  // current alternate and must stay out of hreflang and language sitemaps.
  return !sourceUpdatedAt || !translationSourceUpdatedAt || sourceUpdatedAt === translationSourceUpdatedAt
}

function getPostTranslationReviewStatus(slug, locale) {
  if (!hasPostTranslation(slug, locale)) {
    return 'pending'
  }

  const translationMetadata = readMetadata(getPostTranslationPath(slug, locale))
  return translationMetadata.reviewStatus === 'human-reviewed' ? 'human-reviewed' : 'pending'
}

function isPostTranslationReviewed(slug, locale) {
  return getPostTranslationReviewStatus(slug, locale) === 'human-reviewed'
}

function getTranslatedPostSlugsForLocale(locale) {
  if (!isLocale(locale) || locale === defaultLocale) {
    return []
  }

  return Object.keys(metadataBundle.translations[locale] || {})
    .filter(hasSourcePost)
    .sort()
}

function getAvailablePostLocales(slug) {
  const safeSlug = normalizeSlug(slug)
  if (!safeSlug || !hasSourcePost(safeSlug)) {
    return []
  }

  return locales.filter((locale) =>
    locale === defaultLocale ||
    (isPostTranslationFresh(safeSlug, locale) && isPostTranslationReviewed(safeSlug, locale))
  )
}

function getArticlePath(slug, locale = defaultLocale) {
  const safeSlug = normalizeSlug(slug)
  const pathName = `/blog/${encodeURIComponent(safeSlug)}`

  if (locale === defaultLocale || !isPostTranslationFresh(safeSlug, locale)) {
    return pathName
  }

  return localizePath(pathName, locale)
}

function getArticleAlternates(slug) {
  const safeSlug = normalizeSlug(slug)
  const alternates = {}

  getAvailablePostLocales(safeSlug).forEach((locale) => {
    alternates[localeLanguageTags[locale]] = getArticlePath(safeSlug, locale)
  })

  alternates['x-default'] = getArticlePath(safeSlug, defaultLocale)
  return alternates
}

function getAbsoluteArticleAlternates(slug, baseUrl) {
  return Object.fromEntries(
    Object.entries(getArticleAlternates(slug)).map(([language, pathname]) => [
      language,
      `${baseUrl}${pathname === '/' ? '' : pathname}`,
    ])
  )
}

function readMetadata(filePath) {
  const sourceSlug = path.basename(filePath, '.mdx')
  const locale = path.basename(path.dirname(filePath))
  return locale === 'posts'
    ? metadataBundle.sources[sourceSlug] || {}
    : metadataBundle.translations[locale]?.[sourceSlug] || {}
}

function validatePostTranslations(slugs = featuredTranslatedPostSlugs) {
  const missing = []
  const stale = []
  const nonDefaultLocales = locales.filter((locale) => locale !== defaultLocale)

  slugs.forEach((slug) => {
    const sourceMetadata = readMetadata(getPostSourcePath(slug))
    const sourceUpdatedAt = sourceMetadata.updatedAt || sourceMetadata.publishedAt

    nonDefaultLocales.forEach((locale) => {
      if (!hasPostTranslation(slug, locale)) {
        missing.push({slug, locale})
        return
      }

      const translationMetadata = readMetadata(getPostTranslationPath(slug, locale))
      if (
        sourceUpdatedAt &&
        translationMetadata.sourceUpdatedAt &&
        translationMetadata.sourceUpdatedAt !== sourceUpdatedAt
      ) {
        stale.push({
          slug,
          locale,
          sourceUpdatedAt,
          translationSourceUpdatedAt: translationMetadata.sourceUpdatedAt,
        })
      }
    })
  })

  return {missing, stale}
}

module.exports = {
  blogPostsDirectory,
  blogTranslationsDirectory,
  featuredTranslatedPostSlugs,
  getArticleAlternates,
  getAbsoluteArticleAlternates,
  getArticlePath,
  getAvailablePostLocales,
  getPostSourcePath,
  getPostTranslationPath,
  getPostTranslationReviewStatus,
  getTranslatedPostSlugsForLocale,
  hasPostTranslation,
  isPostTranslationFresh,
  isPostTranslationReviewed,
  validatePostTranslations,
}
