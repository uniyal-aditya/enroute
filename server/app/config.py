"""
Loads secrets/config from the .env file using python-dotenv, exactly as
specified in the implementation plan (Environment layer: python-dotenv).
Validation of request/response data elsewhere in the app uses plain
Pydantic (bundled with FastAPI - no extra package needed for that).
"""

import os

from dotenv import load_dotenv

load_dotenv()  # reads .env into process environment (no-op if it's missing)


class Settings:
    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./enroute.db")

    # Auth / JWT
    SECRET_KEY: str = os.getenv("SECRET_KEY", "insecure-dev-key-change-me")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

    # --------------------------------------------------------------------------
    # Google Sign-In (One Tap / GSI button). The frontend receives the Google
    # ID token; this backend verifies it against GOOGLE_CLIENT_ID before
    # issuing the app's own JWT. Leave unset to disable the Google button.
    # --------------------------------------------------------------------------
    GOOGLE_CLIENT_ID: str = os.getenv("GOOGLE_CLIENT_ID", "")

    # --------------------------------------------------------------------------
    # OTP dev echo — ONLY for local development / judge demos. This build has
    # no SMS gateway wired; when true, /api/auth/otp/request returns the code
    # in the response (clearly labelled dev_code) so the flow is testable.
    # Never enable in production: wire a real SMS provider instead.
    # --------------------------------------------------------------------------
    OTP_DEV_ECHO: bool = os.getenv("OTP_DEV_ECHO", "").lower() in ("1", "true", "yes")

    # CORS origins read from the Railway env var (comma-separated).
    CORS_ORIGINS: str = os.getenv("CORS_ORIGINS", "")

    # --------------------------------------------------------------------------
    # Out-of-app email (report outcome confirmations). When SMTP_HOST/PORT are
    # unset, messages are composed and stored as PENDING outbox records — the
    # UI says "queued — no email provider configured", never "sent".
    # --------------------------------------------------------------------------
    SMTP_HOST: str = os.getenv("SMTP_HOST", "")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM: str = os.getenv("SMTP_FROM", "")
    SMTP_SSL: bool = os.getenv("SMTP_SSL", "").lower() in ("1", "true", "yes")
    SMTP_STARTTLS: bool = os.getenv("SMTP_STARTTLS", "true").lower() in ("1", "true", "yes")

    # --------------------------------------------------------------------------
    # Legality-declaration lifetime. A listing drops back to PENDING_REVIEW
    # when its lawful-cargo attestation is older than this many days; the
    # driver must re-attest and operations must re-approve before it can go
    # public again.
    # --------------------------------------------------------------------------
    DECLARATION_EXPIRY_DAYS: int = int(os.getenv("DECLARATION_EXPIRY_DAYS", "90"))

    # These origins are ALWAYS allowed regardless of what CORS_ORIGINS contains.
    # This prevents a misconfigured Railway env var from locking out the frontend.
    _GUARANTEED_ORIGINS: list = [
        "http://localhost:5173",
        "http://localhost:4173",
        "https://enroute-logistics.vercel.app",
    ]

    @property
    def cors_origins_list(self) -> list[str]:
        # Parse env var origins (strip whitespace + trailing slashes)
        from_env = [
            o.strip().rstrip("/")
            for o in self.CORS_ORIGINS.split(",")
            if o.strip()
        ]
        # Merge with guaranteed origins — use dict.fromkeys to deduplicate
        # while preserving order (env-var origins listed first).
        merged = list(dict.fromkeys(from_env + self._GUARANTEED_ORIGINS))
        return merged


# Single shared instance - import this everywhere else
settings = Settings()
