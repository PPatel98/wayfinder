"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { API_URL } from "@/lib/api";

export default function JoinPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (res.status === 429) {
        setError("Too many tries. Wait a few minutes and try again.");
        return;
      }
      if (!res.ok) {
        setError("That code didn't work. Ask a parent for a new one.");
        return;
      }
      const data: { token: string } = await res.json();
      router.replace(`/k/${data.token}`);
    } catch {
      setError("Could not connect. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 pb-16">
      <div className="mb-6 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-brand-700">Wayfinder</h1>
        <p className="mt-2 text-slate-600">Type the code a parent gave you.</p>
      </div>
      <form
        onSubmit={submit}
        className="w-full max-w-xs space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-lg"
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="ABC-DEF"
          maxLength={7}
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-center text-2xl font-bold uppercase tracking-widest text-slate-900 placeholder-slate-300"
        />
        {error && <p className="text-center text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy || code.trim().length < 6}
          className="w-full rounded-lg bg-brand-600 px-4 py-3 font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          Go
        </button>
      </form>
    </main>
  );
}