import { getTopicHub, postBelongsToTopicHub, topicHubs } from 'app/lib/topic-hubs'
import { getBlogPosts } from 'app/blog/utils'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { baseUrl } from 'app/sitemap'
import Link from 'next/link'
import { PostCard } from 'app/components/post-card'
import { categories, getCategoryColor, getCategorySlug } from 'app/lib/categories'
import {
  generateBreadcrumbSchema,
  generateCollectionPageSchema,
  generateItemListSchema,
  schemaToJsonLd,
} from 'app/lib/schemas'
import { toTagSlug } from 'app/lib/tags'

function getMatchingPostsForHub(hub: NonNullable<ReturnType<typeof getTopicHub>>) {
  const allPosts = getBlogPosts()

  return allPosts
    .filter((post) => postBelongsToTopicHub(post, hub))
    .sort(
      (a, b) =>
        new Date(b.metadata.publishedAt).getTime() - new Date(a.metadata.publishedAt).getTime()
    )
}

const categoryBadgeStyles = {
  gray: 'border-slate-200/80 bg-slate-100/90 text-slate-600 theme-dark:border-slate-800 theme-dark:bg-slate-900 theme-dark:text-slate-300',
  blue: 'border-sky-200/80 bg-sky-50/90 text-sky-700 theme-dark:border-sky-900/80 theme-dark:bg-sky-950/50 theme-dark:text-sky-300',
  green:
    'border-emerald-200/80 bg-emerald-50/90 text-emerald-700 theme-dark:border-emerald-900/80 theme-dark:bg-emerald-950/50 theme-dark:text-emerald-300',
  purple:
    'border-violet-200/80 bg-violet-50/90 text-violet-700 theme-dark:border-violet-900/80 theme-dark:bg-violet-950/50 theme-dark:text-violet-300',
  orange:
    'border-amber-200/80 bg-amber-50/90 text-amber-700 theme-dark:border-amber-900/80 theme-dark:bg-amber-950/50 theme-dark:text-amber-300',
}

export async function generateStaticParams() {
  return topicHubs.map((hub) => ({
    slug: hub.slug,
  }))
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string }
}): Promise<Metadata> {
  const hub = getTopicHub(params.slug)

  if (!hub) {
    return {
      title: 'Topic Not Found',
    }
  }

  const matchingPosts = getMatchingPostsForHub(hub)
  const shouldIndex = matchingPosts.length > 0
  const metaTitle = hub.seoTitle || hub.title
  const metaDescription = hub.seoDescription || hub.description

  return {
    title: metaTitle,
    description: metaDescription,
    keywords: Array.from(new Set([...hub.targetKeywords, ...(hub.coreTerms || [])])),
    alternates: {
      canonical: `${baseUrl}/topics/${hub.slug}`,
    },
    openGraph: {
      title: `${metaTitle} | ToLearn Blog`,
      description: metaDescription,
      url: `${baseUrl}/topics/${hub.slug}`,
      type: 'website',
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

export default function TopicHubPage({ params }: { params: { slug: string } }) {
  const hub = getTopicHub(params.slug)

  if (!hub) {
    notFound()
  }

  const matchingPosts = getMatchingPostsForHub(hub)
  const shouldIndex = matchingPosts.length > 0
  const guideSections = hub.guideSections || []
  const checklist = hub.checklist
  const faqItems = hub.faq || []
  const conclusion = hub.conclusion
  const coreTerms = hub.coreTerms || []
  const referenceLinks = hub.referenceLinks || []
  const featuredPosts = (hub.featuredArticleSlugs?.length
    ? hub.featuredArticleSlugs
        .map((slug) => matchingPosts.find((post) => post.slug === slug))
        .filter((post): post is (typeof matchingPosts)[number] => Boolean(post))
    : matchingPosts.slice(0, 4))
  const learningGoals = hub.learningGoals || []

  const totalReadingTime = matchingPosts.reduce(
    (sum, post) => sum + post.readingTime,
    0
  )

  const tagCounts: Record<string, number> = {}
  matchingPosts.forEach((post) => {
    post.metadata.tags?.forEach((tag) => {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1
    })
  })
  const sortedTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)

  const relatedCategoryConfigs = categories.filter(
    (category) => category.name !== 'All' && hub.relatedCategories.includes(category.name)
  )
  const otherHubs = topicHubs.filter((currentHub) => currentHub.slug !== hub.slug).slice(0, 3)

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', url: baseUrl },
    { name: 'Topics', url: `${baseUrl}/topics` },
    { name: hub.title, url: `${baseUrl}/topics/${hub.slug}` },
  ])

  const itemListSchema = generateItemListSchema({
    name: hub.title,
    description: hub.description,
    items: matchingPosts.slice(0, 10).map((post, index) => ({
      url: `${baseUrl}/blog/${post.slug}`,
      name: post.metadata.title,
      description: post.metadata.summary,
      position: index + 1,
    })),
  })

  const collectionPageSchema = generateCollectionPageSchema({
    name: `${hub.title} Hub`,
    description: hub.longDescription,
    url: `${baseUrl}/topics/${hub.slug}`,
    dateModified: hub.updatedAt || matchingPosts[0]?.metadata.updatedAt || matchingPosts[0]?.metadata.publishedAt,
    items: matchingPosts.map((post, index) => ({
      url: `${baseUrl}/blog/${post.slug}`,
      name: post.metadata.title,
      position: index + 1,
    })),
  })
  const faqSchema = faqItems.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        '@id': `${baseUrl}/topics/${hub.slug}#faq`,
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      }
    : null
  const howToSchema = checklist
    ? {
        '@context': 'https://schema.org',
        '@type': 'HowTo',
        '@id': `${baseUrl}/topics/${hub.slug}#checklist`,
        name: checklist.title,
        description: checklist.description,
        step: checklist.items.map((item, index) => ({
          '@type': 'HowToStep',
          position: index + 1,
          name: `Step ${index + 1}`,
          text: item,
        })),
      }
    : null
  const schemas = [
    breadcrumbSchema,
    itemListSchema,
    collectionPageSchema,
    ...(faqSchema ? [faqSchema] : []),
    ...(howToSchema ? [howToSchema] : []),
  ]

  return (
    <section className="space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: schemaToJsonLd(schemas),
        }}
      />

      <nav className="text-sm" aria-label="Breadcrumb navigation">
        <ol className="flex items-center gap-2 text-slate-500 theme-dark:text-slate-400">
          <li>
            <Link href="/" className="transition-colors hover:text-slate-950 theme-dark:hover:text-white">
              Home
            </Link>
          </li>
          <li>/</li>
          <li>
            <Link
              href="/topics"
              className="transition-colors hover:text-slate-950 theme-dark:hover:text-white"
            >
              Topics
            </Link>
          </li>
          <li>/</li>
          <li className="font-medium text-slate-900 theme-dark:text-slate-100">{hub.title}</li>
        </ol>
      </nav>

      <div className="surface-panel px-6 py-8 md:px-8 md:py-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="section-kicker">{guideSections.length ? 'Learning guide' : 'Topic hub'}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {hub.relatedCategories.slice(0, 2).map((category) => {
                const tone = getCategoryColor(category)
                return (
                  <span
                    key={category}
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] ${categoryBadgeStyles[tone]}`}
                  >
                    {category}
                  </span>
                )
              })}
            </div>
            <h1 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white md:text-5xl">
              {hub.title}
            </h1>
            <p className="mt-4 text-base leading-8 text-slate-600 theme-dark:text-slate-300 md:text-lg">
              {hub.description}
            </p>
            {hub.updatedAt ? (
              <p className="mt-3 text-sm text-slate-500 theme-dark:text-slate-400">
                Updated <time dateTime={hub.updatedAt}>{hub.updatedAt}</time>
              </p>
            ) : null}
            {hub.slug === 'seo-fundamentals' ? (
              <nav aria-label="SEO fundamentals guide sections" className="mt-5 flex flex-wrap gap-3 text-sm">
                {guideSections.map((section) => section.id ? (
                  <a key={section.id} className="editorial-link" href={`#${section.id}`}>
                    {section.title.replace(/^\d+\. /, '')}
                  </a>
                ) : null)}
                <a className="editorial-link" href="#checklist">Use the checklist</a>
              </nav>
            ) : null}
            {!shouldIndex ? (
              <p className="mt-3 text-sm leading-7 text-slate-500 theme-dark:text-slate-400">
                This hub currently acts as a planning layer rather than a fully populated archive,
                so it remains accessible but is intentionally excluded from search indexing for now.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-3">
            {hub.directoryHref ? (
              <Link href={hub.directoryHref} className="editorial-link">
                Open directory
              </Link>
            ) : null}
            <Link href="/topics" className="editorial-link">
              All topic hubs
            </Link>
            <Link href="/guides" className="editorial-link">
              Read guides
            </Link>
          </div>
        </div>

        <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="stat-pill">
            <span className="text-lg font-semibold text-slate-950 theme-dark:text-white">
              {matchingPosts.length}
            </span>
            <span>matching articles</span>
          </div>
          <div className="stat-pill">
            <span className="text-lg font-semibold text-slate-950 theme-dark:text-white">
              {totalReadingTime}
            </span>
            <span>reading minutes</span>
          </div>
          <div className="stat-pill">
            <span className="text-lg font-semibold text-slate-950 theme-dark:text-white">
              {hub.relatedTags.length}
            </span>
            <span>seed tags in this hub</span>
          </div>
          <div className="stat-pill">
            <span className="text-lg font-semibold text-slate-950 theme-dark:text-white">
              {hub.relatedCategories.length}
            </span>
            <span>connected categories</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <div className="surface-panel px-6 py-6 md:px-8">
            <p className="section-kicker">Overview</p>
            <p className="mt-4 text-sm leading-8 text-slate-600 theme-dark:text-slate-300 md:text-base">
              {hub.longDescription}
            </p>
          </div>

          {guideSections.length > 0 ? (
            <div id={hub.slug === 'seo-fundamentals' ? 'seo-guide' : undefined} className="surface-panel px-6 py-6 md:px-8">
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="section-kicker">Guide</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                    {hub.guideTitle || `${hub.title} Guide`}
                  </h2>
                </div>
                <p className="max-w-2xl text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                  {hub.guideDescription || hub.description}
                </p>
              </div>

              <div className="mt-6 space-y-5">
                {guideSections.map((section, index) => (
                  <section
                    key={section.title}
                    id={section.id}
                    className="scroll-mt-8 rounded-[1.25rem] border border-slate-200/80 bg-slate-50/80 px-5 py-5 theme-dark:border-slate-800 theme-dark:bg-slate-950/70"
                  >
                    <p className="section-kicker">Part {index + 1}</p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                      {section.title}
                    </h3>
                    <div className="mt-4 space-y-3">
                      {section.body.map((paragraph) => (
                        <p
                          key={paragraph}
                          className="text-sm leading-8 text-slate-600 theme-dark:text-slate-300 md:text-base"
                        >
                          {paragraph}
                        </p>
                      ))}
                    </div>
                    {section.example ? (
                      <figure className="mt-5 min-w-0">
                        <figcaption className="mb-2 text-sm font-semibold text-slate-700 theme-dark:text-slate-200">
                          {section.example.label}
                        </figcaption>
                        <pre className="max-w-full overflow-x-auto whitespace-pre rounded-lg bg-slate-950 p-4 text-sm leading-7 text-slate-100">
                          <code className={`language-${section.example.language}`}>{section.example.code}</code>
                        </pre>
                      </figure>
                    ) : null}
                    {section.bullets?.length ? (
                      <ul className="mt-5 grid gap-3">
                        {section.bullets.map((bullet) => (
                          <li
                            key={bullet}
                            className="rounded-lg border border-slate-200/80 bg-white/85 px-4 py-3 text-sm leading-7 text-slate-700 theme-dark:border-slate-800 theme-dark:bg-slate-950/80 theme-dark:text-slate-200"
                          >
                            {bullet}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {section.links?.length ? (
                      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-3 text-sm">
                        {section.links.map((link) => (
                          <Link key={link.href} href={link.href} className="editorial-link">
                            {link.label}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </section>
                ))}
              </div>
            </div>
          ) : null}

          {checklist ? (
            <div id="checklist" className="surface-panel px-6 py-6 md:px-8">
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="section-kicker">Checklist</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                    {checklist.title}
                  </h2>
                </div>
                <p className="max-w-2xl text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                  {checklist.description}
                </p>
              </div>

              <ol className="mt-6 grid gap-3 md:grid-cols-2">
                {checklist.items.map((item, index) => (
                  <li
                    key={item}
                    className="flex gap-3 rounded-lg border border-slate-200/80 bg-slate-50/80 px-4 py-4 text-sm leading-7 text-slate-700 theme-dark:border-slate-800 theme-dark:bg-slate-950/70 theme-dark:text-slate-200"
                  >
                    <span className="mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-950 text-xs font-semibold text-white theme-dark:bg-white theme-dark:text-slate-950">
                      {index + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          {featuredPosts.length > 0 || learningGoals.length > 0 ? (
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
              {featuredPosts.length > 0 ? (
                <div className="surface-panel px-6 py-6 md:px-8">
                  <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                    <div>
                      <p className="section-kicker">Start here</p>
                      <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                        Recommended Reading Order
                      </h2>
                    </div>
                    <p className="max-w-xl text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                      {hub.readingOrderDescription ||
                        'Follow these featured reads in order to move from fundamentals to deeper implementation without losing the thread.'}
                    </p>
                  </div>

                  <ol className="mt-6 space-y-4">
                    {featuredPosts.map((post, index) => (
                      <li key={post.slug}>
                        <Link
                          href={`/blog/${post.slug}`}
                          className="block rounded-[1.5rem] border border-slate-200/80 bg-slate-50/80 px-5 py-5 transition-colors hover:border-indigo-300 hover:bg-white theme-dark:border-slate-800 theme-dark:bg-slate-950/70 theme-dark:hover:border-indigo-500/60 theme-dark:hover:bg-slate-950"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="meta-chip normal-case tracking-normal">
                              Step {index + 1}
                            </span>
                            <span className="text-xs uppercase tracking-[0.16em] text-slate-500 theme-dark:text-slate-400">
                              {post.readingTime} min read
                            </span>
                          </div>
                          <div className="mt-3 text-lg font-semibold text-slate-950 theme-dark:text-slate-100">
                            {post.metadata.title}
                          </div>
                          <p className="mt-2 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                            {post.metadata.summary}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              {learningGoals.length > 0 ? (
                <div className="surface-panel px-6 py-6 md:px-8">
                  <p className="section-kicker">Learning goals</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                    What You'll Learn
                  </h2>
                  <p className="mt-4 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                    {hub.learningGoalsDescription ||
                      'Use these goals to move through the topic with a clear sense of what each section should help you understand.'}
                  </p>
                  <ul className="mt-6 space-y-3">
                    {learningGoals.map((goal) => (
                      <li
                        key={goal}
                        className="rounded-[1.25rem] border border-slate-200/80 bg-slate-50/80 px-4 py-4 text-sm leading-7 text-slate-700 theme-dark:border-slate-800 theme-dark:bg-slate-950/70 theme-dark:text-slate-200"
                      >
                        {goal}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {faqItems.length > 0 ? (
            <div id="faq" className="surface-panel px-6 py-6 md:px-8">
              <p className="section-kicker">FAQ</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                Common {hub.title} Questions
              </h2>
              <div className="mt-6 grid gap-4">
                {faqItems.map((item) => (
                  <section
                    key={item.question}
                    className="rounded-[1.25rem] border border-slate-200/80 bg-slate-50/80 px-5 py-5 theme-dark:border-slate-800 theme-dark:bg-slate-950/70"
                  >
                    <h3 className="text-lg font-semibold tracking-[-0.03em] text-slate-950 theme-dark:text-white">
                      {item.question}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                      {item.answer}
                    </p>
                  </section>
                ))}
              </div>
            </div>
          ) : null}

          {conclusion ? (
            <div className="surface-panel px-6 py-6 md:px-8">
              <p className="section-kicker">Conclusion</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                {conclusion.title}
              </h2>
              <div className="mt-4 space-y-3">
                {conclusion.body.map((paragraph) => (
                  <p
                    key={paragraph}
                    className="text-sm leading-8 text-slate-600 theme-dark:text-slate-300 md:text-base"
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            </div>
          ) : null}

          <div className="surface-panel px-6 py-6 md:px-8">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="section-kicker">Archive</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                  {guideSections.length ? 'Continue With Deeper Articles' : 'All Articles in This Hub'}
                </h2>
              </div>
              <p className="max-w-xl text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                {guideSections.length
                  ? 'Use these related articles to go deeper on SEO tooling, JavaScript rendering, AI-assisted workflows, and repeatable content refreshes.'
                  : 'Topic hubs sit between categories and tags: more curated than one label, less rigid than a formal guide.'}
              </p>
            </div>

            {matchingPosts.length > 0 ? (
              <div className="mt-6 space-y-6">
                {matchingPosts.map((post) => (
                  <PostCard
                    key={post.slug}
                    post={{
                      slug: post.slug,
                      metadata: post.metadata,
                      readingTime: post.readingTime,
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-6 rounded-[1.5rem] border border-slate-200/80 bg-slate-50/80 px-6 py-10 text-center theme-dark:border-slate-800 theme-dark:bg-slate-950/70">
                <p className="section-kicker">No entries yet</p>
                <p className="mt-3 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                  No articles match this topic hub yet.
                </p>
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-5">
          {coreTerms.length > 0 ? (
            <div className="surface-card px-5 py-5">
              <p className="section-kicker">Core terms</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {coreTerms.map((term) => (
                  <span
                    key={term}
                    className="inline-flex rounded-full border border-slate-200/80 bg-white/85 px-4 py-2 text-sm font-medium text-slate-700 theme-dark:border-slate-800 theme-dark:bg-slate-950/80 theme-dark:text-slate-300"
                  >
                    {term}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {referenceLinks.length > 0 ? (
            <div className="surface-card px-5 py-5">
              <p className="section-kicker">Reference sources</p>
              <div className="mt-4 space-y-3">
                {referenceLinks.map((reference) => (
                  <a
                    key={reference.href}
                    href={reference.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-lg border border-slate-200/80 bg-slate-50/80 px-4 py-4 transition-colors hover:border-indigo-300 theme-dark:border-slate-800 theme-dark:bg-slate-950/70 theme-dark:hover:border-indigo-500/60"
                  >
                    <span className="text-sm font-semibold text-slate-950 theme-dark:text-slate-100">
                      {reference.label}
                    </span>
                    <span className="mt-2 block text-sm leading-6 text-slate-600 theme-dark:text-slate-300">
                      {reference.description}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          ) : null}

          {sortedTags.length > 0 ? (
            <div className="surface-card px-5 py-5">
              <p className="section-kicker">Topics covered</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {sortedTags.map(([tag, count]) => (
                  <Link
                    key={tag}
                    href={`/tags/${toTagSlug(tag)}`}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/85 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-slate-950 theme-dark:border-slate-800 theme-dark:bg-slate-950/80 theme-dark:text-slate-300 theme-dark:hover:border-indigo-500/60 theme-dark:hover:text-white"
                  >
                    <span>{tag}</span>
                    <span className="meta-chip normal-case tracking-normal">{count}</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {relatedCategoryConfigs.length > 0 ? (
            <div className="surface-card px-5 py-5">
              <p className="section-kicker">Related categories</p>
              <div className="mt-4 space-y-3">
                {relatedCategoryConfigs.map((category) => {
                  const tone = getCategoryColor(category.name)

                  return (
                    <Link
                      key={category.name}
                      href={`/categories/${getCategorySlug(category.name)}`}
                      className="flex items-center justify-between rounded-[1.25rem] border border-slate-200/80 bg-slate-50/80 px-4 py-4 text-sm font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-slate-950 theme-dark:border-slate-800 theme-dark:bg-slate-950/70 theme-dark:text-slate-300 theme-dark:hover:border-indigo-500/60 theme-dark:hover:text-white"
                    >
                      <span>{category.name}</span>
                      <span
                        className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] ${categoryBadgeStyles[tone]}`}
                      >
                        Category
                      </span>
                    </Link>
                  )
                })}
              </div>
            </div>
          ) : null}

          {otherHubs.length > 0 ? (
            <div className="surface-card px-5 py-5">
              <p className="section-kicker">Other hubs</p>
              <div className="mt-4 space-y-3">
                {otherHubs.map((otherHub) => (
                  <Link
                    key={otherHub.slug}
                    href={`/topics/${otherHub.slug}`}
                    className="block rounded-[1.25rem] border border-slate-200/80 bg-slate-50/80 px-4 py-4 transition-colors hover:border-indigo-300 theme-dark:border-slate-800 theme-dark:bg-slate-950/70 theme-dark:hover:border-indigo-500/60"
                  >
                    <div className="text-sm font-semibold text-slate-950 theme-dark:text-slate-100">
                      {otherHub.title}
                    </div>
                    <div className="mt-2 text-sm leading-6 text-slate-600 theme-dark:text-slate-300">
                      {otherHub.description}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </section>
  )
}
