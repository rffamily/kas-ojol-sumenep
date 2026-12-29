import { getStaffSession } from "../../../lib/auth";
import { buildLedger, filterLedger, normalizeQuery, parseDateParam, parseLedgerType, type LedgerRow } from "../../../lib/ledger";
import { MONTH_NAMES } from "../../../lib/kas";
import { loadLedgerSources } from "../../../lib/queries";

export type ExportData =
  | { ok: false; response: Response }
  | { ok: true; rows: LedgerRow[]; label: string; fileTag: string };

/** Ambil data laporan sesuai penyaring (tahun, bulan, jenis). Semua peran boleh mengekspor. */
export async function loadExport(req: Request): Promise<ExportData> {
  const session = await getStaffSession();
  if (!session) return { ok: false, response: Response.json({ error: "Silakan masuk terlebih dahulu" }, { status: 401 }) };

  const url = new URL(req.url);
  const year = Number(url.searchParams.get("tahun"));
  const month = Number(url.searchParams.get("bulan"));
  const type = parseLedgerType(url.searchParams.get("jenis"));
  const validYear = Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : undefined;
  const validMonth = Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined;

  const from = parseDateParam(url.searchParams.get("dari"));
  const to = parseDateParam(url.searchParams.get("sampai"));

  const { payments, expenses } = await loadLedgerSources();
  const rows = filterLedger(buildLedger(payments, expenses), {
    year: validYear,
    month: validMonth,
    type,
    q: normalizeQuery(url.searchParams.get("q")),
    from,
    to,
  });

  const ranged = Boolean(from || to);
  const period = ranged
    ? `${from ?? "awal"} sampai ${to ?? "sekarang"}`
    : [validMonth ? MONTH_NAMES[validMonth - 1] : null, validYear ? String(validYear) : "semua tahun"].filter(Boolean).join(" ");
  const typeLabel = type === "masuk" ? " (pemasukan)" : type === "keluar" ? " (kas keluar)" : "";
  const fileTag = (ranged ? [from ?? "awal", to ?? "kini"] : [validYear ?? "semua", validMonth ? String(validMonth).padStart(2, "0") : null])
    .concat(type !== "semua" ? type : null)
    .filter(Boolean)
    .join("-");
  return { ok: true, rows, label: `${period}${typeLabel}`, fileTag };
}
