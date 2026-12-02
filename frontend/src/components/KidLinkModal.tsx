"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

import Modal from "@/components/Modal";
import { Kid, useApiFetch } from "@/lib/api";

export default function KidLinkModal({
  kid,
  onClose,
}: {
  kid: Kid;
  onClose: () => void;
}) {
  const { apiFetch, ready } = useApiFetch();
  const [hasLink, setHasLink] = useState<boolean | null>(null);
  const [url, setUrl] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Does this device offer a share sheet (phones and tablets do)?
  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  // Is there already a link for this kid?
  useEffect(() => {
    if (!ready) return;
    apiFetch(`/kids/${kid.id}/access-link`)
      .then((res) => res.json())
      .then((data: { has_link: boolean }) => setHasLink(data.has_link))
      .catch(() => setError("Could not check the link."));
  }, [kid.id, apiFetch, ready]);

  async function makeLink() {
    setBusy(true);
    setError("");
    setCopied(false);
    setCode("");
    try {
      const res = await apiFetch(`/kids/${kid.id}/access-link`, { method: "POST" });
      if (!res.ok) throw new Error("failed");
      const data: { token: string } = await res.json();
      setUrl(`${window.location.origin}/k/${data.token}`);
      setHasLink(true);
    } catch {
      setError("Could not make the link.");
    } finally {
      setBusy(false);
    }
  }

  async function makeCode() {
    setBusy(true);
    setError("");
    setUrl("");
    try {
      const res = await apiFetch(`/kids/${kid.id}/join-code`, { method: "POST" });
      if (!res.ok) throw new Error("failed");
      const data: { code: string } = await res.json();
      setCode(data.code);
    } catch {
      setError("Could not make a code.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch(`/kids/${kid.id}/access-link`, { method: "DELETE" });
      if (!res.ok) throw new Error("failed");
      setUrl("");
      setCode("");
      setHasLink(false);
    } catch {
      setError("Could not turn off the link.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError("Could not copy. Select the link and copy it by hand.");
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: "Wayfinder",
        text: `${kid.name}'s homework helper`,
        url,
      });
    } catch {
      // The person closed the share sheet; nothing to do
    }
  }

  const joinAddress = typeof window !== "undefined" ? `${window.location.origin}/join` : "/join";

  return (
    <Modal title={`${kid.name}'s own device`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-slate-500">
          Get {kid.name} onto their own device. It goes straight to their chat, with no login
          and no access to anything else. Each kid has one device at a time: a new link or code
          stops the old one.
        </p>

        {url && (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3">
            <input
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-800"
            />
            <div className="flex gap-2">
              <button
                onClick={copy}
                className="flex-1 rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700"
              >
                {copied ? "Copied!" : "Copy link"}
              </button>
              {canShare && (
                <button
                  onClick={share}
                  className="flex-1 rounded-lg bg-accent-500 px-4 py-2 font-medium text-white hover:bg-accent-600"
                >
                  Share
                </button>
              )}
            </div>
            <div className="flex flex-col items-center gap-1">
              <div className="rounded-lg bg-white p-2 shadow-sm">
                <QRCodeSVG value={url} size={150} />
              </div>
              <p className="text-xs text-slate-400">
                Or scan this with the other device&apos;s camera.
              </p>
            </div>
            <p className="text-xs text-slate-400">
              Copy or share it now. For safety it can&apos;t be shown again. On an iPad or phone,
              tap Share, then Add to Home Screen, so it opens like an app.
            </p>
          </div>
        )}

        {code && (
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-center">
            <p className="text-sm text-slate-500">
              On {kid.name}&apos;s device, go to <span className="font-medium">{joinAddress}</span>{" "}
              and type:
            </p>
            <p className="text-4xl font-bold tracking-widest text-brand-700">{code}</p>
            <p className="text-xs text-slate-400">Works once, for 15 minutes.</p>
          </div>
        )}

        {!url && !code && hasLink === true && (
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
            A link is active for {kid.name}. Making a new one stops the old one working.
          </p>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button
            onClick={makeLink}
            disabled={busy || hasLink === null}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {hasLink ? "Make a new link" : "Make a link"}
          </button>
          <button
            onClick={makeCode}
            disabled={busy}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Get a short code
          </button>
          {hasLink && (
            <button
              onClick={turnOff}
              disabled={busy}
              className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              Turn off
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}