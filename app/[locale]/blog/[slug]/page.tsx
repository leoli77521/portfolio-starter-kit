import {setRequestLocale} from 'next-intl/server'
import type { Metadata } from 'next'
import BlogArticle, { generateMetadata as generateArticleMetadata } from 'app/blog/[slug]/view'
import { defaultLocale, locales } from 'app/lib/i18n-paths'
import { getTranslatedPostSlugsForLocale } from 'app/lib/blog-i18n'

interface PageProps {
  params: {
    locale: string
    slug: string
  }
}

export function generateStaticParams() {
  return locales
    .filter((locale) => locale !== defaultLocale)
    .flatMap((locale) =>
      getTranslatedPostSlugsForLocale(locale).map((slug) => ({
        locale,
        slug,
      }))
    )
}

export function generateMetadata({ params }: PageProps): Metadata {
  setRequestLocale(params.locale)
  return generateArticleMetadata({ params })
}

export default function LocalizedBlogArticle({ params }: PageProps) {
  setRequestLocale(params.locale)
  return <BlogArticle params={params} />
}
