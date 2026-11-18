from fastapi import FastAPI
from pydantic import BaseModel

from app.tutor import tutor_reply

app = FastAPI(title="Homework Helper")


class Message(BaseModel):
    role: str  # "user" or "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[Message]


class ChatResponse(BaseModel):
    reply: str


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    reply = tutor_reply([m.model_dump() for m in req.messages])
    return {"reply": reply}