from fastapi import FastAPI
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware
from app.tutor import tutor_reply

app = FastAPI(title="Wayfinder")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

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


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    reply = tutor_reply(
        [m.model_dump() for m in req.messages],
        age=req.age,
        name=req.name,
        grade=req.grade,
    )
    return {"reply": reply}