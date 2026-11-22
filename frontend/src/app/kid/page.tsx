"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KID_MODE_KEY, useApiFetch } from "@/lib/api";

type Message = { role: "user" | "assistant"; content: string };
type Kid = { id: number; name: string; age: number; grade: string | null };
type Homework = { id: number; title: string; details: string | null };

export default function KidPage() {
  const router = useRouter();
  const { apiFetch, ready } = useApiFetch();
  const [kidId, setKidId] = useState<number | null>(null);
  const [kid, setKid] = useState<Kid | null>(null);
  const [homework, setHomework] = useState<Homework | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // Parent exit
  const [exiting, setExiting] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");

  // Kid mode must be on, otherwise go back to the parent page
  useEffect(() => {
    const stored = localStorage.getItem(KID_MODE_KEY);
    if (!stored) router.replace("/parent");
    else setKidId(Number(stored));
  }, [router]);

  // Load the kid, then their newest homework and saved chat
  useEffect(() => {
    if (kidId === null || !ready) return;
    let cancelled = false;

    async function load() {
      const kRes = await apiFetch(`/kids/${kidId}`);
      if (!kRes.ok) {
        localStorage.removeItem(KID_MODE_KEY);
        router.replace("/parent");
        return;
      }
      const k: Kid = await kRes.json();

      const hwRes = await apiFetch(`/kids/${kidId}/homework`);
      const hwList: Homework[] = await hwRes.json();
      const hw = hwList[0] ?? null; // newest first

      let saved: Message[] = [];
      if (hw) {
        const mRes = await apiFetch(`/homework/${hw.id}/messages`);
        saved = await mRes.json();
      }
      if (!cancelled) {
        setKid(k);
        setHomework(hw);
        setMessages(saved);
      }
    }

    load().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [kidId, apiFetch, ready, router]);

  async function send() {
    const text = input.trim();
    if (!text || loading || homework === null) return;

    const withUser: Message[] = [...messages, { role: "user", content: text }];
    setMessages(withUser);
    setInput("");
    setLoading(true);

    try {
      const res = await apiFetch("/chat", {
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

  async function exitKidMode(e: React.FormEvent) {
    e.preventDefault();
    setPinError("");
    try {
      const res = await apiFetch("/parent/pin/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = res.ok ? await res.json() : null;
      if (data?.ok) {
        localStorage.removeItem(KID_MODE_KEY);
        router.replace("/parent");
      } else {
        setPinError("Wrong PIN");
        setPin("");
      }
    } catch {
      setPinError("Could not check the PIN");
    }
  }

  return (
    <main className="mx-auto flex h-screen max-w-2xl flex-col p-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-2xl font-bold">
          {kid ? `Hi, ${kid.name}!` : "Wayfinder"}
        </h1>
        {!exiting && (
          <button
            onClick={() => setExiting(true)}
            className="text-sm text-gray-500 underline"
          >
            Parent exit
          </button>
        )}
      </div>

      {exiting && (
        <form onSubmit={exitKidMode} className="mb-3 flex items-center gap-2">
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            type="password"
            inputMode="numeric"
            maxLength={4}
            placeholder="Parent PIN"
            autoFocus
            className="w-32 rounded border border-gray-400 bg-white p-2 text-black placeholder-gray-500"
          />
          <button type="submit" className="rounded bg-blue-600 px-3 py-2 text-white">
            Exit
          </button>
          <button
            type="button"
            onClick={() => {
              setExiting(false);
              setPin("");
              setPinError("");
            }}
            className="text-sm underline"
          >
            Cancel
          </button>
          {pinError && <span className="text-sm text-red-500">{pinError}</span>}
        </form>
      )}

      {kid && homework && (
        <div className="mb-3 rounded border border-gray-500 p-2 text-sm">
          <span className="font-semibold">Today&apos;s homework:</span> {homework.title}
        </div>
      )}

      {kid && !homework && (
        <p className="text-gray-500">No homework yet. Ask a parent to add some.</p>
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