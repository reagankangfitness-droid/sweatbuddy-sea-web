import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="border-t border-black/10 bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-10 text-sm text-[#525252] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-semibold tracking-tight text-[#0A0A0A]">sweatbuddies</p>
          <p className="mt-1 text-xs text-[#737373]">
            Independent Singapore fitness community directory. Official join links verified manually.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#525252]">
          <Link href="/" className="transition-colors hover:text-[#0A0A0A]">
            Directory
          </Link>
          <Link href="/saved" className="transition-colors hover:text-[#0A0A0A]">
            Saved clubs
          </Link>
          <Link href="/host" className="transition-colors hover:text-[#0A0A0A]">
            Host a session
          </Link>
          <Link href="/submit" className="transition-colors hover:text-[#0A0A0A]">
            Suggest or update a listing
          </Link>
          <Link href="/admin" className="text-[#737373] transition-colors hover:text-[#0A0A0A]">
            Admin
          </Link>
        </div>
      </div>
    </footer>
  )
}
