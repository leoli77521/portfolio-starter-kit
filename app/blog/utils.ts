import blogIndex from 'app/lib/blog-index.generated.json'
import type { BlogMetadata, Heading } from '@/app/types'
import {
  formatDate as formatDateUtil,
  calculateReadingTime as calculateReadingTimeUtil,
  countWords as countWordsUtil,
  slugify,
  getHeadings as getHeadingsUtil,
} from '@/app/lib/formatters'
import { normalizeTagName } from 'app/lib/tag-utils'
import { defaultLocale, isLocale } from 'app/lib/i18n-paths'
import {
  getArticlePath,
  getAvailablePostLocales,
  isPostTranslationFresh,
} from 'app/lib/blog-i18n'

// Re-export from formatters for backward compatibility
export { slugify } from '@/app/lib/formatters'
export type { Heading } from '@/app/types'

type Metadata = BlogMetadata

type IndexedPostEntry = {
  metadata: Partial<Metadata> & { tags?: string[] }
  readingTime: number
  wordCount: number
  headings: Heading[]
  excerpt: string
  internalLinkCount?: number
}

type BlogIndexShape = {
  sources: Record<string, IndexedPostEntry>
  translations: Record<string, Record<string, IndexedPostEntry>>
}

const typedBlogIndex = blogIndex as unknown as BlogIndexShape

const slugAliasMappings: Record<string, string> = {
  seo: 'seo-optimization-guide',
}

export function resolveBlogSlug(requestedSlug: string) {
  const trimmedSlug = requestedSlug.trim()
  if (!trimmedSlug) {
    return trimmedSlug
  }

  const directMatch = slugAliasMappings[trimmedSlug]
  if (directMatch) {
    return directMatch
  }

  const lowerCased = trimmedSlug.toLowerCase()
  return slugAliasMappings[lowerCased] || lowerCased
}

function normalizeMetadata(raw: Partial<Metadata>): Metadata {
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((tag) => normalizeTagName(String(tag))).filter(Boolean)
    : undefined
  return {
    ...(raw as Metadata),
    ...(tags ? { tags } : {}),
  }
}

export type BlogPost = {
  metadata: Metadata
  slug: string
  content: string
  readingTime: number
  wordCount: number
  headings: Heading[]
  locale: string
  requestedLocale: string
  isTranslated: boolean
  availableLocales: string[]
  href: string
}

type GetBlogPostOptions = {
  fallbackToDefault?: boolean
}

const translatableMetadataKeys: Array<keyof Metadata> = [
  'title',
  'summary',
  'seoTitle',
  'seoDescription',
  'faq',
  'howto',
  'sourceUpdatedAt',
  'translatedAt',
  'reviewStatus',
]

let sourcePostCache: BlogPost[] | undefined

function getMDXData(): BlogPost[] {
  if (sourcePostCache) return sourcePostCache

  sourcePostCache = Object.entries(typedBlogIndex.sources).map(([slug, entry]) => {
    const metadata = normalizeMetadata(entry.metadata)

    return {
      metadata,
      slug,
      content: entry.excerpt || '',
      readingTime: entry.readingTime || 1,
      wordCount: entry.wordCount || 0,
      headings: entry.headings || [],
      locale: defaultLocale,
      requestedLocale: defaultLocale,
      isTranslated: false,
      availableLocales: getAvailablePostLocales(slug),
      href: getArticlePath(slug, defaultLocale),
    }
  })
  return sourcePostCache
}

function getSafeLocale(locale = defaultLocale) {
  return isLocale(locale) ? locale : defaultLocale
}

function mergeTranslationMetadata(source: Metadata, translation: Partial<Metadata>): Metadata {
  const merged = { ...source }

  translatableMetadataKeys.forEach((key) => {
    const value = translation[key]
    if (value !== undefined && value !== '') {
      ;(merged as Record<string, unknown>)[key] = value
    }
  })

  return merged
}

function getTranslationEntry(locale: string, slug: string): IndexedPostEntry | undefined {
  return typedBlogIndex.translations[locale]?.[slug]
}

function localizePost(post: BlogPost, locale = defaultLocale): BlogPost {
  const safeLocale = getSafeLocale(locale)
  const availableLocales = getAvailablePostLocales(post.slug)

  if (safeLocale === defaultLocale || !isPostTranslationFresh(post.slug, safeLocale)) {
    return {
      ...post,
      locale: defaultLocale,
      requestedLocale: safeLocale,
      isTranslated: false,
      availableLocales,
      href: getArticlePath(post.slug, safeLocale),
    }
  }

  const translation = getTranslationEntry(safeLocale, post.slug)
  if (!translation) return post

  return {
    ...post,
    metadata: mergeTranslationMetadata(post.metadata, translation.metadata),
    content: translation.excerpt || post.content,
    readingTime: translation.readingTime || post.readingTime,
    wordCount: translation.wordCount || post.wordCount,
    headings: translation.headings?.length ? translation.headings : post.headings,
    locale: safeLocale,
    requestedLocale: safeLocale,
    isTranslated: true,
    availableLocales,
    href: getArticlePath(post.slug, safeLocale),
  }
}

export function getBlogPosts(locale = defaultLocale) {
  const safeLocale = getSafeLocale(locale)
  return getMDXData().map((post) => localizePost(post, safeLocale))
}

export function getBlogPost(
  requestedSlug: string,
  locale = defaultLocale,
  options: GetBlogPostOptions = {}
) {
  const { fallbackToDefault = true } = options
  const safeLocale = getSafeLocale(locale)
  const normalizedSlug = resolveBlogSlug(requestedSlug)
  const posts = getMDXData()
  let post = posts.find((item) => item.slug === normalizedSlug)

  if (!post) {
    try {
      const decodedSlug = decodeURIComponent(requestedSlug)
      const decodedNormalizedSlug = resolveBlogSlug(decodedSlug)
      post = posts.find((item) => item.slug === decodedNormalizedSlug)
    } catch {
      return null
    }
  }

  if (!post) {
    return null
  }

  if (safeLocale !== defaultLocale && !isPostTranslationFresh(post.slug, safeLocale) && !fallbackToDefault) {
    return null
  }

  return localizePost(post, safeLocale)
}

export function getBlogPostsMetadata(locale = defaultLocale) {
  const posts = getBlogPosts(locale)
  return posts.map((post) => ({
    slug: post.slug,
    metadata: post.metadata,
    readingTime: post.readingTime,
    wordCount: post.wordCount,
    locale: post.locale,
    requestedLocale: post.requestedLocale,
    isTranslated: post.isTranslated,
    availableLocales: post.availableLocales,
    href: post.href,
  }))
}

export function calculateReadingTime(content: string): number {
  return calculateReadingTimeUtil(content)
}

export function countWords(content: string): number {
  return countWordsUtil(content)
}

export function formatDate(date: string, includeRelative = false): string {
  return formatDateUtil(date, includeRelative)
}

export function getHeadings(content: string): Heading[] {
  return getHeadingsUtil(content)
}
