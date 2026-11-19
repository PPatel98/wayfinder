"use client";

import { useEffect, useState } from "react";

type Message = { role: "user" | "assistant"; content: string };
type Kid = { id: number; name: string; age: number; grade: string | null };

const API_URL = "http://localhost:8000";

export default function Home() {
  const [kids, setKids] = useState<Kid[]>([]);
  const [kidId, setKidId] = useState<number | null>(null);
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

  async function send() {
    const text = input.trim();
    if (!text || loading || kidId === null) return;

    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next, kid_id: kidId }),
      });
      if (!res.ok) throw new Error("Request failed");
      const data = await res.json();
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch {
      setMessages([
        ...next,
        { role: "assistant", content: "Something went wrong. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex h-screen max-w-2xl flex-col p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Wayfinder</h1>
        {kids.length > 0 && (
          <select
            value={kidId ?? ""}
            onChange={(e) => {
              setKidId(Number(e.target.value));
              setMessages([]); // new kid, fresh conversation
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
          disabled={loading || kidId === null}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </main>
  );
}