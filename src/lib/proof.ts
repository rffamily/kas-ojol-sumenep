import { DEFAULT_MONTHLY_AMOUNT } from "./constants";

export const PROOF_PREFIX = "data:image/jpeg;base64,";
export const PROOF_MAX_BYTES = 400 * 1024;

/** Periksa foto bukti transfer (JPEG hasil kecilkan di HP). Mengembalikan base64 bersih atau pesan galat. */
export function validateProofDataUrl(raw: unknown): { ok: true; base64: string } | { ok: false; error: string } {
  const text = String(raw ?? "");
  if (!text.startsWith(PROOF_PREFIX)) return { ok: false, error: "Pilih foto bukti transfer dulu" };
  const base64 = text.slice(PROOF_PREFIX.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0) return { ok: false, error: "Foto rusak, coba pilih foto lain" };
  if (!base64.startsWith("/9j/")) return { ok: false, error: "Foto harus berformat JPEG" };
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  if ((base64.length / 4) * 3 - padding > PROOF_MAX_BYTES) return { ok: false, error: "Foto terlalu besar, coba foto lain" };
  return { ok: true, base64 };
}

/** Bulan yang diajukan: unik, 1-12, belum lunas, maksimal 12. Hasil terurut. */
export function validateProofMonths(raw: unknown[], paidMonths: number[]): { ok: true; months: number[] } | { ok: false; error: string } {
  const months = [...new Set(raw.map((m) => Number(m)))].filter((m) => Number.isInteger(m) && m >= 1 && m <= 12).sort((a, b) => a - b);
  if (months.length === 0) return { ok: false, error: "Pilih bulan yang dibayar" };
  const dup = months.filter((m) => paidMonths.includes(m));
  if (dup.length > 0) return { ok: false, error: "Ada bulan yang sudah lunas. Muat ulang halaman." };
  return { ok: true, months };
}

/** Catatan pada iuran hasil persetujuan bukti; dipakai untuk mencari kembali nominal yang tercatat. */
export function proofPaymentNote(proofId: number): string {
  return `Bukti transfer #${proofId}`;
}

export function proofTotal(months: number[], monthlyAmount: number = DEFAULT_MONTHLY_AMOUNT): number {
  return months.length * monthlyAmount;
}

export function parseProofMonths(text: string): number[] {
  return text
    .split(",")
    .map((m) => Number(m))
    .filter((m) => Number.isInteger(m) && m >= 1 && m <= 12);
}
