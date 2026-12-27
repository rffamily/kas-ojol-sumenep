"use client";

import { useActionState } from "react";
import type { FormState } from "../actions";
import { approveChangeAction, rejectChangeAction } from "./actions";

const initial: FormState = {};

export default function ReviewButtons({ id }: { id: number }) {
  const [approve, approveAction, approving] = useActionState(approveChangeAction, initial);
  const [reject, rejectAction, rejecting] = useActionState(rejectChangeAction, initial);
  const busy = approving || rejecting;
  const message = approve.error ?? reject.error;
  return (
    <div className="flex flex-col gap-2">
      <form action={approveAction}>
        <input type="hidden" name="id" value={id} />
        <button type="submit" disabled={busy} className="btn-small">
          {approving ? "Menyimpan..." : "Setujui"}
        </button>
      </form>
      <form action={rejectAction} className="flex items-end gap-2">
        <input type="hidden" name="id" value={id} />
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
          Alasan tolak (opsional)
          <input name="alasan" maxLength={200} className="field" />
        </label>
        <button type="submit" disabled={busy} className="btn-ghost">
          {rejecting ? "Menyimpan..." : "Tolak"}
        </button>
      </form>
      {message ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {message}
        </p>
      ) : null}
    </div>
  );
}
