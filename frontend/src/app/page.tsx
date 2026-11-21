"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Message = { role: "user" | "assistant"; content: string };
type Kid = { id: number; name: string; age: number; grade: string | null };
type Homework = { id: number; title: string; details: string | null };

const API_URL = "http://localhost:8000";

export default function Home() {
  const [kids, setKids] = useState<Kid[]>([]);
  const [kidId, setKidId] = useState<number | null>(null);
  const [homework, setHomework] = useState<Homework | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // Load the kid list once, when the page first opens
  useEffect(() => {
    fetch(`${API_URL}/kids`)
      .then((res) => res.json())
      .then((data: Kid[]) => {
        setKids(data);
        if (data.length > 0) setKidId(data[0].id);
      })
      .catch(() => {});
  }, []);

  // Whenever the selected kid changes, load their newest homework and its saved chat
  useEffect(() => {
    if (kidId === null) return;
    let cancelled = false;

    async function load() {
      const hwRes = await fetch(`${API_URL}/kids/${kidId}/homework`);
      const hwList: Homework[] = await hwRes.json();
      const hw = hwList[0] ?? null; // newest first

      let saved: Message[] = [];
      if (hw) {
        const mRes = await fetch(`${API_URL}/homework/${hw.id}/messages`);
        saved = await mRes.json();
      }
      if (!cancelled) {
        setHomework(hw);
        setMessages(saved);
      }
    }

    load().catch(() => {});
    return () => {
      cancelled = true; // ignore results if the kid changed mid-request
    };
  }, [kidId]);

  async function send() {
    const text = input.trim();
    if (!text || loading || homework === null) return;

    const withUser: Message[] = [...messages, { role: "user", content: text }];
    setMessages(withUser);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homework_id: homework.id, content: text }),
      });
      if (!res.ok) throw new Error("Request failed");
      const data = await res.json();
      setMessages([...withUser, { role: "assistant", content: data.reply }]);
    } catch {
      setMessages([
        ...withUser,
        { role: "assistant", content: "Something went wrong. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex h-screen max-w-2xl flex-col p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-baseline gap-4">
          <h1 className="text-2xl font-bold">Wayfinder</h1>
          <Link href="/parent" className="text-sm underline">
            Parent page
          </Link>
        </div>
        {kids.length > 0 && (
          <select
            value={kidId ?? ""}
            onChange={(e) => {
              setKidId(Number(e.target.value));
              setHomework(null);
              setMessages([]);
            }}
            className="rounded border border-gray-400 bg-white p-1 text-black"
          >
            {kids.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {kids.length === 0 && (
        <p className="text-gray-500">
          No kid profiles yet. Create one at http://localhost:8000/docs (POST /kids).
        </p>
      )}

      {kids.length > 0 && homework && (
        <div className="mb-3 rounded border border-gray-500 p-2 text-sm">
          <span className="font-semibold">Today&apos;s homework:</span> {homework.title}
        </div>
      )}

      {kids.length > 0 && !homework && (
        <p className="text-gray-500">
          No homework yet for this kid. Add some at http://localhost:8000/docs
          (POST /kids/&#123;kid_id&#125;/homework).
        </p>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto">
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : "text-left"}>
            <span
              className={`inline-block whitespace-pre-wrap rounded-lg px-3 py-2 ${
                m.role === "user" ? "bg-blue-600 text-white" : "bg-gray-200 text-black"
              }`}
            >
              {m.content}
            </span>
          </div>
        ))}
        {loading && <p className="text-gray-500">Thinking...</p>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="mt-4 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your homework question..."
          className="flex-1 rounded border border-gray-400 bg-white p-2 text-black placeholder-gray-500"
        />
        <button
          type="submit"
          disabled={loading || homework === null}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </main>
  );
}