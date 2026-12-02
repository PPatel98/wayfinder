"use client";

import { useEffect, useState } from "react";

import { Homework, Summary, todayLocal, useApiFetch } from "@/lib/api";

export type DayHomework = Homework & { subject?: string | null };

const SUMMARY_HEADINGS = [
  "what they worked on",
  "what went well",
  "where they struggled",
  "suggested next step",
];

// Shows the summary text, with the four section headings in bold
function SummaryText({ text }: { text: string }) {
  return (
    <div className="space-y-1">
      {text.split("\n").map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        const clean = trimmed.replace(/[*:]/g, "").trim().toLowerCase();
        if (SUMMARY_HEADINGS.includes(clean)) {
          return (
            <p key={i} className="pt-3 font-semibold text-brand-900 first:pt-0">
              {trimmed.replace(/[*:]/g, "").trim()}
            </p>
          );
        }
        return <p key={i}>{trimmed}</p>;
      })}
    </div>
  );
}

// "2026-11-20" -> "Friday, Nov 20" (or "Today, Friday, Nov 20")
function prettyDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const label = new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  return iso === todayLocal() ? `Today, ${label}` : label;
}

export default function DayCard({
  kidId,
  date,
  items,
}: {
  kidId: number;
  date: string;
  items: DayHomework[];
}) {
  const { apiFetch, ready } = useApiFetch();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Load the newest saved summary for this day, if there is one
  useEffect(() => {
    if (!ready) return;
    apiFetch(`/kids/${kidId}/summary?date=${date}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Summary | null) => setSummary(data))
      .catch(() => {});
  }, [kidId, date, apiFetch, ready]);

  async function generate() {
    setLoading(true);
    setMessage("");
    try {
      const res = await apiFetch(`/kids/${kidId}/summary?date=${date}`, {
        method: "POST",
      });
      if (res.status === 400) {
        setMessage("No chat yet for this day, so there is nothing to summarize.");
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
        <p className="font-semibold text-slate-800">{prettyDate(date)}</p>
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

      <ul className="mt-3 space-y-2">
        {items.map((hw) => (
          <li key={hw.id} className="text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {hw.subject && (
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-900">
                  {hw.subject}
                </span>
              )}
              <span className="font-medium text-slate-800">{hw.title}</span>
            </div>
            {hw.details && <p className="mt-0.5 text-slate-500">{hw.details}</p>}
          </li>
        ))}
      </ul>

      {message && <p className="mt-2 text-sm text-red-600">{message}</p>}

      {summary && (
        <div className="mt-3 rounded-xl bg-brand-50 p-3 text-sm text-slate-800">
          <SummaryText text={summary.content} />
          <p className="mt-3 text-xs text-slate-400">
            Written {new Date(summary.created_at).toLocaleString()}
          </p>
        </div>
      )}
    </li>
  );
}