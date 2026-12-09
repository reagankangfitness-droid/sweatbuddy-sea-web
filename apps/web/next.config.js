const path = require('path')
const { withSentryConfig } = require('@sentry/nextjs')

const isProduction = process.env.NODE_ENV === 'production'
const scriptSrc = isProduction
  ? "'self' 'unsafe-inline' https:"
  : "'self' 'unsafe-inline' 'unsafe-eval' https:"
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src ${scriptSrc}`,
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  "connect-src 'self' https: wss:",
  "frame-src 'self' https:",
  "worker-src 'self' blob:",
].join('; ')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enable compression
  compress: true,

  // Pin the monorepo root locally; Vercel sets its own project root for file tracing.
  turbopack: {
    root: process.env.VERCEL ? process.cwd() : path.join(__dirname, '../..'),
  },

  // Experimental features for performance
  experimental: {
    // Optimize package imports for smaller bundles
    optimizePackageImports: ['lucide-react', 'framer-motion', 'recharts', 'date-fns'],
  },

  // Optimized image settings
  images: {
    localPatterns: [
      {
        pathname: '/images/**',
      },
      {
        pathname: '/banner/**',
      },
      {
        pathname: '/api/place-photo',
      },
    ],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "utfs.io",
        pathname: "**",
      },
      {
        protocol: "https",
        hostname: "img.clerk.com",
        pathname: "**",
      },
      {
        protocol: "https",
        hostname: "images.clerk.dev",
        pathname: "**",
      },
      {
        protocol: "https",
        hostname: "cdn.evbuc.com",
        pathname: "**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "**",
      },
    ],
    // Modern formats for better compression
    formats: ['image/avif', 'image/webp'],
    // Optimized device sizes
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Cache images for 30 days
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },

  // Transpile packages
  transpilePackages: ['@sweatbuddy/ui', '@sweatbuddy/types'],

  // Remove console logs in production
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },

  // Redirects
  async redirects() {
    return [
      { source: '/explore', destination: '/', permanent: true },
      { source: '/browse', destination: '/', permanent: true },
      { source: '/browse/:path*', destination: '/', permanent: true },
      { source: '/discover', destination: '/', permanent: true },
      { source: '/communities', destination: '/', permanent: true },
      { source: '/community', destination: '/', permanent: true },
      { source: '/singapore', destination: '/', permanent: true },
      { source: '/bangkok', destination: '/', permanent: true },
      { source: '/cities', destination: '/', permanent: true },
      { source: '/cities/:slug', destination: '/', permanent: true },
      { source: '/events', destination: '/', permanent: true },
      { source: '/events/:path*', destination: '/', permanent: true },
      { source: '/this-week', destination: '/', permanent: true },
      { source: '/buddy', destination: '/', permanent: true },
      { source: '/crews', destination: '/', permanent: true },
      { source: '/communities/saved', destination: '/saved', permanent: true },
      { source: '/me', destination: '/saved', permanent: true },
      { source: '/my-bookings', destination: '/saved', permanent: true },
      { source: '/my-sessions', destination: '/saved', permanent: true },
      { source: '/communities/nominate', destination: '/submit', permanent: true },
      { source: '/communities/create', destination: '/submit', permanent: true },
      { source: '/for-organizers', destination: '/submit', permanent: true },
      { source: '/host', destination: '/submit', permanent: true },
      { source: '/host/:path*', destination: '/submit', permanent: true },
      { source: '/organizer/:path*', destination: '/submit', permanent: true },
    ]
  },

  // Security and caching headers
  async headers() {
    return [
      {
        // Security headers for all routes
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self)',
          },
          {
            key: 'Content-Security-Policy',
            value: contentSecurityPolicy,
          },
        ],
      },
      {
        // Cache static assets aggressively (1 year)
        source: '/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        // Cache images (1 day with revalidation)
        source: '/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        // API responses - short cache for dynamic data
        source: '/api/activities',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=60, stale-while-revalidate=300',
          },
        ],
      },
      {
        // Individual activity pages - shorter cache
        source: '/api/activities/:id',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=30, stale-while-revalidate=120',
          },
        ],
      },
      {
        // Events API - short CDN cache, revalidateTag handles real invalidation
        source: '/api/events',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=10, stale-while-revalidate=30',
          },
        ],
      },
      {
        // Event attendees - shorter cache
        source: '/api/events/:eventId/attendees',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=30, stale-while-revalidate=60',
          },
        ],
      },
    ];
  },

}

module.exports = withSentryConfig(nextConfig, {
  silent: true,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
}, {
  widenClientFileUpload: true,
  hideSourceMaps: true,
  disableLogger: true,
})
