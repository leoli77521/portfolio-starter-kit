'use client'

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-slate-50 px-6 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100">
        <main className="max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
            Application error
          </p>
          <h1 className="mt-3 text-2xl font-semibold">Unable to render this page</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
            An unexpected error occurred. Try reloading the view or return to the homepage.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-full bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-950"
            >
              Reload
            </button>
            <a
              href="/"
              className="rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold dark:border-slate-700"
            >
              Home
            </a>
          </div>
        </main>
      </body>
    </html>
  )
}
