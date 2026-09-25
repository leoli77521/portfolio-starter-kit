import path from 'path'
import sourcePosts from 'app/lib/blog-source.generated.json'
import type { BlogMetadata, Heading } from '@/app/types'
import {
  formatDate as formatDateUtil,
  calculateReadingTime as calculateReadingTimeUtil,
  slugify,
  getHeadings as getHeadingsUtil,
  createCleanSlug as createCleanSlugUtil,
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

const slugAliasMappings: Record<string, string> = {
  seo: 'seo-optimization-guide',
}

function parseTagList(value: string): string[] {
  const normalizedValue = value.trim()
  if (!normalizedValue) {
    return []
  }

  if (normalizedValue.startsWith('[') && normalizedValue.endsWith(']')) {
    try {
      const parsed = JSON.parse(normalizedValue)
      if (Array.isArray(parsed)) {
        return parsed.map((tag) => normalizeTagName(String(tag))).filter(Boolean)
      }
    } catch {
      return normalizedValue
        .slice(1, -1)
        .split(',')
        .map((tag) => normalizeTagName(tag))
        .filter(Boolean)
    }
  }

  return normalizedValue
    .split(',')
    .map((tag) => normalizeTagName(tag))
    .filter(Boolean)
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

function parseFrontmatter(fileContent: string) {
  const frontmatterRegex = /---\s*([\s\S]*?)\s*---/
  const match = frontmatterRegex.exec(fileContent)
  const frontMatterBlock = match![1]
  const content = fileContent.replace(frontmatterRegex, '').trim()
  const frontMatterLines = frontMatterBlock.trim().split('\n')
  const metadata: Partial<Metadata> = {}

  frontMatterLines.forEach((line) => {
    const [key, ...valueArr] = line.split(': ')
    let value = valueArr.join(': ').trim()
    value = value.replace(/^['"](.*)['"]$/, '$1')

    const trimmedKey = key.trim() as keyof Metadata
    if (trimmedKey === 'tags') {
      metadata[trimmedKey] = parseTagList(value) as any
    } else {
      metadata[trimmedKey] = value as any
    }
  })

  return { metadata: metadata as Metadata, content }
}

function createCleanSlug(filename: string): string {
  return createCleanSlugUtil(path.basename(filename, path.extname(filename)))
}

type BlogPost = {
  metadata: Metadata
  slug: string
  content: string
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

function getMDXData(): BlogPost[] {
  return Object.entries(sourcePosts).map(([filename, rawContent]) => {
    const { metadata, content } = parseFrontmatter(rawContent)
    const slug = createCleanSlug(filename)

    return {
      metadata,
      slug,
      content,
      locale: defaultLocale,
      requestedLocale: defaultLocale,
      isTranslated: false,
      availableLocales: getAvailablePostLocales(slug),
      href: getArticlePath(slug, defaultLocale),
    }
  })
}

function getSafeLocale(locale = defaultLocale) {
  return isLocale(locale) ? locale : defaultLocale
}

function mergeTranslationMetadata(source: Metadata, translation: Partial<Metadata>): Metadata {
  const merged = { ...source }

  translatableMetadataKeys.forEach((key) => {
    const value = translation[key]
    if (value !== undefined && value !== '') {
      ;(merged as any)[key] = value
    }
  })

  return merged
}

function getTranslationContent(locale: string, slug: string): string | undefined {
  switch (locale) {
    case 'zh': return require('app/lib/blog-translations-zh.generated.json')[slug]
    case 'de': return require('app/lib/blog-translations-de.generated.json')[slug]
    case 'fr': return require('app/lib/blog-translations-fr.generated.json')[slug]
    case 'th': return require('app/lib/blog-translations-th.generated.json')[slug]
    case 'pt': return require('app/lib/blog-translations-pt.generated.json')[slug]
    default: return undefined
  }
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

  const translation = getTranslationContent(safeLocale, post.slug)
  if (!translation) return post
  const { metadata, content } = parseFrontmatter(translation)

  return {
    ...post,
    metadata: mergeTranslationMetadata(post.metadata, metadata),
    content,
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
    readingTime: calculateReadingTime(post.content),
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

export function formatDate(date: string, includeRelative = false): string {
  return formatDateUtil(date, includeRelative)
}

export function getHeadings(content: string): Heading[] {
  return getHeadingsUtil(content)
}
