"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "../../db/client";
import { writeAudit } from "../../lib/audit";
import { requireBendahara } from "../../lib/auth";
import { formatRupiah } from "../../lib/format";
import { MONTH_NAMES } from "../../lib/kas";
import { ForbiddenError } from "../../lib/permissions";
import { parseProofMonths, proofPaymentNote, proofTotal } from "../../lib/proof";
import { loadMember, loadMemberPayments, loadMonthlyAmount } from "../../lib/queries";
import { generateTrxCode, monthsLabel, rowTrxCode } from "../../lib/receipt";
import type { FormState } from "../actions";

async function guard() {
  try {
    return { session: await requireBendahara() };
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: e.message };
    throw e;
  }
}

/** Setujui bukti transfer: iuran dicatat sebagai kas masuk atas nama anggota. */
export async function approveProofAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guard();
  if ("error" in g) return { error: g.error };
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Bukti tidak valid" };

  const db = getDb();
  const [proof] = await db
    .select({ id: schema.paymentProofs.id, memberId: schema.paymentProofs.memberId, year: schema.paymentProofs.year, months: schema.paymentProofs.months, status: schema.paymentProofs.status })
    .from(schema.paymentProofs)
    .where(eq(schema.paymentProofs.id, id))
    .limit(1);
  if (!proof) return { error: "Bukti tidak ditemukan" };
  if (proof.status !== "pending") return { error: "Bukti ini sudah diproses" };

  const member = await loadMember(proof.memberId);
  if (!member || !member.isActive) return { error: "Anggota tidak ditemukan atau sudah nonaktif" };
  const months = parseProofMonths(proof.months);
  const existing = await loadMemberPayments(proof.memberId, proof.year);
  const already = months.filter((m) => existing.some((e) => e.month === m));
  if (already.length > 0) {
    return { error: `Sudah tercatat lunas: ${already.map((m) => MONTH_NAMES[m - 1]).join(", ")}. Tolak bukti ini.` };
  }

  const monthlyAmount = await loadMonthlyAmount();
  const now = new Date();
  const base = generateTrxCode(now);
  const rows = months.map((month, i) => ({
    memberId: proof.memberId,
    year: proof.year,
    month,
    amount: monthlyAmount,
    trxCode: rowTrxCode(base, i, months.length),
    notes: proofPaymentNote(proof.id),
    paidAt: now,
    recordedByUserId: g.session.id,
  }));
  const inserted = await db.insert(schema.monthlyPayments).values(rows).onConflictDoNothing().returning({ id: schema.monthlyPayments.id });
  if (inserted.length !== rows.length) return { error: "Sebagian iuran gagal disimpan karena sudah tercatat. Muat ulang halaman." };

  await db
    .update(schema.paymentProofs)
    .set({ status: "approved", reviewedByUserId: g.session.id, reviewedAt: now })
    .where(and(eq(schema.paymentProofs.id, id), eq(schema.paymentProofs.status, "pending")));
  await writeAudit(g.session, {
    action: "setujui_bukti_transfer",
    targetTable: "payment_proofs",
    targetId: id,
    summary: `Menyetujui bukti transfer ${member.nama} ${monthsLabel(proof.year, months)} ${formatRupiah(proofTotal(months, monthlyAmount))} (${base})`,
  });
  revalidatePath("/konfirmasi");
  revalidatePath("/anggota");
  revalidatePath("/riwayat");
  revalidatePath("/");
  return { ok: `Dicatat (${base}).` };
}

export async function rejectProofAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guard();
  if ("error" in g) return { error: g.error };
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Bukti tidak valid" };
  const reason = String(formData.get("alasan") ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || null;
  const rows = await getDb()
    .update(schema.paymentProofs)
    .set({ status: "rejected", reviewedByUserId: g.session.id, reviewedAt: new Date(), reviewNote: reason })
    .where(and(eq(schema.paymentProofs.id, id), eq(schema.paymentProofs.status, "pending")))
    .returning({ id: schema.paymentProofs.id });
  if (rows.length === 0) return { error: "Bukti ini sudah diproses" };
  await writeAudit(g.session, {
    action: "tolak_bukti_transfer",
    targetTable: "payment_proofs",
    targetId: id,
    summary: `Menolak bukti transfer #${id}${reason ? `: ${reason}` : ""}`,
  });
  revalidatePath("/konfirmasi");
  return { ok: "Bukti ditolak." };
}
