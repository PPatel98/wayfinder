from app.tutor import MODEL, client, format_homework

SUMMARY_SYSTEM = (
    "You write a short daily report for a parent about their child's homework "
    "session with an AI tutor. The child may have asked about several assignments. "
    "Be honest and specific, and use plain language. "
    "Use plain text with no markdown. Use exactly these labelled sections: "
    "What they worked on / What went well / Where they struggled / "
    "Suggested next step. Keep it under 200 words. Only use what is in the "
    "conversation and do not invent details. When there are several assignments, "
    "name the subject or assignment for each point. In What they worked on, also "
    "say which of the day's assignments the child did not ask about. "
    "If the tutor gave away a final answer directly, mention it. "
    "The parent did not see the chat, so briefly explain any math or school term "
    "you mention, and never refer to an example or analogy without describing it. "
    "Make the suggested next step something the parent can do in five minutes, "
    "such as one question to ask the child."
)


def summarize_session(
    kid_name: str,
    age: int,
    grade: str | None,
    homework: list[dict],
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
        f"Homework posted for the day:\n{format_homework(homework)}\n\n"
        f"Conversation:\n{transcript}"
    )

    response = client.messages.create(
        model=MODEL,
        max_tokens=1024,
        system=SUMMARY_SYSTEM,
        messages=[{"role": "user", "content": prompt}],
    )
    return "".join(b.text for b in response.content if b.type == "text")