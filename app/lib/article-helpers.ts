import type { FAQItem, HowToStep } from 'app/types'
import { baseUrl, organization } from 'app/lib/constants'
import { getLocaleLanguageTag } from 'app/lib/i18n-paths'
import { resolveOgImage } from 'app/lib/seo'
import type { BlogPost } from 'app/blog/utils'

function parseJsonArray(value: unknown): unknown[] | null {
  if (!value) return null
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return null

  const trimmed = value.trim()
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null

  try {
    const parsed = JSON.parse(trimmed)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function normalizeFaqItems(value: unknown): FAQItem[] {
  const rawItems = parseJsonArray(value)
  if (!rawItems) return []

  return rawItems
    .map((item) => {
      if (!item || typeof item !== 'object') return null

      const record = item as Record<string, unknown>
      const question =
        typeof record.question === 'string'
          ? record.question
          : typeof record.q === 'string'
            ? record.q
            : null
      const answer =
        typeof record.answer === 'string'
          ? record.answer
          : typeof record.a === 'string'
            ? record.a
            : null

      if (!question || !answer) return null

      return {
        question: question.trim(),
        answer: answer.trim(),
      }
    })
    .filter((item): item is FAQItem => Boolean(item))
}

export function normalizeHowToSteps(value: unknown): HowToStep[] {
  const rawItems = parseJsonArray(value)
  if (!rawItems) return []

  return rawItems.reduce<HowToStep[]>((acc, item, index) => {
    if (typeof item === 'string') {
      const text = item.trim()
      if (text) {
        acc.push({ name: `Step ${index + 1}`, text })
      }
      return acc
    }

    if (!item || typeof item !== 'object') return acc

    const record = item as Record<string, unknown>
    const textValue =
      typeof record.text === 'string'
        ? record.text
        : typeof record.step === 'string'
          ? record.step
          : typeof record.description === 'string'
            ? record.description
            : null

    if (!textValue || !textValue.trim()) return acc

    const nameValue =
      typeof record.name === 'string'
        ? record.name
        : typeof record.title === 'string'
          ? record.title
          : undefined

    acc.push({
      name: nameValue,
      text: textValue.trim(),
    })

    return acc
  }, [])
}

export function buildArticleDescription(
  category: string | undefined,
  summary: string | undefined,
  title: string | undefined,
  publishedAt: string | undefined
): string {
  const safeSummary = summary || 'Professional technology insights and practical solutions.'
  const lowerTitle = title?.toLowerCase() || ''
  const lowerCategory = category?.toLowerCase() || ''

  let prefix = ''
  if (lowerTitle.includes('comparison') || lowerTitle.includes('showdown') || lowerTitle.includes('vs')) {
    prefix = 'Which option stands out? '
  } else if (lowerTitle.includes('benchmark')) {
    prefix = 'Real data shows: '
  } else if (lowerTitle.includes('guide') || lowerTitle.includes('tutorial') || lowerTitle.includes('how to')) {
    prefix = 'Learn how to: '
  } else if (lowerCategory.includes('ai')) {
    const publishedYear = publishedAt ? new Date(publishedAt).getFullYear() : NaN
    prefix = Number.isNaN(publishedYear) ? 'Latest analysis: ' : `${publishedYear} analysis: `
  }

  const suffixes: Record<string, string> = {
    'ai technology': ' | Read the full analysis',
    'ai & seo': ' | Read the full analysis',
    'seo optimization': ' | Get the strategies',
    programming: ' | See the code examples',
    'web development': ' | Start building today',
  }

  const suffix = suffixes[lowerCategory] || ' | Read more'
  const maxSummaryLength = Math.max(40, 155 - prefix.length - suffix.length)

  let optimizedSummary = safeSummary
  if (optimizedSummary.length > maxSummaryLength) {
    const truncated = optimizedSummary.slice(0, maxSummaryLength)
    const lastPeriod = truncated.lastIndexOf('.')
    const lastQuestion = truncated.lastIndexOf('?')
    const lastSentence = Math.max(lastPeriod, lastQuestion)

    if (lastSentence > maxSummaryLength * 0.6) {
      optimizedSummary = truncated.slice(0, lastSentence + 1)
    } else {
      const lastSpace = truncated.lastIndexOf(' ')
      optimizedSummary = `${truncated.slice(0, lastSpace > 0 ? lastSpace : maxSummaryLength)}...`
    }
  }

  return `${prefix}${optimizedSummary}${suffix}`
}

export function buildArticleStructuredData({
  post,
  cleanSlug,
  articleUrl,
  locale,
  hrefFor,
  faqItems,
  howToSteps,
}: {
  post: BlogPost
  cleanSlug: string
  articleUrl: string
  locale: string
  hrefFor: (path: string) => string
  faqItems: FAQItem[]
  howToSteps: HowToStep[]
}): Record<string, unknown>[] {
  const modifiedTime = post.metadata.updatedAt || post.metadata.publishedAt
  const resolvedOgImage = resolveOgImage(post.metadata.image, post.metadata.title, cleanSlug)
  const homePath = hrefFor('/')
  const homeUrl = `${baseUrl}${homePath === '/' ? '' : homePath}`

  const structuredData: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      '@id': `${articleUrl}#article`,
      headline: post.metadata.title,
      description: post.metadata.summary,
      image: {
        '@type': 'ImageObject',
        url: resolvedOgImage,
        width: 1200,
        height: 630,
      },
      datePublished: post.metadata.publishedAt,
      dateModified: modifiedTime,
      author: {
        '@type': 'Organization',
        '@id': `${baseUrl}/#organization`,
        name: 'ToLearn Blog',
        url: baseUrl,
      },
      publisher: organization,
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': articleUrl,
      },
      url: articleUrl,
      isPartOf: {
        '@id': `${baseUrl}${hrefFor('/blog')}#blog`,
      },
      wordCount: post.wordCount,
      timeRequired: `PT${post.readingTime}M`,
      keywords: post.metadata.tags?.length
        ? post.metadata.tags
        : ['programming technology', 'AI artificial intelligence', 'SEO optimization', 'web development'],
      articleSection: post.metadata.category || 'Technology Articles',
      inLanguage: getLocaleLanguageTag(locale),
      isAccessibleForFree: true,
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['article', 'h1', '.prose'],
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: homeUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Blog',
          item: `${baseUrl}${hrefFor('/blog')}`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: post.metadata.title,
          item: articleUrl,
        },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': articleUrl,
      url: articleUrl,
      name: post.metadata.title,
      description: post.metadata.summary,
      isPartOf: {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        url: baseUrl,
        name: 'ToLearn Blog',
      },
      primaryImageOfPage: {
        '@type': 'ImageObject',
        url: resolvedOgImage,
      },
    },
  ]

  if (faqItems.length > 0) {
    structuredData.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      '@id': `${articleUrl}#faq`,
      mainEntity: faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    })
  }

  if (howToSteps.length > 0) {
    structuredData.push({
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      '@id': `${articleUrl}#howto`,
      name: post.metadata.title,
      description: post.metadata.summary,
      step: howToSteps.map((step, index) => ({
        '@type': 'HowToStep',
        position: index + 1,
        name: step.name || `Step ${index + 1}`,
        text: step.text,
      })),
      inLanguage: getLocaleLanguageTag(locale),
    })
  }

  return structuredData
}
