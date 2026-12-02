"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { API_URL, todayLocal } from "@/lib/api";

type Message = { role: "user" | "assistant"; content: string };
type Homework = { id: number; title: string; subject: string | null };
type Session = {
  kid: { id: number; name: string };
  homework: Homework[];
  messages: Message[];
  messages_left: number;
};

function KidLinkPage() {
  const { token } = useParams<{ token: string }>();
  const [session, setSession] = useState<Session | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [left, setLeft] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Load the kid's name, today's homework and today's chat
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/k/session?date=${todayLocal()}`, {
      headers: { "X-Kid-Token": token },
    })
      .then(async (res) => {
        if (res.status === 401) {
          if (!cancelled) setInvalid(true);
          return;
        }
        if (!res.ok) throw new Error("failed");
        const data: Session = await res.json();
        if (!cancelled) {
          setSession(data);
          setMessages(data.messages);
          setLeft(data.messages_left);
        }
      })
      .catch(() => {
        if (!cancelled) setInvalid(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Keep the newest message in view
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send() {
    const text = input.trim();
    if (!text || loading || !session || session.homework.length === 0) return;
    if (left !== null && left <= 0) return;

    const withUser: Message[] = [...messages, { role: "user", content: text }];
    setMessages(withUser);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/k/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Kid-Token": token },
        body: JSON.stringify({ content: text, chat_date: todayLocal() }),
      });
      if (res.status === 429) {
        setLeft(0);
        setMessages([
          ...withUser,
          {
            role: "assistant",
            content: "You've used all your questions for today. Great work! Come back tomorrow.",
          },
        ]);
        return;
      }
      if (!res.ok) throw new Error("Request failed");
      const data: { reply: string; messages_left: number } = await res.json();
      setMessages([...withUser, { role: "assistant", content: data.reply }]);
      setLeft(data.messages_left);
    } catch {
      setMessages([
        ...withUser,
        { role: "assistant", content: "Something went wrong. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  if (invalid) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 text-center">
        <h1 className="mb-2 text-2xl font-bold text-slate-800">This link isn&apos;t working</h1>
        <p className="text-slate-500">Ask a parent to make you a new link.</p>
      </main>
    );
  }

  const noHomework = session !== null && session.homework.length === 0;
  const outOfMessages = left !== null && left <= 0;

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-4 pb-4">
      <h1 className="mb-3 text-2xl font-bold text-slate-800">
        {session ? `Hi, ${session.kid.name}! 👋` : "Wayfinder"}
      </h1>

      {session && session.homework.length > 0 && (
        <div className="mb-3 rounded-xl border border-brand-100 bg-brand-50 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-700">
            Today&apos;s homework
          </p>
          <div className="flex flex-wrap gap-2">
            {session.homework.map((h) => (
              <span
                key={h.id}
                className="rounded-full bg-white px-3 py-1 text-sm text-brand-900 shadow-sm"
              >
                {h.subject ? `${h.subject}: ` : ""}
                {h.title}
              </span>
            ))}
          </div>
        </div>
      )}

      {noHomework && (
        <p className="rounded-xl bg-white p-4 text-slate-500">
          No homework for today yet. Ask a parent to add some.
        </p>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto py-2">
        {session && session.homework.length > 0 && messages.length === 0 && (
          <p className="text-center text-slate-400">
            Ask me about any of your homework. I&apos;ll help you figure it out!
          </p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            {m.role === "user" ? (
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2 text-white">
                {m.content}
              </div>
            ) : (
              <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-2 text-slate-800 shadow-sm [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_strong]:font-semibold [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5">
                <ReactMarkdown>{m.content}</ReactMarkdown>
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-2 text-slate-400 shadow-sm">
              Thinking...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {left !== null && left > 0 && left <= 5 && (
        <p className="mt-2 text-center text-sm text-slate-400">
          {left} {left === 1 ? "question" : "questions"} left today
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="mt-3 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your homework question..."
          className="flex-1 rounded-full border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder-slate-400"
        />
        <button
          type="submit"
          disabled={loading || !session || session.homework.length === 0 || outOfMessages}
          className="rounded-full bg-brand-600 px-5 py-3 font-medium text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </main>
  );
}
export default function Page() {
  return (
    <Suspense fallback={null}>
      <KidLinkPage />
    </Suspense>
  );
}