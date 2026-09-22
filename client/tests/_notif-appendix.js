/* -------------------------------------------------------------------------- */
/* 9. Report notifications — badge + activity feed on My Bookings             */
/* -------------------------------------------------------------------------- */

test.describe('Report status notifications', () => {
  test('filing a report → operations acts → badge + feed reflect it, mark-read clears', async ({ page }) => {
    const customer = await apiAs('CUSTOMER')
    const admin = await apiAs('ADMIN')

    // 1. Customer files a report through the real API
    const report = await (await customer.post(u('/reports/'), {
      data: {
        category: 'OTHER',
        title: 'Notification flow verification',
        description: 'End-to-end notification test report.',
      },
    })).json()
    expect(report.id, 'report created').toBeTruthy()

    // 2. Operations reviews it, then resolves it — two status changes
    const r1 = await admin.put(u(`/admin/reports/${report.id}`), {
      data: { status: 'UNDER_REVIEW' },
    })
    expect(r1.status(), 'admin review → 200').toBe(200)
    const r2 = await admin.put(u(`/admin/reports/${report.id}`), {
      data: { status: 'RESOLVED', action_taken: 'Verified with the driver', admin_note: 'Resolved in notification test' },
    })
    expect(r2.status(), 'admin resolve → 200').toBe(200)

    // 3. Customer opens My Bookings — unread badge + feed entries present
    await loginAs(page, 'CUSTOMER')
    await page.goto('/bookings')

    const badge = page.getByTestId('notif-badge')
    await expect(badge).toBeVisible()
    await expect(badge).toContainText(/new$/i)

    const feed = page.getByTestId('notif-feed')
    await expect(feed).toBeVisible()
    await expect(feed.getByText('Your report is being reviewed')).toBeVisible()
    await expect(feed.getByText('Your report was resolved')).toBeVisible()
    // Resolved notification carries the action taken verbatim
    await expect(feed.getByText(/Action taken: Verified with the driver/)).toBeVisible()

    // 4. Mark all read → badge disappears, feed rows lose unread styling
    await feed.getByRole('button', { name: 'Mark all read' }).click()
    await expect(badge).toBeHidden()

    // Sanity: the API agrees the queue is drained for this user
    const after = await getJson(customer, '/notifications/mine')
    expect(after.unread_count).toBe(0)

    await customer.dispose()
    await admin.dispose()
  })
})
