'use client'

import Link from 'next/link'

export default function PassportError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-6 py-20 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">We couldn’t load your passport</h1>
      <p className="mt-3 text-sm">Your stamps come from your check-ins. Try loading them again.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 min-h-12 rounded-full bg-[#F4EB7A] px-6 font-semibold text-black"
      >
        Try again
      </button>
      <Link href="/me" className="mt-4 block py-3 text-sm underline underline-offset-4">
        My passes
      </Link>
    </main>
  )
}
