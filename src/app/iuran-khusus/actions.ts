"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema } from "../../db/client";
import { writeAudit } from "../../lib/audit";
import { requireBendahara } from "../../lib/auth";
import { ForbiddenError } from "../../lib/permissions";
import { validateSpecialInput } from "../../lib/special-contribution";
import type { FormState } from "../actions";

export async function createSpecialAction(_prev: FormState, formData: FormData): Promise<FormState> {
  let session;
  try {
    session = await requireBendahara();
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: e.message };
    throw e;
  }
  const parsed = validateSpecialInput({ title: formData.get("title"), amount: formData.get("amount") });
  if (!parsed.ok) return { error: parsed.error };
  let id: number | undefined;
  try {
    const rows = await getDb()
      .insert(schema.specialContributions)
      .values({ title: parsed.value.title, amount: parsed.value.amount, createdByUserId: session.id })
      .returning({ id: schema.specialContributions.id });
    id = rows[0]?.id;
  } catch {
    return { error: "Tabel iuran khusus belum siap. Jalankan workflow Database (tabel dan seed) dulu." };
  }
  await writeAudit(session, {
    action: "tambah_iuran_khusus",
    targetTable: "special_contributions",
    targetId: id ?? null,
    summary: `Membuat iuran khusus ${parsed.value.title}`,
  });
  revalidatePath("/iuran-khusus");
  redirect(id ? `/iuran-khusus/${id}` : "/iuran-khusus");
}

export async function toggleSpecialPaidAction(formData: FormData): Promise<void> {
  let session;
  try {
    session = await requireBendahara();
  } catch {
    return;
  }
  const contributionId = Number(formData.get("contributionId"));
  const memberId = Number(formData.get("memberId"));
  const paid = formData.get("paid") === "1";
  if (!Number.isInteger(contributionId) || !Number.isInteger(memberId) || contributionId <= 0 || memberId <= 0) return;
  const db = getDb();
  const [c] = await db.select().from(schema.specialContributions).where(eq(schema.specialContributions.id, contributionId)).limit(1);
  const [m] = await db.select({ nama: schema.members.nama }).from(schema.members).where(eq(schema.members.id, memberId)).limit(1);
  if (!c || !m) return;
  if (paid) {
    await db
      .insert(schema.specialPayments)
      .values({ contributionId, memberId, amount: c.amount, recordedByUserId: session.id })
      .onConflictDoNothing();
  } else {
    await db
      .delete(schema.specialPayments)
      .where(and(eq(schema.specialPayments.contributionId, contributionId), eq(schema.specialPayments.memberId, memberId)));
  }
  await writeAudit(session, {
    action: paid ? "bayar_iuran_khusus" : "batal_iuran_khusus",
    targetTable: "special_payments",
    targetId: contributionId,
    summary: `${paid ? "Mencatat" : "Membatalkan"} iuran khusus ${c.title} untuk ${m.nama}`,
  });
  revalidatePath(`/iuran-khusus/${contributionId}`);
  revalidatePath("/iuran-khusus");
}
