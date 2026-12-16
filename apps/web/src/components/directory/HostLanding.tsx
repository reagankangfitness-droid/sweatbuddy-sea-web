import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { HOST_SESSION_TEMPLATES } from '@/lib/host-session-templates'
import { SampleSession } from './SampleSession'

export function HostLanding() {
  return (
    <div className="bg-[#FAF9F5] text-[#0A0A0A]">
      <section
        aria-labelledby="hosting-title"
        className="relative isolate overflow-hidden bg-[#090A08] text-white"
      >
        <div className="absolute inset-y-0 right-0 -z-20 w-full sm:w-[72%]">
          <Image
            src="/images/hero/run-club.jpg"
            alt=""
            fill
            preload
            sizes="(min-width: 640px) 72vw, 100vw"
            className="object-cover object-[50%_30%] sm:object-[50%_28%]"
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#0009,rgba(0,0,0,.08)_25%,#0008_48%,#000d_86%,#060704f5)] sm:bg-[linear-gradient(90deg,#090a08_28%,rgba(9,10,8,.82)_40%,transparent_77%),linear-gradient(180deg,rgba(0,0,0,.62),transparent_33%)]"
        />
        <div className="mx-auto flex min-h-[clamp(410px,96vw,478px)] max-w-[1440px] flex-col px-[5%] pt-[env(safe-area-inset-top)] sm:min-h-[clamp(364px,45vw,504px)] sm:px-[min(4.4vw,64px)]">
          <header className="flex min-h-16 items-center justify-between gap-2 sm:min-h-[clamp(64px,7.5vw,82px)]">
            <Link
              href="/"
              aria-label="SweatBuddies home"
              className="inline-flex min-h-11 items-center text-[clamp(19px,5.65vw,22px)] font-semibold leading-none tracking-[-0.06em] sm:text-[clamp(22px,3vw,32px)]"
            >
              sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
            </Link>
            <nav
              aria-label="Primary navigation"
              className="flex items-center gap-[clamp(10px,3vw,35px)] whitespace-nowrap text-[clamp(13px,1.45vw,15px)] font-medium tracking-[-0.014em]"
            >
              <Link
                href="/map"
                className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
              >
                <span className="sm:hidden">Explore</span>
                <span className="hidden sm:inline">Find a session</span>
              </Link>
              <Link
                href="/host?next=/host"
                className="inline-flex min-h-11 items-center rounded-full border border-white/60 bg-black/30 px-3 backdrop-blur-md transition-colors hover:bg-black/60 sm:px-[18px]"
              >
                My sessions
              </Link>
            </nav>
          </header>
          <div className="mt-auto pb-[26px] pt-[120px] sm:my-auto sm:pb-[min(5vw,48px)] sm:pt-[min(3vw,32px)]">
            <h1
              id="hosting-title"
              className="text-[clamp(40px,12.4vw,65px)] font-semibold leading-[0.98] tracking-[-0.061em] sm:text-[clamp(51px,7.5vw,88px)]"
            >
              Host your next
              <br />
              <span className="font-normal italic text-[#F4EB7A]">workout.</span>
            </h1>
            <p className="mt-[13px] max-w-[365px] text-pretty text-[15px] leading-[1.38] tracking-[-0.014em] text-[#F4F3F0] sm:mt-[clamp(14px,2vw,22px)] sm:max-w-[clamp(325px,45vw,480px)] sm:text-[clamp(15px,1.8vw,20px)]">
              Share one link for sign-ups, waivers and payments. Check guests in with a QR code.
            </p>
            <div className="mt-[18px] flex flex-wrap items-center gap-y-2 gap-x-[clamp(12px,4vw,20px)] sm:mt-[clamp(20px,2.8vw,28px)] sm:gap-x-[clamp(18px,2.6vw,32px)]">
              <Link
                href="/host/new"
                className="inline-flex min-h-[clamp(46px,5.4vw,56px)] items-center gap-2 rounded-full bg-[#F4EB7A] px-[18px] text-[clamp(14px,1.6vw,17px)] font-semibold tracking-[-0.02em] text-[#0A0A0A] transition-colors hover:bg-[#FFF68F] max-[370px]:px-3 max-[370px]:text-[13px] sm:gap-3 sm:px-[clamp(20px,2.4vw,30px)]"
              >
                Create a session <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
              </Link>
              <SampleSession />
            </div>
          </div>
        </div>
      </section>
      <section
        aria-labelledby="templates-title"
        className="mx-auto max-w-[1440px] px-[5%] pb-5 pt-6 sm:px-[min(4.4vw,64px)] sm:pb-[min(3.8vw,55px)] sm:pt-[clamp(28px,3.1vw,45px)]"
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 sm:mb-[clamp(15px,2vw,25px)]">
          <h2
            id="templates-title"
            className="text-[clamp(25px,3.3vw,42px)] font-semibold leading-[1.13] tracking-[-0.053em]"
          >
            Start with a template
          </h2>
          <p className="hidden text-[clamp(13px,1.4vw,15px)] text-[#585953] sm:block">
            Change the time, price or group size
          </p>
        </div>
        <ul className="divide-y divide-black/10 sm:grid sm:grid-cols-5 sm:gap-[min(1.55vw,22px)] sm:divide-y-0">
          {HOST_SESSION_TEMPLATES.map((template) => (
            <li key={template.id}>
              <Link
                href={'/host/new?vibe=' + template.id}
                className="group grid grid-cols-[68px_1fr_auto] items-center gap-3.5 rounded-sm py-[11px] outline-offset-4 sm:grid-cols-[1fr_auto] sm:items-start sm:gap-x-0.5 sm:gap-y-3 sm:py-0"
              >
                <span className="relative aspect-[1.16] overflow-hidden rounded-[11px] bg-black/5 sm:col-span-full sm:aspect-[1.05] sm:rounded-[13px] md:aspect-[1.3] xl:aspect-[1.55]">
                  <Image
                    src={template.image}
                    alt=""
                    fill
                    sizes="(min-width: 1440px) 246px, (min-width: 640px) 17vw, 68px"
                    className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105"
                  />
                </span>
                <span>
                  <span className="block text-[17px] font-semibold leading-tight tracking-[-0.036em] sm:text-[clamp(14px,1.75vw,21px)]">
                    {template.label}
                  </span>
                  <span className="mt-1 block text-[13px] leading-snug tracking-[-0.01em] text-[#585953] sm:text-[clamp(12px,1.4vw,15px)]">
                    {template.durationLabel} · {template.capacity} spots
                  </span>
                </span>
                <ArrowUpRight
                  aria-hidden
                  className="h-[19px] w-[19px] sm:mt-0.5 sm:hidden md:block md:h-[clamp(14px,1.65vw,19px)] md:w-[clamp(14px,1.65vw,19px)]"
                />
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-black/15 pt-4 sm:mt-8 sm:pt-6">
          <p className="text-[17px] font-semibold tracking-[-0.035em] sm:text-[22px]">
            Already run a club?
          </p>
          <Link
            href="/host/setup"
            className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold underline-offset-4 hover:underline sm:text-[16px]"
          >
            Set up your club <ArrowRight className="size-[17px]" aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  )
}
