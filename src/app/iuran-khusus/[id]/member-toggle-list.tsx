"use client";

import { useState } from "react";
import ConfirmForm from "../../../components/ConfirmForm";
import SubmitButton from "../../../components/SubmitButton";
import { toggleSpecialPaidAction } from "../actions";

export type SpecialMember = { id: number; nama: string; isPaid: boolean };

/** Daftar anggota untuk satu iuran khusus, dengan pencarian nama. */
export default function MemberToggleList({ contributionId, members, canMutate }: { contributionId: number; members: SpecialMember[]; canMutate: boolean }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle ? members.filter((m) => m.nama.toLowerCase().includes(needle)) : members;

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        Cari nama anggota
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="field" />
      </label>
      {shown.length === 0 ? <p className="text-sm opacity-70">Tidak ada anggota yang cocok.</p> : null}
      <ul className="flex flex-col gap-2">
        {shown.map((m) => (
          <li key={m.id} className="card flex items-center justify-between gap-3 p-3">
            <span className="min-w-0 truncate text-sm">{m.nama}</span>
            {canMutate ? (
              <ConfirmForm action={toggleSpecialPaidAction} message={m.isPaid ? `Batalkan tanda bayar ${m.nama}?` : null}>
                <input type="hidden" name="contributionId" value={contributionId} />
                <input type="hidden" name="memberId" value={m.id} />
                <input type="hidden" name="paid" value={m.isPaid ? "0" : "1"} />
                <SubmitButton className={m.isPaid ? "btn-small" : "btn-ghost"}>{m.isPaid ? "✓ Sudah bayar" : "Tandai bayar"}</SubmitButton>
              </ConfirmForm>
            ) : (
              <span className={`badge ${m.isPaid ? "badge-ok" : "badge-muted"}`}>{m.isPaid ? "Sudah" : "Belum"}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
