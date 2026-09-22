/* -------------------------------------------------------------------------- */
/* 11. Out-of-app confirmations — outbox records on report resolution         */
/* -------------------------------------------------------------------------- */

test.describe('Out-of-app report confirmations', () => {
  test('resolving a report records an honest outbox entry; user sees it, admin audits it', async ({ page }) => {
    const cust = await apiAs('CUSTOMER')
    const admin = await apiAs('ADMIN')

    // File + resolve a report through the real API
    const res = await cust.post(u('/reports/'), {
      data: { category: 'OTHER', title: 'Outbox smoke test report', description: 'temp' },
    })
    expect(res.status()).toBe(201)
    const report = await res.json()
    await admin.put(u(`/admin/reports/${report.id}`), { data: { status: 'RESOLVED', action_taken: 'Verified and closed' } })

    // User outbox: exactly one EMAIL record for this report, honest status
    const mine = await getJson(cust, '/outbound/mine')
    const mineForReport = mine.items.filter((m) => m.related_type === 'REPORT' && m.related_id === report.id)
    expect(mineForReport.length, 'one outbox row for the resolved report').toBe(1)
    expect(mineForReport[0].channel).toBe('EMAIL')
    expect(mineForReport[0].subject).toContain(`#${report.id}`)
    expect(mineForReport[0].body).toContain('Verified and closed')
    expect(['SENT', 'PENDING']).toContain(mineForReport[0].status)
    // If no SMTP is configured the row must say PENDING with an explanatory detail — never fake "sent"
    if (!mine.email_configured) {
      expect(mineForReport[0].status).toBe('PENDING')
      expect(mineForReport[0].provider_detail).toContain('No SMTP provider configured')
    }

    // Admin outbox shows the same record; customers are blocked from it
    const box = await getJson(admin, '/outbound/admin')
    expect(box.items.some((m) => m.related_id === report.id && m.related_type === 'REPORT')).toBeTruthy()
    const forbidden = await cust.get(u('/outbound/admin'))
    expect(forbidden.status()).toBe(403)

    // REOPENED also notifies outside the app
    await admin.put(u(`/admin/reports/${report.id}`), { data: { status: 'REOPENED' } })
    const mine2 = await getJson(cust, '/outbound/mine')
    const reopened = mine2.items.filter((m) => m.related_id === report.id)
    expect(reopened.some((m) => m.subject.includes('reopened')), 'reopen email composed').toBeTruthy()

    // UI: user profile shows the confirmation with honest status
    await loginAs(page, 'CUSTOMER')
    await page.goto('/profile')
    await expect(page.getByText('Confirmations sent outside the app')).toBeVisible()
    await expect(page.getByText(`Enroute — your report #${report.id} was reopened`).first()).toBeVisible()

    // Cleanup: contexts only — like the other report tests, filed reports
    // remain in the shared DB copy (assertions scope by related_id).
    await cust.dispose()
    await admin.dispose()
  })
})
