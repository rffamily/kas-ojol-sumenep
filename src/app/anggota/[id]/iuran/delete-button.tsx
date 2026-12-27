"use client";

import { deletePaymentAction } from "../../iuran-actions";

export default function DeletePaymentButton({ paymentId, label }: { paymentId: number; label: string }) {
  return (
    <form
      action={deletePaymentAction}
      onSubmit={(e) => {
        if (!window.confirm(`Hapus iuran ${label}? Tindakan ini tercatat di log audit.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="paymentId" value={paymentId} />
      <button type="submit" className="link-tap text-sm text-red-600 underline dark:text-red-400">
        Hapus
      </button>
    </form>
  );
}
