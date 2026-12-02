"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import DayCard, { DayHomework } from "@/components/DayCard";
import Modal from "@/components/Modal";
import KidLinkModal from "@/components/KidLinkModal";
import { KID_MODE_KEY, Kid, todayLocal, useApiFetch } from "@/lib/api";

const inputClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const primaryBtn =
  "rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700 disabled:opacity-50";
const secondaryBtn =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";

export default function ParentPage() {
  const { apiFetch, ready } = useApiFetch();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [kids, setKids] = useState<Kid[]>([]);
  const [kidId, setKidId] = useState<number | null>(null);
  const [homework, setHomework] = useState<DayHomework[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Pop-ups
  const [pinOpen, setPinOpen] = useState(false);
  const [kidOpen, setKidOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  // New kid form
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [grade, setGrade] = useState("");

  // New homework form
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");

  // Parent PIN
  const [hasPin, setHasPin] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [pinMsg, setPinMsg] = useState("");

  // If kid mode is on, the parent page is off limits: go back to the kid chat
  useEffect(() => {
    if (localStorage.getItem(KID_MODE_KEY)) router.replace("/kid");
    else setChecked(true);
  }, [router]);

  // Does this parent have a PIN yet?
  useEffect(() => {
    if (!ready) return;
    apiFetch("/parent/pin")
      .then((res) => res.json())
      .then((data: { has_pin: boolean }) => setHasPin(data.has_pin))
      .catch(() => {});
  }, [apiFetch, ready]);

  // Load kids once when the page opens and the login is ready
  useEffect(() => {
    if (!ready) return;
    apiFetch("/kids")
      .then((res) => {
        if (!res.ok) throw new Error("failed");
        return res.json();
      })
      .then((data: Kid[]) => {
        setKids(data);
        if (data.length > 0) setKidId(data[0].id);
      })
      .catch(() => setError("Could not reach the backend."));
  }, [apiFetch, ready]);

  // Load homework whenever the selected kid changes
  useEffect(() => {
    if (kidId === null || !ready) return;
    apiFetch(`/kids/${kidId}/homework`)
      .then((res) => {
        if (!res.ok) throw new Error("failed");
        return res.json();
      })
      .then((data: DayHomework[]) => setHomework(data))
      .catch(() => setError("Could not load homework."));
  }, [kidId, apiFetch, ready]);

  function showNotice(text: string) {
    setNotice(text);
    setTimeout(() => setNotice(""), 4000);
  }

  function openPinDialog() {
    setPinMsg("");
    setNewPin("");
    setCurrentPin("");
    setPinOpen(true);
  }

  async function savePin(e: FormEvent) {
    e.preventDefault();
    setPinMsg("");
    const res = await apiFetch("/parent/pin", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: newPin, current_pin: currentPin || null }),
    });
    if (res.ok) {
      setHasPin(true);
      setPinOpen(false);
      showNotice("PIN saved.");
    } else if (res.status === 403) {
      setPinMsg("Current PIN is wrong.");
    } else {
      setPinMsg("PIN must be exactly 4 digits.");
    }
  }

  function openKidMode() {
    if (kidId === null) return;
    localStorage.setItem(KID_MODE_KEY, String(kidId));
    router.push("/kid");
  }

  async function createKid(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await apiFetch("/kids", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          age: Number(age),
          grade: grade.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("bad request");
      const kid: Kid = await res.json();
      setKids([...kids, kid]);
      setKidId(kid.id);
      setHomework([]);
      setName("");
      setAge("");
      setGrade("");
      setKidOpen(false);
      showNotice(`${kid.name} added.`);
    } catch {
      setError("Could not save the kid. Check the name, and that the age is between 4 and 18.");
      setKidOpen(false);
    }
  }

  async function createHomework(e: FormEvent) {
    e.preventDefault();
    if (kidId === null) return;
    setError("");
    try {
      const res = await apiFetch(`/kids/${kidId}/homework`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim() || null,
          details: details.trim() || null,
          assigned_date: todayLocal(),
        }),
      });
      if (!res.ok) throw new Error("bad request");
      const hw: DayHomework = await res.json();
      setHomework([hw, ...homework]);
      setTitle("");
      setSubject("");
      setDetails("");
    } catch {
      setError("Could not save the homework.");
    }
  }

  const selectedKid = kids.find((k) => k.id === kidId);

  // Group homework by day, newest day first; items within a day in the order posted
  const days = Array.from(new Set(homework.map((h) => h.assigned_date))).sort((a, b) =>
    b.localeCompare(a),
  );

  if (!checked) return null;

  return (
    <main className="mx-auto w-full max-w-screen-2xl px-4 pb-10">
      {/* Top bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">Parent dashboard</h1>
        <div className="flex gap-2">
          <button onClick={() => setKidOpen(true)} className={secondaryBtn}>
            + Add kid
          </button>
          <button onClick={openPinDialog} className={secondaryBtn}>
            {hasPin ? "Change PIN" : "Set PIN"}
          </button>
        </div>
      </div>

      {error && <p className="mb-4 text-red-600">{error}</p>}
      {notice && (
        <p className="mb-4 rounded-lg bg-brand-100 px-3 py-2 text-sm text-brand-900">
          {notice}
        </p>
      )}

      {kids.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="mb-4 text-slate-600">Add your first kid to get started.</p>
          <button onClick={() => setKidOpen(true)} className={primaryBtn}>
            + Add kid
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          {/* Left: daily actions */}
          <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
                Kid
              </h2>
              <div className="mb-3 flex flex-wrap gap-2">
                {kids.map((k) => (
                  <button
                    key={k.id}
                    onClick={() => {
                      setKidId(k.id);
                      setHomework([]);
                    }}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium ${
                      k.id === kidId
                        ? "bg-brand-600 text-white"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {k.name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={openKidMode}
                disabled={!hasPin}
                className="w-full rounded-lg bg-accent-500 px-4 py-2 font-medium text-white hover:bg-accent-600 disabled:opacity-50"
              >
                Open kid mode for {selectedKid?.name}
              </button>
              {!hasPin && (
                <p className="mt-2 text-sm text-slate-500">
                  Set a PIN (top right) to enable kid mode.
                </p>
              )}
              <button
                type="button"
                onClick={() => setLinkOpen(true)}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Link for {selectedKid?.name}&apos;s own device
              </button>
            </div>

            <form
              onSubmit={createHomework}
              className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                Add today&apos;s homework
              </h2>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title, for example Fractions worksheet"
                required
                className={`${inputClass} w-full`}
              />
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                list="subject-options"
                placeholder="Subject (optional), for example Math"
                className={`${inputClass} w-full`}
              />
              <datalist id="subject-options">
                <option value="Math" />
                <option value="Reading" />
                <option value="Writing" />
                <option value="Spelling" />
                <option value="Science" />
                <option value="Social studies" />
              </datalist>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Details (optional)"
                rows={3}
                className={`${inputClass} w-full`}
              />
              <button type="submit" className={`${primaryBtn} w-full`}>
                Add for {selectedKid?.name}
              </button>
              <p className="text-xs text-slate-400">
                Add one item per assignment. {selectedKid?.name} can ask about any of
                today&apos;s items in one chat.
              </p>
            </form>
          </aside>

          {/* Right: one card per day, with that day's homework and summary */}
          <section>
            <h2 className="mb-3 text-lg font-semibold text-slate-800">
              {selectedKid?.name}&apos;s homework and summaries
            </h2>
            <ul className="space-y-3">
              {days.map((day) => (
                <DayCard
                  key={`${kidId}-${day}`}
                  kidId={kidId as number}
                  date={day}
                  items={homework
                    .filter((h) => h.assigned_date === day)
                    .sort((a, b) => a.id - b.id)}
                />
              ))}
              {days.length === 0 && (
                <li className="text-slate-500">No homework posted yet.</li>
              )}
            </ul>
          </section>
        </div>
      )}
      
      {linkOpen && selectedKid && (
        <KidLinkModal kid={selectedKid} onClose={() => setLinkOpen(false)} />
      )}

      {/* Pop-up: PIN */}
      {pinOpen && (
        <Modal title={hasPin ? "Change PIN" : "Set a PIN"} onClose={() => setPinOpen(false)}>
          <form onSubmit={savePin} className="space-y-3">
            <p className="text-sm text-slate-500">
              The PIN lets you leave kid mode. Kids won&apos;t be able to get back to this page
              without it.
            </p>
            {hasPin && (
              <input
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="Current PIN"
                className={`${inputClass} w-full`}
              />
            )}
            <input
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder={hasPin ? "New PIN" : "Choose a 4-digit PIN"}
              autoFocus
              className={`${inputClass} w-full`}
            />
            {pinMsg && <p className="text-sm text-red-600">{pinMsg}</p>}
            <button type="submit" className={`${primaryBtn} w-full`}>
              {hasPin ? "Change PIN" : "Set PIN"}
            </button>
          </form>
        </Modal>
      )}

      {/* Pop-up: add kid */}
      {kidOpen && (
        <Modal title="Add a kid" onClose={() => setKidOpen(false)}>
          <form onSubmit={createKid} className="space-y-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
              required
              autoFocus
              className={`${inputClass} w-full`}
            />
            <div className="flex gap-2">
              <input
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Age"
                type="number"
                min={4}
                max={18}
                required
                className={`${inputClass} w-24`}
              />
              <input
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                placeholder="Grade (optional)"
                className={`${inputClass} flex-1`}
              />
            </div>
            <button type="submit" className={`${primaryBtn} w-full`}>
              Add kid
            </button>
          </form>
        </Modal>
      )}
    </main>
  );
}