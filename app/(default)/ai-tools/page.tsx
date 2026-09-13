import * as Implementation from 'app/ai-tools/view'
import {setRequestLocale} from 'next-intl/server'
export { metadata } from 'app/ai-tools/view'
export default function Page(props: any) { setRequestLocale("en"); return (Implementation.default as any)(props) }
