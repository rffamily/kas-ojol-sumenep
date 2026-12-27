"use client";

import { useActionState } from "react";
import type { FormState } from "../actions";
import { markMemberExitAction, reactivateMemberAction } from "./actions";

const initial: FormState = {};

export default function ExitCard({ memberId, nama, isActive, exitDate, reason, today }: { memberId: number; nama: string; isActive: boolean; exitDate: string | null; reason: string | null; today: string }) {
  const [state, action, pending] = useActionState(markMemberExitAction, initial);
  if (!isActive) {
    return (
      <div className="card mt-4 flex flex-col gap-2 p-4 text-sm">
        <h2 className="font-semibold">Anggota tidak aktif</h2>
        {exitDate ? <p className="opacity-80">Keluar pada {exitDate}{reason ? `. Alasan: ${reason}` : ""}</p> : <p className="opacity-80">Belum ada catatan tanggal keluar.</p>}
        <form action={reactivateMemberAction}>
          <input type="hidden" name="id" value={memberId} />
          <button type="submit" className="btn-ghost w-full">
            Aktifkan kembali
          </button>
        </form>
      </div>
    );
  }
  return (
    <form action={action} className="card mt-4 flex flex-col gap-3 p-4">
      <h2 className="text-sm font-semibold">Anggota keluar atau pindah</h2>
      <p className="text-xs opacity-70">{nama} akan dinonaktifkan. Riwayat iuran tetap tersimpan dan bisa diaktifkan kembali.</p>
      <input type="hidden" name="id" value={memberId} />
      <label className="text-xs opacity-70">
        Tanggal keluar
        <input type="date" name="date" defaultValue={today} max={today} required className="field mt-1" />
      </label>
      <label className="text-xs opacity-70">
        Alasan (opsional)
        <input name="reason" maxLength={200} placeholder="Pindah kota, berhenti ojol, dll." className="field mt-1" />
      </label>
      {state.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn-ghost" disabled={pending}>
        {pending ? "Menyimpan..." : "Nonaktifkan anggota"}
      </button>
    </form>
  );
}
