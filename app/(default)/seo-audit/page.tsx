import * as Implementation from 'app/seo-audit/view'
import {setRequestLocale} from 'next-intl/server'
export { metadata } from 'app/seo-audit/view'
export default function Page(props: any) { setRequestLocale("en"); return (Implementation.default as any)(props) }
