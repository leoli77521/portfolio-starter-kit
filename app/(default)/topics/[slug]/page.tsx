import * as Implementation from 'app/topics/[slug]/view'
import {setRequestLocale} from 'next-intl/server'
export { generateStaticParams } from 'app/topics/[slug]/view'
export default function Page(props: any) { setRequestLocale("en"); return (Implementation.default as any)(props) }
export function generateMetadata(props: any) { setRequestLocale("en"); return (Implementation.generateMetadata as any)(props) }
