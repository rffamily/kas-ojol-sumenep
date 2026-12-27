"use client";

import { useActionState, useState } from "react";
import { credentialMessage } from "../../../lib/member-account";
import { createBulkAccountsAction, type BulkState } from "../akun-actions";

const initial: BulkState = {};

export default function BulkAccounts({ waiting }: { waiting: number }) {
  const [state, action, pending] = useActionState(createBulkAccountsAction, initial);
  const [sent, setSent] = useState<number[]>([]);
  const left = state.remaining ?? waiting;

  return (
    <div className="flex flex-col gap-3">
      <form action={action}>
        <button type="submit" disabled={pending || left === 0} className="btn w-full">
          {pending ? "Membuat akun..." : left === 0 ? "Semua anggota sudah punya akun" : "Buat akun berikutnya"}
        </button>
      </form>
      {state.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}
      {state.ok ? <p className="text-sm text-emerald-700 dark:text-emerald-400">{state.ok}</p> : null}
      {state.created && state.created.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {state.created.map((c) => (
            <li key={c.memberId} className="card flex items-center justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {c.nomorUrut}. {c.nama}
                </p>
                <p className="text-xs opacity-70">
                  @{c.username} · {c.password}
                </p>
              </div>
              <a
                href={`https://wa.me/${c.whatsapp ?? ""}?text=${encodeURIComponent(credentialMessage(c.nama, c.username, c.password))}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setSent((s) => (s.includes(c.memberId) ? s : [...s, c.memberId]))}
                className={sent.includes(c.memberId) ? "btn-ghost shrink-0" : "btn-small shrink-0"}
              >
                {sent.includes(c.memberId) ? "Sudah dibuka" : "Kirim WA"}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
