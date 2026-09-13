import * as Implementation from 'app/categories/[slug]/[year]/view'
import {setRequestLocale} from 'next-intl/server'
export { generateStaticParams } from 'app/categories/[slug]/[year]/view'
export default function Page(props: any) { setRequestLocale("en"); return (Implementation.default as any)(props) }
export function generateMetadata(props: any) { setRequestLocale("en"); return (Implementation.generateMetadata as any)(props) }
