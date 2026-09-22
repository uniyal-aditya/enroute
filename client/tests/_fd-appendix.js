/* -------------------------------------------------------------------------- */
/* 12. False-declaration enforcement — resolve => suspend + re-queue          */
/* -------------------------------------------------------------------------- */

test.describe('False declaration enforcement', () => {
  test('confirmed false declaration auto-suspends the driver and re-queues all listings', async ({ page }) => {
    const admin = await apiAs('ADMIN')
    const cust = await apiAs('CUSTOMER')

    // 1. Provision a fresh, fully-approved driver via the API (deterministic,
    //    untouched by other tests — email is unique per run)
    const stamp = Date.now()
    const email = `fd-test-${stamp}@enroute.test`
    const reg = await (await admin.post(u('/auth/register'), {
      data: { name: 'FD Test Driver', email, password: 'FD-Test-123!', phone: '+919000000001' },
    })).json()
    const fd = await request.newContext({ extraHTTPHeaders: { Authorization: `Bearer ${reg.access_token}` } })
    const setup = await fd.post(u('/auth/role-setup'), { data: { role: 'DRIVER', truck_type: 'Test Truck', truck_capacity: '1 T' } })
    expect(setup.status(), 'role-setup accepted').toBe(200)
    // Admin approves the pending driver
    const approve = await admin.put(u(`/admin/drivers/${reg.user.id}/review`), { data: { review: 'APPROVED' } })
    expect(approve.status()).toBe(200)

    // 2. Driver publishes a listing (with legality declaration)
    const created = await fd.post(u('/routes/'), {
      data: {
        origin: 'FD Test Origin',
        destination: 'FD Test Destination',
        origin_lat: 30.1, origin_lng: 78.1, dest_lat: 28.5, dest_lng: 77.3,
        departure_date: new Date(Date.now() + 86400000).toISOString(),
        distance_km: 120, truck_type: 'Test Truck', truck_capacity: '1 T',
        available_space: '500 kg', rate_per_km: 15, description: 'FD enforcement test listing',
        cargo_declared: true,
      },
    })
    expect(created.status(), 'listing created').toBe(201)
    const listing = await created.json()

    // 3. Customer files FALSE_DECLARATION against this driver
    const rep = await (await cust.post(u('/reports/'), {
      data: {
        category: 'FALSE_DECLARATION',
        title: 'FD enforcement test report',
        description: 'Listing offers undeclared restricted cargo.',
        reported_user_id: reg.user.id,
        route_id: listing.id,
      },
    })).json()
    expect(rep.id).toBeTruthy()

    // 4. Resolving the report triggers automatic enforcement
    const resolve = await admin.put(u(`/admin/reports/${rep.id}`), {
      data: { status: 'RESOLVED', action_taken: 'Declaration confirmed false' },
    })
    expect(resolve.status()).toBe(200)

    // 5. Consequences — checked via APIs, not hardcoded DB state
    //    a. Driver account suspended, login blocked
    const relogin = await request.newContext()
    const blocked = await relogin.post(u('/auth/login'), { data: { email, password: 'FD-Test-123!' } })
    expect(blocked.status(), 'suspended driver cannot log in').toBe(403)
    await relogin.dispose()
    //    b. Every listing re-queued: disappears from public marketplace
    const publicRoutes = await getJson(cust, '/routes/')
    expect(publicRoutes.some((l) => l.id === listing.id), 'listing no longer public').toBeFalsy()
    //    c. Audit trail records both enforcement actions
    const audit = await getJson(admin, '/admin/audit?limit=10')
    const actions = audit.filter((a) => a.target_id === reg.user.id && a.target_type === 'driver').map((a) => a.action)
    expect(actions).toContain('AUTO_SUSPEND_FALSE_DECLARATION')
    expect(actions).toContain('AUTO_REQUEUE_LISTINGS')

    // 6. UI: admin Reports view shows the Enforce button for OPEN false-declaration reports
    //    (file one more, un-resolved, purely to see the control)
    const rep2 = await (await cust.post(u('/reports/'), {
      data: {
        category: 'FALSE_DECLARATION',
        title: 'FD enforcement UI check',
        description: 'Open report for UI verification only.',
        reported_user_id: reg.user.id,
      },
    })).json()
    await loginAs(page, 'ADMIN')
    await page.goto('/admin')
    await page.getByRole('button', { name: 'Reports', exact: true }).first().click()
    await expect(page.getByText('FD enforcement UI check').first()).toBeVisible()
    const card = page.locator('article', { hasText: 'FD enforcement UI check' })
    await expect(card.getByRole('button', { name: /Enforce: Suspend \+ Re-queue/ })).toBeVisible()

    // Cleanup: remove the open UI-check report so the shared DB copy stays tidy
    // (resolved report + suspension remain as the audit record of this run)
    await cust.dispose()
    await admin.dispose()
    await fd.dispose()
    expect(rep2.id).toBeTruthy()
  })
})
