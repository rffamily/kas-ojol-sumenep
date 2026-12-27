"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema } from "../../db/client";
import { requireBendahara, type SessionUser } from "../../lib/auth";
import { writeAudit } from "../../lib/audit";
import { nextNomorUrut, validateMemberInput } from "../../lib/kas";
import { validateExitInput } from "../../lib/special-contribution";
import { ForbiddenError } from "../../lib/permissions";
import type { FormState } from "../actions";

async function guard(): Promise<{ session: SessionUser } | { error: string }> {
  try {
    return { session: await requireBendahara() };
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: e.message };
    throw e;
  }
}

export async function createMemberAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guard();
  if ("error" in g) return { error: g.error };

  const parsed = validateMemberInput({
    nama: formData.get("nama"),
    whatsapp: formData.get("whatsapp"),
    platform: formData.get("platform"),
  });
  if (!parsed.ok) return { error: parsed.error };

  const db = getDb();
  const existing = await db.select({ n: schema.members.nomorUrut }).from(schema.members);
  const inserted = await db
    .insert(schema.members)
    .values({
      nomorUrut: nextNomorUrut(existing.map((e) => e.n)),
      nama: parsed.value.nama,
      whatsappNumber: parsed.value.whatsappNumber,
      platform: parsed.value.platform,
    })
    .returning({ id: schema.members.id });

  await writeAudit(g.session, {
    action: "tambah_anggota",
    targetTable: "members",
    targetId: inserted[0]?.id ?? null,
    summary: `Menambah anggota ${parsed.value.nama}`,
  });

  revalidatePath("/anggota");
  revalidatePath("/");
  redirect("/anggota");
}

export async function updateMemberAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guard();
  if ("error" in g) return { error: g.error };

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Anggota tidak ditemukan" };

  const parsed = validateMemberInput({
    nama: formData.get("nama"),
    whatsapp: formData.get("whatsapp"),
    platform: formData.get("platform"),
  });
  if (!parsed.ok) return { error: parsed.error };
  const isActive = formData.get("isActive") === "on";

  const updated = await getDb()
    .update(schema.members)
    .set({
      nama: parsed.value.nama,
      whatsappNumber: parsed.value.whatsappNumber,
      platform: parsed.value.platform,
      isActive,
    })
    .where(eq(schema.members.id, id))
    .returning({ id: schema.members.id });
  if (!updated.length) return { error: "Anggota tidak ditemukan" };

  await writeAudit(g.session, {
    action: isActive ? "ubah_anggota" : "nonaktifkan_anggota",
    targetTable: "members",
    targetId: id,
    summary: `${isActive ? "Mengubah" : "Menonaktifkan"} anggota ${parsed.value.nama}`,
  });

  revalidatePath("/anggota");
  revalidatePath("/");
  redirect("/anggota");
}

export async function markMemberExitAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guard();
  if ("error" in g) return { error: g.error };
  const id = Number(formData.get("id"));
  const [m] = Number.isInteger(id) && id > 0 ? await getDb().select({ nama: schema.members.nama }).from(schema.members).where(eq(schema.members.id, id)).limit(1) : [];
  if (!m) return { error: "Anggota tidak ditemukan" };
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const parsed = validateExitInput({ date: formData.get("date"), reason: formData.get("reason") }, today);
  if (!parsed.ok) return { error: parsed.error };
  const db = getDb();
  try {
    await db
      .insert(schema.memberExits)
      .values({ memberId: id, exitDate: parsed.date, reason: parsed.reason, createdByUserId: g.session.id })
      .onConflictDoUpdate({ target: schema.memberExits.memberId, set: { exitDate: parsed.date, reason: parsed.reason, createdByUserId: g.session.id } });
  } catch {
    return { error: "Tabel catatan keluar belum siap. Jalankan workflow Database (tabel dan seed) dulu." };
  }
  await db.update(schema.members).set({ isActive: false }).where(eq(schema.members.id, id));
  await writeAudit(g.session, {
    action: "anggota_keluar",
    targetTable: "members",
    targetId: id,
    summary: `Anggota ${m.nama} keluar pada ${parsed.date}${parsed.reason ? ` (alasan: ${parsed.reason})` : ""}`,
  });
  revalidatePath("/anggota");
  revalidatePath("/");
  redirect("/anggota");
}

export async function reactivateMemberAction(formData: FormData): Promise<void> {
  const g = await guard();
  if ("error" in g) return;
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return;
  const db = getDb();
  const [m] = await db.select({ nama: schema.members.nama }).from(schema.members).where(eq(schema.members.id, id)).limit(1);
  if (!m) return;
  await db.update(schema.members).set({ isActive: true }).where(eq(schema.members.id, id));
  try {
    await db.delete(schema.memberExits).where(eq(schema.memberExits.memberId, id));
  } catch {
    // tabel catatan keluar belum ada: abaikan
  }
  await writeAudit(g.session, { action: "aktifkan_anggota", targetTable: "members", targetId: id, summary: `Mengaktifkan kembali anggota ${m.nama}` });
  revalidatePath("/anggota");
  revalidatePath("/");
  redirect(`/anggota/${id}/ubah`);
}
