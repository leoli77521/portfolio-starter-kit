import * as Implementation from 'app/ai-models/view'
import {setRequestLocale} from 'next-intl/server'
export { metadata } from 'app/ai-models/view'
export default function Page(props: any) { setRequestLocale("en"); return (Implementation.default as any)(props) }
