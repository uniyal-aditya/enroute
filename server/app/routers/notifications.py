from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.models.notification import Notification

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])

MAX_FEED_ITEMS = 30


class NotificationOut(BaseModel):
    id: int
    type: str
    title: str
    body: str
    report_id: int | None = None
    booking_id: int | None = None
    listing_id: int | None = None
    is_read: bool
    created_at: str


class NotificationFeed(BaseModel):
    unread_count: int
    items: list[NotificationOut]


class MarkReadPayload(BaseModel):
    ids: list[int] | None = None  # None/empty = mark everything read


@router.get("/mine", response_model=NotificationFeed)
def my_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The current user's notification feed (newest first) plus an unread
    count for the badge. Only ever returns the caller's own rows."""
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(MAX_FEED_ITEMS)
        .all()
    )
    unread = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    return NotificationFeed(
        unread_count=unread,
        items=[
            NotificationOut(
                id=n.id,
                type=n.type,
                title=n.title,
                body=n.body,
                report_id=n.report_id,
                booking_id=n.booking_id,
                listing_id=n.listing_id,
                is_read=n.is_read,
                created_at=n.created_at.isoformat() if n.created_at else "",
            )
            for n in rows
        ],
    )


@router.post("/mark-read", response_model=NotificationFeed)
def mark_notifications_read(
    payload: MarkReadPayload | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark notifications read — specific ids, or all when no ids are given.
    Ownership is enforced in the query so ids belonging to other users are
    silently ignored."""
    query = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read.is_(False),
    )
    ids = (payload.ids if payload else None) or []
    if ids:
        query = query.filter(Notification.id.in_(ids))
    rows = query.all()
    for n in rows:
        n.is_read = True
    db.commit()

    return my_notifications(db=db, current_user=current_user)
