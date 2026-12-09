'use client'

import Link from 'next/link'

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center text-[#0A0A0A]">
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#737373]">
        Error
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-sm text-[#525252]">
        We couldn&apos;t load this page right now. Try refreshing or return to the Singapore
        directory.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full bg-[#0A0A0A] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-full border border-black/15 px-5 py-2.5 text-sm font-semibold text-[#0A0A0A]"
        >
          Directory
        </Link>
      </div>
    </div>
  )
}
