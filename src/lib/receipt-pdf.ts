import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatRupiah } from "./format";
import { PLATFORM_LABEL } from "./kas";
import { formatDateId, monthsLabel, type ReceiptInput } from "./receipt";
import { toWinAnsi, wrapText } from "./report-pdf";

/** Baris isi kuitansi (label, nilai) dipakai PDF dan pengujian. */
export function receiptPdfLines(r: ReceiptInput): Array<[string, string]> {
  return [
    ["No. transaksi", r.trxCode],
    ["Tanggal", formatDateId(r.paidAt)],
    ["Nama", `${r.nama} (${PLATFORM_LABEL[r.platform]})`],
    ["Bulan dibayar", monthsLabel(r.year, r.months)],
    ["Nominal", formatRupiah(r.total)],
    ["Status", "Diterima"],
    ["Sisa tunggakan", r.arrears === 0 ? "Lunas" : `${r.arrears} bulan`],
  ];
}

/** Kuitansi satu halaman ukuran A5 untuk dikirim ke anggota. */
export async function buildReceiptPdf(r: ReceiptInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([420, 595]);
  const ink = rgb(0.1, 0.1, 0.1);
  const green = rgb(0.06, 0.45, 0.33);

  page.drawRectangle({ x: 0, y: 595 - 90, width: 420, height: 90, color: green });
  page.drawText("KUITANSI IURAN KAS", { x: 30, y: 595 - 45, size: 18, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Kas Ojol Sumenep", { x: 30, y: 595 - 68, size: 11, font, color: rgb(1, 1, 1) });

  let y = 595 - 140;
  for (const [label, value] of receiptPdfLines(r)) {
    page.drawText(toWinAnsi(label), { x: 30, y, size: 10, font, color: rgb(0.4, 0.4, 0.4) });
    const isTotal = label === "Nominal";
    const size = isTotal ? 14 : 11;
    const face = isTotal || label === "Status" ? bold : font;
    const parts = wrapText(face, value, size, 250);
    parts.forEach((part, i) => page.drawText(part, { x: 140, y: y - i * 14, size, font: face, color: label === "Status" ? green : ink }));
    y -= (parts.length - 1) * 14;
    page.drawLine({ start: { x: 30, y: y - 10 }, end: { x: 390, y: y - 10 }, thickness: 0.5, color: rgb(0.85, 0.85, 0.85) });
    y -= 38;
  }
  page.drawText(toWinAnsi(`Dicatat oleh: ${r.recordedBy ?? "Bendahara"}`), { x: 30, y: y - 10, size: 10, font, color: ink });
  page.drawText("Terima kasih atas partisipasinya.", { x: 30, y: 40, size: 10, font, color: rgb(0.4, 0.4, 0.4) });
  return doc.save();
}
