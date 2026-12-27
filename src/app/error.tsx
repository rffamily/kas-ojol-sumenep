"use client";

import { useEffect } from "react";

/** Halaman galat yang ramah (menggantikan layar "Application error" bawaan). */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-bold">Halaman belum bisa dibuka</h1>
      <p className="text-sm opacity-70">Terjadi gangguan saat menampilkan halaman ini. Coba muat ulang. Bila masih gagal, perbarui browser atau coba lewat HP.</p>
      <div className="flex gap-2">
        <button type="button" onClick={reset} className="btn-small">
          Coba lagi
        </button>
        <a href="/" className="btn-ghost">
          Ke beranda
        </a>
      </div>
    </main>
  );
}
