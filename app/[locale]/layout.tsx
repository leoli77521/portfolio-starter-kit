import {notFound} from 'next/navigation'
import {setRequestLocale} from 'next-intl/server'
import {isLocale, locales} from 'app/lib/i18n-paths'
import SiteDocument, {generateMetadata as documentMetadata} from 'app/site-document'
export {viewport} from 'app/site-document'
export function generateStaticParams() {return locales.filter(locale => locale !== 'en').map(locale => ({locale}))}
export function generateMetadata({params}: {params: {locale: string}}) {return documentMetadata(params.locale)}
export default async function Layout({children, params}: {children: React.ReactNode; params: {locale: string}}) {
 if (!isLocale(params.locale)) notFound(); setRequestLocale(params.locale)
 return await SiteDocument({locale: params.locale, children})
}
