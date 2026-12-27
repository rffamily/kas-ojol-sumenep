"use client";

import { useActionState } from "react";
import type { FormState } from "../actions";
import { approveProofAction, rejectProofAction } from "./actions";

const initial: FormState = {};

export default function ReviewButtons({ id }: { id: number }) {
  const [approve, approveAction, approving] = useActionState(approveProofAction, initial);
  const [reject, rejectAction, rejecting] = useActionState(rejectProofAction, initial);
  const message = approve.error ?? reject.error;
  const done = approve.ok ?? reject.ok;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <form action={approveAction}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" disabled={approving || rejecting || !!done} className="btn-small">
            {approving ? "Mencatat..." : "Setujui dan catat"}
          </button>
        </form>
        <form action={rejectAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={id} />
          <label className="text-xs opacity-70">
            Alasan tolak (boleh kosong)
            <input name="alasan" maxLength={200} className="field mt-1 !py-1 text-xs" />
          </label>
          <button type="submit" disabled={approving || rejecting || !!done} className="btn-ghost">
            Tolak
          </button>
        </form>
      </div>
      {message ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {message}
        </p>
      ) : null}
      {done ? <p className="text-xs text-emerald-700 dark:text-emerald-400">{done}</p> : null}
    </div>
  );
}
