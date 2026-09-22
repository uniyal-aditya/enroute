/* -------------------------------------------------------------------------- */
/* 10. Profile trust summary — real verification states, activity, outcomes   */
/* -------------------------------------------------------------------------- */

test.describe('Profile trust summary', () => {
  test('customer profile shows real verification states, booking activity, report outcomes', async ({ page }) => {
    const cust = await apiAs('CUSTOMER')
    // Derive expectations from the API, not hardcoded seed numbers
    const s = await getJson(cust, '/auth/me/trust-summary')
    expect(s.account_status, 'account status from API').toBe('ACTIVE')

    await loginAs(page, 'CUSTOMER')
    await page.goto('/profile')

    // Identity + honest verification states
    await expect(page.getByText('Verification States')).toBeVisible()
    await expect(page.getByText('Role setup').first()).toBeVisible()
    // The demo customer is a password account, not Google-linked — the page
    // must show the honest "Email + password" state, never a fake claim.
    await expect(page.getByText('Email + password')).toBeVisible()
    await expect(page.getByText(/government or VAHAN verifications/i)).toBeVisible()

    // Activity metrics reflect the API numbers
    const bookingsCard = page.locator('div', { hasText: /^Bookings Placed$/ }).locator('..')
    await expect(bookingsCard.getByText(String(s.bookings_total), { exact: true })).toBeVisible()

    // Reports section mirrors the summary
    if (s.reports_filed_total > 0) {
      await expect(page.getByText('Total Filed').first()).toBeVisible()
      await expect(page.getByText(/Outcome:/).first()).toBeVisible()
    }

    await cust.dispose()
  })

  test('driver profile shows operator review + fleet metrics instead of shipper metrics', async ({ page }) => {
    await loginAs(page, 'DRIVER')
    await page.goto('/profile')

    await expect(page.getByText('Operator review (Enroute operations)')).toBeVisible()
    await expect(page.getByText('Fleet Activity')).toBeVisible()
    await expect(page.getByText('Live on Marketplace')).toBeVisible()
    // Customer-only metrics must not leak into the driver view
    await expect(page.getByText('Bookings Placed')).toHaveCount(0)

    // API agreement on the review state shown
    const drv = await apiAs('DRIVER')
    const s = await getJson(drv, '/auth/me/trust-summary')
    expect(['APPROVED', 'PENDING_REVIEW', 'REJECTED']).toContain(s.driver_review)
    await drv.dispose()
  })

  test('unauthenticated users cannot open the profile page (redirected to auth)', async ({ page }) => {
    await page.goto('/profile')
    await expect(page).toHaveURL(/auth/)
  })
})
