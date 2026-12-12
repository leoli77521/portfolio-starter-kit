'use client'

import Link from 'next/link'

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <section className="mx-auto max-w-3xl py-16">
      <div className="surface-panel px-6 py-10 text-center md:px-10">
        <p className="section-kicker">Unexpected error</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 theme-dark:text-white md:text-4xl">
          Something went wrong while loading this page
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-slate-600 theme-dark:text-slate-300">
          Please try again or return to the homepage to keep browsing the archive.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center rounded-full bg-slate-950 px-6 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 theme-dark:bg-slate-100 theme-dark:text-slate-950"
          >
            Try again
          </button>
          <Link href="/" className="utility-button px-6 py-3 text-sm font-semibold">
            Back to Home
          </Link>
        </div>
      </div>
    </section>
  )
}
