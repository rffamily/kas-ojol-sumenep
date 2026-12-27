import { formatRupiah } from "./format";

export type SpecialInput = { title: string; amount: number };

/** Validasi iuran khusus: judul 3-80 karakter, nominal bulat 1.000 sampai 10.000.000. */
export function validateSpecialInput(input: { title: unknown; amount: unknown }): { ok: true; value: SpecialInput } | { ok: false; error: string } {
  const title = String(input.title ?? "").replace(/\s+/g, " ").trim();
  if (title.length < 3) return { ok: false, error: "Judul iuran minimal 3 huruf" };
  if (title.length > 80) return { ok: false, error: "Judul iuran maksimal 80 huruf" };
  const amount = Number(String(input.amount ?? "").replace(/[^0-9]/g, ""));
  if (!Number.isInteger(amount) || amount < 1000 || amount > 10_000_000) return { ok: false, error: "Nominal harus antara Rp1.000 dan Rp10.000.000" };
  return { ok: true, value: { title, amount } };
}

/** Teks ringkasan iuran khusus untuk dibagikan ke grup WhatsApp. */
export function buildSpecialText(input: { title: string; amount: number; paid: string[]; unpaid: string[] }): string {
  const lines: string[] = [];
  lines.push(`*IURAN KHUSUS: ${input.title.toUpperCase()}*`);
  lines.push(`Nominal per anggota: ${formatRupiah(input.amount)}`);
  lines.push(`Terkumpul: *${formatRupiah(input.paid.length * input.amount)}* dari ${input.paid.length + input.unpaid.length} anggota`);
  lines.push("");
  lines.push(`*Sudah bayar (${input.paid.length})*`);
  for (const n of input.paid) lines.push(`- ${n}`);
  lines.push("");
  lines.push(`*Belum bayar (${input.unpaid.length})*`);
  for (const n of input.unpaid) lines.push(`- ${n}`);
  lines.push("");
  lines.push("Dana ini dicatat terpisah dari saldo kas bulanan.");
  return lines.join("\n");
}

/** Validasi catatan anggota keluar: tanggal YYYY-MM-DD yang nyata dan tidak di masa depan jauh; alasan opsional maksimal 200 huruf. */
export function validateExitInput(input: { date: unknown; reason: unknown }, today: string): { ok: true; date: string; reason: string | null } | { ok: false; error: string } {
  const date = String(input.date ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Tanggal keluar tidak valid" };
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return { ok: false, error: "Tanggal keluar tidak valid" };
  if (date > today) return { ok: false, error: "Tanggal keluar tidak boleh di masa depan" };
  const reason = String(input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  return { ok: true, date, reason: reason || null };
}
