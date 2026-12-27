"use client";

import { useEffect, useState } from "react";
import { LOCK_KEY, UNLOCKED_KEY } from "../lib/app-lock";

type Bridge = { nativePromise?: (plugin: string, method: string, options: object) => Promise<unknown> };

/** Saklar kunci aplikasi (sidik jari / PIN HP). Hanya tampil di aplikasi Android. */
export default function LockToggle() {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const cap = (window as unknown as { Capacitor?: Bridge }).Capacitor;
    if (!cap?.nativePromise) return;
    cap
      .nativePromise("RfBiometric", "isAvailable", {})
      .then((r) => {
        setSupported(Boolean((r as { available?: boolean }).available));
        try {
          setEnabled(localStorage.getItem(LOCK_KEY) === "1");
        } catch {
          setEnabled(false);
        }
      })
      .catch(() => setSupported(false));
  }, []);

  if (!supported) return null;

  async function toggle() {
    const cap = (window as unknown as { Capacitor?: Bridge }).Capacitor;
    setBusy(true);
    setMessage(null);
    try {
      // Harus lolos verifikasi dulu, baik saat mengaktifkan maupun mematikan.
      await cap!.nativePromise!("RfBiometric", "authenticate", {
        title: enabled ? "Nonaktifkan kunci aplikasi" : "Aktifkan kunci aplikasi",
      });
      const next = !enabled;
      try {
        if (next) {
          localStorage.setItem(LOCK_KEY, "1");
          sessionStorage.setItem(UNLOCKED_KEY, "1");
        } else {
          localStorage.removeItem(LOCK_KEY);
        }
      } catch {
        throw new Error("Pengaturan tidak bisa disimpan.");
      }
      setEnabled(next);
      setMessage(next ? "Kunci aplikasi aktif." : "Kunci aplikasi dinonaktifkan.");
    } catch (err) {
      setMessage(err instanceof Error && err.message === "Pengaturan tidak bisa disimpan." ? err.message : "Verifikasi dibatalkan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card flex flex-col gap-2 p-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Kunci aplikasi</p>
          <p className="text-xs opacity-70">Minta sidik jari atau PIN HP saat aplikasi dibuka.</p>
        </div>
        <button type="button" role="switch" aria-checked={enabled} aria-label="Kunci aplikasi" className={enabled ? "btn-small" : "btn-ghost"} disabled={busy} onClick={() => void toggle()}>
          {busy ? "Memeriksa..." : enabled ? "Aktif" : "Nonaktif"}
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
