"use client";

import { useEffect, useRef, useState } from "react";

export type Bridge = { nativePromise?: (plugin: string, method: string, options: object) => Promise<unknown> };
export type Latest = { version: string; versionCode: number; url: string };
type Phase = "tawaran" | "mengunduh" | "siap" | "galat";

export function bridge(): Bridge | null {
  const cap = (window as unknown as { Capacitor?: Bridge }).Capacitor;
  return cap?.nativePromise ? cap : null;
}

/** Alur unduh dan pasang APK. Dipakai banner di atas halaman dan kartu versi di tab Akun. */
export default function UpdateFlow({ update, onClose, bare = false }: { update: Latest; onClose?: () => void; bare?: boolean }) {
  const [phase, setPhase] = useState<Phase>("tawaran");
  const [percent, setPercent] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearInterval(timer.current);
    },
    [],
  );

  async function install() {
    const native = bridge();
    if (!native) return;
    try {
      const r = (await native.nativePromise!("RfUpdate", "install", {})) as { needsPermission?: boolean };
      setNote(
        r.needsPermission
          ? "Izinkan pemasangan dari aplikasi ini di pengaturan yang terbuka, kembali ke sini, lalu ketuk Pasang lagi."
          : null,
      );
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Gagal membuka pemasang.");
    }
  }

  async function start() {
    const native = bridge();
    if (!native) return;
    setNote(null);
    setPhase("mengunduh");
    setPercent(0);
    try {
      await native.nativePromise!("RfUpdate", "start", { url: update.url });
    } catch (err) {
      setPhase("galat");
      setNote(err instanceof Error ? err.message : "Gagal memulai unduhan.");
      return;
    }
    if (timer.current) window.clearInterval(timer.current);
    timer.current = window.setInterval(async () => {
      try {
        const s = (await native.nativePromise!("RfUpdate", "status", {})) as {
          state: string;
          percent: number;
          message: string;
        };
        setPercent(s.percent);
        if (s.state === "ready") {
          if (timer.current) window.clearInterval(timer.current);
          setPhase("siap");
          void install();
        } else if (s.state === "error") {
          if (timer.current) window.clearInterval(timer.current);
          setPhase("galat");
          setNote(s.message || "Gagal mengunduh pembaruan.");
        }
      } catch {
        /* coba lagi pada putaran berikutnya */
      }
    }, 600);
  }

  return (
    <div className={bare ? "flex flex-col gap-2 text-sm" : "card mb-4 flex flex-col gap-2 p-3 text-sm"}>
      <div className="flex items-center justify-between gap-3">
        <span aria-hidden={phase === "mengunduh"}>
          {phase === "mengunduh"
            ? `Mengunduh versi ${update.version}... ${percent}%`
            : phase === "siap"
              ? `Versi ${update.version} siap dipasang.`
              : `Versi baru ${update.version} tersedia.`}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {phase === "tawaran" || phase === "galat" ? (
            <button type="button" className="btn-small" onClick={() => void start()}>
              {phase === "galat" ? "Coba lagi" : "Perbarui"}
            </button>
          ) : null}
          {phase === "siap" ? (
            <button type="button" className="btn-small" onClick={() => void install()}>
              Pasang
            </button>
          ) : null}
          {phase !== "mengunduh" && onClose ? (
            <button type="button" onClick={onClose} className="btn-ghost">
              Nanti
            </button>
          ) : null}
        </span>
      </div>
      {phase === "mengunduh" ? (
        <div
          role="progressbar"
          aria-label={`Mengunduh versi ${update.version}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 w-full overflow-hidden rounded-full"
          style={{ background: "var(--border)" }}
        >
          <div className="h-full rounded-full" style={{ width: `${percent}%`, background: "var(--accent)" }} />
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {phase === "mengunduh" ? "Sedang mengunduh pembaruan." : phase === "siap" ? "Pembaruan siap dipasang." : phase === "galat" ? "Pembaruan gagal." : ""}
      </p>
      {note ? (
        <p role="status" className="text-xs opacity-80">
          {note}
        </p>
      ) : null}
    </div>
  );
}
