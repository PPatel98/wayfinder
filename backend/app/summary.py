import anthropic

from app.tutor import MODEL, client

SUMMARY_SYSTEM = (
    "You write a short daily report for a parent about their child's homework "
    "session with an AI tutor. Be honest and specific, and use plain language. "
    "Use plain text with no markdown. Use exactly these labelled sections: "
    "What they worked on / What went well / Where they struggled / "
    "Suggested next step. Keep it under 150 words. Only use what is in the "
    "conversation and do not invent details. If the tutor gave away a final "
    "answer directly, mention it. "
    "The parent did not see the chat, so briefly explain any math or school term "
    "you mention, and never refer to an example or analogy without describing it. "
    "Make the suggested next step something the parent can do in five minutes, "
    "such as one question to ask the child."
)


def summarize_session(
    kid_name: str,
    age: int,
    grade: str | None,
    homework_title: str,
    homework_details: str | None,
    messages: list[dict],
) -> str:
    lines = []
    for m in messages:
        speaker = "Tutor" if m["role"] == "assistant" else kid_name
        lines.append(f"{speaker}: {m['content']}")
    transcript = "\n".join(lines)

    who = f"{kid_name}, age {age}" + (f", grade {grade}" if grade else "")
    prompt = (
        f"Child: {who}\n"
        f"Homework: {homework_title}\n"
        f"Parent's details: {homework_details or 'none'}\n\n"
        f"Conversation:\n{transcript}"
    )

    response = client.messages.create(
        model=MODEL,
        max_tokens=1024,
        system=SUMMARY_SYSTEM,
        messages=[{"role": "user", "content": prompt}],
    )
    return "".join(b.text for b in response.content if b.type == "text")