"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { KID_MODE_KEY, useApiFetch } from "@/lib/api";

type Message = { role: "user" | "assistant"; content: string };
type Kid = { id: number; name: string; age: number; grade: string | null };
type Homework = {
  id: number;
  title: string;
  details: string | null;
  assigned_date: string;
};

// "2026-11-20" -> "Nov 20"
function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function KidPage() {
  const router = useRouter();
  const { apiFetch, ready } = useApiFetch();
  const [kidId, setKidId] = useState<number | null>(null);
  const [kid, setKid] = useState<Kid | null>(null);
  const [homeworkList, setHomeworkList] = useState<Homework[]>([]);
  const [homeworkId, setHomeworkId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const homework = homeworkList.find((h) => h.id === homeworkId) ?? null;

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

  // Load the kid and their homework list; start on the newest homework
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
      const hwList: Homework[] = await hwRes.json(); // newest first

      if (!cancelled) {
        setKid(k);
        setHomeworkList(hwList);
        setHomeworkId(hwList[0]?.id ?? null);
      }
    }

    load().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [kidId, apiFetch, ready, router]);

  // Load the saved chat whenever the selected homework changes
  useEffect(() => {
    if (homeworkId === null || !ready) return;
    let cancelled = false;

    apiFetch(`/homework/${homeworkId}/messages`)
      .then((res) => (res.ok ? res.json() : []))
      .then((saved: Message[]) => {
        if (!cancelled) setMessages(saved);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [homeworkId, apiFetch, ready]);

  // Keep the newest message in view
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  function pickHomework(id: number) {
    if (id === homeworkId || loading) return;
    setMessages([]);
    setInput("");
    setHomeworkId(id);
  }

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
    <main className="mx-auto flex h-[calc(100dvh-60px)] max-w-2xl flex-col px-4 pb-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-800">
          {kid ? `Hi, ${kid.name}! 👋` : "Wayfinder"}
        </h1>
        {!exiting && (
          <button
            onClick={() => setExiting(true)}
            className="text-sm text-slate-400 underline"
          >
            Parent exit
          </button>
        )}
      </div>

      {exiting && (
        <form
          onSubmit={exitKidMode}
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3"
        >
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            type="password"
            inputMode="numeric"
            maxLength={4}
            placeholder="Parent PIN"
            autoFocus
            className="w-32 rounded-lg border border-slate-300 bg-white p-2 text-base text-slate-900 placeholder-slate-400"
          />
          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-4 py-2 font-medium text-white"
          >
            Exit
          </button>
          <button
            type="button"
            onClick={() => {
              setExiting(false);
              setPin("");
              setPinError("");
            }}
            className="text-sm text-slate-500 underline"
          >
            Cancel
          </button>
          {pinError && <span className="text-sm text-red-600">{pinError}</span>}
        </form>
      )}

      {kid && homeworkList.length > 0 && (
        <div className="mb-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Pick your homework
          </p>
          <div className="flex gap-2 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {homeworkList.slice(0, 14).map((h) => (
              <button
                key={h.id}
                onClick={() => pickHomework(h.id)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${
                  h.id === homeworkId
                    ? "bg-brand-600 text-white"
                    : "border border-slate-300 bg-white text-slate-700"
                }`}
              >
                {h.title} · {shortDate(h.assigned_date)}
              </button>
            ))}
          </div>
        </div>
      )}

      {kid && homework && homework.details && (
        <div className="mb-3 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-brand-900">
          <span className="font-semibold">About this homework:</span> {homework.details}
        </div>
      )}

      {kid && homeworkList.length === 0 && (
        <p className="text-slate-500">No homework yet. Ask a parent to add some.</p>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto py-2">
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
          disabled={loading || homework === null}
          className="rounded-full bg-brand-600 px-5 py-3 font-medium text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </main>
  );
}