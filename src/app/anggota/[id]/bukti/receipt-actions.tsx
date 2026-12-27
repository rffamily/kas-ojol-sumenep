"use client";

import { useState } from "react";

export default function ReceiptActions({ text, waUrl }: { text: string; waUrl: string | null }) {
  const [copied, setCopied] = useState<"ok" | "gagal" | null>(null);

  async function copy() {
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      ok = document.execCommand("copy");
      area.remove();
    }
    setCopied(ok ? "ok" : "gagal");
    window.setTimeout(() => setCopied(null), ok ? 2000 : 5000);
  }

  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={copy} className="btn">
        {copied === "ok" ? "Tersalin!" : "Salin Bukti WA"}
      </button>
      {copied === "gagal" ? (
        <p role="alert" className="text-center text-xs text-red-600 dark:text-red-400">
          Gagal menyalin. Tekan lama teks di atas, lalu pilih Salin.
        </p>
      ) : null}
      {waUrl ? (
        <a href={waUrl} target="_blank" rel="noopener noreferrer" className="btn text-center">
          Kirim WA
        </a>
      ) : (
        <p className="text-center text-xs opacity-70">Nomor WhatsApp anggota belum diisi, jadi tombol Kirim WA tidak tersedia.</p>
      )}
    </div>
  );
}
