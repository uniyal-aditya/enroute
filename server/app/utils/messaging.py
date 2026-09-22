"""Out-of-app message dispatch.

Email: real SMTP when SMTP_HOST/SMTP_PORT (and credentials, if required) are
configured in the environment. SMS: no provider is wired in this build, so
messages compose and are stored honestly as PENDING — the UI states this
plainly and never claims a text was sent.

Every attempt is recorded as an OutboundMessage row regardless of channel or
result, so operations can audit exactly what users were told outside the app.
"""

import smtplib
import ssl
from email.message import EmailMessage
from datetime import datetime

from app.config import settings
from app.models.outbound import OutboundMessage, OutboundChannel, OutboundStatus


def _smtp_configured() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_PORT)


def _send_email(to_address: str, subject: str, body: str) -> tuple[str, str]:
    """Attempt a real SMTP send. Returns (status, provider_detail)."""
    if not _smtp_configured():
        return (
            OutboundStatus.PENDING,
            "No SMTP provider configured on this server — queued as an outbox record only.",
        )

    msg = EmailMessage()
    msg["From"] = settings.SMTP_FROM or "enroute@noreply.local"
    msg["To"] = to_address
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        if settings.SMTP_SSL:
            with smtplib.SMTP_SSL(
                settings.SMTP_HOST, settings.SMTP_PORT, timeout=10
            ) as server:
                if settings.SMTP_USER and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
        else:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                server.ehlo()
                if settings.SMTP_STARTTLS:
                    server.starttls(context=ssl.create_default_context())
                    server.ehlo()
                if settings.SMTP_USER and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
        return (OutboundStatus.SENT, f"Delivered via SMTP {settings.SMTP_HOST}:{settings.SMTP_PORT}")
    except Exception as e:
        return (OutboundStatus.FAILED, f"SMTP error: {str(e)[:280]}")


def _send_sms(to_address: str, body: str) -> tuple[str, str]:
    """No SMS gateway is wired in this build (see OTP notes in config).
    Compose-only: stored honestly as PENDING, never reported as sent."""
    return (
        OutboundStatus.PENDING,
        "No SMS gateway configured on this server — queued as an outbox record only.",
    )


def dispatch_message(
    db,
    *,
    user,
    channel: str,
    subject: str,
    body: str,
    related_type: str = "REPORT",
    related_id: int | None = None,
) -> OutboundMessage:
    """Compose, attempt delivery, and record one OutboundMessage row.

    Never raises: delivery problems are captured in provider_detail so a
    broken SMTP host can't break the admin action that triggered the message.
    """
    if channel == OutboundChannel.SMS:
        to_address = user.phone or ""
        status, detail = _send_sms(to_address, body)
    else:
        channel = OutboundChannel.EMAIL
        to_address = user.email
        status, detail = _send_email(to_address, subject, body)

    row = OutboundMessage(
        user_id=user.id,
        channel=channel,
        to_address=to_address,
        subject=subject,
        body=body,
        related_type=related_type,
        related_id=related_id,
        status=status,
        provider_detail=detail,
        sent_at=datetime.utcnow() if status == OutboundStatus.SENT else None,
    )
    db.add(row)
    return row
