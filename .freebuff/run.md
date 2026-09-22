# Enroute — Run Doc

## Reproduce artifacts / environment

- **Deps**: `client/` → `npm install`; `server/` → use the existing `server/.venv` (FastAPI + Uvicorn; `google-auth` installed for the Google endpoint). No `.env` files exist; config defaults live in `server/app/config.py`.
- **DB**: `server/enroute.db` (SQLite, auto-created + auto-seeded on backend startup). Alembic migrations `001`+`002` exist; a DB created by `create_all` can be stamped: `alembic stamp 001_initial_schema` then `alembic upgrade head`.
- **Stitch reference folder** (`stitch_enroute_driver_logistics_app (7)/`) is design-only — never modify or run it.

## Auth model (three roles, real JWT — demo mode removed)

- Roles: **CUSTOMER / DRIVER / ADMIN**. Sign-up creates an identity only (no role choice); after auth the user completes **"How will you use Enroute?"** via `POST /api/auth/role-setup` (DRIVER or CUSTOMER only — ADMIN self-provisioning is rejected at the schema level). Choosing DRIVER sets the account to **PENDING** review + `PENDING_REVIEW` driver verification; an admin must approve before driver endpoints work.
- Login methods: email+password (`/api/auth/login`), **mobile OTP** (`/api/auth/otp/request` → `/api/auth/otp/verify`; codes hashed with the server secret, 5-min expiry, 3 requests/15 min/phone, 5 verify attempts per code), and Google (`/api/auth/google`, server-side ID-token verification). All stored as `localStorage['enroute_token']` + `Authorization: Bearer …`.
- Seeded accounts: `driver@enroute.com / Driver123!` (DRIVER, approved), `customer@enroute.com / Customer123!` (CUSTOMER), `admin@enroute.com / Admin123!` (ADMIN — provisioned by system seeding, never via sign-up), `newdriver@enroute.com / Driver123!` (pending-review demo driver for the ops panel).
- **OTP_DEV_ECHO** (`server/app/config.py`): this build has no SMS gateway; when the env flag is true, `/auth/otp/request` returns `dev_code` so the flow is testable. Never enable in production — wire a real SMS provider instead.
- `POST /api/auth/google` verifies Google `id_token`s server-side; returns **501 Not Configured** until `GOOGLE_CLIENT_ID` is set (backend env). `GET /api/auth/providers` → `{ google: bool }`; the Auth page only renders the Google button when true. Setup steps in `server/README.md`.
- Legacy demo helpers are gone: `X-Demo-Role` header, `GuestContext`, `localStorage['enroute_guest']`.

## Account states & authorization (RBAC)

- `users.account_status` ∈ ACTIVE / PENDING / SUSPENDED / DISABLED, enforced **centrally** in `server/app/dependencies/auth.py` — only ACTIVE accounts pass `get_current_user` / `require_customer` / `require_driver` / `require_admin` (403 with a safe message otherwise). Login paths re-check the state too.
- Roles are read from the DB row the JWT resolves to — never from client input. Admin mutations are audit-logged (`audit_logs` table) with action, target, admin, timestamp.
- New tables (migration `003`): `reports`, `audit_logs`, `otp_codes`. New user columns: `account_status`, `driver_review` (PENDING_REVIEW/APPROVED/REJECTED — Enroute ops review, **not** govt/VAHAN verification), `review_note`, `phone_verified`, `role_setup_completed`, `suspended_at`, `last_login_at`.
- Admin API (`/api/admin/*`, all `require_admin`): `overview` (live counts), `users` (+`/{id}`, `/{id}/status`), `drivers?review=`, `/{id}/review`, `/{id}/status`, `bookings`, `reports`, `reports/{id}` (review/resolve/reopen), `audit`. Self-suspension and admin-account modification are blocked.
- User-facing reports: `POST /api/reports/` (any ACTIVE user; the driver cockpit's Report Issue files road issues against the active route).
- Marketplace security UX: HaulerCard shows a badge reflecting the embedded driver's real `driver_review` (Enroute Verified Operator / Review Pending / Not Approved), the 6-stage lifecycle strip highlights the signed-in customer's actual booking stage ("Your request: …" + helper copy on PENDING), and a Report button opens a modal wired to `POST /api/reports/` (category, description, reported driver + route). `GET /api/routes/` also applies a **trust filter**: only listings from ACTIVE + APPROVED drivers are public (drivers still see their own rows in `my-listings`).
- Frontend: `/admin` guarded by `RequireRole role=ADMIN` (customers/drivers redirected); the Admin panel (`client/src/pages/AdminPanel.jsx`) is a sidebar ops surface (Overview/Users/Drivers/Bookings/Reports/Audit) in the same Enroute design language. All metrics come from live API counts — no fabricated numbers.

## Run the servers (Windows, detached)

1. **Backend** (FastAPI, port 8000):
   ```powershell
   powershell -NoProfile -Command "(Start-Process -FilePath 'C:\Users\adity\Documents\enroute\server\.venv\Scripts\python.exe' -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8000' -WorkingDirectory 'C:\Users\adity\Documents\enroute\server' -RedirectStandardOutput 'C:\Users\adity\Documents\enroute\.freebuff\backend.log' -RedirectStandardError 'C:\Users\adity\Documents\enroute\.freebuff\backend.err.log' -WindowStyle Hidden -PassThru).Id"
   ```
   - Startup hook auto-seeds SQLite and self-heals stale demo departures; DB lives in `server/enroute.db`.
   - Health check: `curl http://127.0.0.1:8000/api/auth/providers` → `{"google":false}` (or true when configured). Protected routes 401 without a Bearer token; suspended accounts 403 with a safe message.
   - If `alembic upgrade head` partially applied on SQLite (non-transactional DDL), reconcile by hand: verify columns/tables exist, `DROP TABLE _alembic_tmp_users`, then `alembic stamp 003_security_admin_reports`.

2. **Frontend** (Vite, default port 5173):
   ```powershell
   powershell -NoProfile -Command "(Start-Process -FilePath 'npm.cmd' -ArgumentList 'run','dev','--','--port','5173' -WorkingDirectory 'C:\Users\adity\Documents\enroute\client' -RedirectStandardOutput 'C:\Users\adity\Documents\enroute\.freebuff\preview.log' -RedirectStandardError 'C:\Users\adity\Documents\enroute\.freebuff\preview.err.log' -WindowStyle Hidden -PassThru).Id"
   ```
   - Launching via Start-Process returns immediately; do NOT wait on the wrapper command (it can look like a timeout). Poll `curl http://localhost:5173/` instead.
   - Launch with `--host` so both `localhost` and `127.0.0.1` resolve (the audit pages hit the API through the same-origin proxy on whichever origin opens them).
   - `client/vite.config.js` proxies `/api` → `http://127.0.0.1:8000`.

## Preview

- Register `http://localhost:5173/` with the vite pid. `/driver` requires the DRIVER JWT (log in at `/auth`); `/admin` requires ADMIN; `/` marketplace works logged-out (browsing is public) but booking requires CUSTOMER login.
- Real maps: `RealRouteMap` (Leaflet + CARTO/OSM tiles) draws actual road geometry via the public OSRM demo router (`router.project-osrm.org`); falls back to a straight corridor line offline. Used by the marketplace radar panel and the driver cockpit.

## Trust UX (shared components)

- `client/src/components/TrustBadge.jsx` — `HaulerTrustBadge` (driver's real `driver_review` state: Approved Operator / Review Pending / Not Approved / Enroute Listed) and `ShipperTrustBadge` (real customer facts: `Phone Verified` from OTP logins, `Account <STATUS>` when not ACTIVE, else neutral "Enroute Member"). No fake verification claims anywhere.
- `client/src/components/ReportModal.jsx` — shared report modal used by BOTH the customer marketplace cards (reports driver/route) and the driver cockpit's Bookings tab (reports the shipper, linked via `reported_user_id` + `booking_id` + `route_id`). Posts `POST /api/reports/`; lands in the admin Reports queue.
- Admin **Drivers view** shows inline review context: `GET /api/admin/drivers` returns `open_reports`, `total_reports`, `latest_report`, and a `listings` summary per driver (table columns Reports/Listings with chips). The review drawer loads the driver's OPEN reports (`GET /api/admin/reports?status=OPEN&reported_user_id=`) and all their listings (`GET /api/admin/listings?driver_id=`) with inline Resolve / Approve / Re-queue / Reject actions — no view-switching needed.
- **My Reports** (filer-side visibility): `GET /api/reports/mine` returns the current user's filed reports with `reported_user` + `route` context (joinedloads); the My Bookings page renders a "Reports I Filed" section with status badges (OPEN/UNDER_REVIEW/RESOLVED/REOPENED) and an "Operations outcome" block (action_taken + admin_note + closed date) once reviewed. `ReportOut` carries optional `reported_user`/`route` refs.

## Filer follow-up comments on reports (migration 010)

- `report_comments` table + `reports.admin_seen_at` column. `POST /api/reports/{id}/comments` (min 3 / max 1000 chars, max 10 per report): **filer-only** (403 otherwise), **allowed while actionable — OPEN, UNDER_REVIEW, or REOPENED** (400 only once RESOLVED: the thread closes at the outcome; new issues go in a new report), audit-logged as `REPORT_FOLLOWUP_ADDED` with the filer as actor.
- `GET /api/reports/mine` includes `comments[]`; the admin reports queue includes `comments[]` + `new_comment_count` — counts are computed against the previous `admin_seen_at`, then the marker is refreshed, so each load "consumes" the new flag (verified: 1 → 0 → 1). The admin Reports cards show a "Filer updates" block with a red "N new" badge; My Bookings shows the filer's own updates ("Your update · date") plus an "Add Update" textarea on every actionable (OPEN/UNDER_REVIEW/REOPENED) card that appends optimistically.
- Notifications for report status changes are unchanged; follow-ups do not notify the filer (they wrote it) — the audit trail is the ops-side record.

## Booking notifications (migration 011)

- `notifications.booking_id` column (deep-link). Drivers' actions push `BOOKING_STATUS` notifications to the booking's customer: **CONFIRMED** ("Your booking was accepted" — mentions contact unlock), **REJECTED** ("declined" — suggests rebooking), **IN_TRANSIT** ("on the way", from either the status endpoint or `verify-pickup`), **COMPLETED** ("delivered", from either completion path). Emitted in `bookings.py` via `_notify_customer` before commit.
- `NotificationOut` includes `booking_id`; the feed icons color booking events (emerald = accepted, red = declined, secondary = transit). Seed backfills one notification matching the demo customer's most progressed shipment (CONFIRMED → accepted message, IN_TRANSIT → transit message) idempotently keyed on `booking_id`.

## Navbar notification bell (customer shell)

- The customer Navbar renders a bell for any signed-in user (hidden when logged out): links to `/bookings#activity` (the Reports I Filed / activity-feed anchor), shows a red unread badge capped at `9+`, aria-labeled with the count. Refreshes on every route change and on the shared `enroute-notif-refresh` window event; hidden from the driver cockpit and admin panel by App.jsx's own-chrome rule (they have their own headers — no double bell).
- My Bookings' "Mark all read" and the driver cockpit's handoff actions dispatch `enroute-notif-refresh`, so the navbar badge drains instantly without a reload. The feed data comes from the same `GET /api/notifications/mine` the sections already use — no new endpoint.

## Driver inbound notifications (no migration — plain-string types)

- The cockpit bell is wired to the real feed: **BOOKING_REQUEST** (customer files a request on the driver's route — body carries shipper name + origin→destination, link is the booking), **REPORT_SUBJECT** (a filed report names the driver as subject — body carries category + filer note; never fires when the driver files it themselves), and **LISTING_STATUS** (approve/reject/re-queue/expiry, migration 012). Emissions sit in `bookings.py` create / `reports.py` create before commit; no self-notification, no notification for non-driver subjects.
- `DriverHeader` bell polls `/api/notifications/mine` on open + a window refresh event, shows a capped unread badge, and the cockpit dropdown renders each type with its own icon/color; My Bookings' customer feed is unchanged (these types only ever target drivers). Seed idempotently backfills one pending-booking-request + one named-subject report notification for the demo driver, matched to the demo data's real state.

## Report notifications (migration 006)

- `notifications` table (per-recipient rows: user_id, type, title, body, report_id, is_read, created_at). `PUT /api/admin/reports/{id}` pushes a notification to the filer on every status change (UNDER_REVIEW / RESOLVED with the action_taken text / REOPENED); no notification for the initial OPEN state, and admins acting on their own reports don't self-notify.
- Endpoints (`/api/notifications`, own rows only): `GET /mine` → `{ unread_count, items[≤30] }` (newest first); `POST /mark-read` with `{ ids: [...] }` or `{}` for all. Ownership enforced in the queries.
- My Bookings renders: an unread badge ("N new") on the Reports I Filed header, and a **Recent Activity** feed (top 6 rows: title, body, timestamp, unread highlight) with a Mark-all-read button. Seed idempotently backfills one "Your report was received" notification matching the demo report's real OPEN state.

## False-declaration enforcement (auto-suspend)

- New report category **FALSE_DECLARATION** (no migration — `reports.category` is VARCHAR). ReportModal offers it with a warning about consequences; the driver cockpit's road-issue categories are separate.
- **Resolving** a FALSE_DECLARATION report (admin `PUT /admin/reports/{id}` status=RESOLVED) triggers `_enforce_false_declaration` atomically with the resolution: the named DRIVER is suspended (`AUTO_SUSPEND_FALSE_DECLARATION` audit), ALL their listings re-queued to PENDING_REVIEW and proof reviews cleared (`AUTO_REQUEUE_LISTINGS` audit). Suspending immediately revokes all protected access (central account-status gate); re-queueing pulls every listing from the public marketplace until re-approved (which requires a fresh proof review).
- Reopening does NOT enforce (only resolution confirms guilt). Reports without a named driver, or naming a customer, are ignored by enforcement.
- Admin Reports view: FALSE_DECLARATION cards show a red **"Enforce: Suspend + Re-queue"** button (replacing plain Resolve) with a confirm dialog spelling out all consequences.
- To un-do in dev: restore the user's account_status and listing approval states manually (suspension is a deliberate product state, not a bug).

## Out-of-app confirmations (migration 007)

- `outbound_messages` table records EVERY out-of-app message attempt (user, channel EMAIL/SMS, to_address, subject, body, related_type/id, status SENT/PENDING/FAILED, provider_detail, sent_at).
- `app/utils/messaging.py` `dispatch_message()`: EMAIL goes out via real SMTP when `SMTP_HOST`/`SMTP_PORT` are set (env: `SMTP_USER/PASSWORD/FROM`, `SMTP_SSL`, `SMTP_STARTTLS`; stdlib smtplib — no new deps); otherwise the row is stored **PENDING** with "No SMTP provider configured…" detail. SMS is compose-only PENDING (no gateway in this build). Dispatch never raises — provider errors land in `provider_detail`.
- Report resolutions/reopens (`PUT /api/admin/reports/{id}`) dispatch a confirmation email to the filer (subject + action_taken + admin_note; reopen variant) in addition to the in-app notification.
- **Booking decisions** (driver accept/decline via `PUT /api/bookings/{id}/status`) dispatch a confirmation email to the booking's customer through the same pipeline (`_email_customer` in `bookings.py`, related_type `BOOKING`): accept variant includes the driver name, corridor, and where to find the pickup/delivery codes; decline variant suggests rebooking another operator on the corridor. No email for IN_TRANSIT/COMPLETED (in-app feed + codes cover those). Emitted before commit like every other dispatch — an SMTP failure cannot break the driver's action and lands honestly in `provider_detail`.
- Endpoints: `GET /api/outbound/admin` (require_admin; full audit, filterable by related_type/related_id) and `GET /api/outbound/mine` (own rows only). Both return `{ items, email_configured }` so the UI can state provider status honestly.
- UI: admin panel **Outbox** view (amber banner when SMTP unconfigured — "queued, nothing sent"); Profile page "Confirmations sent outside the app" block with honest Sent/Queued chips.
- Never claim an email was sent unless status=SENT. To activate delivery in production: set the SMTP_* env vars; queued rows are an audit trail, not a send queue (no retry worker in this build).

## Profile trust summary (`/profile`)

- New page (all roles, `RequireAuth`) at `client/src/pages/Profile.jsx`; navbar gets an account_circle button (desktop) + "My Profile" item (mobile menu).
- Backend: `GET /api/auth/me/trust-summary` computes everything from real rows: verification states (`phone_verified`, password vs Google-linked, `role_setup_completed`, driver `driver_review`), activity counts (bookings total/completed; drivers: listings total/live + trips completed via joined bookings), and reports filed (total / open incl. UNDER_REVIEW+REOPENED / resolved, plus 5 most recent with `action_taken`/`admin_note` outcomes). No fabricated scores; explicit "Enroute platform reviews only — not government or VAHAN verifications" disclaimer.
- The driver ProfileTab inside the cockpit is unchanged; this page serves the customer web shell (and drivers via the navbar button).
- Seed idempotently backfills `role_setup_completed=True` for the seeded demo accounts (they predate the role-setup gate but their roles ARE set), so the page doesn't show a misleading "Not completed".

## Shipper cargo declaration on bookings (migration 009)

- Booking requests require the customer's **lawful-cargo attestation** (mirror of the driver's listing declaration): `POST /api/bookings/` returns 400 without `cargo_declared: true`; `cargo_declared_at` + optional `cargo_proof_ref` (e-way bill / invoice ref) are stamped at creation.
- The **driver sees the attestation before accepting**: pending request cards show "Cargo declared <date>" + doc ref (and an honest "No cargo declaration on file" row for legacy data); confirmed consignments carry a compact `verified_user` chip. BookingOut serializes the fields to the booking's own customer, the assigned route driver, and admins (`AdminBookingOut` includes them) — no cross-customer leak (verified).
- Customer surfaces: the booking modal has the required declaration checkbox (submit disabled until ticked) + optional doc-ref field; My Bookings cards show "Cargo declared <date> · Doc ref: …". Seed bookings are created with `cargo_declared_at`; the seed's idempotent path backfills NULL rows on startup.

## Listing legality declarations & proof review (migration 005)

- Every listing carries the driver's **lawful-cargo declaration**: `POST /api/routes/` returns 400 without `cargo_declared: true`; the attestation timestamp (`cargo_declared_at`) is recorded per listing version, and **content edits require re-attestation** (400 otherwise). The driver form has the declaration checkbox + optional `proof_ref` (license/permit/waybill ref, shown only to operations).
- **Admin approval requires a recorded proof review**: `PUT /api/admin/listings/{id}/approval` returns 422 for APPROVED without `proof_reviewed: true` (or without a declaration on file). Approval stamps `proof_verified_at`/`proof_verified_by_id` (audit detail notes it). Driver edits clear the proof review and reset approval.
- Honest public signals (never fake claims): marketplace cards show "Legality declaration on file" and "Proof reviewed by operations" chips only from these recorded timestamps. Admin Listings view + Drivers drawer have the declaration/proof info line and a required "Proof reviewed" checkbox that gates the Approve button.
- Seeded demo listings get declaration/proof timestamps backfilled in the seed's idempotent path (they represent reviewed rows); real listings can only earn them via the attestation + admin review flow.

## Declaration expiry (migration 008)

- Listings whose lawful-cargo attestation is older than **`DECLARATION_EXPIRY_DAYS` (default 90)** drop back to `PENDING_REVIEW` automatically: a sweep runs at **startup** (`app/main.py`) and on demand via `POST /api/admin/maintenance/declaration-expiry` (returns `{ expired, listing_ids, window_days }`; audit-logged with `admin_id NULL` for system actions — `AuditLogOut.admin_id` is now `Optional[int]` and the panel renders "System"). Expired listings vanish from the public marketplace (`/api/routes/`) until re-attested.
- **Driver re-attest**: `POST /api/routes/{id}/re-attest` (owner-only) re-stamps `cargo_declared_at` (optional new `proof_ref`), resets approval to PENDING_REVIEW, and notifies the driver. The cockpit Capacity tab shows a "Declaration expired" chip + inline re-attest panel (checkbox re-attestation + optional updated proof ref); the admin Listings view shows an expired hint on affected rows.
- Interplay note: the seed's idempotent backfill only re-approves demo listings whose approval is not already PENDING_REVIEW, so it no longer fights the sweep. Test suite includes a full E2E lifecycle (backdated declaration → sweep → hidden from marketplace → re-attest → PENDING_REVIEW → admin re-approve).

## Listing approval + parcel verification (migration 004)

- Every route listing carries an ops `approval` state (`PENDING_REVIEW`/`APPROVED`/`REJECTED`, columns added in migration `004`). New listings start PENDING; **driver-side edits reset approval to PENDING_REVIEW**; `GET /api/routes/` shows only APPROVED listings (public marketplace), while `/routes/my-listings` shows the driver's own regardless of state. Admin approves/rejects at `/api/admin/listings/{id}/approval` (audit-logged) and in the panel's LISTINGS view.
- Parcel handoff: confirming a booking generates two random 6-digit codes (`parcel_verifications`, one row per booking). The **customer** sees the unverified codes in My Bookings; **drivers never see them**. Pickup code entry (driver) moves CONFIRMED→IN_TRANSIT; delivery code moves IN_TRANSIT→COMPLETED — via `POST /bookings/{id}/verify-pickup|verify-delivery` or the status endpoint with `handoff_code`. Codes are constant-time-compared, attempt-capped (5), hidden once verified.
- If the dev DB ever holds a stale draft `parcel_verifications` table (SQLite `create_all` vs alembic race), drop it and re-run `Base.metadata.create_all` — the migration only creates the table when absent.
- Driver cockpit layout is viewport-split: mobile (<`lg`) gets the app shell + fixed bottom nav; desktop (≥`lg`) gets top tabs + responsive grid, no bottom nav.

## Smoke tests (Playwright)

- Run: `cd client && npm run test:smoke` (or `npx playwright test`; `--ui` variant via `test:smoke:ui`).
- The config (`client/playwright.config.js`) boots its **own isolated stack**: FastAPI on `127.0.0.1:8010` with a **copy** of the dev DB (`server/enroute.db` → `server/enroute.test.db`, never mutated) and Vite on `127.0.0.1:5178` proxying `/api` → `:8010` (override via `VITE_API_PROXY_TARGET`). The dev servers on `:8000`/`:5173` are untouched and may keep running.
- Chromium is used via `channel: 'chromium'` (full build installed with `npx playwright install chromium --no-shell`; the headless shell is absent in this environment).
- Auth is real JWT: the spec logs in via `POST /api/auth/login` (`{ email, password }` → `access_token`) and seeds `localStorage['enroute_token']`. The test backend sets `OTP_DEV_ECHO=true` so the OTP tests can read `dev_code`. The earlier demo flow (`enroute_guest` / `X-Demo-Role`) is gone.
- 38 tests: marketplace/cockpit/booking flows + a security suite (three-role login, weak-password rejection, role-setup incl. ADMIN self-provision block, OTP rate-limit/wrong-code/verify, RBAC cross-role 403s, suspension lockout + reactivation, live admin metrics, driver review approval, report moderation, audit trail, admin UI guard) + listing-approval and parcel-verification suites (undeclared listing rejected 400; approval 422 without proof review; pending listing invisible until approved; audit-logged approval; pickup/delivery codes gate IN_TRANSIT/COMPLETED; driver never sees codes) + marketplace security UX (verification badge, customer→driver report flow, lifecycle strip derives expected stage from the API) + driver-side shipper vetting (badge + report reaches admin queue with booking/target linked) + admin Drivers inline context (aggregates on rows, drawer resolve/listing actions, proof-review gate) + My Reports visibility (file → OPEN on /bookings → resolve → outcome block with action/note) + report notifications (file → admin review+resolve → badge "N new" + feed rows + mark-all-read drains) + profile trust summary (customer verification states + activity from API, driver operator-review + fleet metrics, /profile redirects unauthenticated users) + out-of-app confirmations (resolve + reopen compose EMAIL rows with honest PENDING status when SMTP unconfigured, user sees own, admin audits, customer blocked from admin outbox) + false-declaration enforcement (fresh driver + approved listing → resolve FALSE_DECLARATION report → login 403, listing leaves marketplace, both AUTO_* audit actions, Enforce button in UI). Test emails use `@enroute.dev` (the email-validator rejects reserved `.test`). Note: notification feed assertions use `.first()` — past runs leave read rows in the shared DB copy.
- A `warmup` test absorbs Vite's cold-start dep-optimization reload on the first page load.
- Test-created bookings are cancelled via the API in `afterEach`, so the DB copy returns to baseline and runs are repeatable.

## Theme (exact Stitch tokens)

- The two Stitch screens use **different palettes** (verified from the reference HTMLs' embedded tailwind configs):
  - **Driver cockpit** = slate/orange system (canvas `#f8fafc`) — unchanged, already exact.
  - **Customer marketplace** = full Material "Industrial Daylight" palette: canvas `#faf8ff` (`bg-surface`), cards `#ffffff`, inputs `#f2f3ff` with `outline-variant/40` borders, ink `#131b2e`, variant text `#5a4138`, secondary `#0051d5`, periwinkle containers `#eaedff`/`#e2e7ff`.
- Exact values live in `client/tailwind.config.js`; `client/index.html` body uses the token classes (`bg-surface text-on-surface selection:bg-primary/20`); `theme-color` = `#ea580c`.
- After editing `tailwind.config.js`, **restart vite** — the dev server compiles the theme at startup, HMR alone is not enough.

## Audit compliance trail (declarations + filters)

- **Every attestation is an audit event** with the acting principal as `admin_id` (the column is the generic actor — NULL only means SYSTEM): `DECLARATION_CREATED` (driver, listing create), `DECLARATION_REATTESTED` (driver on re-attest endpoint; actor-NULL SYSTEM row when an edit auto-restamps), `SHIPPER_DECLARATION_RECORDED` (customer, booking create), plus the existing `LISTING_APPROVED/REJECTED` (admin) and `DECLARATION_EXPIRED` (system). Routers outside admin.py write via their own `_audit_event` helper — admin.py's `_audit` accepts an optional `actor` override.
- `GET /api/admin/audit` filters: `category` (`declaration|report|account|driver_review|system`, controlled vocabulary in `AUDIT_CATEGORIES`; unknown values ignored), `actor` (user id or `system`), `search` (action/detail/target text, ilike). Default limit 100, max 500.
- The admin Audit Log view has a compliance filter bar: category chips (color-toned by event family), actor dropdown (`All actors` / `System (no actor)` / every non-admin user), debounced text search, Clear button, and an empty state. 250ms refetch debounce — tests must await the refetch before asserting rows.

## Audit / comparison pages (dev-only)

- `client/width-audit.html` — responsive overflow audit. Runs as **two sequential passes** (`?role=DRIVER`, auto-reloads into `?role=CUSTOMER`): the PARENT logs in once via `/api/auth/login` and seeds `localStorage['enroute_token']` before opening 6 viewport frames (320→1440px; driver pass opens `/driver` + its 3 modals, customer pass opens `/` + the booking modal). Two passes are mandatory: all frames share one origin's localStorage, so concurrent per-frame logins would clobber each other's JWT. Results render in-page; combined status line appears at the end.
- `client/compare.html` — Stitch reference vs live app side-by-side, also **two passes** via `?role=DRIVER|CUSTOMER` links (one live frame per pass; the other shows a hint). Requires the Stitch reference PNGs staged at `client/public/stitch-ref-*.png` (copied from the design-only Stitch folder in a fresh checkout).
- Both pages need the backend on `:8000` behind the Vite `/api` proxy, and vite must run with `--host` so `127.0.0.1` also resolves (the width-audit used to rely on that; the two-pass design no longer requires it, but keeping `--host` is harmless and matches the launched config).

## Notes

- `preview_evaluate` on this preview times out at ~10s if an expression keeps the page busy; keep expressions quick and read-only.
- The overflow guard (`client/src/utils/overflowGuard.js`) logs `OVERFLOW` console groups; Leaflet's tile buffer can trigger benign warnings when the document is narrower than the viewport (no real horizontal scroll) — check `doc vs viewport` px in the message before chasing them.
