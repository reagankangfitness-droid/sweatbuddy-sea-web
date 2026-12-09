import Link from 'next/link'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#737373]">
          404
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#0A0A0A]">
          Page not found
        </h1>
        <p className="mt-3 text-sm text-[#525252]">
          That community or page may have moved. Browse all verified Singapore fitness communities
          in the directory.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center rounded-full bg-[#0A0A0A] px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-85"
        >
          Back to directory
        </Link>
      </main>
      <SiteFooter />
    </div>
  )
}
