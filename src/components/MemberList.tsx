"use client";

import { useState } from "react";

export type MemberListRow = {
  id: number;
  nomorUrut: number;
  nama: string;
  months: number;
  owedText: string;
  bg: string | null;
  stripe: string | null;
  payHref: string | null;
};

/** Daftar anggota dengan kolom pencarian (nama atau nomor urut). */
export default function MemberList({ rows }: { rows: MemberListRow[] }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter((r) => r.nama.toLowerCase().includes(needle) || String(r.nomorUrut) === needle)
    : rows;

  return (
    <>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Cari nama atau nomor anggota"
        aria-label="Cari anggota"
        className="field mt-3"
      />
      {needle ? <p className="mt-1 text-xs opacity-70">{shown.length} anggota ditemukan</p> : null}
      <ul className="mt-2 flex flex-col gap-1">
        {shown.map((m) => (
          <li
            key={m.id}
            className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm"
            style={m.bg ? { background: m.bg, borderLeft: `4px solid ${m.stripe}` } : { borderLeft: "4px solid transparent" }}
          >
            <span className="min-w-0 truncate">
              {m.nomorUrut}. {m.nama}
            </span>
            {m.months > 0 ? (
              <span className="flex shrink-0 items-center gap-2 text-xs font-semibold">
                {m.months} bln · {m.owedText}
                {m.payHref ? (
                  <a href={m.payHref} target="_blank" rel="noopener noreferrer" className="btn-small">
                    Bayar
                  </a>
                ) : null}
              </span>
            ) : (
              <span className="shrink-0 text-xs opacity-70">Lunas</span>
            )}
          </li>
        ))}
      </ul>
      {shown.length === 0 ? <p className="mt-2 text-sm opacity-70">Tidak ada anggota yang cocok.</p> : null}
    </>
  );
}
