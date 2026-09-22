from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user, require_admin
from app.models.user import User
from app.models.outbound import OutboundMessage

router = APIRouter(prefix="/api/outbound", tags=["Outbound Messages"])


class OutboundOut(BaseModel):
    id: int
    channel: str
    to_address: str
    subject: str
    body: str
    status: str
    provider_detail: str | None = None
    related_type: str
    related_id: int | None = None
    sent_at: str | None = None
    created_at: str


class OutboundPage(BaseModel):
    items: list[OutboundOut]
    email_configured: bool


def _serialize(rows: list[OutboundMessage]) -> list[OutboundOut]:
    return [
        OutboundOut(
            id=m.id,
            channel=m.channel.value if m.channel else "EMAIL",
            to_address=m.to_address,
            subject=m.subject,
            body=m.body,
            status=m.status.value if m.status else "PENDING",
            provider_detail=m.provider_detail,
            related_type=m.related_type,
            related_id=m.related_id,
            sent_at=m.sent_at.isoformat() if m.sent_at else None,
            created_at=m.created_at.isoformat() if m.created_at else "",
        )
        for m in rows
    ]


def _email_configured() -> bool:
    from app.config import settings

    return bool(settings.SMTP_HOST and settings.SMTP_PORT)


@router.get("/admin", response_model=OutboundPage)
def admin_outbox(
    related_type: str | None = Query(default=None),
    related_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Operations audit view of every out-of-app message the platform has
    attempted — what users were told, on which channel, and whether it
    actually left the server."""
    query = db.query(OutboundMessage)
    if related_type:
        query = query.filter(OutboundMessage.related_type == related_type)
    if related_id:
        query = query.filter(OutboundMessage.related_id == related_id)
    rows = query.order_by(OutboundMessage.created_at.desc(), OutboundMessage.id.desc()).limit(100).all()
    return OutboundPage(items=_serialize(rows), email_configured=_email_configured())


@router.get("/mine", response_model=OutboundPage)
def my_outbound(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The current user's own out-of-app messages (e.g. report outcome
    confirmations), with honest delivery status."""
    rows = (
        db.query(OutboundMessage)
        .filter(OutboundMessage.user_id == current_user.id)
        .order_by(OutboundMessage.created_at.desc(), OutboundMessage.id.desc())
        .limit(30)
        .all()
    )
    return OutboundPage(items=_serialize(rows), email_configured=_email_configured())
