import type { Metadata } from 'next'
import { PassHeader } from '@/components/account/PassHeader'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import { IrlPassport } from '@/components/passport/IrlPassport'
import { passportPath } from '@/components/passport/passport-format'
import { getCurrentHost } from '@/lib/host-auth'
import { getIrlPassport } from '@/lib/irl-passport'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'IRL Passport',
  description: 'Your private record of sessions attended and hosted.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

type Query = { view?: string; month?: string; stamp?: string; error?: string }

export default async function PassportPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [account, query] = await Promise.all([getCurrentHost(), searchParams])
  const role = query.view === 'hosted' ? 'hosted' : 'attended'
  const month =
    typeof query.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month)
      ? query.month
      : undefined
  const stamp =
    typeof query.stamp === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(query.stamp)
      ? query.stamp
      : undefined
  const next = passportPath(role, month, stamp)
  if (!account) {
    return (
      <div className="min-h-dvh bg-[#FAF9F6] text-[#10110F]">
        <PassHeader />
        <main className="mx-auto max-w-[450px] px-5 py-12 sm:py-20">
          <h1 className="text-[36px] font-semibold tracking-[-.055em]">IRL Passport</h1>
          <p className="mt-2 text-[15px] text-[#54554F]">
            Sign in with the email you used to book or host sessions to see your private stamps and
            time together.
          </p>
          <HostLoginForm next={next} variant="passes" expiredError={query.error === 'expired'} />
        </main>
      </div>
    )
  }

  // Filters only choose among this account's records. Never use URL input to look up a stamp.
  const data = await getIrlPassport({ id: account.id, email: account.email })
  return (
    <div className="min-h-dvh bg-[#FAF9F6] text-[#10110F]">
      <IrlPassport
        key={next}
        account={{ name: account.name, clubName: account.clubName, email: account.email }}
        data={data}
        initialRole={role}
        initialMonth={month}
        initialStamp={stamp}
      />
    </div>
  )
}
