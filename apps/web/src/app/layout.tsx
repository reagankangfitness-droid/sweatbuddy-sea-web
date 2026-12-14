import type { Metadata, Viewport } from 'next'
import type { PropsWithChildren } from 'react'
import { Geist, Geist_Mono } from 'next/font/google'
import { Toaster } from 'sonner'
import { MobileBottomNav } from '@/components/directory/MobileBottomNav'
import './globals.css'
import 'maplibre-gl/dist/maplibre-gl.css'

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
  display: 'swap',
  preload: true,
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
  preload: true,
})

const BASE_URL = 'https://www.sweatbuddies.co'
const SITE_TITLE = 'SweatBuddies — One Link for Run Clubs, Pop-Ups & Fitness Crews'
const SITE_DESCRIPTION =
  'Host runs, Pilates pop-ups, and social workouts in 60 seconds — RSVPs, inline waivers, pace groups, payouts & QR door check-in with zero app download.'

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  alternates: {
    canonical: '/',
  },
  title: {
    default: SITE_TITLE,
    template: '%s — SweatBuddies',
  },
  applicationName: 'SweatBuddies',
  description: SITE_DESCRIPTION,
  keywords: [
    'fitness communities',
    'independent run clubs',
    'pickleball social',
    'padel community',
    'social fitness',
    'outdoor pilates',
    'fitness event hosting',
    'SweatBuddies',
  ],
  authors: [{ name: 'SweatBuddies' }],
  creator: 'SweatBuddies',
  icons: {
    icon: [
      { url: '/favicon.svg?v=3', type: 'image/svg+xml' },
      { url: '/icon-192.png?v=3', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/favicon.svg?v=3',
    apple: [{ url: '/apple-touch-icon.png?v=3', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'sweatbuddies',
    statusBarStyle: 'black',
  },
  manifest: '/manifest.json?v=3',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: BASE_URL,
    siteName: 'sweatbuddies',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: '/images/og-image.jpg?v=4',
        width: 1200,
        height: 630,
        alt: 'sweatbuddies — the best connections happen in motion',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/images/og-image.jpg?v=4'],
  },
  robots: {
    index: true,
    follow: true,
  },
}

export const viewport: Viewport = {
  themeColor: '#000000',
  colorScheme: 'light',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
}

export const preferredRegion = 'sin1'

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen bg-white font-sans text-[#0A0A0A] antialiased`}
      >
        {children}
        <MobileBottomNav />
        <Toaster
          position="bottom-center"
          offset={76}
          toastOptions={{
            style: {
              background: '#0A0A0A',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '9999px',
              fontSize: '13px',
              fontWeight: 600,
            },
          }}
        />
      </body>
    </html>
  )
}
