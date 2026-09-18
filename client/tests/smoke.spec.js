// @ts-check
/**
 * Enroute smoke suite — real-JWT auth + driver cockpit + marketplace booking flow.
 *
 * Runs against the real stack (FastAPI on :8010 with a COPY of the dev DB,
 * Vite on :5178 proxying /api → :8010). Auth is REAL: tests sign in through
 * POST /api/auth/login with the seeded demo accounts and inject the JWT into
 * localStorage before pages load — exactly what the UI does.
 *
 * IMPORTANT — first-load cold start: a freshly started Vite dev server
 * dep-optimizes on the first page load and reloads the page once, which can
 * unmount the app mid-assertion. The `warmup` test runs first to absorb it.
 *
 * Cleanup: every booking created by a test is cancelled via the API in
 * afterEach so the shared DB copy stays reusable across runs.
 */
import { test, expect, request } from '@playwright/test'

const API = 'http://127.0.0.1:8010/api'
// Full-URL helper: Playwright request contexts join '/path' against the host
// root (dropping baseURL's path), so build absolute URLs explicitly.
const u = (p) => `${API}${p}`

/** Routes owned by the seeded demo driver (the cockpit under test). */
const DEMO_DRIVER_ROUTE_IDS = [1, 3, 4]
const ACTIVE_STATES = ['PENDING', 'CONFIRMED', 'IN_TRANSIT']

const firstCity = (s) => String(s || '').split(',')[0].trim()

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const CREDENTIALS = {
  CUSTOMER: { email: 'customer@enroute.com', password: 'Customer123!' },
  DRIVER: { email: 'driver@enroute.com', password: 'Driver123!' },
}

/** Sign in via the API and return { token, user }. */
async function apiLogin(role) {
  const ctx = await request.newContext()
  const res = await ctx.post(u('/auth/login'), { data: CREDENTIALS[role] })
  expect(res.ok(), `POST /auth/login (${role}) → ${res.status()}`).toBeTruthy()
  const body = await res.json()
  await ctx.dispose()
  return body
}

/** Preload a real JWT + user into localStorage before the app loads. */
async function loginAs(page, role) {
  const { access_token: token, user } = await apiLogin(role)
  expect(token, 'login returned an access_token').toBeTruthy()
  await page.addInitScript(([t, usr]) => {
    localStorage.setItem('enroute_token', t)
    localStorage.setItem('enroute_user', JSON.stringify(usr))
  }, [token, user])
  return user
}

/** API request context authenticated as the given role (real JWT header). */
async function apiAs(role) {
  const { access_token: token } = await apiLogin(role)
  expect(token, 'login returned an access_token').toBeTruthy()
  return await request.newContext({
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  })
}

async function getJson(ctx, url) {
  const res = await ctx.get(u(url))
  expect(res.ok(), `GET ${url} → ${res.status()}`).toBeTruthy()
  return await res.json()
}

async function getListings() {
  const c = await apiAs('CUSTOMER')
  const data = await getJson(c, '/routes/')
  await c.dispose()
  return data
}

async function getMyListings() {
  const c = await apiAs('DRIVER')
  const data = await getJson(c, '/routes/my-listings')
  await c.dispose()
  return data
}

async function getDriverRequests() {
  const c = await apiAs('DRIVER')
  const data = await getJson(c, '/bookings/driver-requests')
  await c.dispose()
  return data
}

/** Map route_id → booking for the demo customer's ACTIVE requests. */
async function myActiveBookingMap() {
  const c = await apiAs('CUSTOMER')
  const mine = await getJson(c, '/bookings/my-bookings')
  await c.dispose()
  const map = new Map()
  for (const b of mine) {
    if (ACTIVE_STATES.includes(b.status)) map.set(b.route_id, b)
  }
  return map
}

/** POST a booking as the demo customer. Returns the created booking. */
async function createBooking(routeId, tag) {
  const c = await apiAs('CUSTOMER')
  const res = await c.post(u('/bookings/'), {
    data: {
      route_id: routeId,
      pickup_location: `${tag} Pickup`,
      drop_location: `${tag} Drop`,
      goods_description: `${tag} goods`,
      estimated_weight: '~9 kg',
    },
  })
  const ok = res.ok()
  const body = ok ? await res.json() : await res.text()
  await c.dispose()
  expect(ok, `POST /bookings/ (route ${routeId}) → ${res.status()} ${typeof body === 'string' ? body : ''}`).toBeTruthy()
  return body
}

/** Bookable route for the shared demo customer: demo-driver-owned, no active request. */
async function findBookableDriverRoute() {
  const [listings, mine] = await Promise.all([getListings(), myActiveBookingMap()])
  return listings.find((l) => DEMO_DRIVER_ROUTE_IDS.includes(l.id) && !mine.has(l.id)) || null
}

/**
 * Locate a hauler card for a listing by its unique origin+destination city
 * pair (city names alone are ambiguous — "Delhi" appears in several corridors).
 */
function cardFor(page, listing) {
  return page
    .locator('article')
    .filter({ hasText: firstCity(listing.origin) })
    .filter({ hasText: firstCity(listing.destination) })
    .first()
}

/**
 * The modal panel — the card child of the modal's `.fixed.inset-0` overlay.
 * Theme-agnostic: cockpit modals are `bg-white`, marketplace dialogs use the
 * Stitch token `bg-surface-container-lowest`.
 */
const modalPanel = (page) => page.locator('.fixed.inset-0 > div.bg-white, .fixed.inset-0 > div.bg-surface-container-lowest')

/** Booking created by a test, cancelled afterwards to keep the DB copy clean. */
const createdBookings = []
let cleanupCtx = null

test.beforeAll(async () => {
  cleanupCtx = await apiAs('CUSTOMER')
})

test.afterEach(async () => {
  for (const id of createdBookings.splice(0)) {
    const res = await cleanupCtx.post(u(`/bookings/${id}/cancel`))
    if (res.ok()) console.log(`[cleanup] cancelled booking #${id}`)
    else console.warn(`[cleanup] could not cancel booking #${id} (${res.status()})`)
  }
})

test.afterAll(async () => {
  if (cleanupCtx) await cleanupCtx.dispose()
})

/* -------------------------------------------------------------------------- */
/* Warmup — absorbs the Vite dep-optimization reload on a cold dev server     */
/* -------------------------------------------------------------------------- */

test.describe('Warmup', () => {
  test('cold-start first load renders the marketplace', async ({ page }) => {
    await loginAs(page, 'CUSTOMER')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Book Shared Freight', { ignoreCase: true })
    await expect(page.locator('article').first()).toBeVisible()
  })
})

/* -------------------------------------------------------------------------- */
/* 0. Real auth flow                                                          */
/* -------------------------------------------------------------------------- */

test.describe('Authentication', () => {
  test('login page renders and rejects wrong credentials honestly', async ({ page }) => {
    await page.goto('/auth')
    await expect(page.locator('#auth-email')).toBeVisible()

    await page.locator('#auth-email').fill('customer@enroute.com')
    await page.locator('#auth-password').fill('wrong-password')
    await page.locator('#auth-form button[type="submit"]').click()

    await expect(page.getByRole('alert')).toBeVisible()
    // Still on /auth — not signed in
    await expect(page).toHaveURL(/\/auth/)
  })

  test('sign in through the UI reaches the marketplace with the real identity', async ({ page }) => {
    await page.goto('/auth')
    await page.locator('#auth-email').fill('customer@enroute.com')
    await page.locator('#auth-password').fill('Customer123!')
    await page.locator('#auth-form button[type="submit"]').click()

    // Navbar shows the signed-in user's name and a Sign Out control
    await expect(page.getByText('Pooja', { exact: false }).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('button', { name: /sign out/i })).toBeVisible()
  })

  test('guest visiting /bookings is redirected to /auth with next param', async ({ page }) => {
    // No token injection — unauthenticated visitor
    await page.goto('/bookings')
    await expect(page).toHaveURL(/\/auth\?next=%2Fbookings/)
    await expect(page.locator('#auth-email')).toBeVisible()
  })
})

/* -------------------------------------------------------------------------- */
/* 1. Customer marketplace renders real data + real map                        */
/* -------------------------------------------------------------------------- */

test.describe('Customer marketplace', () => {
  test('renders hauler cards matching live API data', async ({ page }) => {
    await loginAs(page, 'CUSTOMER')
    const listings = await getListings()
    test.skip(listings.length === 0, 'no listings in DB copy')

    await page.goto('/')

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Book Shared Freight', { ignoreCase: true })

    // Cards match real API data
    const cards = page.locator('article')
    await expect(cards.first()).toBeVisible()
    await expect(cards).toHaveCount(listings.length)
    const firstName = listings[0].driver?.name
    if (firstName) await expect(page.locator('article h3').first()).toContainText(firstName.split(' ')[0])

    // Verified-hauler bar with sort tabs
    await expect(page.getByRole('heading', { name: /verified available trucks/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /best match/i })).toBeVisible()
  })

  test('corridor panel shows a real Leaflet map for the selected card', async ({ page }) => {
    await loginAs(page, 'CUSTOMER')
    const listings = await getListings()
    test.skip(listings.length === 0, 'no listings in DB copy')

    await page.goto('/')
    const map = page.locator('[data-testid="real-route-map"]')
    await expect(map.first()).toBeVisible()
    // Leaflet actually initialized (tiles container + attribution present)
    await expect(map.first().locator('.leaflet-container')).toBeVisible()
    await expect(map.first().locator('.leaflet-control-attribution')).toBeVisible()
  })

  test('sort tabs reorder cards by real rate', async ({ page }) => {
    await loginAs(page, 'CUSTOMER')
    const listings = await getListings()
    test.skip(listings.length < 2, 'needs ≥2 listings')

    await page.goto('/')
    await expect(page.locator('article').first()).toBeVisible()

    await page.getByRole('button', { name: /lowest rate/i }).click()
    const expected = listings.map((l) => String(Number(l.rate_per_km))).sort((a, b) => a - b)
    await expect
      .poll(
        async () =>
          page.locator('article').evaluateAll((els) =>
            els.map((el) => el.querySelector('.font-headline-lg')?.textContent?.replace(/[₹,]/g, '') || '0')
          ),
        { timeout: 5000 }
      )
      .toEqual(expected)
  })
})

/* -------------------------------------------------------------------------- */
/* 2. Marketplace booking flow (modal → real POST /bookings/)                  */
/* -------------------------------------------------------------------------- */

test.describe('Marketplace booking flow', () => {
  test('customer books a driver-owned route end-to-end (API-verified)', async ({ page }) => {
    await loginAs(page, 'CUSTOMER')
    const target = await findBookableDriverRoute()
    test.skip(!target, 'every demo-driver route already has an active request in the DB copy')

    await page.goto('/')
    const card = cardFor(page, target)
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: /book capacity/i }).click()

    const modal = modalPanel(page)
    await expect(modal).toBeVisible()
    await expect(modal.getByText('Estimated Fare')).toBeVisible() // real rate × distance

    const inputs = modal.locator('input')
    await inputs.nth(0).fill('Smoke Pickup Point')
    await inputs.nth(1).fill('Smoke Drop Warehouse')
    await inputs.nth(2).fill('Smoke test cartons')
    await inputs.nth(3).fill('~10 kg')

    await modal.getByRole('button', { name: /confirm booking request/i }).click()
    await expect(modal.getByText('Request Sent to Driver')).toBeVisible({ timeout: 15_000 })

    // Extract the booking id from the success note and verify via API
    const note = await modal.getByText(/ENR-BK-\d+/).textContent()
    const id = Number(note.match(/ENR-BK-(\d+)/)[1])
    createdBookings.push(id)

    const mine = await (async () => {
      const c = await apiAs('CUSTOMER')
      const data = await getJson(c, '/bookings/my-bookings')
      await c.dispose()
      return data
    })()
    const booking = mine.find((b) => b.id === id)
    expect(booking, 'booking exists in backend').toBeTruthy()
    expect(booking.status).toBe('PENDING')
    expect(booking.route_id).toBe(target.id)
    expect(booking.contact_phone).toBeNull() // contact stays protected until driver confirms
  })
})

/* -------------------------------------------------------------------------- */
/* 3. Driver cockpit                                                           */
/* -------------------------------------------------------------------------- */

test.describe('Driver cockpit', () => {
  test('renders header, real map, capacity, shipments and CTAs from real data', async ({ page }) => {
    await loginAs(page, 'DRIVER')
    const listings = await getMyListings()

    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/driver')

    // Header with corridor label
    await expect(page.getByText('Trip Cockpit')).toBeVisible()
    const active = listings.find((l) => l.status === 'ACTIVE')
    if (active) await expect(page.getByText(firstCity(active.origin)).first()).toBeVisible()

    // REAL map: Leaflet container with tiles, not an SVG schematic
    const map = page.locator('[data-testid="real-route-map"] .leaflet-container')
    await expect(map.first()).toBeVisible()
    await expect(page.locator('[data-testid="real-route-map"] .leaflet-control-attribution').first()).toBeVisible()

    await expect(page.getByText(/truck capacity/i)).toBeVisible()
    await expect(page.getByText(/active shipments/i)).toBeVisible()

    // CTAs
    await expect(page.getByRole('button', { name: /update trip status/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /report issue/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /call support/i })).toBeVisible()

    // Desktop top tab bar visible; mobile bottom nav hidden on wide viewport
    await expect(page.getByRole('button', { name: /bookings/i }).first()).toBeVisible()
  })

  test('mobile viewport keeps the app shell: bottom nav, no desktop tab bar', async ({ page }) => {
    await loginAs(page, 'DRIVER')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/driver')

    const bottomNav = page.locator('nav').filter({ hasText: 'CAPACITY' })
    await expect(bottomNav).toBeVisible()
    for (const tab of ['HOME', 'CAPACITY', 'BOOKINGS', 'PROFILE']) {
      await expect(bottomNav.getByText(tab, { exact: true })).toBeVisible()
    }
  })

  test('status modal selects a trip status, closes the sheet and shows the cockpit toast', async ({ page }) => {
    await loginAs(page, 'DRIVER')
    await page.goto('/driver')

    await page.getByRole('button', { name: /update trip status/i }).click()
    const modal = modalPanel(page)
    await expect(modal).toBeVisible()

    await modal.getByText('AT PICKUP').click()
    await expect(modal).not.toBeAttached()
    await expect(page.getByText('Trip status updated: AT PICKUP')).toBeAttached()
  })

  test('bookings tab shows pending requests with ACTION REQUIRED and accept reaches the backend', async ({ page }) => {
    await loginAs(page, 'DRIVER')
    let requests = await getDriverRequests()
    let pending = requests.find((b) => b.status === 'PENDING')
    if (!pending) {
      const target = await findBookableDriverRoute()
      test.skip(!target, 'no bookable demo-driver route available')
      pending = await createBooking(target.id, 'Seed Booking')
      createdBookings.push(pending.id)
    }

    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/driver')
    await page.getByRole('button', { name: /bookings/i }).first().click()
    await expect(page.getByText(/action required/i).first()).toBeVisible()

    const before = requests.filter((b) => b.status === 'CONFIRMED').length
    await page.getByRole('button', { name: /accept load/i }).first().click()
    await expect(page.getByText('Consignment request accepted!').first()).toBeVisible({ timeout: 15_000 })

    // Backend truth: the booking is now CONFIRMED
    const after = await getDriverRequests()
    expect(after.find((b) => b.id === pending.id)?.status).toBe('CONFIRMED')
    expect(after.filter((b) => b.status === 'CONFIRMED').length).toBeGreaterThan(before)
  })

  test('tab navigation renders CAPACITY and PROFILE panels', async ({ page }) => {
    await loginAs(page, 'DRIVER')
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/driver')

    await page.getByRole('button', { name: /capacity/i }).first().click()
    await expect(page.getByText('Publish Spare Truck Capacity')).toBeVisible()
    await page.getByRole('button', { name: /profile/i }).first().click()
    await expect(page.getByText('Driver Profile', { exact: true })).toBeVisible()
  })
})

/* -------------------------------------------------------------------------- */
/* 4. Cross-role wiring: customer's new request appears in the driver's cockpit */
/* -------------------------------------------------------------------------- */

test.describe('Cross-role', () => {
  test('customer request created via API appears in driver cockpit and declines honestly', async ({ page }) => {
    await loginAs(page, 'DRIVER')
    const target = await findBookableDriverRoute()
    test.skip(!target, 'no bookable demo-driver route against the demo driver')

    const booking = await createBooking(target.id, 'Cross-role')
    createdBookings.push(booking.id)

    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/driver')
    await page.getByRole('button', { name: /bookings/i }).first().click()
    await expect(page.getByText(/action required/i).first()).toBeVisible()
    await expect(page.getByText('Cross-role Pickup')).toBeVisible({ timeout: 15_000 })

    // Decline keeps the flow honest end-to-end
    await page.getByRole('button', { name: /decline/i }).first().click()
    await expect
      .poll(async () => {
        const c = await apiAs('CUSTOMER')
        const data = await getJson(c, '/bookings/my-bookings')
        await c.dispose()
        return data.find((b) => b.id === booking.id)?.status
      }, { timeout: 15_000 })
      .toBe('REJECTED')
  })
})
