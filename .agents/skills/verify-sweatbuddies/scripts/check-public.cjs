/* Run from the SweatBuddies repository root with its existing web app dependencies. */
const assert = require('node:assert/strict')
const { createRequire } = require('node:module')
const path = require('node:path')
const fs = require('node:fs')
const crypto = require('node:crypto')
const { chromium } = createRequire(path.resolve('apps/web/package.json'))('playwright')

async function main() {
  const arg = process.argv[2]
  const live = 'https://www.sweatbuddies.co'
  if (arg !== '--live' && !/^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/.test(arg || '')) {
    throw Error('Supply --live or a local origin such as http://127.0.0.1:3000')
  }
  const origin = arg === '--live' ? live : new URL(arg).origin
  const artifacts = process.argv[3]
    ? path.join(process.argv[3], 'public-' + crypto.randomUUID())
    : null
  if (artifacts) fs.mkdirSync(artifacts, { recursive: true })
  const browser = await chromium.launch({
    executablePath: process.env.SB_CHROMIUM_PATH || undefined,
  })
  let passed = 0,
    failed = 0
  async function check(label, fn) {
    try {
      await fn()
      passed++
      console.log('PASS', label)
    } catch (err) {
      failed++
      console.error('FAIL', label, err.message.split('\n')[0].slice(0, 150))
    }
  }
  try {
    for (const [route, expected] of [
      ['/api/health', 200],
      ['/api/admin/curation', 401],
    ]) {
      await check(route, async () => {
        const res = await fetch(origin + route, {
          redirect: 'error',
          signal: AbortSignal.timeout(20000),
        })
        assert.equal(res.status, expected, 'Unexpected status ' + res.status)
        const body = await res.json()
        if (expected === 401) {
          const policy = res.headers.get('cache-control') || ''
          assert(
            policy.includes('private') && policy.includes('no-store'),
            'Missing private cache policy',
          )
          assert(
            Object.keys(body).length === 1 && typeof body.error === 'string',
            'Unexpected admin response',
          )
        } else assert(body.status === 'ok', 'Service health check failed')
      })
    }
    const journeys = [
      ['home', '/', /Host your next|Create a session/i],
      ['schedule', '/this-week', /^This week$/i],
      ['host', '/host/new', /Create a session/i],
      ['attendee-passport', '/me/passport', /Booking email/i],
      ['host-passport', '/me/passport?view=hosted', /Organiser email/i],
      ['admin', '/admin', /Admin password/i],
    ]
    for (const width of [390, 1366]) {
      for (const [name, route, marker] of journeys) {
        await check(name + ' ' + width, async () => {
          const mobile = width < 600
          const page = await browser.newPage({
            viewport: { width, height: mobile ? 844 : 900 },
            timezoneId: 'Asia/Singapore',
            isMobile: mobile,
            hasTouch: mobile,
            serviceWorkers: 'block',
          })
          page.setDefaultTimeout(15000)
          const errors = []
          page.on('pageerror', (err) => errors.push(err.name))
          await page.route('**/*', (r) => {
            const req = r.request()
            const url = new URL(req.url())
            const allowed =
              ['GET', 'HEAD'].includes(req.method()) &&
              url.origin === origin &&
              !url.pathname.startsWith('/api/cron/')
            return allowed ? r.continue() : r.abort()
          })
          try {
            const res = await page.goto(origin + route, {
              waitUntil: 'domcontentloaded',
              timeout: 35000,
            })
            assert(res && res.ok(), 'Page failed to load')
            if (name === 'admin') {
              await page.waitForURL(origin + '/admin/login')
              await page.locator('input[type=password]').waitFor()
              await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
            }
            const landmark =
              name === 'schedule'
                ? page.getByRole('heading', { name: marker, level: 1 })
                : page.getByText(marker).filter({ visible: true }).first()
            await landmark.waitFor({ state: 'visible' })
            const copy = await page.locator('body').innerText()
            assert(!/Application error|Internal Server Error/i.test(copy), 'Error page')
            if (name.endsWith('passport')) {
              await page.locator('input[type=email]').waitFor()
              assert(
                /Send sign-in link/i.test(copy) && !/Host stamps|My stamps/i.test(copy),
                'Check passport privacy',
              )
              assert(
                (res.headers()['cache-control'] || '').includes('no-store'),
                'Check passport caching',
              )
            }
            await page.evaluate(() => document.fonts.ready)
            assert(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
              'Page overflows horizontally',
            )
            assert(!errors.length, 'Page error ' + errors[0])
            if (artifacts)
              await page.screenshot({ path: path.join(artifacts, name + '-' + width + '.png') })
          } finally {
            await page.close()
          }
        })
      }
    }
  } finally {
    await browser.close()
  }
  console.log(passed + ' passed, ' + failed + ' failed. Signed-out journeys only.')
  if (artifacts) console.log('Screenshots', artifacts)
  if (failed) process.exitCode = 1
}
main().catch((err) => {
  console.error(err.message.slice(0, 430))
  process.exitCode = 1
})
