import type { Platform } from "./constants";
import { formatRupiah } from "./format";
import { MONTH_NAMES, PLATFORM_LABEL } from "./kas";

export const MAX_PAYMENT_AMOUNT = 10_000_000;
export const TRX_PATTERN = /^TRX-\d{8}-[A-Z0-9]{5}$/;
const TRX_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function wibParts(date: Date): { y: number; m: number; d: number } {
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  return { y: wib.getUTCFullYear(), m: wib.getUTCMonth() + 1, d: wib.getUTCDate() };
}

/** "13 Desember 2026" menurut WIB. */
export function formatDateId(date: Date): string {
  const p = wibParts(date);
  return `${p.d} ${MONTH_NAMES[p.m - 1]} ${p.y}`;
}

/** Kode berawalan: PREFIX-YYYYMMDD-XXXXX (tanggal WIB + 5 karakter acak). */
export function generateCode(prefix: string, now: Date, random: () => number = Math.random): string {
  const p = wibParts(now);
  const ymd = `${p.y}${String(p.m).padStart(2, "0")}${String(p.d).padStart(2, "0")}`;
  let suffix = "";
  for (let i = 0; i < 5; i += 1) suffix += TRX_CHARS[Math.floor(random() * TRX_CHARS.length)];
  return `${prefix}-${ymd}-${suffix}`;
}

/** Kode transaksi iuran: TRX-YYYYMMDD-XXXXX. */
export function generateTrxCode(now: Date, random: () => number = Math.random): string {
  return generateCode("TRX", now, random);
}

/** Kode kas keluar: KLR-YYYYMMDD-XXXXX. */
export function generateExpenseCode(now: Date, random: () => number = Math.random): string {
  return generateCode("KLR", now, random);
}

/** Satu bulan memakai kode dasar; beberapa bulan diberi akhiran -1, -2, dst. (kode tiap baris harus unik). */
export function rowTrxCode(base: string, index: number, total: number): string {
  return total === 1 ? base : `${base}-${index + 1}`;
}

/** Kode dasar dari kode baris (buang akhiran -N). */
export function baseTrxCode(code: string): string {
  return code.slice(0, 18);
}

/** "Maret 2026", "Maret - Mei 2026", atau "Januari, Maret 2026". */
export function monthsLabel(year: number, months: number[]): string {
  const sorted = [...new Set(months)].sort((a, b) => a - b);
  if (sorted.length === 1) return `${MONTH_NAMES[sorted[0] - 1]} ${year}`;
  const consecutive = sorted.every((m, i) => i === 0 || m === sorted[i - 1] + 1);
  if (consecutive && sorted.length > 2) {
    return `${MONTH_NAMES[sorted[0] - 1]} - ${MONTH_NAMES[sorted[sorted.length - 1] - 1]} ${year}`;
  }
  return `${sorted.map((m) => MONTH_NAMES[m - 1]).join(", ")} ${year}`;
}

export type ReceiptInput = {
  trxCode: string;
  paidAt: Date;
  nama: string;
  platform: Platform;
  year: number;
  months: number[];
  total: number;
  arrears: number;
  /** Peran yang mencatat; kosong (data impor lama) = Bendahara. */
  recordedBy?: string;
};

/** Teks bukti setoran untuk WhatsApp. */
export function buildReceiptText(r: ReceiptInput): string {
  const line = "━━━━━━━━━━━━━━━";
  return [
    "🧾 *BUKTI SETORAN KAS OJOL SUMENEP*",
    line,
    `No. TRX: ${r.trxCode}`,
    `Tanggal: ${formatDateId(r.paidAt)}`,
    `Nama: ${r.nama} (${PLATFORM_LABEL[r.platform]})`,
    `Bulan Bayar: ${monthsLabel(r.year, r.months)}`,
    `Nominal: ${formatRupiah(r.total)}`,
    "Status: Diterima",
    `Sisa Tunggakan: ${r.arrears === 0 ? "Lunas" : `${r.arrears} bulan`}`,
    `Dicatat oleh: ${r.recordedBy ?? "Bendahara"}`,
    line,
    "Terima kasih atas partisipasinya.",
  ].join("\n");
}

export function waLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export type PaymentInput = {
  memberId: number;
  year: number;
  months: number[];
  amount: number;
  notes: string | null;
  /** Tanggal bayar (YYYY-MM-DD) bila diisi, kosong = sekarang. */
  paidDate: string | null;
};

export function validatePaymentInput(raw: {
  memberId: unknown;
  year: unknown;
  months: unknown[];
  amount: unknown;
  notes: unknown;
  paidDate?: unknown;
}): { ok: true; value: PaymentInput } | { ok: false; error: string } {
  const memberId = Number(raw.memberId);
  if (!Number.isInteger(memberId) || memberId <= 0) return { ok: false, error: "Anggota tidak ditemukan" };

  const year = Number(raw.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return { ok: false, error: "Tahun tidak valid" };

  const months = [...new Set(raw.months.map((m) => Number(m)))].sort((a, b) => a - b);
  if (!months.length) return { ok: false, error: "Pilih minimal satu bulan" };
  if (months.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) return { ok: false, error: "Bulan tidak valid" };

  const amountText = String(raw.amount ?? "").replace(/\D/g, "");
  if (!amountText) return { ok: false, error: "Isi nominal per bulan" };
  const amount = Number(amountText);
  if (amount <= 0 || amount > MAX_PAYMENT_AMOUNT) return { ok: false, error: "Nominal tidak valid" };

  const notes = String(raw.notes ?? "").trim().slice(0, 200);

  const dateText = String(raw.paidDate ?? "").trim();
  let paidDate: string | null = null;
  if (dateText) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
    const parsed = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
    if (!parsed || parsed.toISOString().slice(0, 10) !== dateText || Number(m?.[1]) < 2000) {
      return { ok: false, error: "Tanggal tidak valid" };
    }
    paidDate = dateText;
  }
  return { ok: true, value: { memberId, year, months, amount, notes: notes || null, paidDate } };
}
