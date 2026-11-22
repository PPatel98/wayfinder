"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import HomeworkCard from "@/components/HomeworkCard";
import { Homework, KID_MODE_KEY, Kid, todayLocal, useApiFetch } from "@/lib/api";

const inputClass =
  "rounded border border-gray-400 bg-white p-2 text-black placeholder-gray-500";
const buttonClass = "rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50";

export default function ParentPage() {
  const { apiFetch, ready } = useApiFetch();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [kids, setKids] = useState<Kid[]>([]);
  const [kidId, setKidId] = useState<number | null>(null);
  const [homework, setHomework] = useState<Homework[]>([]);
  const [error, setError] = useState("");

  // New kid form
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [grade, setGrade] = useState("");

  // New homework form
  const [title, setTitle] = useState("");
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
      .then((data: Homework[]) => setHomework(data))
      .catch(() => setError("Could not load homework."));
  }, [kidId, apiFetch, ready]);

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
      setNewPin("");
      setCurrentPin("");
      setPinMsg("PIN saved.");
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
    } catch {
      setError("Could not save the kid. Check the name, and that the age is between 4 and 18.");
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
          details: details.trim() || null,
          assigned_date: todayLocal(),
        }),
      });
      if (!res.ok) throw new Error("bad request");
      const hw: Homework = await res.json();
      setHomework([hw, ...homework]); // newest first
      setTitle("");
      setDetails("");
    } catch {
      setError("Could not save the homework.");
    }
  }

  const selectedKid = kids.find((k) => k.id === kidId);

  if (!checked) return null;

  return (
    <main className="mx-auto max-w-2xl space-y-8 p-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">Wayfinder: Parent</h1>
      </div>
      {error && <p className="text-red-500">{error}</p>}

      <section>
        <h2 className="mb-2 text-lg font-semibold">Parent PIN</h2>
        <form onSubmit={savePin} className="flex flex-wrap items-center gap-2">
          {hasPin && (
            <input
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="Current PIN"
              className={`${inputClass} w-32`}
            />
          )}
          <input
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            type="password"
            inputMode="numeric"
            maxLength={4}
            placeholder={hasPin ? "New PIN" : "Choose a 4-digit PIN"}
            className={`${inputClass} w-48`}
          />
          <button type="submit" className={buttonClass}>
            {hasPin ? "Change PIN" : "Set PIN"}
          </button>
          {pinMsg && <span className="text-sm">{pinMsg}</span>}
        </form>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Add a kid</h2>
        <form onSubmit={createKid} className="flex flex-wrap gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name"
            required
            className={`${inputClass} flex-1`}
          />
          <input
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="Age"
            type="number"
            min={4}
            max={18}
            required
            className={`${inputClass} w-20`}
          />
          <input
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            placeholder="Grade (optional)"
            className={`${inputClass} w-40`}
          />
          <button type="submit" className={buttonClass}>
            Add
          </button>
        </form>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Homework</h2>
        {kids.length === 0 ? (
          <p className="text-gray-500">Add a kid first.</p>
        ) : (
          <>
            <label className="mb-3 block">
              <span className="mr-2">Kid:</span>
              <select
                value={kidId ?? ""}
                onChange={(e) => {
                  setKidId(Number(e.target.value));
                  setHomework([]);
                }}
                className={inputClass}
              >
                {kids.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} (age {k.age})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={openKidMode}
              disabled={!hasPin}
              className={`${buttonClass} mb-4`}
            >
              Open kid mode for {selectedKid?.name}
            </button>
            {!hasPin && (
              <p className="mb-4 text-sm text-gray-500">Set a PIN above to enable kid mode.</p>
            )}

            <form onSubmit={createHomework} className="mb-4 space-y-2">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title, for example Fractions worksheet"
                required
                className={`${inputClass} w-full`}
              />
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Details (optional)"
                rows={3}
                className={`${inputClass} w-full`}
              />
              <button type="submit" className={buttonClass}>
                Post homework for {selectedKid?.name}
              </button>
            </form>

            <ul className="space-y-2">
              {homework.map((hw) => (
                <HomeworkCard key={hw.id} hw={hw} />
              ))}
              {homework.length === 0 && (
                <li className="text-gray-500">No homework posted yet.</li>
              )}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}