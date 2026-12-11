import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="border-t border-[#0A0A0A]/10 bg-[#FAF9F6]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-10 text-sm text-[#524E47] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-semibold tracking-tight text-[#0A0A0A]">sweatbuddies</p>
          <p className="mt-1 text-xs text-[#78736A]">
            Independent Singapore fitness communities &amp; live outdoor sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#524E47]">
          <Link href="/" className="transition-colors hover:text-[#0A0A0A]">
            Live Map
          </Link>
          <Link href="/this-week" className="transition-colors hover:text-[#0A0A0A]">
            This week
          </Link>
          <Link href="/saved" className="transition-colors hover:text-[#0A0A0A]">
            Saved clubs
          </Link>
          <Link href="/me" className="transition-colors hover:text-[#0A0A0A]">
            My Passes
          </Link>
          <Link href="/host/new" className="transition-colors hover:text-[#0A0A0A]">
            Host a session
          </Link>
          <Link href="/admin" className="text-[#78736A] transition-colors hover:text-[#0A0A0A]">
            Admin
          </Link>
        </div>
      </div>
    </footer>
  )
}
