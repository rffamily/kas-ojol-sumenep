"use client";

import Link from "next/link";
import { useActionState } from "react";
import { EXPENSE_CATEGORIES } from "../../lib/ledger";
import type { FormState } from "../actions";
import { createExpenseAction, updateExpenseAction } from "./actions";

type ExpenseValues = {
  id: number;
  expenseDate: string;
  category: string;
  description: string | null;
  amount: number;
};

const initial: FormState = {};

export default function ExpenseForm({ expense, today }: { expense?: ExpenseValues; today: string }) {
  const [state, action, pending] = useActionState(expense ? updateExpenseAction : createExpenseAction, initial);

  return (
    <form action={action} className="card flex flex-col gap-4 p-6">
      {expense ? <input type="hidden" name="id" value={expense.id} /> : null}
      <label className="flex flex-col gap-1 text-sm">
        Tanggal
        <input name="tanggal" type="date" required defaultValue={expense?.expenseDate ?? today} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Kategori
        <select name="kategori" defaultValue={expense?.category ?? EXPENSE_CATEGORIES[0]} className="field">
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Keterangan (boleh dikosongkan)
        <input name="keterangan" type="text" maxLength={200} defaultValue={expense?.description ?? ""} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nominal (Rp)
        <input
          name="nominal"
          type="text"
          inputMode="numeric"
          required
          defaultValue={expense ? String(expense.amount) : ""}
          className="field"
        />
      </label>
      {state.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Menyimpan..." : "Simpan"}
      </button>
      <Link href="/riwayat" className="link-tap text-center text-sm underline">
        Batal
      </Link>
    </form>
  );
}
