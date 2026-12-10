import type { Metadata, Viewport } from 'next'
import type { PropsWithChildren } from 'react'
import { Geist, Geist_Mono } from 'next/font/google'
import { Toaster } from 'sonner'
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
const SITE_TITLE = 'SweatBuddies — Independent & Outdoor Fitness Communities in Singapore'
const SITE_DESCRIPTION =
  'A curated directory of independent and outdoor Singapore fitness communities: run clubs, racquet sports, social fitness collectives, and outdoor mat Pilates.'

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: SITE_TITLE,
    template: '%s — SweatBuddies',
  },
  description: SITE_DESCRIPTION,
  keywords: [
    'Singapore fitness communities',
    'Singapore run clubs',
    'Singapore pickleball community',
    'Singapore padel social',
    'Singapore social fitness',
    'Singapore outdoor pilates',
    'independent fitness Singapore',
    'SweatBuddies',
  ],
  authors: [{ name: 'SweatBuddies' }],
  creator: 'SweatBuddies',
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.svg',
    apple: '/apple-touch-icon.png',
  },
  manifest: '/manifest.json',
  openGraph: {
    type: 'website',
    locale: 'en_SG',
    url: BASE_URL,
    siteName: 'SweatBuddies',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: '/images/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'SweatBuddies Singapore Fitness Community Directory',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/images/og-image.jpg'],
  },
  robots: {
    index: true,
    follow: true,
  },
}

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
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
        <Toaster
          position="bottom-center"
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
