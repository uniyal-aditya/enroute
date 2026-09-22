import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api, { getApiError } from '../api/client'
import { useAuth } from '../context/AuthContext.jsx'

/**
 * Admin / Operations panel — information-dense desktop surface for
 * platform trust & safety. Same brand + typography as the user app,
 * structured for operational clarity (not flash).
 *
 * All data is live from the backend; every mutation is audit-logged
 * server-side. No fabricated metrics, no fake verification claims.
 */

const NAV = [
  { id: 'overview', label: 'Overview', icon: 'space_dashboard' },
  { id: 'users', label: 'Users', icon: 'group' },
  { id: 'drivers', label: 'Drivers', icon: 'local_shipping' },
  { id: 'listings', label: 'Listings', icon: 'alt_route' },
  { id: 'bookings', label: 'Bookings', icon: 'receipt_long' },
  { id: 'reports', label: 'Reports', icon: 'flag' },
  { id: 'outbox', label: 'Outbox', icon: 'outgoing_mail' },
  { id: 'audit', label: 'Audit Log', icon: 'history' },
]

const STATUS_BADGE = {
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  PENDING: 'bg-amber-100 text-amber-900 border-amber-300',
  SUSPENDED: 'bg-red-100 text-red-800 border-red-300',
  DISABLED: 'bg-slate-200 text-slate-700 border-slate-300',
}

const REVIEW_BADGE = {
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  PENDING_REVIEW: 'bg-amber-100 text-amber-900 border-amber-300',
  REJECTED: 'bg-red-100 text-red-800 border-red-300',
}

const REPORT_BADGE = {
  OPEN: 'bg-amber-100 text-amber-900 border-amber-300',
  UNDER_REVIEW: 'bg-blue-100 text-blue-800 border-blue-300',
  RESOLVED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  REOPENED: 'bg-red-100 text-red-800 border-red-300',
}

const BOOKING_BADGE = {
  PENDING: 'bg-amber-100 text-amber-900 border-amber-300',
  CONFIRMED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  IN_TRANSIT: 'bg-blue-100 text-blue-800 border-blue-300',
  COMPLETED: 'bg-slate-200 text-slate-700 border-slate-300',
  REJECTED: 'bg-red-100 text-red-800 border-red-300',
  CANCELLED: 'bg-slate-200 text-slate-700 border-slate-300',
}

function Badge({ kind, value }) {
  const map = { status: STATUS_BADGE, review: REVIEW_BADGE, report: REPORT_BADGE, booking: BOOKING_BADGE }[kind]
  const cls = map?.[value] || 'bg-slate-100 text-slate-600 border-slate-200'
  return (
    <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border ${cls}`}>
      {String(value).replace(/_/g, ' ')}
    </span>

  )
}

function MetricCard({ icon, label, value, tone = 'text-on-surface' }) {
  return (
    <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 p-4 flex items-center gap-3.5">
      <div className={`w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center shrink-0 ${tone}`}>
        <span className="material-symbols-outlined text-[22px]">{icon}</span>
      </div>
      <div className="min-w-0">
        <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant truncate">{label}</p>
        <p className="font-headline-lg text-[26px] font-bold leading-tight">{value ?? '—'}</p>
      </div>
    </div>
  )
}

function Th({ children }) {
  return (
    <th className="text-left font-label-md text-[11px] uppercase font-bold text-on-surface-variant px-3 py-2 border-b-2 border-outline-variant/60">
      {children}
    </th>
  )
}

function Td({ children, className = '' }) {
  return <td className={`px-3 py-2 border-b border-outline-variant/30 text-[12.5px] ${className}`}>{children}</td>
}

function DetailDrawer({ open, title, onClose, children }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end" onClick={onClose}>
      <aside
        className="w-full max-w-md h-full bg-surface-container-lowest border-l border-outline-variant/40 p-5 overflow-y-auto flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3">
          <h3 className="font-headline-md text-[18px] uppercase font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-surface-container flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        {children}
      </aside>
    </div>
  )
}

function NoteBox({ label, onSubmit, busy, placeholder, actionLabel }) {
  const [value, setValue] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(value)
        setValue('')
      }}
      className="flex flex-col gap-2"
    >
      <label className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">{label}</label>
      <textarea
        rows={2}
        maxLength={400}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="w-full p-2.5 rounded-lg border border-outline-variant/40 bg-surface-container-low text-[12.5px] focus:border-primary focus:outline-none"
      />
      <button
        type="submit"
        disabled={busy}
        className="h-9 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-label-md text-[11.5px] uppercase font-bold cursor-pointer disabled:opacity-60"
      >
        {busy ? 'Working…' : actionLabel}
      </button>
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

function OverviewView({ metrics, onGo }) {
  if (!metrics) {
    return <p className="font-body-sm text-[12px] text-on-surface-variant">Loading metrics…</p>
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard icon="group" label="Total Users" value={metrics.total_users} />
        <MetricCard icon="local_shipping" label="Active Drivers" value={metrics.active_drivers} tone="text-secondary" />
        <MetricCard icon="inventory_2" label="Active Customers" value={metrics.active_customers} tone="text-tertiary" />
        <MetricCard icon="alt_route" label="Active Listings" value={metrics.active_listings} tone="text-secondary" />
        <MetricCard icon="pending_actions" label="Pending Driver Reviews" value={metrics.pending_driver_reviews} tone="text-primary" />
        <MetricCard icon="receipt_long" label="Active Bookings" value={metrics.active_bookings} tone="text-secondary" />
        <MetricCard icon="flag" label="Reported Issues" value={metrics.reported_issues} tone="text-primary" />
        <MetricCard icon="gpp_bad" label="Suspended / Flagged" value={metrics.suspended_accounts} tone="text-error" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button onClick={() => onGo('drivers')} className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-left cursor-pointer transition-colors">
          <p className="font-headline-sm text-[15px] uppercase font-bold text-amber-900 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px]">pending_actions</span>
            {metrics.pending_driver_reviews} driver reviews waiting
          </p>
          <p className="font-body-sm text-[11.5px] text-amber-900/80 mt-1">Review vehicle details and approve or reject.</p>
        </button>
        <button onClick={() => onGo('reports')} className="p-3.5 rounded-xl border border-red-300 bg-red-50 hover:bg-red-100 text-left cursor-pointer transition-colors">
          <p className="font-headline-sm text-[15px] uppercase font-bold text-red-900 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px]">flag</span>
            {metrics.reported_issues} open reports
          </p>
          <p className="font-body-sm text-[11.5px] text-red-900/80 mt-1">Moderate user and booking issues.</p>
        </button>
        <button onClick={() => onGo('users')} className="p-3.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest hover:bg-surface-container-low text-left cursor-pointer transition-colors">
          <p className="font-headline-sm text-[15px] uppercase font-bold flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-secondary">gpp_bad</span>
            {metrics.suspended_accounts} suspended / flagged
          </p>
          <p className="font-body-sm text-[11.5px] text-on-surface-variant mt-1">Inspect and reactivate accounts where appropriate.</p>
        </button>
      </div>
    </div>
  )
}

function UsersView() {
  const [users, setUsers] = useState(null)
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [detail, setDetail] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    const params = {}
    if (search.trim()) params.search = search.trim()
    if (role) params.role = role
    if (status) params.status = status
    api.get('/admin/users', { params })
      .then((res) => setUsers(Array.isArray(res.data) ? res.data : []))
      .catch((err) => toast.error(getApiError(err, 'Could not load users')))
  }, [search, role, status])

  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
  }, [load])

  const openDetail = async (u) => {
    setDetail({ user: u, loading: true })
    try {
      const res = await api.get(`/admin/users/${u.id}`)
      setDetail({ user: res.data, loading: false })
    } catch (err) {
      setDetail({ user: u, loading: false })
      toast.error(getApiError(err, 'Could not load activity'))
    }
  }

  const setStatusFor = async (u, newStatus, note = '') => {
    setBusy(true)
    try {
      await api.put(`/admin/users/${u.id}/status`, { status: newStatus, note: note || undefined })
      toast.success(`${u.name} is now ${newStatus.toLowerCase()}`)
      setDetail((d) => (d ? { ...d, user: { ...d.user, account_status: newStatus } } : d))
      load()
    } catch (err) {
      toast.error(getApiError(err, 'Could not update status'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">search</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone…"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] focus:border-primary focus:outline-none"
          />
        </div>
        <select value={role} onChange={(e) => setRole(e.target.value)} className="h-10 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[12.5px] focus:outline-none cursor-pointer">
          <option value="">All roles</option>
          <option value="CUSTOMER">Customers</option>
          <option value="DRIVER">Drivers</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[12.5px] focus:outline-none cursor-pointer">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING">Pending</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="DISABLED">Disabled</option>
        </select>
      </div>

      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead className="bg-surface-container-low">
            <tr>
              <Th>User</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th>Driver Review</Th>
              <Th>Joined</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {(users || []).map((u) => (
              <tr key={u.id} className="hover:bg-surface-container-low/60">
                <Td>
                  <div className="flex flex-col">
                    <span className="font-semibold text-on-surface">{u.name}</span>
                    <span className="font-code-telemetry text-[11px] text-on-surface-variant">{u.email}</span>
                  </div>
                </Td>
                <Td><span className="font-label-md text-[11px] uppercase font-bold">{u.role}</span></Td>
                <Td><Badge kind="status" value={u.account_status} /></Td>
                <Td>{u.driver_review ? <Badge kind="review" value={u.driver_review} /> : <span className="text-on-surface-variant text-[11px]">—</span>}</Td>
                <Td className="font-code-telemetry text-[11px] text-on-surface-variant">
                  {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                </Td>
                <Td>
                  <button type="button" onClick={() => openDetail(u)} className="h-8 px-2.5 rounded-lg border border-outline-variant/40 bg-surface-container-low font-label-md text-[11px] uppercase font-bold hover:border-primary hover:text-primary cursor-pointer">
                    Inspect
                  </button>
                </Td>
              </tr>
            ))}
            {users && users.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-10 text-center font-body-sm text-[12px] text-on-surface-variant">No users match these filters.</td></tr>
            )}
          </tbody>
        </table>
        {!users && <p className="px-3 py-6 font-body-sm text-[12px] text-on-surface-variant">Loading users…</p>}
      </div>

      <DetailDrawer open={!!detail} title={detail?.user?.name || 'User'} onClose={() => setDetail(null)}>
        {detail && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-[18px]">
                {detail.user.name?.[0]?.toUpperCase() || '?'}
              </div>
              <div className="min-w-0">
                <p className="font-headline-sm text-[16px] uppercase font-bold truncate">{detail.user.name}</p>
                <p className="font-code-telemetry text-[11.5px] text-on-surface-variant truncate">{detail.user.email} · {detail.user.phone}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge kind="status" value={detail.user.account_status} />
              <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-surface-container border-outline-variant/40">{detail.user.role}</span>
              {detail.user.driver_review && <Badge kind="review" value={detail.user.driver_review} />}
            </div>
            {detail.user.review_note && (
              <p className="font-body-sm text-[12px] text-on-surface-variant bg-surface-container-low rounded-lg p-2.5 border border-outline-variant/30">
                <strong className="uppercase text-[10px] block mb-0.5">Operations note</strong>
                {detail.user.review_note}
              </p>
            )}

            {detail.loading || !detail.user.activity ? (
              <p className="font-body-sm text-[12px] text-on-surface-variant">Loading activity…</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/30">
                  <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">Bookings</p>
                  <p className="font-headline-md text-[20px] font-bold">{detail.user.activity.bookings_count}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/30">
                  <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">Listings</p>
                  <p className="font-headline-md text-[20px] font-bold">{detail.user.activity.listings_count}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/30">
                  <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">Reports filed</p>
                  <p className="font-headline-md text-[20px] font-bold">{detail.user.activity.reports_filed}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/30">
                  <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">Reports against</p>
                  <p className="font-headline-md text-[20px] font-bold">{detail.user.activity.reports_against}</p>
                </div>
              </div>
            )}

            {detail.user.role !== 'ADMIN' && (
              <div className="border-t border-outline-variant/30 pt-3 flex flex-col gap-2">
                <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">Account actions</p>
                {detail.user.account_status === 'ACTIVE' ? (
                  <NoteBox
                    label="Suspend with note (audit-logged)"
                    actionLabel="Suspend Account"
                    busy={busy}
                    placeholder="Reason for suspension…"
                    onSubmit={(note) => setStatusFor(detail.user, 'SUSPENDED', note)}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setStatusFor(detail.user, 'ACTIVE')}
                    className="h-9 rounded-lg bg-tertiary hover:bg-tertiary-container text-on-tertiary font-label-md text-[11.5px] uppercase font-bold cursor-pointer disabled:opacity-60"
                  >
                    Reactivate Account
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  )
}

function DriversView() {
  const [drivers, setDrivers] = useState(null)
  const [review, setReview] = useState('PENDING_REVIEW')
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState(null)
  const [busy, setBusy] = useState(false)
  // Inline trust context for the drawer: open reports + listings per driver
  const [detailReports, setDetailReports] = useState(null)
  const [detailListings, setDetailListings] = useState(null)
  const [rowBusy, setRowBusy] = useState(false)
  // Per-listing proof-review confirmation inside the drawer (required to approve)
  const [drawerProofChecked, setDrawerProofChecked] = useState({})

  const load = useCallback(() => {
    const params = {}
    if (review) params.review = review
    if (search.trim()) params.search = search.trim()
    api.get('/admin/drivers', { params })
      .then((res) => setDrivers(Array.isArray(res.data) ? res.data : []))
      .catch((err) => toast.error(getApiError(err, 'Could not load drivers')))
  }, [review, search])

  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
  }, [load])

  const loadDetail = useCallback((driverId) => {
    if (!driverId) {
      setDetailReports(null)
      setDetailListings(null)
      return
    }
    api.get('/admin/reports', { params: { status: 'OPEN', reported_user_id: driverId } })
      .then((res) => setDetailReports(Array.isArray(res.data) ? res.data : []))
      .catch(() => setDetailReports([]))
    api.get('/admin/listings', { params: { driver_id: driverId } })
      .then((res) => setDetailListings(Array.isArray(res.data) ? res.data : []))
      .catch(() => setDetailListings([]))
  }, [])

  useEffect(() => {
    loadDetail(detail?.id)
  }, [detail?.id, loadDetail])

  const reviewDriver = async (d, newReview, note = '') => {
    setBusy(true)
    try {
      await api.put(`/admin/drivers/${d.id}/review`, { review: newReview, note: note || undefined })
      toast.success(`${d.name}: ${newReview.replace('_', ' ').toLowerCase()}`)
      setDetail(null)
      load()
    } catch (err) {
      toast.error(getApiError(err, 'Could not update review'))
    } finally {
      setBusy(false)
    }
  }

  const resolveReport = async (r) => {
    setRowBusy(true)
    try {
      await api.put(`/admin/reports/${r.id}`, {
        status: 'RESOLVED',
        admin_note: 'Resolved during driver review',
        action_taken: 'Reviewed in Drivers view',
      })
      toast.success(`Report #${r.id} resolved`)
      loadDetail(detail?.id)
      load()
    } catch (err) {
      toast.error(getApiError(err, 'Could not resolve the report'))
    } finally {
      setRowBusy(false)
    }
  }

  const setListingApproval = async (l, approval, note = '') => {
    setRowBusy(true)
    try {
      await api.put(`/admin/listings/${l.id}/approval`, {
        approval,
        note: note || undefined,
        proof_reviewed: approval === 'APPROVED' ? !!drawerProofChecked[l.id] : undefined,
      })
      toast.success(`Listing #${l.id}: ${approval.replace('_', ' ').toLowerCase()}`)
      loadDetail(detail?.id)
      load()
    } catch (err) {
      toast.error(getApiError(err, 'Could not update the listing'))
    } finally {
      setRowBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">search</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search drivers…"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] focus:border-primary focus:outline-none"
          />
        </div>
        <select value={review} onChange={(e) => setReview(e.target.value)} className="h-10 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[12.5px] focus:outline-none cursor-pointer">
          <option value="">All review states</option>
          <option value="PENDING_REVIEW">Pending Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead className="bg-surface-container-low">
            <tr>
              <Th>Driver</Th>
              <Th>Vehicle</Th>
              <Th>Status</Th>
              <Th>Review</Th>
              <Th>Reports</Th>
              <Th>Listings</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {(drivers || []).map((d) => (
              <tr key={d.id} className="hover:bg-surface-container-low/60">
                <Td>
                  <div className="flex flex-col">
                    <span className="font-semibold text-on-surface">{d.name}</span>
                    <span className="font-code-telemetry text-[11px] text-on-surface-variant">{d.email}</span>
                  </div>
                </Td>
                <Td>
                  <div className="flex flex-col">
                    <span className="text-on-surface">{d.truck_type || '—'}</span>
                    <span className="font-code-telemetry text-[11px] text-on-surface-variant">{d.vehicle_number || 'no vehicle on file'}</span>
                  </div>
                </Td>
                <Td><Badge kind="status" value={d.account_status} /></Td>
                <Td>{d.driver_review ? <Badge kind="review" value={d.driver_review} /> : '—'}</Td>
                <Td>
                  {d.open_reports > 0 ? (
                    <div className="flex flex-col gap-0.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-red-50 text-red-700 border-red-200 w-fit">
                        <span className="material-symbols-outlined text-[13px]">flag</span>
                        {d.open_reports} open
                      </span>
                      {d.latest_report && (
                        <span
                          className="font-code-telemetry text-[10.5px] text-on-surface-variant truncate max-w-[170px]"
                          title={d.latest_report.title}
                        >
                          {String(d.latest_report.category).replace(/_/g, ' ').toLowerCase()}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="font-label-sm text-[10px] text-on-surface-variant">none</span>
                  )}
                </Td>
                <Td>
                  {d.listings?.total > 0 ? (
                    <div className="flex items-center gap-1 flex-wrap">
                      {d.listings.pending > 0 && (
                        <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-amber-50 text-amber-800 border-amber-200">
                          {d.listings.pending} pending
                        </span>
                      )}
                      {d.listings.approved > 0 && (
                        <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
                          {d.listings.approved} live
                        </span>
                      )}
                      {d.listings.rejected > 0 && (
                        <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-slate-100 text-slate-600 border-slate-200">
                          {d.listings.rejected} rejected
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="font-label-sm text-[10px] text-on-surface-variant">no listings</span>
                  )}
                </Td>
                <Td>
                  <button type="button" onClick={() => setDetail(d)} className="h-8 px-2.5 rounded-lg border border-outline-variant/40 bg-surface-container-low font-label-md text-[11px] uppercase font-bold hover:border-primary hover:text-primary cursor-pointer">
                    Review
                  </button>
                </Td>
              </tr>
            ))}
            {drivers && drivers.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-10 text-center font-body-sm text-[12px] text-on-surface-variant">No drivers in this view.</td></tr>
            )}
          </tbody>
        </table>
        {!drivers && <p className="px-3 py-6 font-body-sm text-[12px] text-on-surface-variant">Loading drivers…</p>}
      </div>

      <DetailDrawer open={!!detail} title={detail?.name || 'Driver Review'} onClose={() => setDetail(null)}>
        {detail && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-secondary text-on-secondary flex items-center justify-center font-bold text-[18px]">
                {detail.name?.[0]?.toUpperCase() || '?'}
              </div>
              <div className="min-w-0">
                <p className="font-headline-sm text-[16px] uppercase font-bold truncate">{detail.name}</p>
                <p className="font-code-telemetry text-[11.5px] text-on-surface-variant truncate">{detail.email} · {detail.phone}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge kind="status" value={detail.account_status} />
              {detail.driver_review && <Badge kind="review" value={detail.driver_review} />}
            </div>

            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/30 flex flex-col gap-1.5 text-[12.5px]">
              <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">Submitted vehicle information</p>
              <div className="flex justify-between gap-2"><span className="text-on-surface-variant">Truck type</span><strong className="truncate">{detail.truck_type || '—'}</strong></div>
              <div className="flex justify-between gap-2"><span className="text-on-surface-variant">Capacity</span><strong>{detail.truck_capacity || '—'}</strong></div>
              <div className="flex justify-between gap-2"><span className="text-on-surface-variant">Vehicle number</span><strong className="font-code-telemetry">{detail.vehicle_number || '—'}</strong></div>
            </div>

            {detail.review_note && (
              <p className="font-body-sm text-[12px] text-on-surface-variant bg-surface-container-low rounded-lg p-2.5 border border-outline-variant/30">
                <strong className="uppercase text-[10px] block mb-0.5">Previous note</strong>
                {detail.review_note}
              </p>
            )}

            {/* Inline trust context — open reports against this driver */}
            <div className="border-t border-outline-variant/30 pt-3 flex flex-col gap-2">
              <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">
                Open reports ({detailReports ? detailReports.length : '…'})
              </p>
              {detailReports && detailReports.length === 0 && (
                <p className="font-body-sm text-[11.5px] text-on-surface-variant">No open reports against this driver.</p>
              )}
              {(detailReports || []).map((r) => (
                <div key={r.id} className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/30 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge kind="report" value={r.category} />
                    <span className="font-code-telemetry text-[10.5px] text-on-surface-variant">
                      {new Date(r.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="font-body-sm text-[12px] font-medium text-on-surface truncate" title={r.title}>{r.title}</p>
                  {r.description && (
                    <p className="font-body-sm text-[11px] text-on-surface-variant">{r.description}</p>
                  )}
                  <button
                    type="button"
                    disabled={rowBusy}
                    onClick={() => resolveReport(r)}
                    className="h-7 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-label-md text-[10.5px] uppercase font-bold hover:bg-emerald-100 cursor-pointer disabled:opacity-60 w-fit"
                  >
                    Resolve
                  </button>
                </div>
              ))}
            </div>

            {/* Inline trust context — this driver's listings with approval actions */}
            <div className="border-t border-outline-variant/30 pt-3 flex flex-col gap-2">
              <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">
                Listings ({detailListings ? detailListings.length : '…'})
              </p>
              {detailListings && detailListings.length === 0 && (
                <p className="font-body-sm text-[11.5px] text-on-surface-variant">No route listings yet.</p>
              )}
              {(detailListings || []).map((l) => (
                <div key={l.id} className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/30 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge kind="review" value={l.approval} />
                      <span className="font-code-telemetry text-[10.5px] text-on-surface-variant">#{l.id}</span>
                    </div>
                    <span className="font-code-telemetry text-[10.5px] text-on-surface-variant shrink-0">
                      {l.departure_date ? new Date(l.departure_date).toLocaleDateString() : ''}
                    </span>
                  </div>
                  <p className="font-body-sm text-[12px] font-medium text-on-surface truncate">
                    {l.origin} ➔ {l.destination}
                  </p>
                  <p className="font-code-telemetry text-[10.5px] text-on-surface-variant">
                    {l.truck_type} · {Number(l.distance_km).toLocaleString('en-IN')} km · ₹{l.rate_per_km}/km · {l.status}
                  </p>
                  <p className="font-body-sm text-[10.5px] text-on-surface-variant">
                    Declaration: {l.cargo_declared_at ? `filed ${new Date(l.cargo_declared_at).toLocaleDateString()}` : 'not filed'} · Doc ref: {l.proof_ref || 'none'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {l.approval !== 'APPROVED' && (
                      <label className="flex items-center gap-1 font-body-sm text-[10.5px] text-on-surface-variant cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={!!drawerProofChecked[l.id]}
                          onChange={(e) => setDrawerProofChecked((s) => ({ ...s, [l.id]: e.target.checked }))}
                          className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
                        />
                        Proof reviewed
                      </label>
                    )}
                    {l.approval !== 'APPROVED' && (
                      <button type="button" disabled={rowBusy || !drawerProofChecked[l.id]} onClick={() => setListingApproval(l, 'APPROVED')} className="h-7 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-label-md text-[10.5px] uppercase font-bold hover:bg-emerald-100 cursor-pointer disabled:opacity-50">
                        Approve
                      </button>
                    )}
                    {l.approval !== 'PENDING_REVIEW' && (
                      <button type="button" disabled={rowBusy} onClick={() => setListingApproval(l, 'PENDING_REVIEW', 'Re-queued during driver review')} className="h-7 px-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-label-md text-[10.5px] uppercase font-bold hover:bg-amber-100 cursor-pointer disabled:opacity-60">
                        Re-queue
                      </button>
                    )}
                    {l.approval !== 'REJECTED' && (
                      <button type="button" disabled={rowBusy} onClick={() => setListingApproval(l, 'REJECTED', 'Rejected during driver review')} className="h-7 px-2.5 rounded-lg border border-red-300 bg-red-50 text-red-800 font-label-md text-[10.5px] uppercase font-bold hover:bg-red-100 cursor-pointer disabled:opacity-60">
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-outline-variant/30 pt-3 flex flex-col gap-2">
              <p className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">Review decision</p>
              {detail.driver_review !== 'APPROVED' && (
                <NoteBox
                  label="Approve driver (activates account)"
                  actionLabel="Approve Driver"
                  busy={busy}
                  placeholder="Optional note…"
                  onSubmit={(note) => reviewDriver(detail, 'APPROVED', note)}
                />
              )}
              {detail.driver_review !== 'REJECTED' && (
                <NoteBox
                  label="Reject driver (stays pending)"
                  actionLabel="Reject Driver"
                  busy={busy}
                  placeholder="Reason for rejection…"
                  onSubmit={(note) => reviewDriver(detail, 'REJECTED', note)}
                />
              )}
              {detail.driver_review === 'APPROVED' && (
                <NoteBox
                  label="Suspend driver"
                  actionLabel="Suspend Driver"
                  busy={busy}
                  placeholder="Reason for suspension…"
                  onSubmit={(note) => reviewDriver(detail, 'REJECTED', note)}
                />
              )}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  )
}

function ListingsView() {
  const [listings, setListings] = useState(null)
  const [approval, setApproval] = useState('PENDING_REVIEW')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  // Per-listing proof-review confirmation — required before an Approve is sent
  const [proofChecked, setProofChecked] = useState({})

  const load = useCallback(() => {
    const params = {}
    if (approval) params.approval = approval
    if (search.trim()) params.search = search.trim()
    api.get('/admin/listings', { params })
      .then((res) => setListings(Array.isArray(res.data) ? res.data : []))
      .catch((err) => toast.error(getApiError(err, 'Could not load listings')))
  }, [approval, search])

  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
  }, [load])

  const review = async (l, newApproval, note = '') => {
    setBusy(true)
    try {
      await api.put(`/admin/listings/${l.id}/approval`, {
        approval: newApproval,
        note: note || undefined,
        proof_reviewed: newApproval === 'APPROVED' ? !!proofChecked[l.id] : undefined,
      })
      toast.success(`Listing #${l.id}: ${newApproval.replace('_', ' ').toLowerCase()}`)
      load()
    } catch (err) {
      toast.error(getApiError(err, 'Could not update the listing'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">search</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search origin, destination…"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] focus:border-primary focus:outline-none"
          />
        </div>
        <select value={approval} onChange={(e) => setApproval(e.target.value)} className="h-10 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[12.5px] focus:outline-none cursor-pointer">
          <option value="">All listings</option>
          <option value="PENDING_REVIEW">Pending Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <div className="flex flex-col gap-3">
        {(listings || []).map((l) => (
          <article key={l.id} className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 p-4 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-code-telemetry text-[11px] text-on-surface-variant">#{l.id}</span>
                  <Badge kind="review" value={l.approval} />
                  <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-surface-container border-outline-variant/40">{l.status}</span>
                </div>
                <h3 className="font-headline-sm text-[15px] font-bold mt-1 truncate">
                  {l.origin} ➔ {l.destination}
                </h3>
                <p className="font-body-sm text-[11.5px] text-on-surface-variant">
                  {l.driver_name || `Driver #${l.driver_id}`} · {l.truck_type} · {Number(l.distance_km).toLocaleString('en-IN')} km · ₹{l.rate_per_km}/km
                </p>
              </div>
              <span className="font-code-telemetry text-[11px] text-on-surface-variant shrink-0">
                {l.departure_date ? new Date(l.departure_date).toLocaleDateString() : ''}
              </span>
            </div>

            {l.approval_note && (
              <p className="font-body-sm text-[12px] bg-surface-container-low border border-outline-variant/30 rounded-lg px-2.5 py-1.5">
                <strong className="uppercase text-[10px] block">Operations note</strong>{l.approval_note}
              </p>
            )}

            {/* Legality declaration + proof trail (honest recorded actions) */}
            <div className={`p-2.5 rounded-lg border font-body-sm text-[11.5px] flex flex-col gap-0.5 ${l.declaration_expired ? 'bg-amber-50 border-amber-300' : 'bg-surface-container-low border-outline-variant/30'}`}>
              <span className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">Legality &amp; proof</span>
              <span className="text-on-surface">
                Declaration: {l.cargo_declared_at ? `filed ${new Date(l.cargo_declared_at).toLocaleDateString()}` : 'not filed by driver'}
                {l.declaration_expired && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 font-label-sm text-[9.5px] uppercase font-bold">Expired — re-attestation required</span>}
                {' · '}Proof review: {l.proof_verified_at ? `done ${new Date(l.proof_verified_at).toLocaleDateString()}` : 'pending'}
              </span>
              <span className="text-on-surface-variant font-code-telemetry text-[10.5px]">
                Document ref: {l.proof_ref || 'none submitted'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-outline-variant/30">
              {l.approval !== 'APPROVED' && (
                <label className="flex items-center gap-1.5 font-body-sm text-[11px] text-on-surface-variant cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!!proofChecked[l.id]}
                    onChange={(e) => setProofChecked((s) => ({ ...s, [l.id]: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  I reviewed the declaration &amp; proof
                </label>
              )}
              {l.approval !== 'APPROVED' && (
                <button type="button" disabled={busy || !proofChecked[l.id]} onClick={() => review(l, 'APPROVED')} title={proofChecked[l.id] ? '' : 'Tick the proof-review confirmation first'} className="h-8 px-3 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-label-md text-[11px] uppercase font-bold hover:bg-emerald-100 cursor-pointer disabled:opacity-50">
                  Approve
                </button>
              )}
              {l.approval !== 'REJECTED' && (
                <button type="button" disabled={busy} onClick={() => review(l, 'REJECTED', 'Rejected by operations')} className="h-8 px-3 rounded-lg border border-red-300 bg-red-50 text-red-800 font-label-md text-[11px] uppercase font-bold hover:bg-red-100 cursor-pointer disabled:opacity-60">
                  Reject
                </button>
              )}
              {l.approval === 'APPROVED' && (
                <button type="button" disabled={busy} onClick={() => review(l, 'PENDING_REVIEW', 'Re-queued for review')} className="h-8 px-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-label-md text-[11px] uppercase font-bold hover:bg-amber-100 cursor-pointer disabled:opacity-60">
                  Re-queue
                </button>
              )}
            </div>
          </article>
        ))}
        {listings && listings.length === 0 && (
          <div className="bg-surface-container-lowest rounded-xl py-12 text-center border border-outline-variant/40">
            <span className="material-symbols-outlined text-[36px] text-on-surface-variant/40">alt_route</span>
            <p className="font-headline-sm text-[15px] font-bold uppercase mt-2">No listings here</p>
            <p className="font-body-sm text-[12px] text-on-surface-variant">Nothing awaiting review in this view.</p>
          </div>
        )}
        {!listings && <p className="font-body-sm text-[12px] text-on-surface-variant">Loading listings…</p>}
      </div>
    </div>
  )
}

function BookingsView() {
  const [bookings, setBookings] = useState(null)
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')

  const load = useCallback(() => {
    const params = {}
    if (status) params.status = status
    if (search.trim()) params.search = search.trim()
    api.get('/admin/bookings', { params })
      .then((res) => setBookings(Array.isArray(res.data) ? res.data : []))
      .catch((err) => toast.error(getApiError(err, 'Could not load bookings')))
  }, [status, search])

  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
  }, [load])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">search</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cargo, pickup, drop…"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] focus:border-primary focus:outline-none"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[12.5px] focus:outline-none cursor-pointer">
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="IN_TRANSIT">In Transit</option>
          <option value="COMPLETED">Completed</option>
          <option value="REJECTED">Rejected</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 overflow-x-auto">
        <table className="w-full min-w-[860px]">
          <thead className="bg-surface-container-low">
            <tr>
              <Th>Booking</Th>
              <Th>Customer</Th>
              <Th>Driver / Route</Th>
              <Th>Status</Th>
              <Th>Date</Th>
              <Th>Report</Th>
            </tr>
          </thead>
          <tbody>
            {(bookings || []).map((b) => (
              <tr key={b.id} className="hover:bg-surface-container-low/60">
                <Td>
                  <div className="flex flex-col">
                    <span className="font-code-telemetry text-[11px] text-on-surface-variant">#{b.id}</span>
                    <span className="font-semibold text-on-surface max-w-[220px] truncate">{b.goods_description}</span>
                  </div>
                </Td>
                <Td>{b.customer?.name || '—'}</Td>
                <Td>
                  <div className="flex flex-col max-w-[240px]">
                    <span className="truncate">{b.route ? `${b.route.origin.split(',')[0]} ➔ ${b.route.destination.split(',')[0]}` : '—'}</span>
                    <span className="font-code-telemetry text-[11px] text-on-surface-variant">driver #{b.route?.driver_id ?? '—'}</span>
                  </div>
                </Td>
                <Td><Badge kind="booking" value={b.status} /></Td>
                <Td className="font-code-telemetry text-[11px] text-on-surface-variant">
                  {b.created_at ? new Date(b.created_at).toLocaleDateString() : '—'}
                </Td>
                <Td>
                  {b.has_open_report ? (
                    <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-red-100 text-red-800 border-red-300">Open</span>
                  ) : (
                    <span className="text-on-surface-variant text-[11px]">None</span>
                  )}
                </Td>
              </tr>
            ))}
            {bookings && bookings.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-10 text-center font-body-sm text-[12px] text-on-surface-variant">No bookings match these filters.</td></tr>
            )}
          </tbody>
        </table>
        {!bookings && <p className="px-3 py-6 font-body-sm text-[12px] text-on-surface-variant">Loading bookings…</p>}
      </div>
    </div>
  )
}

function ReportsView() {
  const [reports, setReports] = useState(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    const params = status ? { status } : {}
    api.get('/admin/reports', { params })
      .then((res) => setReports(Array.isArray(res.data) ? res.data : []))
      .catch((err) => toast.error(getApiError(err, 'Could not load reports')))
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  const reviewReport = async (r, newStatus, extra = {}) => {
    setBusy(true)
    try {
      await api.put(`/admin/reports/${r.id}`, { status: newStatus, ...extra })
      toast.success(`Report #${r.id}: ${newStatus.replace('_', ' ').toLowerCase()}`)
      load()
    } catch (err) {
      toast.error(getApiError(err, 'Could not update report'))
    } finally {
      setBusy(false)
    }
  }

  const enforceFalseDeclaration = async (r) => {
    if (!r.reported_user_id) return
    if (!window.confirm(
      `Resolve report #${r.id} as a CONFIRMED false declaration?\n\n` +
      `This will automatically:\n` +
      `• Suspend driver #${r.reported_user_id}\n` +
      `• Re-queue ALL their listings for re-review\n` +
      `• Clear recorded proof reviews\n\n` +
      `This cannot be undone from this screen.`
    )) return
    setBusy(true)
    try {
      await api.put(`/admin/reports/${r.id}`, {
        status: 'RESOLVED',
        action_taken: 'False cargo declaration confirmed — account auto-suspended, listings re-queued for review',
      })
      toast.success('Enforced: driver suspended, listings re-queued')
      load()
    } catch (err) {
      toast.error(getApiError(err, 'Could not enforce'))
    } finally {
      setBusy(false)
    }
  }

  const suspendFromReport = async (r) => {
    if (!r.reported_user_id) return
    setBusy(true)
    try {
      await api.put(`/admin/users/${r.reported_user_id}/status`, {
        status: 'SUSPENDED',
        note: `Suspended via report #${r.id}`,
      })
      toast.success('Reported user suspended')
      load()
    } catch (err) {
      toast.error(getApiError(err, 'Could not suspend user'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[12.5px] focus:outline-none cursor-pointer">
          <option value="">All reports</option>
          <option value="OPEN">Open</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="RESOLVED">Resolved</option>
          <option value="REOPENED">Reopened</option>
        </select>
      </div>

      {(reports || []).length === 0 && !reports && (
        <p className="font-body-sm text-[12px] text-on-surface-variant">Loading reports…</p>
      )}

      <div className="flex flex-col gap-3">
        {(reports || []).map((r) => (
          <article key={r.id} className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 p-4 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-code-telemetry text-[11px] text-on-surface-variant">#{r.id}</span>
                  <Badge kind="report" value={r.status} />
                  <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-surface-container border-outline-variant/40">{String(r.category).replace(/_/g, ' ')}</span>
                </div>
                <h3 className="font-headline-sm text-[15px] font-bold mt-1">{r.title}</h3>
              </div>
              <span className="font-code-telemetry text-[11px] text-on-surface-variant shrink-0">
                {r.created_at ? new Date(r.created_at).toLocaleString() : ''}
              </span>
            </div>

            <p className="font-body-sm text-[12.5px] text-on-surface-variant">{r.description || '—'}</p>

            {/* Filer follow-ups — flagged when posted after the queue was last seen */}
            {r.comments && r.comments.length > 0 && (
              <div className="rounded-lg border border-outline-variant/30 bg-surface-container-low p-2.5 flex flex-col gap-1.5">
                <span className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">
                  Filer updates ({r.comments.length})
                  {r.new_comment_count > 0 && (
                    <span className="ml-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-error text-white text-[9px] font-bold normal-case">
                      {r.new_comment_count} new
                    </span>
                  )}
                </span>
                {r.comments.map((cm) => (
                  <div key={cm.id} className="text-[12px] text-on-surface flex items-start gap-1.5">
                    <span className="material-symbols-outlined text-[14px] text-on-surface-variant mt-0.5">chat</span>
                    <span>
                      {cm.body}
                      <span className="block font-code-telemetry text-[10px] text-on-surface-variant">
                        {cm.created_at ? new Date(cm.created_at).toLocaleString() : ''}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-x-4 gap-y-1 font-body-sm text-[11.5px] text-on-surface-variant">
              {r.reporter && <span>Reported by <strong className="text-on-surface">{r.reporter.name}</strong></span>}
              {r.reported_user_id && <span>User <strong className="text-on-surface">#{r.reported_user_id}</strong></span>}
              {r.booking_id && <span>Booking <strong className="text-on-surface">#{r.booking_id}</strong></span>}
              {r.route_id && <span>Route <strong className="text-on-surface">#{r.route_id}</strong></span>}
            </div>

            {r.action_taken && (
              <p className="font-body-sm text-[12px] bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-2.5 py-1.5">
                <strong className="uppercase text-[10px] block">Action taken</strong>{r.action_taken}
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-1 border-t border-outline-variant/30">
              {r.status === 'OPEN' && (
                <button type="button" disabled={busy} onClick={() => reviewReport(r, 'UNDER_REVIEW')} className="h-8 px-3 rounded-lg border border-blue-300 bg-blue-50 text-blue-800 font-label-md text-[11px] uppercase font-bold hover:bg-blue-100 cursor-pointer disabled:opacity-60">
                  Review
                </button>
              )}
              {r.status !== 'RESOLVED' && (
                <>
                  {r.category === 'FALSE_DECLARATION' && r.reported_user_id ? (
                    <button type="button" disabled={busy} onClick={() => enforceFalseDeclaration(r)} className="h-8 px-3 rounded-lg border border-red-600 bg-red-600 text-white font-label-md text-[11px] uppercase font-bold hover:bg-red-700 cursor-pointer disabled:opacity-60">
                      Enforce: Suspend + Re-queue
                    </button>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => reviewReport(r, 'RESOLVED', { action_taken: 'Reviewed and resolved by operations' })} className="h-8 px-3 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-label-md text-[11px] uppercase font-bold hover:bg-emerald-100 cursor-pointer disabled:opacity-60">
                      Resolve
                    </button>
                  )}
                  {r.reported_user_id && (
                    <button type="button" disabled={busy} onClick={() => suspendFromReport(r)} className="h-8 px-3 rounded-lg border border-red-300 bg-red-50 text-red-800 font-label-md text-[11px] uppercase font-bold hover:bg-red-100 cursor-pointer disabled:opacity-60">
                      Suspend User
                    </button>
                  )}
                </>
              )}
              {r.status === 'RESOLVED' && (
                <button type="button" disabled={busy} onClick={() => reviewReport(r, 'REOPENED')} className="h-8 px-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-label-md text-[11px] uppercase font-bold hover:bg-amber-100 cursor-pointer disabled:opacity-60">
                  Reopen
                </button>
              )}
            </div>
          </article>
        ))}
        {reports && reports.length === 0 && (
          <div className="bg-surface-container-lowest rounded-xl py-12 text-center border border-outline-variant/40">
            <span className="material-symbols-outlined text-[36px] text-on-surface-variant/40">verified_user</span>
            <p className="font-headline-sm text-[15px] font-bold uppercase mt-2">No reports here</p>
            <p className="font-body-sm text-[12px] text-on-surface-variant">Nothing to moderate in this view.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function AuditView() {
  const [rows, setRows] = useState(null)
  const [category, setCategory] = useState('all')
  const [actorId, setActorId] = useState('')
  const [search, setSearch] = useState('')
  const [users, setUsers] = useState([])

  // Actor dropdown options (non-admin principals who can appear in the trail)
  useEffect(() => {
    api.get('/admin/users', { params: { limit: 500 } })
      .then((res) => setUsers(Array.isArray(res.data) ? res.data : []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const params = { limit: 200 }
    if (category !== 'all') params.category = category
    if (actorId) params.actor = actorId === '__system__' ? 'system' : actorId
    if (search.trim()) params.search = search.trim()
    const t = setTimeout(() => {
      api.get('/admin/audit', { params })
        .then((res) => setRows(Array.isArray(res.data) ? res.data : []))
        .catch((err) => toast.error(getApiError(err, 'Could not load audit log')))
    }, 250)
    return () => clearTimeout(t)
  }, [category, actorId, search])

  const CATEGORIES = [
    ['all', 'All events'],
    ['declaration', 'Declarations & proof'],
    ['report', 'Reports'],
    ['account', 'Account status'],
    ['driver_review', 'Driver reviews'],
    ['system', 'System'],
  ]

  const toneFor = (action) => {
    if (action === 'DECLARATION_EXPIRED') return 'bg-slate-200 text-slate-700 border-slate-300'
    if (/^DECLARATION_|^SHIPPER_DECLARATION/.test(action)) return 'bg-sky-100 text-sky-800 border-sky-300'
    if (/^LISTING_(APPROVED|REJECTED)/.test(action)) return 'bg-emerald-100 text-emerald-800 border-emerald-300'
    if (/^(REPORT_|AUTO_)/.test(action)) return 'bg-amber-100 text-amber-900 border-amber-300'
    if (/(STATUS_|_REVIEW_)/.test(action)) return 'bg-violet-100 text-violet-800 border-violet-300'
    return 'bg-surface-container border-outline-variant/40'
  }

  const filtersActive = category !== 'all' || !!actorId || !!search.trim()

  return (
    <div className="space-y-3">
      {/* Compliance filter bar */}
      <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setCategory(value)}
              className={`px-2.5 py-1 rounded-full font-label-sm text-[11px] uppercase font-bold border transition-colors cursor-pointer ${
                category === value
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container text-on-surface-variant border-outline-variant/40 hover:bg-surface-container-high'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 ml-auto flex-wrap">
          <select
            value={actorId}
            onChange={(e) => setActorId(e.target.value)}
            className="h-9 px-2 rounded-lg bg-surface-container-low border border-outline-variant/40 text-[12px] text-on-surface focus:border-primary focus:outline-none cursor-pointer"
            aria-label="Filter by actor"
          >
            <option value="">All actors</option>
            <option value="__system__">System (no actor)</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name || u.email} ({u.role?.toLowerCase?.() || u.role})
              </option>
            ))}
          </select>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action / detail…"
            maxLength={120}
            className="h-9 px-3 rounded-lg bg-surface-container-low border border-outline-variant/40 text-[12px] text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none w-52"
            aria-label="Search audit trail"
          />
          {filtersActive && (
            <button
              type="button"
              onClick={() => {
                setCategory('all')
                setActorId('')
                setSearch('')
              }}
              className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-label-sm text-[11px] uppercase font-bold cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead className="bg-surface-container-low">
            <tr>
              <Th>When</Th>
              <Th>Actor</Th>
              <Th>Action</Th>
              <Th>Target</Th>
              <Th>Detail</Th>
            </tr>
          </thead>
          <tbody>
            {(rows || []).map((r) => (
              <tr key={r.id} className="hover:bg-surface-container-low/60">
                <Td className="font-code-telemetry text-[11px] whitespace-nowrap text-on-surface-variant">
                  {r.created_at ? new Date(r.created_at).toLocaleString() : '—'}
                </Td>
                <Td className="font-semibold">{r.admin_name || (r.admin_id ? `#${r.admin_id}` : 'System')}</Td>
                <Td>
                  <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border font-code-telemetry ${toneFor(r.action)}`}>
                    {r.action}
                  </span>
                </Td>
                <Td className="font-code-telemetry text-[11px]">{r.target_type}{r.target_id ? ` #${r.target_id}` : ''}</Td>
                <Td className="text-on-surface-variant max-w-[320px]">{r.detail}</Td>
              </tr>
            ))}
            {rows && rows.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-10 text-center font-body-sm text-[12px] text-on-surface-variant">No audit events match these filters.</td></tr>
            )}
          </tbody>
        </table>
        {!rows && <p className="px-3 py-6 font-body-sm text-[12px] text-on-surface-variant">Loading audit log…</p>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Outbox — every out-of-app message the platform attempted            */
/* ------------------------------------------------------------------ */

function OutboxView() {
  const [data, setData] = useState(null)

  useEffect(() => {
    api.get('/outbound/admin')
      .then((res) => setData(res.data))
      .catch((err) => toast.error(getApiError(err, 'Could not load outbox')))
  }, [])

  const StatusChip = ({ status }) => {
    const TONES = {
      SENT: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      PENDING: 'bg-amber-100 text-amber-900 border-amber-300',
      FAILED: 'bg-rose-100 text-rose-800 border-rose-300',
    }
    return (
      <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border ${TONES[status] || TONES.PENDING}`}>
        {status === 'PENDING' ? 'Queued' : status}
      </span>
    )
  }

  return (
    <div className="space-y-3">
      {data && !data.email_configured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex items-start gap-2">
          <span className="material-symbols-outlined text-[18px] text-amber-700 mt-0.5">info</span>
          <p className="font-body-sm text-[12px] text-amber-900">
            No email provider is configured on this server (set <span className="font-code-telemetry">SMTP_HOST</span> /{" "}
            <span className="font-code-telemetry">SMTP_PORT</span>). Messages are composed and queued below as an
            audit record — nothing has actually been sent until SMTP is configured.
          </p>
        </div>
      )}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead className="bg-surface-container-low">
            <tr>
              <Th>When</Th>
              <Th>Channel</Th>
              <Th>Recipient</Th>
              <Th>Subject</Th>
              <Th>Status</Th>
              <Th>Detail</Th>
            </tr>
          </thead>
          <tbody>
            {(data?.items || []).map((m) => (
              <tr key={m.id} className="hover:bg-surface-container-low/60 align-top">
                <Td className="font-code-telemetry text-[11px] whitespace-nowrap text-on-surface-variant">
                  {m.created_at ? new Date(m.created_at).toLocaleString() : '—'}
                </Td>
                <Td className="font-semibold">{m.channel}</Td>
                <Td className="font-code-telemetry text-[11px]">{m.to_address}</Td>
                <Td className="max-w-[280px]">
                  <div className="font-semibold truncate">{m.subject}</div>
                  <div className="font-code-telemetry text-[10.5px] text-on-surface-variant">{m.related_type} #{m.related_id}</div>
                </Td>
                <Td><StatusChip status={m.status} /></Td>
                <Td className="text-on-surface-variant max-w-[260px] text-[11.5px]">{m.provider_detail || '—'}</Td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-10 text-center font-body-sm text-[12px] text-on-surface-variant">No out-of-app messages attempted yet.</td></tr>
            )}
          </tbody>
        </table>
        {!data && <p className="px-3 py-6 font-body-sm text-[12px] text-on-surface-variant">Loading outbox…</p>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Panel shell                                                         */
/* ------------------------------------------------------------------ */

export default function AdminPanel() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [view, setView] = useState('overview')
  const [metrics, setMetrics] = useState(null)
  const [navOpen, setNavOpen] = useState(false)

  const loadMetrics = useCallback(() => {
    api.get('/admin/overview')
      .then((res) => setMetrics(res.data))
      .catch((err) => toast.error(getApiError(err, 'Could not load metrics')))
  }, [])

  useEffect(() => {
    loadMetrics()
  }, [loadMetrics])

  const go = (v) => {
    setView(v)
    setNavOpen(false)
  }

  const signOut = () => {
    logout()
    navigate('/')
  }

  const initials = (user?.name || 'A').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className="min-h-screen flex bg-surface-container-low">
      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-surface-container-lowest border-r border-outline-variant/40 flex flex-col justify-between transition-transform ${navOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col gap-4 pt-4">
          <div className="px-4 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-on-primary text-[22px]">local_shipping</span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline-md text-[18px] uppercase font-bold leading-none">ENROUTE</span>
              <span className="font-label-sm text-[9.5px] uppercase tracking-widest text-on-surface-variant">Operations Panel</span>
            </div>
          </div>
          <nav className="flex flex-col gap-1 px-2.5" aria-label="Admin">
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg font-label-md text-[12px] uppercase tracking-wide transition-colors cursor-pointer text-left ${
                  view === item.id
                    ? 'bg-primary text-on-primary font-bold shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface font-semibold'
                }`}
              >
                <span className="material-symbols-outlined text-[19px]">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-outline-variant/30 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-[13px] shrink-0">
            {initials}
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="font-label-md text-[11.5px] uppercase font-bold truncate">{user?.name || 'Admin'}</span>
            <span className="font-label-sm text-[9.5px] uppercase text-on-surface-variant truncate">{user?.email}</span>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-8 h-8 rounded-lg hover:bg-surface-container flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Sign out"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant/40 h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              className="lg:hidden w-9 h-9 rounded-lg border border-outline-variant/40 flex items-center justify-center cursor-pointer"
              onClick={() => setNavOpen((v) => !v)}
              aria-label="Toggle navigation"
            >
              <span className="material-symbols-outlined text-[20px]">{navOpen ? 'close' : 'menu'}</span>
            </button>
            <h1 className="font-headline-md text-[18px] uppercase font-bold truncate">
              {NAV.find((n) => n.id === view)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tertiary/10 text-tertiary font-label-sm text-[10px] uppercase font-bold border border-tertiary/30">
              <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" /> Live Data
            </span>
            <Link to="/" className="h-9 px-3 rounded-lg border border-outline-variant/40 font-label-md text-[11.5px] uppercase font-bold flex items-center hover:border-primary hover:text-primary transition-colors">
              User App
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {view === 'overview' && <OverviewView metrics={metrics} onGo={go} />}
          {view === 'users' && <UsersView />}
          {view === 'drivers' && <DriversView />}
          {view === 'listings' && <ListingsView />}
          {view === 'bookings' && <BookingsView />}
          {view === 'reports' && <ReportsView />}
          {view === 'outbox' && <OutboxView />}
          {view === 'audit' && <AuditView />}
        </main>
      </div>
    </div>
  )
}
