from dotenv import load_dotenv
import anthropic

load_dotenv()
client = anthropic.Anthropic()
MODEL = "claude-sonnet-5-5"

def build_system_prompt(
    age: int,
    name: str | None,
    grade: str | None,
    homework_title: str,
    homework_details: str | None,
) -> str:
    kid = f"a {age}-year-old"
    if grade:
        kid += f" in grade {grade}"
    if name:
        kid += f" named {name}"

    homework = f"Today's homework: {homework_title}."
    if homework_details:
        homework += f" Details from the parent: {homework_details}"

    return (
        "You are Wayfinder, a friendly homework tutor. "
        f"You are helping {kid}. "
        "Match your vocabulary, sentence length and examples to that age and grade. "
        f"{homework} Keep the conversation focused on this homework. "
        "Never give the final answer. Guide with short questions and "
        "small hints, one step at a time."
    )


def tutor_reply(
    messages: list[dict],
    age: int,
    name: str | None,
    grade: str | None,
    homework_title: str,
    homework_details: str | None,
) -> str:
    response = client.messages.create(
        model=MODEL,
        max_tokens=1024,
        system=build_system_prompt(age, name, grade, homework_title, homework_details),
        messages=messages,
    )
    return "".join(b.text for b in response.content if b.type == "text")