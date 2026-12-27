"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PLATFORM_LABEL } from "../../../lib/kas";
import type { Platform } from "../../../lib/constants";

type PickerMember = { id: number; nomorUrut: number; nama: string; platform: Platform };

export default function MemberPicker({ members, year }: { members: PickerMember[]; year: number }) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (needle ? members.filter((m) => m.nama.toLowerCase().includes(needle)) : members).slice(0, 40);
  }, [q, members]);

  return (
    <div className="flex flex-col gap-3">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Cari nama anggota"
        aria-label="Cari nama anggota"
        autoFocus
        className="field"
      />
      {matches.length === 0 ? (
        <p className="py-4 text-center text-sm opacity-70">Tidak ada anggota aktif yang cocok.</p>
      ) : (
        <ul className="card flex flex-col divide-y divide-[var(--border)]">
          {matches.map((m) => (
            <li key={m.id}>
              <Link
                href={`/kas-masuk/baru?anggota=${m.id}&tahun=${year}`}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <span className="min-w-0 truncate font-medium">
                  {m.nomorUrut}. {m.nama}
                </span>
                <span className="text-xs opacity-70">{PLATFORM_LABEL[m.platform]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
