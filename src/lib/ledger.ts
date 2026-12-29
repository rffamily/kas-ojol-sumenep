import { MONTH_NAMES } from "./kas";

export type LedgerType = "masuk" | "keluar";
export type LedgerRow = {
  key: string;
  date: string; // YYYY-MM-DD (WIB)
  type: LedgerType;
  uraian: string;
  trxCode: string;
  amount: number;
  saldo: number; // saldo kas setelah transaksi ini (dihitung dari seluruh riwayat)
  refId: number;
};
export type LedgerPayment = {
  id: number;
  memberName: string;
  year: number;
  month: number;
  amount: number;
  trxCode: string;
  paidAt: Date;
};
export type LedgerExpense = {
  id: number;
  expenseDate: string;
  category: string;
  description: string | null;
  amount: number;
  trxCode: string;
};

export const EXPENSE_CATEGORIES = ["Santunan", "Operasional", "Konsumsi", "Administrasi", "Lainnya"] as const;
export const MAX_EXPENSE_AMOUNT = 100_000_000;

/** Tanggal WIB (UTC+7) dalam bentuk YYYY-MM-DD. */
export function wibDateString(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  return wib.toISOString().slice(0, 10);
}

/** "13 Des 2026 00:35" menurut WIB. */
export function formatDateTimeWib(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  const short = MONTH_NAMES[wib.getUTCMonth()].slice(0, 3);
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${wib.getUTCDate()} ${short} ${wib.getUTCFullYear()} ${hh}:${mm}`;
}

/** "2026-12-13" -> "13/12/2026". */
export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Buku kas: gabungan iuran (masuk) dan kas keluar, diurutkan TERLAMA di atas, TERBARU di bawah,
 * dengan saldo berjalan.
 */
export function buildLedger(payments: LedgerPayment[], expenses: LedgerExpense[]): LedgerRow[] {
  const base: Omit<LedgerRow, "saldo">[] = [
    ...payments.map((p) => ({
      key: `m${p.id}`,
      date: wibDateString(p.paidAt),
      type: "masuk" as const,
      uraian: `Iuran ${p.memberName} ${MONTH_NAMES[p.month - 1]} ${p.year}`,
      trxCode: p.trxCode,
      amount: p.amount,
      refId: p.id,
    })),
    ...expenses.map((e) => ({
      key: `k${e.id}`,
      date: e.expenseDate,
      type: "keluar" as const,
      uraian: e.description ? `${e.category}: ${e.description}` : e.category,
      trxCode: e.trxCode,
      amount: e.amount,
      refId: e.id,
    })),
  ];

  base.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.type !== b.type) return a.type === "masuk" ? -1 : 1;
    return a.refId - b.refId;
  });

  let saldo = 0;
  return base.map((row) => {
    saldo += row.type === "masuk" ? row.amount : -row.amount;
    return { ...row, saldo };
  });
}

export type LedgerFilter = {
  year?: number;
  month?: number;
  type?: "semua" | LedgerType;
  /** Cari di uraian (nama anggota, kategori) atau kode transaksi. */
  q?: string;
  /** Rentang tanggal (YYYY-MM-DD), kedua ujung ikut dihitung. */
  from?: string;
  to?: string;
};

const DATE_PARAM = /^\d{4}-\d{2}-\d{2}$/;

/** Tanggal YYYY-MM-DD yang valid, atau undefined. */
export function parseDateParam(value: unknown): string | undefined {
  if (typeof value !== "string" || !DATE_PARAM.test(value)) return undefined;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? undefined : value;
}

/** Kata kunci pencarian dirapikan: huruf kecil, spasi tunggal, maksimal 60 karakter. */
export function normalizeQuery(value: unknown): string {
  return String(value ?? "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 60);
}

export function filterLedger(rows: LedgerRow[], f: LedgerFilter): LedgerRow[] {
  // Rentang tanggal menggantikan pilihan tahun dan bulan, agar rentang lintas tahun tidak terpotong.
  const ranged = Boolean(f.from || f.to);
  return rows.filter((r) => {
    if (!ranged && f.year && Number(r.date.slice(0, 4)) !== f.year) return false;
    if (!ranged && f.month && Number(r.date.slice(5, 7)) !== f.month) return false;
    if (f.type && f.type !== "semua" && r.type !== f.type) return false;
    if (f.from && r.date < f.from) return false;
    if (f.to && r.date > f.to) return false;
    if (f.q && !`${r.uraian} ${r.trxCode}`.toLowerCase().includes(f.q)) return false;
    return true;
  });
}

export function parseLedgerType(value: unknown): "semua" | LedgerType {
  return value === "masuk" || value === "keluar" ? value : "semua";
}

export function ledgerTotals(rows: LedgerRow[]): { masuk: number; keluar: number; selisih: number } {
  let masuk = 0;
  let keluar = 0;
  for (const r of rows) {
    if (r.type === "masuk") masuk += r.amount;
    else keluar += r.amount;
  }
  return { masuk, keluar, selisih: masuk - keluar };
}

export function paginate<T>(
  items: T[],
  page: number,
  perPage: number,
): { items: T[]; page: number; pages: number; isLast: boolean } {
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return {
    items: items.slice((current - 1) * perPage, current * perPage),
    page: current,
    pages,
    isLast: current === pages,
  };
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV (pemisah koma, akhir baris CRLF). Baris TOTAL hanya satu kali, di akhir. */
export function toCsv(rows: LedgerRow[]): string {
  const lines: string[] = [["Tanggal", "Jenis", "Uraian", "No. TRX", "Masuk", "Keluar", "Saldo"].join(",")];
  for (const r of rows) {
    lines.push(
      [
        csvCell(r.date),
        r.type === "masuk" ? "Masuk" : "Keluar",
        csvCell(r.uraian),
        csvCell(r.trxCode),
        r.type === "masuk" ? r.amount : "",
        r.type === "keluar" ? r.amount : "",
        r.saldo,
      ].join(","),
    );
  }
  const t = ledgerTotals(rows);
  lines.push(["TOTAL", "", "", "", t.masuk, t.keluar, t.selisih].join(","));
  return lines.join("\r\n") + "\r\n";
}

export type ExpenseInput = {
  expenseDate: string;
  category: string;
  description: string | null;
  amount: number;
};

export function validateExpenseInput(raw: {
  tanggal: unknown;
  kategori: unknown;
  keterangan: unknown;
  nominal: unknown;
}): { ok: true; value: ExpenseInput } | { ok: false; error: string } {
  const tanggal = String(raw.tanggal ?? "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal);
  const parsed = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null;
  if (!parsed || parsed.toISOString().slice(0, 10) !== tanggal || Number(match?.[1]) < 2000) {
    return { ok: false, error: "Tanggal tidak valid" };
  }

  const category = String(raw.kategori ?? "");
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, error: "Pilih kategori yang tersedia" };
  }

  const digits = String(raw.nominal ?? "").replace(/\D/g, "");
  const amount = digits ? Number(digits) : 0;
  if (amount <= 0 || amount > MAX_EXPENSE_AMOUNT) return { ok: false, error: "Nominal tidak valid" };

  const description = String(raw.keterangan ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  return { ok: true, value: { expenseDate: tanggal, category, description: description || null, amount } };
}
