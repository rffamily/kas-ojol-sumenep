"use client";

import { deleteExpenseAction } from "./actions";

export default function DeleteExpenseButton({ expenseId, label }: { expenseId: number; label: string }) {
  return (
    <form
      action={deleteExpenseAction}
      onSubmit={(e) => {
        if (!window.confirm(`Hapus kas keluar ${label}? Tindakan ini tercatat di log audit.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="expenseId" value={expenseId} />
      <button type="submit" className="link-tap text-sm text-red-600 underline dark:text-red-400">
        Hapus
      </button>
    </form>
  );
}
