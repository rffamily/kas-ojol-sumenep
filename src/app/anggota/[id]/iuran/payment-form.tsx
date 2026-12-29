"use client";

import { useActionState, useRef } from "react";
import { MONTH_NAMES, MONTH_SHORT, shortAmount } from "../../../../lib/kas";
import type { FormState } from "../../../actions";
import { recordPaymentAction } from "../../iuran-actions";

const initial: FormState = {};

export default function PaymentForm({
  memberId,
  year,
  paid,
  defaultMonth,
  defaultAmount,
  today,
  firstMonth,
}: {
  memberId: number;
  year: number;
  paid: Record<number, number>;
  defaultMonth: number | null;
  defaultAmount: number;
  today: string;
  firstMonth: number;
}) {
  const [state, action, pending] = useActionState(recordPaymentAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const unpaid = MONTH_SHORT.filter((_, i) => i + 1 >= firstMonth && paid[i + 1] === undefined).length;

  function selectAllUnpaid() {
    formRef.current?.querySelectorAll<HTMLInputElement>('input[name="bulan"]').forEach((el) => {
      if (Number(el.value) >= firstMonth) el.checked = true;
    });
  }

  return (
    <form ref={formRef} action={action} className="card flex flex-col gap-4 p-5">
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="year" value={year} />

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Pilih bulan yang dibayar</legend>
        {unpaid > 1 ? (
          <button type="button" onClick={selectAllUnpaid} className="btn-ghost mb-2 w-full">
            Bayar di muka: pilih semua bulan yang belum lunas ({unpaid} bulan)
          </button>
        ) : null}
        {firstMonth > 1 ? (
          <p className="mb-2 text-xs opacity-70">Bulan bertanda &quot;-&quot; sebelum anggota bergabung, tidak ditagih.</p>
        ) : null}
        <div className="grid grid-cols-4 gap-2">
          {MONTH_SHORT.map((label, i) => {
            const month = i + 1;
            const paidAmount = paid[month];
            return paidAmount !== undefined ? (
              <div key={label} className="month-chip month-chip-paid py-2 opacity-70" title={`${MONTH_NAMES[i]} sudah lunas`}>
                <span className="text-[10px]">{label}</span>
                <span className="text-xs font-semibold">✓ {shortAmount(paidAmount)}</span>
              </div>
            ) : (
              <label key={label} className="month-chip min-h-[3.25rem] cursor-pointer py-2 has-[:checked]:border-2 has-[:checked]:border-[var(--accent)] has-[:checked]:bg-[var(--ok-bg)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--accent)]">
                <input type="checkbox" name="bulan" value={month} defaultChecked={month === defaultMonth} className="peer sr-only" />
                <span className="text-[10px] opacity-70">{label}</span>
                <span className="text-xs font-semibold peer-checked:hidden">{month < firstMonth ? "-" : "Pilih"}</span>
                <span className="hidden text-xs font-bold text-[var(--accent)] peer-checked:block">✓ Dipilih</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        Tanggal bayar
        <input name="tanggal" type="date" required defaultValue={today} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nominal per bulan (Rp)
        <input name="nominal" type="text" inputMode="numeric" required defaultValue={String(defaultAmount)} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Catatan (boleh dikosongkan)
        <input name="catatan" type="text" maxLength={200} className="field" />
      </label>

      {state.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Menyimpan..." : "Simpan iuran"}
      </button>
    </form>
  );
}
