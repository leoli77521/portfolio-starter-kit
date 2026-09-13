import * as Implementation from 'app/categories/view'
import {setRequestLocale} from 'next-intl/server'
export default function Page(props: any) { setRequestLocale("en"); return (Implementation.default as any)(props) }
export function generateMetadata(props: any) { setRequestLocale("en"); return (Implementation.generateMetadata as any)(props) }
