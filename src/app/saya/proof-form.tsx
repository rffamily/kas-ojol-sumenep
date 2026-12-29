"use client";

import { useActionState, useRef, useState } from "react";
import type { FormState } from "../actions";
import { MONTH_NAMES } from "../../lib/kas";
import { PROOF_PREFIX } from "../../lib/proof";
import { submitProofAction } from "./proof-actions";

const initial: FormState = {};

/** Kecilkan foto (sisi terpanjang 1000 px) menjadi data URL JPEG. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  for (const [side, quality] of [[1000, 0.7], [800, 0.55], [640, 0.45]] as const) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.startsWith(PROOF_PREFIX) && url.length < 380 * 1024 * 1.33) return url;
  }
  throw new Error("besar");
}

export default function ProofForm({ unpaidMonths, waitingMonths, year }: { unpaidMonths: number[]; waitingMonths: number[]; year: number }) {
  const [state, action, pending] = useActionState(submitProofAction, initial);
  const [photo, setPhoto] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    setLocalError(null);
    if (!file) return;
    try {
      setPhoto(await shrink(file));
    } catch {
      setPhoto("");
      setLocalError("Foto tidak bisa diproses. Coba foto lain.");
    }
  }

  const open = unpaidMonths.filter((m) => !waitingMonths.includes(m));
  const waiting = waitingMonths.map((m) => MONTH_NAMES[m - 1]).join(", ");
  if (open.length === 0) {
    return waiting ? (
      <p role="status" className="card p-4 text-sm">
        Bukti untuk {waiting} {year} sedang menunggu pemeriksaan bendahara.
      </p>
    ) : null;
  }
  return (
    <form action={action} className="card flex flex-col gap-3 p-4">
      <h2 className="text-sm font-semibold">Kirim bukti transfer</h2>
      <p className="text-xs opacity-70">Sudah transfer? Pilih bulan yang dibayar dan lampirkan foto bukti. Bendahara akan mencatatnya setelah memeriksa.</p>
      {waiting ? <p className="text-xs opacity-70">Sedang menunggu pemeriksaan: {waiting}.</p> : null}
      <fieldset className="grid grid-cols-3 gap-2">
        <legend className="mb-1 text-xs opacity-70">Bulan yang dibayar ({year})</legend>
        {open.map((m) => (
          <label key={m} className="flex min-h-[2.75rem] items-center gap-2 rounded-lg border border-[var(--border)] p-2 text-xs">
            <input type="checkbox" name="bulan" value={m} />
            {MONTH_NAMES[m - 1]}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-xs">
        Foto bukti transfer
        <input ref={fileRef} type="file" accept="image/*" onChange={(e) => void onFile(e.target.files?.[0])} className="min-h-[2.75rem] text-xs" />
      </label>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="Pratinjau bukti transfer" className="max-h-48 rounded-lg border border-[var(--border)] object-contain" />
      ) : null}
      <input type="hidden" name="foto" value={photo} />
      <label className="flex flex-col gap-1 text-xs">
        Catatan (opsional)
        <input name="catatan" maxLength={200} className="field" />
      </label>
      {localError || state.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {localError ?? state.error}
        </p>
      ) : null}
      {state.ok ? <p className="text-sm text-emerald-700 dark:text-emerald-400">{state.ok}</p> : null}
      <button type="submit" disabled={pending || !photo} className="btn">
        {pending ? "Mengirim..." : "Kirim bukti"}
      </button>
    </form>
  );
}
