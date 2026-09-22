from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, engine
from app import models  # noqa: F401 - ensures models are registered on Base before create_all
from app.routers import auth, listings, bookings, seed, reports, admin, notifications, outbound

# NOTE: dev databases are managed by Alembic (001 → 002). create_all is kept
# only as a safety net for brand-new SQLite files; it never alters tables.
Base.metadata.create_all(bind=engine)

# Auto-seed demo data on startup if fresh database
from app.database import SessionLocal
from app.routers.seed import seed_database
try:
    with SessionLocal() as db_session:
        seed_database(db_session)
except Exception as e:
    print(f"[Enroute DB Startup Notice] {e}")

# Declaration expiry sweep — re-queues listings whose lawful-cargo
# attestation is older than DECLARATION_EXPIRY_DAYS. Runs at startup (the
# app is the scheduler in this deployment); also triggerable by admins.
from app.services.declaration_expiry import expire_stale_declarations
try:
    with SessionLocal() as db_session:
        result = expire_stale_declarations(db_session)
        if result["expired"]:
            print(f"[Enroute Declaration Expiry] {result}")
except Exception as e:
    print(f"[Enroute Declaration Expiry Notice] {e}")

app = FastAPI(
    title="Enroute Logistics API",
    description="Smart India Hackathon 2026 platform connecting truck drivers with spare cargo capacity to businesses and shippers.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(listings.router)
# Alias for legacy /api/listings calls
app.include_router(listings.router, prefix="/api/listings", include_in_schema=False)
app.include_router(bookings.router)
app.include_router(reports.router)
app.include_router(notifications.router)
app.include_router(outbound.router)
app.include_router(admin.router)
app.include_router(seed.router)


@app.get("/", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": "Enroute Logistics API",
        "version": "1.0.0",
        "hackathon": "Smart India Hackathon 2026",
        "theme": "Transportation & Logistics",
        "team": "AAPHAT",
    }
