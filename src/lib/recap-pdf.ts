import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatRupiah } from "./format";
import { MONTH_NAMES } from "./kas";
import { formatShortDate } from "./ledger";
import { toWinAnsi } from "./report-pdf";
import type { YearlyRecap } from "./yearly-recap";

/** Baris teks isi rekap (tanpa penanda tebal WhatsApp) untuk PDF dan pengujian. */
export function recapPdfLines(r: YearlyRecap, cutoff: number): string[] {
  const lines: string[] = [];
  lines.push(`Saldo awal tahun: ${formatRupiah(r.saldoAwal)}`);
  lines.push(`Pemasukan iuran: ${formatRupiah(r.masuk)}`);
  lines.push(`Kas keluar: ${formatRupiah(r.keluar)}`);
  lines.push(`Saldo akhir: ${formatRupiah(r.saldoAkhir)}`);
  lines.push("");
  lines.push("Per bulan (masuk / keluar)");
  for (const m of r.months) {
    if (m.masuk === 0 && m.keluar === 0) continue;
    lines.push(`${MONTH_NAMES[m.month - 1]}: ${formatRupiah(m.masuk)} / ${formatRupiah(m.keluar)}`);
  }
  if (r.expenses.length > 0) {
    lines.push("");
    lines.push("Rincian kas keluar");
    for (const e of r.expenses) lines.push(`${formatShortDate(e.date)} ${e.uraian}: ${formatRupiah(e.amount)}`);
  }
  lines.push("");
  lines.push(`Kedisiplinan iuran: ${r.disciplined.length} dari ${r.activeCount} anggota aktif lunas sampai ${MONTH_NAMES[cutoff - 1]} ${r.year}.`);
  if (r.arrearsCount > 0) lines.push(`${r.arrearsCount} anggota masih menunggak.`);
  return lines;
}

/** Rekap tahunan beberapa halaman A4. */
export async function buildRecapPdf(r: YearlyRecap, cutoff: number, generatedAt: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595;
  const H = 842;
  const M = 40;
  const green = rgb(0.06, 0.45, 0.33);
  let page = doc.addPage([W, H]);
  page.drawRectangle({ x: 0, y: H - 80, width: W, height: 80, color: green });
  page.drawText("REKAP KAS OJOL SUMENEP", { x: M, y: H - 38, size: 16, font: bold, color: rgb(1, 1, 1) });
  page.drawText(toWinAnsi(`Tahun ${r.year} - dibuat ${generatedAt}`), { x: M, y: H - 60, size: 10, font, color: rgb(1, 1, 1) });
  let y = H - 110;
  for (const line of recapPdfLines(r, cutoff)) {
    if (y < M + 20) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
    const heading = line === "Per bulan (masuk / keluar)" || line === "Rincian kas keluar";
    // Pecah baris panjang agar tidak keluar halaman.
    let rest = toWinAnsi(line);
    const f = heading ? bold : font;
    while (rest.length > 0) {
      let cut = rest.length;
      while (cut > 1 && f.widthOfTextAtSize(rest.slice(0, cut), 10) > W - M * 2) cut -= 1;
      page.drawText(rest.slice(0, cut), { x: M, y, size: 10, font: f, color: rgb(0.1, 0.1, 0.1) });
      rest = rest.slice(cut);
      y -= 15;
      if (y < M + 20 && rest.length > 0) {
        page = doc.addPage([W, H]);
        y = H - M;
      }
    }
  }
  return doc.save();
}
