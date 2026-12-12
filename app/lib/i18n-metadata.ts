import type { Metadata } from 'next'
import { getLocale } from 'next-intl/server'
import { baseUrl } from './constants'
import {
  defaultLocale,
  getAbsoluteLocalizedAlternates,
  getCanonicalUrl,
  getLocaleOpenGraph,
  isUntranslatedStaticPath,
} from './i18n-paths'

export async function withLocalizedMetadata(
  pathname: string,
  metadata: Metadata
): Promise<Metadata> {
  const locale = await getLocale()
  const isUntranslatedCopy = locale !== defaultLocale && isUntranslatedStaticPath(pathname)
  const canonicalLocale = isUntranslatedCopy ? defaultLocale : locale
  const canonicalUrl = getCanonicalUrl(pathname, canonicalLocale, baseUrl)

  return {
    ...metadata,
    ...(isUntranslatedCopy ? {
      robots: {
        index: false,
        follow: true,
        googleBot: { index: false, follow: true },
      },
    } : {}),
    alternates: {
      ...metadata.alternates,
      canonical: canonicalUrl,
      languages: getAbsoluteLocalizedAlternates(pathname, baseUrl),
    },
    openGraph: metadata.openGraph
      ? {
          ...metadata.openGraph,
          url: canonicalUrl,
          locale: getLocaleOpenGraph(canonicalLocale),
        }
      : metadata.openGraph,
  }
}
