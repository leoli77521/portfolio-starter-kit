'use client'
import {useEffect, useState} from 'react'
import {useLocale, useTranslations} from 'next-intl'
import {useSearchParams} from 'next/navigation'
import Link from 'next/link'
import {localizePath} from 'app/lib/i18n-paths'
type Result = {slug: string; title: string; summary: string; content?: string; href?: string}
export default function SearchResults() {
 const locale = useLocale()
 const t = useTranslations('SearchPage')
 const common = useTranslations('Common')
 const params = useSearchParams()
 const [query, setQuery] = useState(params.get('q') || '')
 const [posts, setPosts] = useState<Result[]>([])
 const [loading, setLoading] = useState(true)
 const [failed, setFailed] = useState(false)
 useEffect(() => {setQuery(params.get('q') || '')}, [params])
 useEffect(() => {
  const controller = new AbortController()
  setLoading(true); setFailed(false)
  fetch(`/search-index.${locale}.json`, {signal: controller.signal})
   .then(r => {if (!r.ok) throw Error('Search unavailable'); return r.json()})
   .then(setPosts).catch(e => {if (e.name !== 'AbortError') setFailed(true)})
   .finally(() => {if (!controller.signal.aborted) setLoading(false)})
  return () => controller.abort()
 }, [locale])
 const term = query.trim().toLowerCase()
 const matches = term ? posts.filter(p => `${p.title} ${p.summary} ${p.content || ''}`.toLowerCase().includes(term)) : []
 return <section className="mx-auto max-w-6xl space-y-8">
  <div className="surface-panel px-6 py-8 md:px-8 md:py-10">
   <p className="section-kicker">{t('kicker')}</p>
   <h1 className="mt-3 text-4xl font-semibold">{t('title')}</h1>
   <p className="mt-4">{t('intro')}</p>
   <form method="get" className="mt-6"><label htmlFor="full-search" className="sr-only">{t('title')}</label><input id="full-search" name="q" type="search" value={query} onChange={e => setQuery(e.target.value)} className="w-full rounded-xl border bg-transparent p-4" /></form>
   <p aria-live="polite" className="mt-4">{loading ? '…' : common('articles', {count: matches.length})}</p>
  </div>
  {failed ? <p role="alert">Search is temporarily unavailable. <Link href={localizePath('/blog', locale)}>{t('browseAll')}</Link></p> : matches.map(p => <article className="surface-panel p-6" key={p.slug}><h2 className="text-2xl font-semibold"><Link href={p.href || localizePath(`/blog/${p.slug}`, locale)}>{p.title}</Link></h2><p className="mt-3">{p.summary}</p></article>)}
  {!loading && !failed && !matches.length && <p>{term ? t('noMatchTitle', {query}) : t('readyBody')}</p>}
 </section>
}
