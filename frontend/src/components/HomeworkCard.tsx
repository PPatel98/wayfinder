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
    <li className="rounded border border-gray-500 p-3">
      <p className="font-semibold">{hw.title}</p>
      <p className="text-sm text-gray-500">{hw.assigned_date}</p>
      {hw.details && <p className="mt-1 text-sm">{hw.details}</p>}

      <button
        onClick={generate}
        disabled={loading}
        className="mt-3 rounded bg-blue-600 px-3 py-1 text-sm text-white disabled:opacity-50"
      >
        {loading
          ? "Writing summary..."
          : summary
            ? "Regenerate summary"
            : "Generate summary"}
      </button>

      {message && <p className="mt-2 text-sm text-red-500">{message}</p>}

      {summary && (
        <div className="mt-3 rounded bg-gray-100 p-3 text-sm text-black">
          <p className="whitespace-pre-wrap">{summary.content}</p>
          <p className="mt-2 text-xs text-gray-500">
            Written {new Date(summary.created_at).toLocaleString()}
          </p>
        </div>
      )}
    </li>
  );
}