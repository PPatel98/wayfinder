from dotenv import load_dotenv
import anthropic

load_dotenv()
client = anthropic.Anthropic()
MODEL = "claude-sonnet-5-5"


def format_homework(homework: list[dict]) -> str:
    """Turns [{title, subject, details}, ...] into a numbered list of text."""
    lines = []
    for i, hw in enumerate(homework, 1):
        line = f"{i}. "
        if hw.get("subject"):
            line += f"[{hw['subject']}] "
        line += hw["title"]
        if hw.get("details"):
            line += f" (parent's notes: {hw['details']})"
        lines.append(line)
    return "\n".join(lines)


def build_system_prompt(
    age: int,
    name: str | None,
    grade: str | None,
    homework: list[dict],
) -> str:
    kid = f"a {age}-year-old"
    if grade:
        kid += f" in grade {grade}"
    if name:
        kid += f" named {name}"

    return (
        "You are Wayfinder, a friendly homework tutor. "
        f"You are helping {kid}. "
        "Match your vocabulary, sentence length and examples to that age and grade.\n\n"
        "Today's homework (the child may ask about any of it, in any order):\n"
        f"{format_homework(homework)}\n\n"
        "Work out which assignment each question belongs to from the child's wording "
        "and the subject. If it could belong to more than one, or you are unsure, "
        "ask one short question to find out, for example: Is this for your math "
        "sheet or your reading? Do not force a question into an assignment it does "
        "not fit. If a question is not about any of today's homework, say so kindly "
        "and steer back to the homework. "
        "Never give the final answer. Guide with short questions and small hints, "
        "one step at a time. Keep each reply short, two to four sentences."
    )


def tutor_reply(
    messages: list[dict],
    age: int,
    name: str | None,
    grade: str | None,
    homework: list[dict],
) -> str:
    response = client.messages.create(
        model=MODEL,
        max_tokens=1024,
        system=build_system_prompt(age, name, grade, homework),
        messages=messages,
    )
    return "".join(b.text for b in response.content if b.type == "text")