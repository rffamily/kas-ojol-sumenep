"use client";

import { useActionState } from "react";
import type { FormState } from "../actions";
import { createSpecialAction } from "./actions";

const initial: FormState = {};

export default function CreateSpecialForm() {
  const [state, action, pending] = useActionState(createSpecialAction, initial);
  return (
    <form action={action} className="card flex flex-col gap-3 p-4">
      <h2 className="text-sm font-semibold">Buat iuran khusus</h2>
      <label className="text-xs opacity-70">
        Judul
        <input name="title" required maxLength={80} placeholder="Contoh: Santunan anggota sakit" className="field mt-1" />
      </label>
      <label className="text-xs opacity-70">
        Nominal per anggota (Rp)
        <input name="amount" inputMode="numeric" required placeholder="20000" className="field mt-1" />
      </label>
      {state.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Menyimpan..." : "Buat iuran"}
      </button>
    </form>
  );
}
