"use server";

import { revalidatePath } from "next/cache";
import { writeAudit } from "../lib/audit";
import { requireBendahara } from "../lib/auth";
import { formatRupiah } from "../lib/format";
import { MONTHLY_AMOUNT_KEY, validateMonthlyAmountInput } from "../lib/monthly-amount";
import { ForbiddenError } from "../lib/permissions";
import { loadMonthlyAmount, setSetting } from "../lib/queries";
import type { FormState } from "./actions";

/** Bendahara/developer mengubah nominal iuran bulanan. Iuran yang sudah tercatat tidak berubah. */
export async function setMonthlyAmountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  let session;
  try {
    session = await requireBendahara();
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: e.message };
    throw e;
  }
  const parsed = validateMonthlyAmountInput(formData.get("nominal"));
  if (!parsed.ok) return { error: parsed.error };
  const before = await loadMonthlyAmount();
  if (before === parsed.amount) return { error: "Nominal sama dengan yang sekarang" };
  try {
    await setSetting(MONTHLY_AMOUNT_KEY, String(parsed.amount));
  } catch {
    return { error: "Gagal menyimpan. Coba lagi, atau hubungi developer aplikasi." };
  }
  await writeAudit(session, {
    action: "ubah_nominal_iuran",
    targetTable: "app_settings",
    targetId: MONTHLY_AMOUNT_KEY,
    summary: `Mengubah nominal iuran bulanan ${formatRupiah(before)} menjadi ${formatRupiah(parsed.amount)}`,
  });
  for (const path of ["/", "/anggota", "/tunggakan", "/saya", "/laporan", "/ubah-password"]) revalidatePath(path);
  return { ok: `Nominal iuran sekarang ${formatRupiah(parsed.amount)} per bulan.` };
}
