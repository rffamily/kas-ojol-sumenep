"use server";

import { revalidatePath } from "next/cache";
import { writeAudit } from "../lib/audit";
import { requirePengurus } from "../lib/auth";
import { ANNOUNCEMENT_KEY, serializeAnnouncement, validateAnnouncement } from "../lib/announcement";
import { ForbiddenError } from "../lib/permissions";
import { deleteSetting, setSetting } from "../lib/queries";
import { ROLE_LABEL } from "../lib/account";
import type { FormState } from "./actions";

export async function saveAnnouncementAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const session = await requirePengurus();
    const parsed = validateAnnouncement(formData.get("text"));
    if (!parsed.ok) return { error: parsed.error };
    try {
      if (!parsed.text) {
        await deleteSetting(ANNOUNCEMENT_KEY);
        await writeAudit(session, { action: "hapus_pengumuman", targetTable: "app_settings", targetId: ANNOUNCEMENT_KEY, summary: "Menghapus pengumuman" });
        revalidatePath("/", "layout");
        return { ok: "Pengumuman dihapus" };
      }
      await setSetting(
        ANNOUNCEMENT_KEY,
        serializeAnnouncement({ text: parsed.text, by: `${session.name} (${ROLE_LABEL[session.role]})`, at: new Date().toISOString() }),
      );
    } catch {
      return { error: "Fitur ini belum siap. Hubungi developer aplikasi." };
    }
    await writeAudit(session, { action: "ubah_pengumuman", targetTable: "app_settings", targetId: ANNOUNCEMENT_KEY, summary: "Memasang atau mengubah pengumuman" });
    revalidatePath("/", "layout");
    return { ok: "Pengumuman dipasang" };
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: "Hanya pengurus yang boleh membuat pengumuman" };
    throw e;
  }
}
