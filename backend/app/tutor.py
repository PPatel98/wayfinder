from dotenv import load_dotenv
import anthropic

load_dotenv()
client = anthropic.Anthropic()


def build_system_prompt(age: int, name: str | None = None, grade: str | None = None) -> str:
    kid = f"a {age}-year-old"
    if grade:
        kid += f" in grade {grade}"
    if name:
        kid += f" named {name}"
    return (
        "You are Wayfinder, a friendly homework tutor. "
        f"You are helping {kid}. "
        "Match your vocabulary, sentence length and examples to that age and grade. "
        "Never give the final answer. Guide with short questions and "
        "small hints, one step at a time."
    )


def tutor_reply(messages: list[dict], age: int, name: str | None = None, grade: str | None = None) -> str:
    response = client.messages.create(
        model="claude-sonnet-5-5",
        max_tokens=1024,
        system=build_system_prompt(age, name, grade),
        messages=messages,
    )
    return "".join(b.text for b in response.content if b.type == "text")