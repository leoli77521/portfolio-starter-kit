import SiteDocument, {generateMetadata as documentMetadata} from 'app/site-document'
import {setRequestLocale} from 'next-intl/server'
export {viewport} from 'app/site-document'
export function generateMetadata() { return documentMetadata('en') }
export default async function Layout({children}: {children: React.ReactNode}) {
 setRequestLocale('en'); return await SiteDocument({locale: 'en', children})
}
