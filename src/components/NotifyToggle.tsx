"use client";

import { useEffect, useState } from "react";
import { formatDateId } from "../lib/receipt";
import { NOTIFY_DAYS, NOTIFY_STORAGE_KEY, reminderNotification } from "../lib/notify";

type Native = (plugin: string, method: string, options: object) => Promise<{ granted?: boolean; enabled?: boolean }>;

function native(): Native | null {
  const cap = (window as unknown as { Capacitor?: { nativePromise?: Native } }).Capacitor;
  return cap?.nativePromise ?? null;
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(NOTIFY_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeEnabled(on: boolean) {
  try {
    localStorage.setItem(NOTIFY_STORAGE_KEY, on ? "1" : "0");
  } catch {
    /* abaikan */
  }
}

/** Pengingat iuran di aplikasi Android: notifikasi lokal tanggal 1, 10, dan 20 selama ada tunggakan. */
export default function NotifyToggle({ arrears, owed }: { arrears: number; owed: number }) {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function apply(call: Native) {
    const content = reminderNotification(arrears, owed, formatDateId(new Date()));
    if (!content) {
      await call("RfNotify", "cancel", {});
      return "lunas";
    }
    await call("RfNotify", "schedule", { ...content, days: NOTIFY_DAYS, hour: 9 });
    return "aktif";
  }

  useEffect(() => {
    const call = native();
    if (!call) return;
    setSupported(true);
    const enabled = readEnabled();
    setOn(enabled);
    if (!enabled) return;
    void call("RfNotify", "status", {})
      .then((s) => (s.granted ? apply(call) : null))
      .catch(() => setSupported(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrears, owed]);

  async function toggle() {
    const call = native();
    if (!call) return;
    setMessage(null);
    try {
      if (on) {
        await call("RfNotify", "cancel", {});
        writeEnabled(false);
        setOn(false);
        return;
      }
      let status = await call("RfNotify", "requestPermission", {});
      if (!status.granted) {
        await new Promise((r) => setTimeout(r, 2500));
        status = await call("RfNotify", "status", {});
      }
      if (!status.granted) {
        setMessage("Izin notifikasi belum diberikan. Izinkan di Pengaturan HP > Aplikasi > Kas Ojol Sumenep > Notifikasi.");
        return;
      }
      const result = await apply(call);
      writeEnabled(true);
      setOn(true);
      setMessage(result === "lunas" ? "Iuran Anda sudah lunas, pengingat akan aktif lagi bila ada tunggakan." : "Pengingat aktif: tanggal 1, 10, dan 20 pukul 09.00.");
    } catch {
      setMessage("Fitur ini butuh aplikasi versi terbaru. Perbarui aplikasi dulu.");
    }
  }

  if (!supported) return null;
  return (
    <section className="card flex flex-col gap-2 p-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Pengingat iuran</h2>
          <p className="text-xs opacity-70">Notifikasi tanggal 1, 10, dan 20 jika masih ada tunggakan.</p>
        </div>
        <button type="button" role="switch" aria-checked={on} onClick={() => void toggle()} className={on ? "btn-small" : "btn-ghost"}>
          {on ? "Aktif" : "Nonaktif"}
        </button>
      </div>
      {message ? (
        <p role="status" className="text-xs opacity-80">
          {message}
        </p>
      ) : null}
    </section>
  );
}
