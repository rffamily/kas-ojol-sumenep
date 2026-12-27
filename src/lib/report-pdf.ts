import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { formatRupiah } from "./format";
import { formatShortDate, ledgerTotals, type LedgerRow } from "./ledger";

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 40;
const ROW_H = 15;
const LINE_H = 11;
const FONT_SIZE = 8.5;

// Font bawaan PDF hanya mendukung karakter Latin dasar; karakter lain diganti agar tidak galat.
export function toWinAnsi(text: string): string {
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

/** Memecah teks per kata agar muat selebar kolom; kata yang lebih lebar dari kolom dipotong per huruf. */
export function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const fits = (t: string) => font.widthOfTextAtSize(t, size) <= maxWidth;
  const out: string[] = [];
  let line = "";
  for (const word of toWinAnsi(text).split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (fits(next)) {
      line = next;
      continue;
    }
    if (line) out.push(line);
    line = word;
    while (line.length > 1 && !fits(line)) {
      let cut = line.length - 1;
      while (cut > 1 && !fits(line.slice(0, cut))) cut -= 1;
      out.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  out.push(line);
  return out;
}

/**
 * Laporan buku kas: terlama di atas, terbaru di bawah. Baris TOTAL digambar satu kali
 * setelah baris terakhir (jadi hanya muncul di halaman terakhir).
 */
export async function buildReportPdf(input: {
  title: string;
  subtitle: string;
  rows: LedgerRow[];
  generatedAt: string;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Lebar kolom: Tanggal, Uraian, Masuk, Keluar, Saldo
  const cols = [58, 215, 70, 70, 62];
  const xs: number[] = [];
  let acc = MARGIN;
  for (const w of cols) {
    xs.push(acc);
    acc += w;
  }
  const right = (i: number) => xs[i] + cols[i] - 4;

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const text = (t: string, x: number, yy: number, f: PDFFont = font, size = FONT_SIZE) =>
    page.drawText(toWinAnsi(t), { x, y: yy, size, font: f, color: rgb(0.1, 0.1, 0.1) });
  const textRight = (t: string, xr: number, yy: number, f: PDFFont = font) => {
    const clean = toWinAnsi(t);
    page.drawText(clean, { x: xr - f.widthOfTextAtSize(clean, FONT_SIZE), y: yy, size: FONT_SIZE, font: f, color: rgb(0.1, 0.1, 0.1) });
  };

  const drawHeader = () => {
    page.drawRectangle({ x: MARGIN, y: y - 4, width: PAGE_W - MARGIN * 2, height: ROW_H, color: rgb(0.88, 0.95, 0.92) });
    text("Tanggal", xs[0] + 2, y, bold);
    text("Uraian", xs[1] + 2, y, bold);
    textRight("Masuk", right(2), y, bold);
    textRight("Keluar", right(3), y, bold);
    textRight("Saldo", right(4), y, bold);
    y -= ROW_H;
  };

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - MARGIN;
    drawHeader();
  };

  text(input.title, MARGIN, y, bold, 14);
  y -= 16;
  text(input.subtitle, MARGIN, y, font, 9);
  y -= 12;
  text(input.generatedAt, MARGIN, y, font, 8);
  y -= 20;
  drawHeader();

  for (const row of input.rows) {
    const uraian = wrapText(font, row.uraian, FONT_SIZE, cols[1] - 6);
    if (y - (uraian.length - 1) * LINE_H < MARGIN + ROW_H * 2) newPage();
    text(formatShortDate(row.date), xs[0] + 2, y);
    uraian.forEach((line, i) => text(line, xs[1] + 2, y - i * LINE_H));
    if (row.type === "masuk") textRight(formatRupiah(row.amount), right(2), y);
    else textRight(formatRupiah(row.amount), right(3), y);
    textRight(formatRupiah(row.saldo), right(4), y);
    y -= ROW_H + (uraian.length - 1) * LINE_H;
  }

  // Baris total: satu kali di akhir laporan.
  const t = ledgerTotals(input.rows);
  if (y < MARGIN + ROW_H * 3) newPage();
  page.drawLine({
    start: { x: MARGIN, y: y + ROW_H - 4 },
    end: { x: PAGE_W - MARGIN, y: y + ROW_H - 4 },
    thickness: 0.8,
    color: rgb(0.3, 0.3, 0.3),
  });
  text("TOTAL", xs[0] + 2, y, bold);
  textRight(formatRupiah(t.masuk), right(2), y, bold);
  textRight(formatRupiah(t.keluar), right(3), y, bold);
  textRight(formatRupiah(t.selisih), right(4), y, bold);

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const label = `Halaman ${i + 1} dari ${pages.length}`;
    p.drawText(label, {
      x: PAGE_W - MARGIN - font.widthOfTextAtSize(label, 8),
      y: 22,
      size: 8,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
  });

  return doc.save();
}
