/** Tampilan sementara saat halaman sedang diambil, agar ketukan menu terasa direspons. */
export default function Loading() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 px-4 text-center" style={{ paddingTop: "var(--sat)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={56} height={56} className="h-14 w-14 rounded-2xl motion-safe:animate-pulse" />
      <p role="status" className="text-sm opacity-70">
        Memuat...
      </p>
    </main>
  );
}
