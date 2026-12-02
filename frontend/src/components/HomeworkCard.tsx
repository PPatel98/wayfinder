"use client";

import { useEffect, useState } from "react";

import { Homework, Summary, useApiFetch } from "@/lib/api";

export default function HomeworkCard({ hw }: { hw: Homework }) {
  const { apiFetch, ready } = useApiFetch();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Load the newest saved summary, if there is one
  useEffect(() => {
    if (!ready) return;
    apiFetch(`/homework/${hw.id}/summary`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Summary | null) => setSummary(data))
      .catch(() => {});
  }, [hw.id, apiFetch, ready]);

  async function generate() {
    setLoading(true);
    setMessage("");
    try {
      const res = await apiFetch(`/homework/${hw.id}/summary`, {
        method: "POST",
      });
      if (res.status === 400) {
        setMessage("No chat yet for this homework, so there is nothing to summarize.");
        return;
      }
      if (!res.ok) throw new Error("failed");
      setSummary(await res.json());
    } catch {
      setMessage("Could not generate the summary. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-800">{hw.title}</p>
          <p className="text-sm text-slate-400">{hw.assigned_date}</p>
        </div>
        <button
          onClick={generate}
          disabled={loading}
          className="shrink-0 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {loading
            ? "Writing..."
            : summary
              ? "Regenerate summary"
              : "Generate summary"}
        </button>
      </div>

      {hw.details && <p className="mt-2 text-sm text-slate-600">{hw.details}</p>}

      {message && <p className="mt-2 text-sm text-red-600">{message}</p>}

      {summary && (
        <div className="mt-3 rounded-xl bg-brand-50 p-3 text-sm text-slate-800">
          <p className="whitespace-pre-wrap">{summary.content}</p>
          <p className="mt-2 text-xs text-slate-400">
            Written {new Date(summary.created_at).toLocaleString()}
          </p>
        </div>
      )}
    </li>
  );
}