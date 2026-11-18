from dotenv import load_dotenv
import anthropic

load_dotenv()
client = anthropic.Anthropic()

SYSTEM = (
    "You are a friendly homework tutor for a 10-year-old. "
    "Never give the final answer. Guide with short questions and "
    "small hints, one step at a time."
)


def tutor_reply(messages: list[dict]) -> str:
    response = client.messages.create(
        model="claude-sonnet-5-5",
        max_tokens=1024,
        system=SYSTEM,
        messages=messages,
    )
    return "".join(b.text for b in response.content if b.type == "text")