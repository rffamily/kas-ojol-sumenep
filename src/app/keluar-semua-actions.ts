"use server";

import { revalidatePath } from "next/cache";
import { writeAudit } from "../lib/audit";
import { createSession, getSession } from "../lib/auth";
import { setSetting } from "../lib/queries";
import { sessionRevokeKey } from "../lib/session-revoke";
import type { FormState } from "./actions";

/** Keluarkan akun ini dari semua perangkat lain. Perangkat yang dipakai sekarang tetap masuk. */
export async function logoutAllAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: "Sesi berakhir, silakan masuk lagi" };
  try {
    await setSetting(sessionRevokeKey(session.id), String(Date.now()));
  } catch {
    return { error: "Fitur ini belum siap. Hubungi developer aplikasi." };
  }
  await createSession(session);
  await writeAudit(session, {
    action: "keluar_semua_perangkat",
    targetTable: "users",
    targetId: session.id,
    summary: "Keluar dari semua perangkat lain",
  });
  revalidatePath("/", "layout");
  return { ok: "Semua perangkat lain sudah keluar. Perangkat ini tetap masuk." };
}
