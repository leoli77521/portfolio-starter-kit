import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { TableOfContents } from 'app/components/toc'
import { formatDate, type BlogPost } from 'app/blog/utils'
import type { FAQItem, Heading, HowToStep } from 'app/types'
import { toTagSlug } from 'app/lib/tags'

interface TopicHubLike {
  slug: string
  title: string
  description: string
}

interface GuideLike {
  slug: string
  title: string
  description: string
}

interface NextStepCard {
  label: string
  title: string
  description: string
  href: string
  cta: string
}

export interface ArticleLabels {
  primaryAiTrack: string
  continueThrough: string
  openFullHub: string
  sameTrack: string
  readNext: string
  actionChecklist: string
  implementationSteps: string
  step: (index: number) => string
  faqKicker: string
  commonQuestions: string
  published: string
}

export function ArticleTopicTrackSection({
  primaryTopicHub,
  clusterSiblingPosts,
  hrefFor,
  articleHrefFor,
  labels,
}: {
  primaryTopicHub: TopicHubLike
  clusterSiblingPosts: BlogPost[]
  hrefFor: (href: string) => string
  articleHrefFor: (slug: string) => string
  labels: ArticleLabels
}) {
  return (
    <section className="surface-panel px-6 py-7 md:px-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="section-kicker">{labels.primaryAiTrack}</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
            {labels.continueThrough}
          </h2>
        </div>
        <Link href={hrefFor(`/topics/${primaryTopicHub.slug}`)} className="editorial-link">
          {labels.openFullHub}
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
        {primaryTopicHub.description}
      </p>

      {clusterSiblingPosts.length > 0 ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {clusterSiblingPosts.map((siblingPost) => (
            <Link
              key={siblingPost.slug}
              href={articleHrefFor(siblingPost.slug)}
              className="surface-card block px-5 py-5"
            >
              <p className="section-kicker">{labels.sameTrack}</p>
              <h3 className="mt-3 text-xl font-semibold tracking-[-0.03em] text-slate-950 theme-dark:text-white">
                {siblingPost.metadata.title}
              </h3>
              <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
                {siblingPost.metadata.summary}
              </p>
              <div className="mt-5 editorial-link">
                {labels.readNext}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  )
}

export function ArticleHowToSection({
  howToSteps,
  labels,
}: {
  howToSteps: HowToStep[]
  labels: ArticleLabels
}) {
  return (
    <section className="surface-card px-6 py-7 md:px-8">
      <p className="section-kicker">{labels.actionChecklist}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
        {labels.implementationSteps}
      </h2>
      <div className="mt-6 grid gap-4">
        {howToSteps.map((step, index) => (
          <div
            key={`${step.name || step.text}-${index}`}
            className="rounded-[1.5rem] border border-slate-200/80 bg-white/86 px-5 py-5 theme-dark:border-slate-800 theme-dark:bg-slate-950/80"
          >
            <p className="section-kicker">{labels.step(index + 1)}</p>
            <h3 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-slate-950 theme-dark:text-white">
              {step.name || labels.step(index + 1)}
            </h3>
            <p className="mt-3 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
              {step.text}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

export function ArticleFaqSection({
  faqItems,
  labels,
}: {
  faqItems: FAQItem[]
  labels: ArticleLabels
}) {
  return (
    <section className="surface-panel px-6 py-7 md:px-8">
      <p className="section-kicker">{labels.faqKicker}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
        {labels.commonQuestions}
      </h2>
      <div className="mt-6 grid gap-4">
        {faqItems.map((item) => (
          <div
            key={item.question}
            className="rounded-[1.5rem] border border-slate-200/80 bg-white/86 px-5 py-5 theme-dark:border-slate-800 theme-dark:bg-slate-950/80"
          >
            <h3 className="text-lg font-semibold tracking-[-0.03em] text-slate-950 theme-dark:text-white">
              {item.question}
            </h3>
            <p className="mt-3 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
              {item.answer}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

export function ArticleContinueSection({
  relatedGuides,
  relatedTopicHubs,
  primaryTopicHub,
  nextStepCard,
  hrefFor,
}: {
  relatedGuides: GuideLike[]
  relatedTopicHubs: TopicHubLike[]
  primaryTopicHub: TopicHubLike | null
  nextStepCard: NextStepCard
  hrefFor: (href: string) => string
}) {
  return (
    <>
      {relatedGuides.length > 0 || relatedTopicHubs.length > 0 ? (
        <section className="surface-panel px-6 py-7 md:px-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="section-kicker">Continue in the archive</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
                Related guides and topic hubs
              </h2>
            </div>
            <p className="max-w-2xl text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
              Explore structured playbooks and curated reading tracks that expand on the concepts in this article.
            </p>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            {relatedGuides.length > 0 ? (
              <div className="surface-card px-5 py-5">
                <p className="section-kicker">Guides</p>
                <div className="mt-4 space-y-3">
                  {relatedGuides.map((guide) => (
                    <Link
                      key={guide.slug}
                      href={hrefFor(`/guides/${guide.slug}`)}
                      className="block rounded-[1.25rem] border border-slate-200/80 bg-slate-50/80 px-4 py-4 transition-colors hover:border-indigo-300 theme-dark:border-slate-800 theme-dark:bg-slate-950/70 theme-dark:hover:border-indigo-500/60"
                    >
                      <div className="text-sm font-semibold text-slate-950 theme-dark:text-slate-100">
                        {guide.title}
                      </div>
                      <div className="mt-2 text-sm leading-6 text-slate-600 theme-dark:text-slate-300">
                        {guide.description}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            {relatedTopicHubs.length > 0 ? (
              <div className="surface-card px-5 py-5">
                <p className="section-kicker">Topic hubs</p>
                <div className="mt-4 space-y-3">
                  {relatedTopicHubs.map((hub) => (
                    <Link
                      key={hub.slug}
                      href={hrefFor(`/topics/${hub.slug}`)}
                      className="block rounded-[1.25rem] border border-slate-200/80 bg-slate-50/80 px-4 py-4 transition-colors hover:border-indigo-300 theme-dark:border-slate-800 theme-dark:bg-slate-950/70 theme-dark:hover:border-indigo-500/60"
                    >
                      <div className="text-sm font-semibold text-slate-950 theme-dark:text-slate-100">
                        {hub.title}
                      </div>
                      <div className="mt-2 text-sm leading-6 text-slate-600 theme-dark:text-slate-300">
                        {hub.description}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="surface-panel px-6 py-7 md:px-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="section-kicker">Next step</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white">
              Choose where to go from here
            </h2>
          </div>
          <p className="max-w-2xl text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
            Continue along the same series, explore the full topic hub, or subscribe for weekly breakdowns.
          </p>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          <Link href={nextStepCard.href} className="surface-card block px-5 py-5">
            <p className="section-kicker">{nextStepCard.label}</p>
            <h3 className="mt-3 text-xl font-semibold text-slate-950 theme-dark:text-white">
              {nextStepCard.title}
            </h3>
            <p className="mt-3 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
              {nextStepCard.description}
            </p>
            <div className="mt-6 editorial-link">
              {nextStepCard.cta}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </Link>

          <Link
            href={primaryTopicHub ? hrefFor(`/topics/${primaryTopicHub.slug}`) : hrefFor('/topics')}
            className="surface-card block px-5 py-5"
          >
            <p className="section-kicker">
              {primaryTopicHub ? 'Topic hub' : 'Guided paths'}
            </p>
            <h3 className="mt-3 text-xl font-semibold text-slate-950 theme-dark:text-white">
              {primaryTopicHub ? 'Explore this topic hub' : 'Browse topic hubs'}
            </h3>
            <p className="mt-3 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
              {primaryTopicHub
                ? primaryTopicHub.description
                : 'Switch from a single article to curated paths that connect related work.'}
            </p>
            <div className="mt-6 editorial-link">
              {primaryTopicHub ? 'Open the hub' : 'View all topic hubs'}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </Link>

          <Link href={hrefFor('/#newsletter')} className="surface-card block px-5 py-5">
            <p className="section-kicker">Weekly brief</p>
            <h3 className="mt-3 text-xl font-semibold text-slate-950 theme-dark:text-white">
              Get the weekly brief
            </h3>
            <p className="mt-3 text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
              Get one concise email each week with signal-first analysis on AI systems, search
              visibility, and modern web execution.
            </p>
            <div className="mt-6 editorial-link">
              Subscribe
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </Link>
        </div>
      </section>
    </>
  )
}

export function ArticleSidebar({
  publishedAt,
  updatedAt,
  category,
  categoryHref,
  tags,
  headings,
  hrefFor,
  publishedLabel,
}: {
  publishedAt: string
  updatedAt?: string
  category?: string
  categoryHref: string | null
  tags: string[]
  headings: Heading[]
  hrefFor: (href: string) => string
  publishedLabel: string
}) {
  return (
    <aside className="hidden xl:block">
      <div className="sticky top-24 space-y-4">
        <section className="surface-panel p-5">
          <p className="section-kicker">Article facts</p>
          <dl className="mt-5 space-y-4 text-sm text-slate-600 theme-dark:text-slate-300">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 theme-dark:text-slate-400">
                {publishedLabel}
              </dt>
              <dd className="mt-1 text-base font-semibold text-slate-950 theme-dark:text-white">
                {formatDate(publishedAt, false)}
              </dd>
            </div>
            {updatedAt ? (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 theme-dark:text-slate-400">
                  Updated
                </dt>
                <dd className="mt-1 text-base font-semibold text-slate-950 theme-dark:text-white">
                  {formatDate(updatedAt, false)}
                </dd>
              </div>
            ) : null}
            {categoryHref && category ? (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 theme-dark:text-slate-400">
                  Category
                </dt>
                <dd className="mt-2">
                  <Link href={categoryHref} className="editorial-link">
                    {category}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </dd>
              </div>
            ) : null}
          </dl>

          {tags.length > 0 ? (
            <div className="mt-6 border-t border-slate-200/70 pt-5 theme-dark:border-slate-800">
              <p className="section-kicker">Tagged with</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <Link
                    key={tag}
                    href={hrefFor(`/tags/${toTagSlug(tag)}`)}
                    className="meta-chip normal-case tracking-[0.04em]"
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        <TableOfContents headings={headings} />
      </div>
    </aside>
  )
}
