# Enroute — Backend (FastAPI)

Full-stack logistics platform backend: connects truck drivers with spare
return-trip cargo capacity to individuals/small businesses needing cheap
courier transport.

## Quick start (local, SQLite — zero setup)

```bash
cd server
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env             # defaults already work with SQLite

uvicorn app.main:app --reload
```

Then open:
- **http://127.0.0.1:8000/docs** — interactive Swagger UI, test every endpoint here
- **http://127.0.0.1:8000/redoc** — ReDoc alternative view

Tables are auto-created on first run (SQLite file `enroute.db` appears in `server/`).

## Switching to Supabase Postgres (production)

1. Create a Supabase project → Settings → Database → copy the **Connection string (URI)**.
2. In `.env`, set:
   ```
   DATABASE_URL=postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres
   ```
3. Restart the server — tables get created there instead.

## Auth flow

1. `POST /api/auth/register` — create a DRIVER or CUSTOMER account.
2. `POST /api/auth/login` — JSON `{ email, password }` (or OAuth2 form) → get a JWT.
3. `POST /api/auth/google` — Google Sign-In: send the Google `id_token` (from
   Google Identity Services) → verified server-side, user auto-registered/logged
   in, app JWT returned.
4. `GET /api/auth/providers` — `{ google: true|false }` so the frontend knows
   whether to render the Google button.
5. Click **Authorize** in `/docs` and paste the token to test protected routes, or send
   `Authorization: Bearer <token>` manually.

### Enabling Google Sign-In

1. Create an OAuth 2.0 Client ID (Web application) at
   <https://console.cloud.google.com/apis/credentials>.
2. Authorized JavaScript origins: `http://localhost:5173` (+ your production domain).
3. Set the same client id in **both** places:
   - Backend `.env`: `GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com`
   - Client `client/.env.local`: `VITE_GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com`
4. Restart both servers. The Google button appears on `/auth` automatically.

## Migration 002 (OAuth columns)

`users` gains `oauth_provider`, `oauth_sub`, `avatar_url` and (for Postgres DBs
created before they existed) the extended profile columns. SQLite dev DBs:
just delete `enroute.db` and restart — tables are recreated. Postgres:
`alembic upgrade head`.

## Endpoint summary

| Group | Method | Path | Auth | Notes |
|---|---|---|---|---|
| Auth | POST | `/api/auth/register` | — | driver or customer |
| Auth | POST | `/api/auth/login` | — | returns JWT |
| Auth | GET | `/api/auth/me` | any | current user |
| Routes | POST | `/api/routes/` | driver | create listing |
| Routes | GET | `/api/routes/` | — | browse/search (filters: origin, destination, truck_type, departure_after, status_filter) |
| Routes | GET | `/api/routes/my-listings` | driver | own listings |
| Routes | GET | `/api/routes/{id}` | — | single listing |
| Routes | PUT | `/api/routes/{id}` | driver, owner only | partial update |
| Routes | DELETE | `/api/routes/{id}` | driver, owner only | soft-delete → status CANCELLED |
| Bookings | POST | `/api/bookings/` | customer | book a route (route must be ACTIVE) |
| Bookings | GET | `/api/bookings/my-bookings` | customer | own bookings |
| Bookings | GET | `/api/bookings/driver-requests` | driver | requests on their routes |
| Bookings | PATCH | `/api/bookings/{id}/status` | driver, route owner only | accept (CONFIRMED) / reject (REJECTED) |

## What's deliberately NOT here yet (per the implementation plan's scope decisions)

- Payments — offline (cash/UPI), out of scope
- Real-time chat — WhatsApp deep link (`wa.me/<number>`) on the frontend instead
- Admin panel — out of scope for hackathon
- OTP verification + ratings — flagged as the next milestone after MVP

## Project structure

```
server/
  app/
    main.py            # app instance, CORS, routers
    config.py           # env-driven settings
    database.py          # SQLAlchemy engine/session/Base
    models/              # User, RouteListing, Booking
    schemas/              # Pydantic request/response models
    routers/               # auth, listings, bookings
    dependencies/            # get_db, get_current_user, role guards
    utils/                    # password hashing, JWT, misc helpers
  alembic/                     # migrations (optional — create_all handles dev)
  requirements.txt
  render.yaml                    # Render.com deploy config
  .env.example
```
