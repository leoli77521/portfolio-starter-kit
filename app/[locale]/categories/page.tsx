import * as Implementation from '../../categories/view'
import {setRequestLocale} from 'next-intl/server'
export default function Page(props: any) { setRequestLocale(props.params.locale); return (Implementation.default as any)(props) }
export function generateMetadata(props: any) { setRequestLocale(props.params.locale); return (Implementation.generateMetadata as any)(props) }
