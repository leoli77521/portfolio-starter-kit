import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { CalendarDays, Clock3, FileText, Layers3 } from 'lucide-react'
import { CustomMDX } from 'app/components/mdx'
import { formatDate, getBlogPost, getBlogPosts } from 'app/blog/utils'
import { baseUrl } from 'app/sitemap'
import { RelatedPosts } from 'app/components/related-posts'
import { SocialShare } from 'app/components/SocialShare'
import { InArticleAd } from 'app/components/AdUnit'
import Comments from 'app/components/comments'
import {
  ArticleContinueSection,
  ArticleFaqSection,
  ArticleHowToSection,
  ArticleSidebar,
  ArticleTopicTrackSection,
} from 'app/components/article-sections'
import {
  buildArticleDescription,
  buildArticleStructuredData,
  normalizeFaqItems,
  normalizeHowToSteps,
} from 'app/lib/article-helpers'
import { getCategorySlug } from 'app/lib/categories'
import {
  buildSocialTitle,
  resolveArticleDisplayImage,
  resolveOgImage,
  trimSeoTitle,
  trimSocialTitle,
} from 'app/lib/seo'
import {
  defaultLocale,
  getLocaleOpenGraph,
  isLocale,
  localizePath,
} from 'app/lib/i18n-paths'
import {
  getAbsoluteArticleAlternates,
  getArticlePath,
  isPostTranslationReviewed,
} from 'app/lib/blog-i18n'
import { findRelevantGuides } from 'app/lib/pseo-content'
import {
  getFeaturedSeriesContextForPost,
  getPrimaryTopicHubForPost,
  getSiblingPostsForPost,
  postMatchesTopicHub,
  topicHubs,
} from 'app/lib/topic-hubs'
import { normalizeTagName, toTagSlug } from 'app/lib/tags'

export async function generateStaticParams() {
  const posts = getBlogPosts(defaultLocale)

  return posts.map((post) => ({
    slug: post.slug,
  }))
}

interface ArticlePageProps {
  params: {
    slug: string
    locale?: string
  }
}

function getArticleLocale(params: ArticlePageProps['params']) {
  return params.locale && isLocale(params.locale) ? params.locale : defaultLocale
}

function generateArticleMetadata({ params }: ArticlePageProps): Metadata {
  const requestedSlug = params.slug
  const locale = getArticleLocale(params)
  const post = getBlogPost(requestedSlug, locale, {
    // Keep metadata available for stale localized pages so they can emit a
    // canonical/noindex signal while the translation is being refreshed.
    fallbackToDefault: true,
  })

  if (!post) {
    return {}
  }

  const {
    title,
    seoTitle: metadataSeoTitle,
    seoDescription,
    publishedAt: publishedTime,
    updatedAt,
    summary: description,
    image,
  } = post.metadata

  const seoTitle = trimSeoTitle(metadataSeoTitle || title)
  const socialTitle = buildSocialTitle(trimSocialTitle(title))
  const modifiedTime = updatedAt || publishedTime
  const ogImage = resolveOgImage(image, title, post.slug)
  const hasFreshLocalizedContent = locale === defaultLocale || post.isTranslated
  const shouldIndex = locale === defaultLocale ||
    (hasFreshLocalizedContent && isPostTranslationReviewed(post.slug, locale))
  const articlePath = getArticlePath(post.slug, hasFreshLocalizedContent ? locale : defaultLocale)
  const canonicalUrl = `${baseUrl}${articlePath}`
  const optimizedDescription =
    seoDescription ||
    buildArticleDescription(
      post.metadata.category,
      description,
      title,
      publishedTime
    )

  return {
    title: seoTitle,
    description: optimizedDescription,
    authors: [{ name: 'ToLearn Blog' }],
    creator: 'ToLearn Blog',
    publisher: 'ToLearn Blog',
    category: 'Technology Articles',
    openGraph: {
      title: socialTitle,
      description: optimizedDescription,
      type: 'article',
      publishedTime,
      modifiedTime,
      authors: ['ToLearn Blog'],
      section: 'Technology Articles',
      url: canonicalUrl,
      locale: getLocaleOpenGraph(locale),
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description: optimizedDescription,
      images: [ogImage],
      creator: '@tolearn_blog',
    },
    alternates: {
      canonical: canonicalUrl,
      languages: getAbsoluteArticleAlternates(post.slug, baseUrl),
    },
    robots: {
      index: shouldIndex,
      follow: true,
      googleBot: {
        index: shouldIndex,
        follow: true,
        noimageindex: false,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  }
}

export function generateMetadata({ params }: ArticlePageProps): Metadata {
  return generateArticleMetadata({ params })
}

export default async function BlogArticle({ params }: ArticlePageProps) {
  const requestedSlug = params.slug
  const locale = getArticleLocale(params)
  const post = getBlogPost(requestedSlug, locale, {
    fallbackToDefault: locale === defaultLocale,
  })

  if (!post && locale !== defaultLocale) {
    const fallbackPost = getBlogPost(requestedSlug, defaultLocale)
    if (fallbackPost) {
      permanentRedirect(getArticlePath(fallbackPost.slug, defaultLocale))
    }
  }

  if (!post) {
    notFound()
  }

  if (requestedSlug !== post.slug) {
    permanentRedirect(getArticlePath(post.slug, locale))
  }

  const [t, common] = await Promise.all([
    getTranslations({ locale, namespace: 'Article' }),
    getTranslations({ locale, namespace: 'Common' }),
  ])

  const allPosts = getBlogPosts(locale)
  const cleanSlug = post.slug
  const articlePath = getArticlePath(cleanSlug, locale)
  const articleUrl = `${baseUrl}${articlePath}`
  const hrefFor = (href: string) => localizePath(href, locale)
  const articleHrefFor = (slug: string) => getArticlePath(slug, locale)
  const headings = post.headings
  const readingTime = post.readingTime
  const wordCount = post.wordCount
  const faqItems = normalizeFaqItems(post.metadata.faq)
  const howToSteps = normalizeHowToSteps(post.metadata.howto)
  const tags = post.metadata.tags?.map(normalizeTagName).filter(Boolean) || []
  const normalizedTagSet = new Set(tags.map((tag) => normalizeTagName(tag).toLowerCase()))
  const currentCategory = post.metadata.category
  const categoryHref = currentCategory
    ? hrefFor(`/categories/${getCategorySlug(currentCategory)}`)
    : null
  const relatedGuides = findRelevantGuides({
    terms: [post.metadata.title, post.metadata.summary, currentCategory || '', ...tags],
    categories: currentCategory ? [currentCategory] : undefined,
    limit: 3,
  })
  const relatedTopicHubs = topicHubs
    .map((hub) => {
      const normalizedHubTags = hub.relatedTags.map((tag) => normalizeTagName(tag).toLowerCase())
      const tagMatchCount = normalizedHubTags.filter((tag) => normalizedTagSet.has(tag)).length
      const categoryMatch = Boolean(
        currentCategory && hub.relatedCategories.some((category) => category === currentCategory)
      )

      if (tagMatchCount === 0 && !categoryMatch && !postMatchesTopicHub(tags, hub)) {
        return null
      }

      return {
        hub,
        score: tagMatchCount * 10 + (categoryMatch ? 1 : 0),
      }
    })
    .filter(
      (
        entry
      ): entry is {
        hub: (typeof topicHubs)[number]
        score: number
      } => entry !== null
    )
    .sort((left, right) => right.score - left.score || left.hub.title.localeCompare(right.hub.title))
    .slice(0, 3)
    .map(({ hub }) => hub)

  const featuredSeriesContext = getFeaturedSeriesContextForPost(cleanSlug)
  const featuredSeriesNextPost = featuredSeriesContext?.nextSlug
    ? allPosts.find((item) => item.slug === featuredSeriesContext.nextSlug) || null
    : null
  const assignedPrimaryTopicHub = getPrimaryTopicHubForPost({
    slug: cleanSlug,
    metadata: {
      category: currentCategory,
      tags,
    },
  })
  const primaryTopicHub = assignedPrimaryTopicHub || featuredSeriesContext?.hub || relatedTopicHubs[0] || null
  const clusterSiblingPosts = getSiblingPostsForPost(cleanSlug, allPosts, 3)
  const inArticleAdSlot = process.env.NEXT_PUBLIC_IN_ARTICLE_AD_SLOT?.trim() || ''
  const shouldRenderInArticleAd = locale === defaultLocale && /^\d+$/.test(inArticleAdSlot)
  const articleMdxComponents = shouldRenderInArticleAd
    ? {
        InArticleAdPlacement: () => <InArticleAd slot={inArticleAdSlot} />,
      }
    : undefined

  let nextStepCard = {
    label: 'Archive',
    title: 'Keep reading in the journal',
    description: 'Move from this article into the broader archive and scan adjacent work.',
    href: hrefFor('/blog'),
    cta: 'Open the journal',
  }

  if (featuredSeriesContext && featuredSeriesNextPost) {
    nextStepCard = {
      label: `Step ${featuredSeriesContext.index + 2} of ${featuredSeriesContext.total}`,
      title: 'Continue the series',
      description: `Move to the next entry in ${featuredSeriesContext.hub.seriesTitle || featuredSeriesContext.hub.title}.`,
      href: articleHrefFor(featuredSeriesNextPost.slug),
      cta: 'Read the next article',
    }
  } else if (featuredSeriesContext) {
    nextStepCard = {
      label: `${featuredSeriesContext.total}-part series`,
      title: 'View the full series',
      description: `See the complete reading path inside ${featuredSeriesContext.hub.seriesTitle || featuredSeriesContext.hub.title}.`,
      href: hrefFor(`/topics/${featuredSeriesContext.hub.slug}`),
      cta: 'Open the series',
    }
  } else if (relatedGuides[0]) {
    nextStepCard = {
      label: relatedGuides[0].difficulty,
      title: 'Read a structured guide',
      description: 'Jump from this article into a more structured learning path.',
      href: hrefFor(`/guides/${relatedGuides[0].slug}`),
      cta: 'Open the guide',
    }
  }

  const displayHeroImage = resolveArticleDisplayImage(post.metadata.image, cleanSlug)
  const structuredData = buildArticleStructuredData({
    post,
    cleanSlug,
    articleUrl,
    locale,
    hrefFor,
    faqItems,
    howToSteps,
  })

  const relatedPostsData = allPosts.map((item) => ({
    slug: item.slug,
    title: item.metadata.title || 'Untitled',
    summary: item.metadata.summary || 'No summary available',
    category: item.metadata.category,
    tags: item.metadata.tags,
    publishedAt: item.metadata.publishedAt,
    readingTime: item.readingTime,
    href: item.href,
  }))

  const currentPostData = {
    slug: cleanSlug,
    title: post.metadata.title || 'Untitled',
    summary: post.metadata.summary || 'No summary available',
    category: post.metadata.category,
    tags,
    publishedAt: post.metadata.publishedAt,
    readingTime,
    href: articlePath,
  }

  const sectionLabels = {
    primaryAiTrack: t('primaryAiTrack'),
    continueThrough: primaryTopicHub ? t('continueThrough', { title: primaryTopicHub.title }) : '',
    openFullHub: t('openFullHub'),
    sameTrack: t('sameTrack'),
    readNext: t('readNext'),
    actionChecklist: t('actionChecklist'),
    implementationSteps: t('implementationSteps'),
    step: (index: number) => t('step', { index }),
    faqKicker: t('faqKicker'),
    commonQuestions: t('commonQuestions'),
    published: t('published'),
  }

  return (
    <section className="page-enter pb-24">
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData),
        }}
      />

      <div className="surface-panel relative overflow-hidden px-6 py-8 md:px-10 md:py-10">
        <div className="absolute inset-x-0 top-0 h-40 bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,0.2),transparent_70%)] theme-dark:bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,0.28),transparent_72%)]" />

        <div className="relative">
          <nav className="text-sm" aria-label="Breadcrumb navigation">
            <ol className="flex flex-wrap items-center gap-2 text-slate-500 theme-dark:text-slate-400">
              <li>
                <Link href={hrefFor('/')} className="transition-colors hover:text-slate-950 theme-dark:hover:text-white">
                  {common('home')}
                </Link>
              </li>
              <li>/</li>
              <li>
                <Link href={hrefFor('/blog')} className="transition-colors hover:text-slate-950 theme-dark:hover:text-white">
                  {common('journal')}
                </Link>
              </li>
              <li>/</li>
              <li className="max-w-xl truncate text-slate-900 theme-dark:text-slate-100" title={post.metadata.title}>
                {post.metadata.title}
              </li>
            </ol>
          </nav>

          <div className="mt-8 max-w-4xl">
            <div className="flex flex-wrap items-center gap-3">
              {categoryHref && post.metadata.category ? (
                <Link href={categoryHref} className="meta-chip">
                  {post.metadata.category}
                </Link>
              ) : null}
              {tags.slice(0, 2).map((tag) => (
                <Link
                  key={tag}
                  href={hrefFor(`/tags/${toTagSlug(tag)}`)}
                  className="meta-chip normal-case tracking-[0.04em]"
                >
                  {tag}
                </Link>
              ))}
            </div>

            <h1 className="mt-5 text-4xl font-semibold tracking-[-0.05em] text-slate-950 theme-dark:text-white md:text-5xl">
              {post.metadata.title}
            </h1>
            <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-600 theme-dark:text-slate-300">
              {post.metadata.summary}
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="stat-pill">
                <span className="inline-flex items-center gap-2 text-slate-700 theme-dark:text-slate-200">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  {t('published')}
                </span>
                <span className="text-base font-semibold text-slate-950 theme-dark:text-white">
                  {formatDate(post.metadata.publishedAt, false)}
                </span>
              </div>
              <div className="stat-pill">
                <span className="inline-flex items-center gap-2 text-slate-700 theme-dark:text-slate-200">
                  <Clock3 className="h-4 w-4" aria-hidden="true" />
                  {t('readingTime')}
                </span>
                <span className="text-base font-semibold text-slate-950 theme-dark:text-white">
                  {common('readTime', { minutes: readingTime })}
                </span>
              </div>
              <div className="stat-pill">
                <span className="inline-flex items-center gap-2 text-slate-700 theme-dark:text-slate-200">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  {t('wordCount')}
                </span>
                <span className="text-base font-semibold text-slate-950 theme-dark:text-white">
                  {t('words', { count: wordCount.toLocaleString() })}
                </span>
              </div>
              <div className="stat-pill">
                <span className="inline-flex items-center gap-2 text-slate-700 theme-dark:text-slate-200">
                  <Layers3 className="h-4 w-4" aria-hidden="true" />
                  {t('topics')}
                </span>
                <span className="text-base font-semibold text-slate-950 theme-dark:text-white">
                  {tags.length > 0 ? t('linkedTags', { count: tags.length }) : t('articleBriefing')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-8">
          {displayHeroImage ? (
            <div className="surface-panel overflow-hidden p-2 md:p-3">
              <Image
                src={displayHeroImage}
                alt={post.metadata.title}
                width={1200}
                height={630}
                priority
                fetchPriority="high"
                unoptimized
                sizes="(max-width: 1280px) 100vw, 900px"
                className="h-auto w-full rounded-[1.6rem] border border-slate-200/70 object-cover theme-dark:border-slate-800/80"
              />
            </div>
          ) : null}

          <article className="surface-panel px-6 py-8 md:px-10 md:py-10">
            <div className="prose max-w-none">
              <CustomMDX
                slug={cleanSlug}
                locale={locale}
                contentLocale={post.locale}
                components={articleMdxComponents}
              />
            </div>
          </article>

          {primaryTopicHub ? (
            <ArticleTopicTrackSection
              primaryTopicHub={primaryTopicHub}
              clusterSiblingPosts={clusterSiblingPosts}
              hrefFor={hrefFor}
              articleHrefFor={articleHrefFor}
              labels={sectionLabels}
            />
          ) : null}

          {howToSteps.length > 0 ? (
            <ArticleHowToSection howToSteps={howToSteps} labels={sectionLabels} />
          ) : null}

          {faqItems.length > 0 ? (
            <ArticleFaqSection faqItems={faqItems} labels={sectionLabels} />
          ) : null}

          <ArticleContinueSection
            relatedGuides={relatedGuides}
            relatedTopicHubs={relatedTopicHubs}
            primaryTopicHub={primaryTopicHub}
            nextStepCard={nextStepCard}
            hrefFor={hrefFor}
          />

          <SocialShare
            title={post.metadata.title}
            url={articleUrl}
            summary={post.metadata.summary}
          />

          <RelatedPosts
            currentSlug={cleanSlug}
            posts={relatedPostsData}
            currentPost={currentPostData}
            locale={locale}
          />

          <Comments />
        </div>

        <ArticleSidebar
          publishedAt={post.metadata.publishedAt}
          updatedAt={post.metadata.updatedAt}
          category={post.metadata.category}
          categoryHref={categoryHref}
          tags={tags}
          headings={headings}
          hrefFor={hrefFor}
          publishedLabel={t('published')}
        />
      </div>
    </section>
  )
}
