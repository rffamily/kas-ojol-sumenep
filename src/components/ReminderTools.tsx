"use client";

import { useEffect, useState } from "react";

type Bridge = { nativePromise?: (plugin: string, method: string, options: object) => Promise<unknown> };
export type ReminderItem = { nomorUrut: number; nama: string; label: string; link: string | null };

/** Pengingat massal: kirim ke grup, atau ingatkan satu per satu berurutan. */
export default function ReminderTools({ groupText, items, dayKey }: { groupText: string; items: ReminderItem[]; dayKey: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<number[]>([]);
  const [skipped, setSkipped] = useState<number[]>([]);
  const [wizard, setWizard] = useState(false);

  const queue = items.filter((i) => i.link && !done.includes(i.nomorUrut));
  const current = queue[0] ?? null;
  const withLink = items.filter((i) => i.link).length;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(dayKey);
      if (raw) setDone(JSON.parse(raw) as number[]);
      const rawSkipped = localStorage.getItem(`${dayKey}-lewati`);
      if (rawSkipped) setSkipped(JSON.parse(rawSkipped) as number[]);
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }, [dayKey]);

  function mark(n: number, skip = false) {
    if (skip) {
      const nextSkipped = [...skipped, n];
      setSkipped(nextSkipped);
      try {
        localStorage.setItem(`${dayKey}-lewati`, JSON.stringify(nextSkipped));
      } catch {
        /* abaikan */
      }
    }
    const next = [...done, n];
    setDone(next);
    try {
      localStorage.setItem(dayKey, JSON.stringify(next));
    } catch {
      /* abaikan */
    }
  }

  async function shareGroup() {
    setMessage(null);
    const cap = (window as unknown as { Capacitor?: Bridge }).Capacitor;
    try {
      if (cap?.nativePromise) {
        await cap.nativePromise("RfFile", "shareText", { text: groupText, whatsapp: true });
        return;
      }
      if (navigator.share) {
        await navigator.share({ text: groupText });
        return;
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(groupText)}`, "_blank", "noopener");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setMessage("Gagal membagikan. Coba lagi.");
    }
  }

  async function copyGroup() {
    try {
      await navigator.clipboard.writeText(groupText);
      setMessage("Pesan grup disalin.");
    } catch {
      setMessage("Gagal menyalin.");
    }
  }

  function sendCurrent() {
    if (!current?.link) return;
    window.open(current.link, "_blank", "noopener,noreferrer");
    mark(current.nomorUrut);
  }

  return (
    <div className="card flex flex-col gap-3 p-4 text-sm">
      <h2 className="font-semibold">Pengingat massal</h2>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-small" onClick={() => void shareGroup()}>
          Kirim ke grup WhatsApp
        </button>
        <button type="button" className="btn-ghost" onClick={() => void copyGroup()}>
          Salin pesan grup
        </button>
        <button type="button" className="btn-ghost" onClick={() => setWizard((v) => !v)}>
          {wizard ? "Tutup ingatkan satu per satu" : "Ingatkan satu per satu"}
        </button>
      </div>
      {wizard ? (
        <div className="flex flex-col gap-2 rounded-lg border border-[var(--border)] p-3">
          <p className="text-xs opacity-70">
            WhatsApp dibuka hari ini: {done.length - skipped.length} dari {withLink} anggota. Dilewati: {skipped.length}.
          </p>
          {current ? (
            <>
              <p className="font-medium">
                {current.nomorUrut}. {current.nama}
              </p>
              <p className="text-xs opacity-70">{current.label}</p>
              <div className="flex gap-2">
                <button type="button" className="btn-small" onClick={sendCurrent}>
                  Buka WhatsApp
                </button>
                <button type="button" className="btn-ghost" onClick={() => mark(current.nomorUrut, true)}>
                  Lewati
                </button>
              </div>
            </>
          ) : (
            <p>Daftar hari ini sudah habis.</p>
          )}
        </div>
      ) : null}
      {message ? (
        <p role="status" className="text-xs opacity-80">
          {message}
        </p>
      ) : null}
    </div>
  );
}
