"use client";

/** Galat di tingkat paling atas (tata letak): tampilkan pesan sederhana, tanpa bergantung pada gaya aplikasi. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="id">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "1.25rem" }}>Aplikasi belum bisa dibuka</h1>
          <p style={{ opacity: 0.7, fontSize: "0.9rem" }}>Coba muat ulang halaman. Bila masih gagal, perbarui browser atau coba lewat HP.</p>
          <button type="button" onClick={reset} style={{ marginTop: "0.75rem", padding: "0.5rem 1rem" }}>
            Coba lagi
          </button>
        </div>
      </body>
    </html>
  );
}
