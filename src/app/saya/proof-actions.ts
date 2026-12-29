"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "../../db/client";
import { getSession } from "../../lib/auth";
import { loadLinkedMemberId, loadMember, loadMemberPayments } from "../../lib/queries";
import { jakartaYearMonth } from "../../lib/kas";
import { parseProofMonths, validateProofDataUrl, validateProofMonths } from "../../lib/proof";
import { createRateLimiter } from "../../lib/rate-limit";
import type { FormState } from "../actions";

const limiter = createRateLimiter(5, 60 * 60 * 1000);

/** Anggota mengirim bukti transfer. Belum mengubah kas sebelum bendahara menyetujui. */
export async function submitProofAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session || session.role !== "anggota") return { error: "Silakan masuk sebagai anggota" };
  const memberId = await loadLinkedMemberId(session.id);
  const member = memberId ? await loadMember(memberId) : null;
  if (!memberId || !member || !member.isActive) return { error: "Akun Anda belum dihubungkan ke anggota aktif. Hubungi bendahara." };
  if (!limiter.check(String(session.id), Date.now()).allowed) return { error: "Terlalu banyak pengiriman. Coba lagi nanti." };

  const year = jakartaYearMonth(new Date()).year;
  const paid = (await loadMemberPayments(memberId, year)).map((p) => p.month);
  const months = validateProofMonths(formData.getAll("bulan"), paid);
  if (!months.ok) return { error: months.error };
  const image = validateProofDataUrl(formData.get("foto"));
  if (!image.ok) return { error: image.error };
  const note = String(formData.get("catatan") ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || null;

  try {
    const db = getDb();
    const waiting = await db
      .select({ year: schema.paymentProofs.year, months: schema.paymentProofs.months })
      .from(schema.paymentProofs)
      .where(and(eq(schema.paymentProofs.memberId, memberId), eq(schema.paymentProofs.status, "pending")))
      .limit(3);
    const inQueue = waiting.filter((w) => w.year === year).flatMap((w) => parseProofMonths(w.months));
    if (months.months.some((m) => inQueue.includes(m))) return { error: "Ada bulan yang buktinya sudah dikirim dan menunggu diperiksa." };
    if (waiting.length >= 3) return { error: "Masih ada 3 bukti yang menunggu konfirmasi bendahara." };
    await db.insert(schema.paymentProofs).values({ memberId, year, months: months.months.join(","), image: image.base64, note });
  } catch {
    return { error: "Fitur belum siap. Hubungi pengurus." };
  }
  revalidatePath("/saya");
  return { ok: "Bukti terkirim. Bendahara akan memeriksa lalu mencatat iuran Anda." };
}
