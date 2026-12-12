import './global.css'
import type { Metadata, Viewport } from 'next'
import { geistMono, geistSans } from './fonts'
import { Navbar } from './components/nav'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages, getTranslations } from 'next-intl/server'
import Footer from './components/footer'
import GoogleAnalytics from './components/google-analytics'
import GoogleAdSense from './components/google-adsense'
import GoogleConsentMode from './components/google-consent-mode'
import GooglePrivacyMessage from './components/google-privacy-message'
import WebVitals from './components/web-vitals'
import { baseUrl } from './sitemap'
import {
  getAbsoluteLocalizedAlternates,
  getLocaleLanguageTag,
  getLocaleOpenGraph,
} from './lib/i18n-paths'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  colorScheme: 'dark light',
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: 'Metadata' })
  const title = t('homeTitle')
  const description = t('rootDescription')
  const configuredAdSenseId = process.env.NEXT_PUBLIC_ADSENSE_ID?.trim() || ''
  const adSenseClient = configuredAdSenseId.startsWith('ca-')
    ? configuredAdSenseId
    : `ca-${configuredAdSenseId}`

  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: 'ToLearn Blog',
      template: '%s | ToLearn Blog',
    },
    description,
    keywords: [
      'AI systems',
      'coding agents',
      'search visibility',
      'technical SEO',
      'modern web execution',
      'developer workflows',
      'AI architecture analysis',
      'web performance',
    ],
    authors: [{ name: 'ToLearn Blog' }],
    creator: 'ToLearn Blog',
    publisher: 'ToLearn Blog',
    applicationName: 'ToLearn Blog',
    referrer: 'origin-when-cross-origin',
    openGraph: {
      title,
      description,
      url: baseUrl,
      siteName: 'ToLearn Blog',
      locale: getLocaleOpenGraph(locale),
      type: 'website',
      images: [
        {
          url: `${baseUrl}/og/default.png`,
          width: 1200,
          height: 630,
          alt: 'ToLearn Blog homepage preview',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`${baseUrl}/og/default.png`],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        noimageindex: false,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    alternates: {
      languages: getAbsoluteLocalizedAlternates('/', baseUrl),
    },
    verification: {
      google: process.env.GOOGLE_SITE_VERIFICATION,
    },
    // Keep account verification in server-rendered HTML, even before ad consent.
    other: /^ca-pub-\d+$/.test(adSenseClient)
      ? { 'google-adsense-account': adSenseClient }
      : {},
    category: 'technology',
    manifest: '/manifest.json',
  }
}

const cx = (...classes: (string | undefined | false)[]) => classes.filter(Boolean).join(' ')

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = await getLocale()
  const messages = await getMessages()
  const t = await getTranslations({ locale, namespace: 'Common' })

  return (
    <html
      lang={getLocaleLanguageTag(locale)}
      suppressHydrationWarning
      className={cx(
        geistSans.variable,
        geistMono.variable
      )}
    >
      <head>
        <GoogleConsentMode />
        <meta name="format-detection" content="telephone=no" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="ToLearn Blog" />
        <meta name="theme-color" content="#fafafa" />

        <link rel="preconnect" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://www.google-analytics.com" />
        <link rel="dns-prefetch" href="https://pagead2.googlesyndication.com" />

        {/* 图标优化 */}
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="alternate" type="application/rss+xml" href="/rss" title="ToLearn Blog RSS Feed" />

        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var dark='#0b0f1a',light='#fafafa',saved=localStorage.getItem('theme'),prefersDark=window.matchMedia('(prefers-color-scheme:dark)').matches,theme=(saved==='dark'||(!saved&&prefersDark))?'dark':'light',meta=document.querySelector('meta[name="theme-color"]');document.documentElement.classList.toggle('dark',theme==='dark');document.documentElement.style.colorScheme=theme;if(meta){meta.setAttribute('content',theme==='dark'?dark:light)}}catch(e){}})()`
          }}
        />
      </head>
      <body className={cx('antialiased max-w-7xl mx-4 lg:mx-auto mt-8 lg:mt-12')}>
        <a href="#main-content" className="skip-to-content">
          {t('skipToContent')}
        </a>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <GooglePrivacyMessage />
          <GoogleAnalytics />
          <WebVitals />
          <div className="flex-auto min-w-0 mt-6 flex flex-col px-2 md:px-0">
            <Navbar />
            <main id="main-content" tabIndex={-1} className="flex-auto min-w-0 focus:outline-none">
              {children}
            </main>
            <Footer />
            <GoogleAdSense />
          </div>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
