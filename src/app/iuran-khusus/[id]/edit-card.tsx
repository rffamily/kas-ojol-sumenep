"use client";

import { useActionState } from "react";
import { formatRupiah } from "../../../lib/format";
import { validateSpecialInput } from "../../../lib/special-contribution";
import type { FormState } from "../../actions";
import { deleteSpecialAction, updateSpecialAction } from "../actions";

const initial: FormState = {};

/** Perbaiki salah ketik judul/nominal, atau hapus iuran yang belum ada pembayarnya. */
export default function EditSpecialCard({ id, title, amount, paidCount }: { id: number; title: string; amount: number; paidCount: number }) {
  const [state, action, pending] = useActionState(updateSpecialAction, initial);
  const [removeState, removeAction, removing] = useActionState(deleteSpecialAction, initial);
  const error = state.error ?? removeState.error;

  return (
    <details className="card p-4 text-sm">
      <summary className="min-h-[2.75rem] cursor-pointer content-center font-semibold">Ubah atau hapus iuran ini</summary>
      <div className="mt-3 flex flex-col gap-3">
        <form
          action={action}
          onSubmit={(e) => {
            const data = new FormData(e.currentTarget);
            const next = validateSpecialInput({ title: data.get("title"), amount: data.get("amount") });
            if (!next.ok || next.value.amount === amount || paidCount === 0) return;
            const question = `Ubah nominal ${formatRupiah(amount)} menjadi ${formatRupiah(next.value.amount)}? Catatan bayar ${paidCount} anggota ikut memakai nominal baru.`;
            if (!window.confirm(question)) e.preventDefault();
          }}
          className="flex flex-col gap-3"
        >
          <input type="hidden" name="id" value={id} />
          <label className="flex flex-col gap-1">
            Judul
            <input name="title" required maxLength={80} defaultValue={title} className="field" />
          </label>
          <label className="flex flex-col gap-1">
            Nominal per anggota (Rp)
            <input name="amount" required inputMode="numeric" defaultValue={String(amount)} className="field" />
          </label>
          <button type="submit" disabled={pending} className="btn">
            {pending ? "Menyimpan..." : "Simpan perubahan"}
          </button>
        </form>
        {paidCount === 0 ? (
          <form
            action={removeAction}
            onSubmit={(e) => {
              if (!window.confirm(`Hapus iuran khusus "${title}"? Tindakan ini tercatat di log audit.`)) e.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={id} />
            <button type="submit" disabled={removing} className="link-tap text-red-600 underline dark:text-red-400">
              {removing ? "Menghapus..." : "Hapus iuran"}
            </button>
          </form>
        ) : (
          <p className="text-xs opacity-70">Iuran yang sudah ada pembayarnya tidak bisa dihapus. Batalkan dulu semua tanda bayar.</p>
        )}
        {error ? (
          <p role="alert" className="text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}
        {state.ok ? <p className="text-emerald-700 dark:text-emerald-400">{state.ok}</p> : null}
      </div>
    </details>
  );
}
