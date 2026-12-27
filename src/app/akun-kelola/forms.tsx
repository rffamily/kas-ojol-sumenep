"use client";

import { useActionState } from "react";
import { ROLES } from "../../lib/constants";
import { ROLE_LABEL } from "../../lib/account";
import type { FormState } from "../actions";
import { createAccountAction, renameUsernameAction, resetPasswordAction } from "./actions";

const initial: FormState = {};

function Msg({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {state.error}
      </p>
    );
  }
  return state.ok ? <p className="text-sm text-emerald-700 dark:text-emerald-400">{state.ok}</p> : null;
}

export function CreateAccountForm() {
  const [state, action, pending] = useActionState(createAccountAction, initial);
  return (
    <form action={action} className="card flex flex-col gap-3 p-4">
      <h2 className="text-sm font-semibold">Tambah akun</h2>
      <label className="flex flex-col gap-1 text-sm">
        Nama lengkap
        <input name="name" required className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Username
        <input name="username" autoCapitalize="none" required className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Kata sandi awal (minimal 8 karakter)
        <input name="password" type="password" autoComplete="new-password" required className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Peran
        <select name="role" defaultValue="pengawas" className="field">
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </label>
      <Msg state={state} />
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Menyimpan..." : "Buat akun"}
      </button>
    </form>
  );
}

export function ResetPasswordForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initial);
  return (
    <form action={action} className="mt-2 flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
          Kata sandi baru
          <input name="password" type="password" autoComplete="new-password" required className="field" />
        </label>
        <button type="submit" disabled={pending} className="btn-ghost shrink-0">
          {pending ? "..." : "Ganti"}
        </button>
      </div>
      <Msg state={state} />
    </form>
  );
}

export function RenameUsernameForm({ id, username }: { id: number; username: string }) {
  const [state, action, pending] = useActionState(renameUsernameAction, initial);
  return (
    <form action={action} className="mt-2 flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <input name="username" defaultValue={username} autoCapitalize="none" required className="field" aria-label={`Username baru untuk ${username}`} />
        <button type="submit" disabled={pending} className="btn-ghost shrink-0">
          {pending ? "..." : "Ganti username"}
        </button>
      </div>
      <Msg state={state} />
    </form>
  );
}
