import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="border-t-2 border-[#0A0A0A] bg-[#0A0A0A] text-[#F6F5F0]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-4 py-10 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] bg-[#CCFF00] font-mono text-[10px] font-bold text-[#0A0A0A]">
              SB
            </span>
            <p className="font-mono text-sm font-bold uppercase tracking-wider text-white">
              SWEATBUDDIES // SG
            </p>
          </div>
          <p className="mt-2 font-mono text-[11px] text-[#A3A3A3]">
            Independent Singapore fitness index &amp; standalone host RSVP utility. Verified manually.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 font-mono text-xs font-bold uppercase tracking-wider text-[#D4D4D4]">
          <Link href="/" className="transition-colors hover:text-[#CCFF00]">
            [Directory]
          </Link>
          <Link href="/this-week" className="transition-colors hover:text-[#CCFF00]">
            [This week]
          </Link>
          <Link href="/saved" className="transition-colors hover:text-[#CCFF00]">
            [Saved]
          </Link>
          <Link href="/host" className="text-[#CCFF00] transition-opacity hover:opacity-80">
            [+ Host a session]
          </Link>
          <Link href="/admin" className="text-[#737373] transition-colors hover:text-white">
            [Admin]
          </Link>
        </div>
      </div>
    </footer>
  )
}
