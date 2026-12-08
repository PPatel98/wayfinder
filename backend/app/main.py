import hashlib
import hmac
import os
import secrets
import time
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app import models
from app.auth import fetch_primary_email, require_user
from app.db import SessionLocal
from app.models import Parent
from app.summary import summarize_session
from app.tutor import tutor_reply

app = FastAPI(title="Wayfinder")
APP_TIMEZONE = ZoneInfo("America/New_York")  # fallback when the caller sends no date
DAILY_MESSAGE_LIMIT = int(os.environ.get("DAILY_MESSAGE_LIMIT", "40"))  # per kid per day


app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_parent(
    clerk_user_id: str = Depends(require_user),
    db: Session = Depends(get_db),
) -> Parent:
    parent = db.query(Parent).filter(Parent.clerk_user_id == clerk_user_id).first()

    # Find the email: saved on the parent row, or ask Clerk the first time
    email = parent.email if parent else None
    if email is None:
        email = fetch_primary_email(clerk_user_id)
        if email is None:
            raise HTTPException(status_code=403, detail="No email on this account")

    # Only approved emails get in
    approved = db.scalars(
        select(models.ApprovedEmail.id).where(models.ApprovedEmail.email == email)
    ).first()
    if approved is None:
        raise HTTPException(status_code=403, detail="This account is not approved yet")

    if parent is None:
        parent = Parent(clerk_user_id=clerk_user_id, email=email)
        db.add(parent)
        db.commit()
        db.refresh(parent)
    elif parent.email is None:
        parent.email = email
        db.commit()
    return parent


@app.get("/me")
def me(parent: Parent = Depends(get_current_parent)):
    return {"parent_id": parent.id, "clerk_user_id": parent.clerk_user_id}


# ---------- Parent PIN ----------


class PinSet(BaseModel):
    pin: str = Field(pattern=r"^\d{4}$")
    current_pin: str | None = None  # required when changing an existing PIN


class PinCheck(BaseModel):
    pin: str = Field(min_length=1, max_length=20)


def _hash_pin(pin: str, salt: bytes) -> str:
    return hashlib.scrypt(pin.encode(), salt=salt, n=2**14, r=8, p=1).hex()


def _pin_matches(parent: Parent, pin: str) -> bool:
    if not parent.pin_hash:
        return False
    salt_hex, hash_hex = parent.pin_hash.split("$")
    return hmac.compare_digest(_hash_pin(pin, bytes.fromhex(salt_hex)), hash_hex)


@app.get("/parent/pin")
def pin_status(parent: Parent = Depends(get_current_parent)):
    return {"has_pin": parent.pin_hash is not None}


@app.put("/parent/pin")
def set_pin(
    data: PinSet,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    if parent.pin_hash and not (data.current_pin and _pin_matches(parent, data.current_pin)):
        raise HTTPException(status_code=403, detail="Current PIN is wrong")
    salt = os.urandom(16)
    parent.pin_hash = f"{salt.hex()}${_hash_pin(data.pin, salt)}"
    db.commit()
    return {"has_pin": True}


@app.post("/parent/pin/verify")
def verify_pin(data: PinCheck, parent: Parent = Depends(get_current_parent)):
    return {"ok": _pin_matches(parent, data.pin)}


# ---------- Schemas (the JSON shapes) ----------


class DayChatRequest(BaseModel):  # one chat per kid per day
    content: str = Field(min_length=1, max_length=4000)
    chat_date: date | None = None  # the browser's local date; defaults to today


class MessageRead(BaseModel):
    id: int
    role: str
    content: str
    model_config = ConfigDict(from_attributes=True)


class SummaryRead(BaseModel):
    id: int
    homework_id: int | None = None
    kid_id: int
    summary_date: date
    content: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ChatResponse(BaseModel):
    reply: str
    messages_left: int


class KidCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    age: int = Field(ge=4, le=18)
    grade: str | None = None


class KidRead(KidCreate):
    id: int
    model_config = ConfigDict(from_attributes=True)


class HomeworkCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    subject: str | None = Field(default=None, max_length=50)
    details: str | None = None
    assigned_date: date | None = None  # optional; defaults to today in APP_TIMEZONE


class HomeworkRead(HomeworkCreate):
    id: int
    kid_id: int
    assigned_date: date
    model_config = ConfigDict(from_attributes=True)


# What a kid link is allowed to see: just enough to show the chat page
class KidPublic(BaseModel):
    id: int
    name: str


class HomeworkPublic(BaseModel):
    id: int
    title: str
    subject: str | None = None


class KidSession(BaseModel):
    kid: KidPublic
    homework: list[HomeworkPublic]
    messages: list[MessageRead]
    messages_left: int


# ---------- Helpers ----------


def get_owned_kid(db: Session, kid_id: int, parent: Parent) -> models.Kid:
    kid = db.scalars(
        select(models.Kid).where(models.Kid.id == kid_id, models.Kid.parent_id == parent.id)
    ).first()
    if kid is None:
        raise HTTPException(status_code=404, detail="Kid not found")
    return kid


def hash_access_token(token: str) -> str:
    # The token is long and random, so a plain fast hash is enough here
    return hashlib.sha256(token.encode()).hexdigest()


def get_kid_from_token(
    x_kid_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> models.Kid:
    if not x_kid_token:
        raise HTTPException(status_code=401, detail="Missing kid link")
    kid = db.scalars(
        select(models.Kid).where(models.Kid.access_token_hash == hash_access_token(x_kid_token))
    ).first()
    if kid is None:
        raise HTTPException(status_code=401, detail="This kid link is not valid")
    return kid


def resolve_day(day: date | None) -> date:
    return day or datetime.now(APP_TIMEZONE).date()


def homework_for_day(db: Session, kid_id: int, day: date) -> list[models.Homework]:
    return list(
        db.scalars(
            select(models.Homework)
            .where(models.Homework.kid_id == kid_id, models.Homework.assigned_date == day)
            .order_by(models.Homework.id)
        ).all()
    )


def homework_dicts(items: list[models.Homework]) -> list[dict]:
    return [{"title": h.title, "subject": h.subject, "details": h.details} for h in items]


def day_messages(db: Session, kid_id: int, day: date) -> list[models.ChatMessage]:
    return list(
        db.scalars(
            select(models.ChatMessage)
            .where(models.ChatMessage.kid_id == kid_id, models.ChatMessage.chat_date == day)
            .order_by(models.ChatMessage.id)
        ).all()
    )


def messages_left(db: Session, kid_id: int, day: date) -> int:
    used = db.scalar(
        select(func.count())
        .select_from(models.ChatMessage)
        .where(
            models.ChatMessage.kid_id == kid_id,
            models.ChatMessage.chat_date == day,
            models.ChatMessage.role == "user",
        )
    )
    return max(DAILY_MESSAGE_LIMIT - (used or 0), 0)


def run_day_chat(db: Session, kid: models.Kid, content: str, chat_date: date | None) -> dict:
    """One kid message in, one tutor reply out. Used by both parent kid mode and kid links."""
    day = resolve_day(chat_date)

    # Only today (give or take a day for time zones): stops dodging the daily cap
    server_today = datetime.now(APP_TIMEZONE).date()
    if abs((day - server_today).days) > 1:
        raise HTTPException(status_code=400, detail="Date is out of range")

    homework = homework_for_day(db, kid.id, day)
    if not homework:
        raise HTTPException(status_code=400, detail="No homework posted for this day")

    if messages_left(db, kid.id, day) <= 0:
        raise HTTPException(status_code=429, detail="Daily message limit reached")

    # Save the kid's message first
    db.add(models.ChatMessage(kid_id=kid.id, chat_date=day, role="user", content=content))
    db.commit()

    history = day_messages(db, kid.id, day)
    reply = tutor_reply(
        [{"role": m.role, "content": m.content} for m in history],
        age=kid.age,
        name=kid.name,
        grade=kid.grade,
        homework=homework_dicts(homework),
    )

    db.add(models.ChatMessage(kid_id=kid.id, chat_date=day, role="assistant", content=reply))
    db.commit()
    return {"reply": reply, "messages_left": messages_left(db, kid.id, day)}


# ---------- Endpoints ----------


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/kids", response_model=KidRead, status_code=201)
def create_kid(
    data: KidCreate,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    kid = models.Kid(**data.model_dump(), parent_id=parent.id)
    db.add(kid)
    db.commit()
    db.refresh(kid)  # reloads the row so we get the new id
    return kid


@app.get("/kids", response_model=list[KidRead])
def list_kids(
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    return db.scalars(
        select(models.Kid)
        .where(models.Kid.parent_id == parent.id)
        .order_by(models.Kid.id)
    ).all()


@app.get("/kids/{kid_id}", response_model=KidRead)
def get_kid(
    kid_id: int,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    return get_owned_kid(db, kid_id, parent)


@app.post("/kids/{kid_id}/homework", response_model=HomeworkRead, status_code=201)
def create_homework(
    kid_id: int,
    data: HomeworkCreate,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    get_owned_kid(db, kid_id, parent)
    values = data.model_dump()
    if values["assigned_date"] is None:
        values["assigned_date"] = datetime.now(APP_TIMEZONE).date()
    hw = models.Homework(kid_id=kid_id, **values)
    db.add(hw)
    db.commit()
    db.refresh(hw)
    return hw


@app.get("/kids/{kid_id}/homework", response_model=list[HomeworkRead])
def list_homework(
    kid_id: int,
    day: date | None = Query(default=None, alias="date"),  # optional ?date=YYYY-MM-DD
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    get_owned_kid(db, kid_id, parent)
    query = select(models.Homework).where(models.Homework.kid_id == kid_id)
    if day is not None:
        query = query.where(models.Homework.assigned_date == day)
    return db.scalars(query.order_by(models.Homework.id.desc())).all()  # newest first


# ----- One chat and one summary per kid per day (parent logged in) -----


@app.get("/kids/{kid_id}/chat", response_model=list[MessageRead])
def list_day_messages(
    kid_id: int,
    day: date | None = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    get_owned_kid(db, kid_id, parent)
    return day_messages(db, kid_id, resolve_day(day))


@app.post("/kids/{kid_id}/chat", response_model=ChatResponse)
def day_chat(
    kid_id: int,
    req: DayChatRequest,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    kid = get_owned_kid(db, kid_id, parent)
    return run_day_chat(db, kid, req.content, req.chat_date)


@app.post("/kids/{kid_id}/summary", response_model=SummaryRead, status_code=201)
def create_day_summary(
    kid_id: int,
    day: date | None = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    kid = get_owned_kid(db, kid_id, parent)
    day = resolve_day(day)

    history = day_messages(db, kid.id, day)
    if not history:
        raise HTTPException(status_code=400, detail="No conversation yet for this day")

    content = summarize_session(
        kid_name=kid.name,
        age=kid.age,
        grade=kid.grade,
        homework=homework_dicts(homework_for_day(db, kid.id, day)),
        messages=[{"role": m.role, "content": m.content} for m in history],
    )
    summary = models.Summary(kid_id=kid.id, summary_date=day, content=content)
    db.add(summary)
    db.commit()
    db.refresh(summary)
    return summary


@app.get("/kids/{kid_id}/summary", response_model=SummaryRead)
def get_day_summary(
    kid_id: int,
    day: date | None = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    get_owned_kid(db, kid_id, parent)
    summary = db.scalars(
        select(models.Summary)
        .where(models.Summary.kid_id == kid_id, models.Summary.summary_date == resolve_day(day))
        .order_by(models.Summary.id.desc())
    ).first()
    if summary is None:
        raise HTTPException(status_code=404, detail="No summary yet")
    return summary


# ----- Kid links: the parent makes, checks and revokes a link for each kid -----


@app.get("/kids/{kid_id}/access-link")
def access_link_status(
    kid_id: int,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    kid = get_owned_kid(db, kid_id, parent)
    return {"has_link": kid.access_token_hash is not None}


@app.post("/kids/{kid_id}/access-link")
def make_access_link(
    kid_id: int,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    kid = get_owned_kid(db, kid_id, parent)
    token = secrets.token_urlsafe(32)
    kid.access_token_hash = hash_access_token(token)  # replaces any old link
    db.commit()
    return {"token": token}  # shown once: only the hash is stored


@app.delete("/kids/{kid_id}/access-link", status_code=204)
def revoke_access_link(
    kid_id: int,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    kid = get_owned_kid(db, kid_id, parent)
    kid.access_token_hash = None
    db.commit()


# ----- Kid side: no login, the link code in the X-Kid-Token header is the key -----


@app.get("/k/session", response_model=KidSession)
def kid_session(
    day: date | None = Query(default=None, alias="date"),
    kid: models.Kid = Depends(get_kid_from_token),
    db: Session = Depends(get_db),
):
    d = resolve_day(day)
    return {
        "kid": {"id": kid.id, "name": kid.name},
        "homework": [
            {"id": h.id, "title": h.title, "subject": h.subject}
            for h in homework_for_day(db, kid.id, d)
        ],
        "messages": [
            {"id": m.id, "role": m.role, "content": m.content}
            for m in day_messages(db, kid.id, d)
        ],
        "messages_left": messages_left(db, kid.id, d),
    }


@app.post("/k/chat", response_model=ChatResponse)
def kid_chat(
    req: DayChatRequest,
    kid: models.Kid = Depends(get_kid_from_token),
    db: Session = Depends(get_db),
):
    return run_day_chat(db, kid, req.content, req.chat_date)

# ----- Short join codes: type a code on the kid's device instead of opening a long link -----

JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no 0/O/1/I/L: easy to read aloud
JOIN_CODE_MINUTES = 15
JOIN_MAX_FAILS = 10  # wrong tries allowed per address in the window below
JOIN_FAIL_WINDOW_SECONDS = 15 * 60
_join_fails: dict[str, list[float]] = {}


class JoinRequest(BaseModel):
    code: str = Field(min_length=1, max_length=20)


def normalize_join_code(raw: str) -> str:
    return "".join(ch for ch in raw.upper() if ch.isalnum())


def client_address(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def too_many_join_fails(address: str) -> bool:
    now = time.monotonic()
    recent = [t for t in _join_fails.get(address, []) if now - t < JOIN_FAIL_WINDOW_SECONDS]
    _join_fails[address] = recent
    return len(recent) >= JOIN_MAX_FAILS


def record_join_fail(address: str) -> None:
    _join_fails.setdefault(address, []).append(time.monotonic())


@app.post("/kids/{kid_id}/join-code")
def make_join_code(
    kid_id: int,
    db: Session = Depends(get_db),
    parent: Parent = Depends(get_current_parent),
):
    kid = get_owned_kid(db, kid_id, parent)
    now = datetime.now(timezone.utc)

    # Tidy up: expired codes, and any unused code this kid already had
    db.execute(delete(models.JoinCode).where(models.JoinCode.expires_at < now))
    db.execute(
        delete(models.JoinCode).where(
            models.JoinCode.kid_id == kid.id, models.JoinCode.used_at.is_(None)
        )
    )

    code = ""
    for _ in range(10):
        candidate = "".join(secrets.choice(JOIN_CODE_ALPHABET) for _ in range(6))
        taken = db.scalars(
            select(models.JoinCode.id).where(models.JoinCode.code == candidate)
        ).first()
        if taken is None:
            code = candidate
            break
    if not code:
        raise HTTPException(status_code=500, detail="Could not make a code. Try again.")

    db.add(
        models.JoinCode(
            kid_id=kid.id,
            code=code,
            expires_at=now + timedelta(minutes=JOIN_CODE_MINUTES),
        )
    )
    db.commit()
    return {"code": f"{code[:3]}-{code[3:]}", "expires_in_minutes": JOIN_CODE_MINUTES}


@app.post("/join")
def redeem_join_code(
    req: JoinRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    address = client_address(request)
    if too_many_join_fails(address):
        raise HTTPException(status_code=429, detail="Too many tries. Wait a few minutes.")

    code = normalize_join_code(req.code)
    now = datetime.now(timezone.utc)
    row = db.scalars(
        select(models.JoinCode).where(
            models.JoinCode.code == code,
            models.JoinCode.used_at.is_(None),
            models.JoinCode.expires_at > now,
        )
    ).first()
    if row is None:
        record_join_fail(address)
        raise HTTPException(
            status_code=404, detail="That code didn't work. Ask a parent for a new one."
        )

    kid = db.get(models.Kid, row.kid_id)
    token = secrets.token_urlsafe(32)
    kid.access_token_hash = hash_access_token(token)  # replaces any older link
    row.used_at = now
    db.commit()
    return {"token": token}