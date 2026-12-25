"use client";

import { useState } from "react";

type Bridge = { nativePromise?: (plugin: string, method: string, options: object) => Promise<unknown> };

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Berkas tidak terbaca."));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  });
}

/** Rekap tahunan PDF: simpan ke perangkat atau bagikan ke WhatsApp. */
export default function RecapPdfButtons({ year }: { year: number }) {
  const [busy, setBusy] = useState<"simpan" | "whatsapp" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: "simpan" | "whatsapp") {
    setBusy(action);
    setMessage(null);
    const name = `rekap-kas-${year}.pdf`;
    try {
      const res = await fetch(`/api/ekspor/rekap-pdf?tahun=${year}`, { cache: "no-store" });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Gagal membuat rekap.");
      }
      const blob = await res.blob();
      const cap = (window as unknown as { Capacitor?: Bridge }).Capacitor;
      if (cap?.nativePromise) {
        const data = await blobToBase64(blob);
        if (action === "simpan") await cap.nativePromise("RfFile", "save", { data, mime: "application/pdf", name });
        else await cap.nativePromise("RfFile", "share", { data, mime: "application/pdf", name, text: "Rekap tahunan Kas Ojol Sumenep.", whatsapp: true });
        return;
      }
      const file = new File([blob], name, { type: "application/pdf" });
      const nav = navigator as Navigator & { canShare?: (d: object) => boolean };
      if (action === "whatsapp" && nav.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], text: "Rekap tahunan Kas Ojol Sumenep." });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setMessage("Rekap diunduh.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setMessage(err instanceof Error && err.message ? err.message : "Gagal. Coba lagi.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-small" disabled={busy !== null} onClick={() => void run("whatsapp")}>
          {busy === "whatsapp" ? "Menyiapkan..." : "Kirim rekap PDF"}
        </button>
        <button type="button" className="btn-ghost" disabled={busy !== null} onClick={() => void run("simpan")}>
          {busy === "simpan" ? "Menyiapkan..." : "Simpan PDF"}
        </button>
      </div>
      {message ? (
        <p role="status" className="text-xs opacity-80">
          {message}
        </p>
      ) : null}
    </div>
  );
}
