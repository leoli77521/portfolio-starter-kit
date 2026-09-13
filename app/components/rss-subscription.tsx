"use client"
import {useTranslations} from 'next-intl'
export default function RssSubscription() {
 const t = useTranslations('Newsletter')
 return <section className="surface-panel p-6"><h3 className="text-xl font-semibold">{t('rssTitle')}</h3><p className="mt-3">{t('rssDescription')}</p><a className="editorial-link mt-4 inline-block" href="/rss">{t('rssLink')}</a></section>
}
