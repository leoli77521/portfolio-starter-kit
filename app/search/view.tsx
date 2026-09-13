import {Suspense} from 'react'
import SearchResults from 'app/components/search-results'
import { calculateReadingTime, getBlogPosts } from 'app/blog/utils'
import { PostCard } from 'app/components/post-card'
import { baseUrl } from 'app/sitemap'
import Link from 'next/link'
import { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import {
  getAbsoluteLocalizedAlternates,
  getCanonicalUrl,
  localizePath,
} from 'app/lib/i18n-paths'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: 'Metadata' })

  return {
    title: t('searchTitle'),
    description: t('searchDescription'),
    alternates: {
      canonical: getCanonicalUrl('/search', locale, baseUrl),
      languages: getAbsoluteLocalizedAlternates('/search', baseUrl),
    },
    robots: {
      index: false,
      follow: true,
    },
  }
}

export default function SearchPage() { return <Suspense fallback={<p>…</p>}><SearchResults /></Suspense> }
