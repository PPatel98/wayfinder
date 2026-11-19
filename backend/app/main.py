from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models
from app.db import Base, SessionLocal, engine
from app.tutor import tutor_reply

app = FastAPI(title="Wayfinder")

Base.metadata.create_all(bind=engine)  # creates missing tables at startup

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ---------- Schemas (the JSON shapes) ----------


class Message(BaseModel):
    role: str  # "user" or "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[Message]
    age: int = Field(ge=4, le=18)
    name: str | None = None
    grade: str | None = None


class ChatResponse(BaseModel):
    reply: str


class KidCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    age: int = Field(ge=4, le=18)
    grade: str | None = None


class KidRead(KidCreate):
    id: int
    model_config = ConfigDict(from_attributes=True)


# ---------- Endpoints ----------


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/kids", response_model=KidRead, status_code=201)
def create_kid(data: KidCreate, db: Session = Depends(get_db)):
    kid = models.Kid(**data.model_dump())
    db.add(kid)
    db.commit()
    db.refresh(kid)  # reloads the row so we get the new id
    return kid


@app.get("/kids", response_model=list[KidRead])
def list_kids(db: Session = Depends(get_db)):
    return db.scalars(select(models.Kid).order_by(models.Kid.id)).all()


@app.get("/kids/{kid_id}", response_model=KidRead)
def get_kid(kid_id: int, db: Session = Depends(get_db)):
    kid = db.get(models.Kid, kid_id)
    if kid is None:
        raise HTTPException(status_code=404, detail="Kid not found")
    return kid


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    reply = tutor_reply(
        [m.model_dump() for m in req.messages],
        age=req.age,
        name=req.name,
        grade=req.grade,
    )
    return {"reply": reply}