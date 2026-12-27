"use client";

import { useEffect, useState } from "react";

/** Pengumuman dari pengurus. Bisa ditutup; muncul lagi bila pengumumannya diganti. */
export default function AnnouncementBanner({ text, by, at }: { text: string; by: string; at: string }) {
  const key = `kas-pengumuman-${at}`;
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(key) === "1") setHidden(true);
    } catch {
      /* abaikan */
    }
  }, [key]);

  if (hidden) return null;
  return (
    <div role="note" className="card flex flex-col gap-1 p-4 text-sm" style={{ borderLeft: "4px solid var(--accent)" }}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold opacity-80">Pengumuman pengurus</p>
        <button
          type="button"
          className="link-tap text-xs underline opacity-70"
          onClick={() => {
            try {
              localStorage.setItem(key, "1");
            } catch {
              /* abaikan */
            }
            setHidden(true);
          }}
        >
          Tutup
        </button>
      </div>
      <p className="whitespace-pre-line">{text}</p>
      {by ? <p className="text-xs opacity-70">{by}</p> : null}
    </div>
  );
}
