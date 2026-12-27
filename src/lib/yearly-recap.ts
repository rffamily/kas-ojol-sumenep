import { formatRupiah } from "./format";
import { MONTH_NAMES, type MatrixRow } from "./kas";
import { formatShortDate, type LedgerRow } from "./ledger";

export type YearlyRecap = {
  year: number;
  saldoAwal: number;
  saldoAkhir: number;
  masuk: number;
  keluar: number;
  months: { month: number; masuk: number; keluar: number }[];
  expenses: LedgerRow[];
  /** Anggota aktif yang lunas sampai bulan terakhir periode (disiplin). */
  disciplined: string[];
  activeCount: number;
  arrearsCount: number;
  text: string;
};

/**
 * Rekap satu tahun: saldo awal-akhir, pemasukan dan kas keluar per bulan, serta kedisiplinan iuran.
 * cutoffMonth = bulan terakhir yang dihitung (12 untuk tahun lalu, bulan berjalan untuk tahun ini).
 */
export function buildYearlyRecap(input: { year: number; ledger: LedgerRow[]; matrix: MatrixRow[]; cutoffMonth: number }): YearlyRecap {
  const { year, ledger, matrix, cutoffMonth } = input;
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;

  let saldoAwal = 0;
  let saldoAkhir = 0;
  for (const r of ledger) {
    if (r.date < start) saldoAwal = r.saldo;
    if (r.date <= end) saldoAkhir = r.saldo;
  }
  const inYear = ledger.filter((r) => r.date >= start && r.date <= end);
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, masuk: 0, keluar: 0 }));
  for (const r of inYear) {
    const m = months[Number(r.date.slice(5, 7)) - 1];
    if (r.type === "masuk") m.masuk += r.amount;
    else m.keluar += r.amount;
  }
  const masuk = months.reduce((s, m) => s + m.masuk, 0);
  const keluar = months.reduce((s, m) => s + m.keluar, 0);
  const expenses = inYear.filter((r) => r.type === "keluar");

  const active = matrix.filter((m) => m.isActive);
  const disciplined = active
    .filter((m) => m.months.slice(0, cutoffMonth).every((v) => v !== null))
    .map((m) => m.nama);
  const arrearsCount = active.filter((m) => m.arrears > 0).length;

  const lines: string[] = [];
  lines.push("*REKAP KAS OJOL SUMENEP*");
  lines.push(`Tahun ${year}`);
  lines.push("");
  lines.push(`Saldo awal tahun: ${formatRupiah(saldoAwal)}`);
  lines.push(`Pemasukan iuran: ${formatRupiah(masuk)}`);
  lines.push(`Kas keluar: ${formatRupiah(keluar)}`);
  lines.push(`Saldo akhir: *${formatRupiah(saldoAkhir)}*`);
  lines.push("");
  lines.push("*Per bulan (masuk / keluar)*");
  for (const m of months) {
    if (m.masuk === 0 && m.keluar === 0) continue;
    lines.push(`- ${MONTH_NAMES[m.month - 1]}: ${formatRupiah(m.masuk)} / ${formatRupiah(m.keluar)}`);
  }
  if (expenses.length > 0) {
    lines.push("");
    lines.push("*Rincian kas keluar*");
    for (const e of expenses) lines.push(`- ${formatShortDate(e.date)} ${e.uraian}: ${formatRupiah(e.amount)}`);
  }
  lines.push("");
  lines.push(`*Kedisiplinan iuran*: ${disciplined.length} dari ${active.length} anggota aktif lunas sampai ${MONTH_NAMES[cutoffMonth - 1]} ${year}.`);
  if (arrearsCount > 0) lines.push(`${arrearsCount} anggota masih menunggak.`);
  lines.push("");
  lines.push("Terima kasih atas kepercayaan dan iuran seluruh anggota.");

  return { year, saldoAwal, saldoAkhir, masuk, keluar, months, expenses, disciplined, activeCount: active.length, arrearsCount, text: lines.join("\n") };
}

/** Tahun valid untuk rekap (2000 sampai tahun berjalan); selain itu memakai tahun berjalan. */
export function pickRecapYear(raw: unknown, currentYear: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 2000 && n <= currentYear ? n : currentYear;
}
