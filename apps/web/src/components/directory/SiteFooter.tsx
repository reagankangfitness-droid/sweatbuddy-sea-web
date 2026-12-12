import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#000000] text-[#FAFAFA]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 pb-24 pt-12 text-sm sm:flex-row sm:items-end sm:justify-between sm:px-6 md:pb-12 lg:px-8">
        <div>
          <p className="text-xl font-semibold tracking-[-0.04em] text-[#F4EB7A]">
            sweatbuddies<sup className="ml-0.5 text-[10px] font-medium text-[#F4EB7A]/80">TM</sup>
          </p>
          <p className="mt-1.5 text-xs text-[#FAF9F5]/65">
            Independent fitness communities &amp; live outdoor sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#FAF9F5]/75">
          <Link href="/" className="transition-colors hover:text-[#F4EB7A]">
            Live Map
          </Link>
          <Link href="/this-week" className="transition-colors hover:text-[#F4EB7A]">
            This week
          </Link>
          <Link href="/saved" className="transition-colors hover:text-[#F4EB7A]">
            Saved clubs
          </Link>
          <Link href="/me" className="transition-colors hover:text-[#F4EB7A]">
            My Passes
          </Link>
          <Link href="/host/new" className="transition-colors hover:text-[#F4EB7A]">
            Host a session
          </Link>
          <Link href="/admin" className="text-[#FAF9F5]/45 transition-colors hover:text-[#F4EB7A]">
            Admin
          </Link>
        </div>
      </div>
    </footer>
  )
}
