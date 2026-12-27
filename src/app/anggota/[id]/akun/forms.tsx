"use client";

import { useActionState, useState } from "react";
import { credentialMessage, generatePassword } from "../../../../lib/member-account";
import { createMemberAccountAction, resetMemberPasswordAction, type AccountFormState } from "../../akun-actions";

const initial: AccountFormState = {};

function waHref(number: string | null, text: string): string {
  return `https://wa.me/${number ?? ""}?text=${encodeURIComponent(text)}`;
}

function Result({ state, number, nama, username, password }: { state: AccountFormState; number: string | null; nama: string; username: string; password: string }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {state.error}
      </p>
    );
  }
  if (!state.ok) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-emerald-700 dark:text-emerald-400">{state.ok}</p>
      <a href={waHref(number, credentialMessage(nama, username, password))} target="_blank" rel="noopener noreferrer" className="btn text-center">
        Kirim ke WhatsApp anggota
      </a>
      {number ? null : <p className="text-xs opacity-70">Nomor WhatsApp anggota belum diisi; pilih kontaknya sendiri di WhatsApp.</p>}
    </div>
  );
}

export function CreateMemberAccountForm({ memberId, nama, number, suggestedUsername }: { memberId: number; nama: string; number: string | null; suggestedUsername: string }) {
  const [state, action, pending] = useActionState(createMemberAccountAction, initial);
  const [username, setUsername] = useState(suggestedUsername);
  const [password, setPassword] = useState(() => generatePassword());
  return (
    <form action={action} className="card flex flex-col gap-3 p-4">
      <h2 className="text-sm font-semibold">Buat akun untuk {nama}</h2>
      <input type="hidden" name="memberId" value={memberId} />
      <label className="text-xs opacity-70">
        Username
        <input name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" required className="field mt-1" />
      </label>
      <label className="text-xs opacity-70">
        Kata sandi awal
        <input name="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="field mt-1" />
      </label>
      <button type="button" className="btn-ghost" onClick={() => setPassword(generatePassword())}>
        Acak kata sandi lagi
      </button>
      <Result state={state} number={number} nama={nama} username={username} password={password} />
      <button type="submit" disabled={pending || !!state.ok} className="btn">
        {pending ? "Menyimpan..." : "Buat akun"}
      </button>
    </form>
  );
}

export function ResetMemberPasswordForm({ memberId, nama, number, username }: { memberId: number; nama: string; number: string | null; username: string }) {
  const [state, action, pending] = useActionState(resetMemberPasswordAction, initial);
  const [password, setPassword] = useState(() => generatePassword());
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Ganti kata sandi akun @${username}? Sandi lama tidak bisa dipakai lagi.`)) e.preventDefault();
      }}
      className="card flex flex-col gap-3 p-4"
    >
      <h2 className="text-sm font-semibold">Ganti kata sandi (lupa sandi)</h2>
      <input type="hidden" name="memberId" value={memberId} />
      <label className="text-xs opacity-70">
        Kata sandi baru
        <input name="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} className="field mt-1" />
      </label>
      <Result state={state} number={number} nama={nama} username={username} password={password} />
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Menyimpan..." : "Ganti kata sandi"}
      </button>
    </form>
  );
}
