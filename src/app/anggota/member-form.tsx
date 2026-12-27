"use client";

import Link from "next/link";
import { useActionState } from "react";
import { PLATFORMS } from "../../lib/constants";
import { PLATFORM_LABEL } from "../../lib/kas";
import type { FormState } from "../actions";
import { createMemberAction, updateMemberAction } from "./actions";

type MemberValues = {
  id: number;
  nama: string;
  whatsappNumber: string | null;
  platform: (typeof PLATFORMS)[number];
  isActive: boolean;
};

const initial: FormState = {};

export default function MemberForm({ member }: { member?: MemberValues }) {
  const [state, action, pending] = useActionState(member ? updateMemberAction : createMemberAction, initial);

  return (
    <form action={action} className="card flex flex-col gap-4 p-6">
      {member ? <input type="hidden" name="id" value={member.id} /> : null}
      <label className="flex flex-col gap-1 text-sm">
        Nama
        <input name="nama" type="text" required defaultValue={member?.nama ?? ""} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nomor WhatsApp (boleh dikosongkan)
        <input
          name="whatsapp"
          type="tel"
          inputMode="tel"
          placeholder="08xxxxxxxxxx"
          defaultValue={member?.whatsappNumber ?? ""}
          className="field"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Platform
        <select name="platform" defaultValue={member?.platform ?? "lainnya"} className="field">
          {PLATFORMS.map((p) => (
            <option key={p} value={p}>
              {PLATFORM_LABEL[p]}
            </option>
          ))}
        </select>
      </label>
      {member ? (
        <label className="flex min-h-[2.75rem] items-center gap-2 text-sm">
          <input name="isActive" type="checkbox" defaultChecked={member.isActive} />
          Anggota aktif
        </label>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Menyimpan..." : "Simpan"}
      </button>
      <Link href="/anggota" className="link-tap text-center text-sm underline">
        Batal
      </Link>
    </form>
  );
}
