import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import ExportActions from "../../components/ExportActions";
import { getStaffSession } from "../../lib/auth";
import { formatRupiah } from "../../lib/format";
import { MONTH_NAMES, jakartaYearMonth } from "../../lib/kas";
import {
  buildLedger,
  filterLedger,
  formatShortDate,
  ledgerTotals,
  paginate,
  normalizeQuery,
  parseDateParam,
  parseLedgerType,
  type LedgerRow,
} from "../../lib/ledger";
import { canMutate } from "../../lib/permissions";
import { loadLedgerSources } from "../../lib/queries";
import DeleteExpenseButton from "../kas-keluar/delete-expense-button";

export const dynamic = "force-dynamic";

const PER_PAGE = 50;
type SearchParams = { tahun?: string; bulan?: string; jenis?: string; hal?: string; q?: string; dari?: string; sampai?: string };

function numberOrUndefined(value: string | undefined, min: number, max: number): number | undefined {
  const n = Number(value);
  return value && Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}

export default async function HistoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  const sp = await searchParams;
  const now = jakartaYearMonth(new Date());
  const year = sp.tahun === "semua" ? undefined : (numberOrUndefined(sp.tahun, 2000, 2100) ?? now.year);
  const month = numberOrUndefined(sp.bulan, 1, 12);
  const type = parseLedgerType(sp.jenis);
  const q = normalizeQuery(sp.q);
  const from = parseDateParam(sp.dari);
  const to = parseDateParam(sp.sampai);
  const canEdit = canMutate(session.role);

  const { payments, expenses } = await loadLedgerSources();
  const full = buildLedger(payments, expenses);
  const filtered = filterLedger(full, { year, month, type, q, from, to });
  const totals = ledgerTotals(filtered);
  // Tampilan riwayat: terbaru di atas (saldo berjalan tetap dihitung dari yang terlama).
  const pageInfo = paginate([...filtered].reverse(), Number(sp.hal) || 1, PER_PAGE);
  const years = [...new Set([...full.map((r) => Number(r.date.slice(0, 4))), now.year])].sort((a, b) => a - b);

  const query = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    p.set("tahun", year ? String(year) : "semua");
    if (month) p.set("bulan", String(month));
    if (type !== "semua") p.set("jenis", type);
    if (q) p.set("q", q);
    if (from) p.set("dari", from);
    if (to) p.set("sampai", to);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return p.toString();
  };
  const exportQuery = new URLSearchParams();
  if (year) exportQuery.set("tahun", String(year));
  if (month) exportQuery.set("bulan", String(month));
  if (type !== "semua") exportQuery.set("jenis", type);
  if (q) exportQuery.set("q", q);
  if (from) exportQuery.set("dari", from);
  if (to) exportQuery.set("sampai", to);

  const Actions = ({ r }: { r: LedgerRow }) =>
    canEdit && r.type === "keluar" ? (
      <span className="flex items-center gap-3">
        <Link href={`/kas-keluar/${r.refId}/ubah`} className="link-tap text-sm underline">
          Ubah
        </Link>
        <DeleteExpenseButton expenseId={r.refId} label={r.trxCode} />
      </span>
    ) : null;

  return (
    <AppShell session={session} active="riwayat">
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">Riwayat transaksi</h1>

        <form method="get" className="card grid grid-cols-3 gap-3 p-4">
          <select name="tahun" defaultValue={year ? String(year) : "semua"} aria-label="Tahun" className="field">
            <option value="semua">Semua tahun</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select name="bulan" defaultValue={month ? String(month) : ""} aria-label="Bulan" className="field">
            <option value="">Semua bulan</option>
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <select name="jenis" defaultValue={type} aria-label="Jenis" className="field">
            <option value="semua">Semua</option>
            <option value="masuk">Masuk</option>
            <option value="keluar">Keluar</option>
          </select>
          <input name="q" defaultValue={q} placeholder="Cari nama atau kode transaksi" aria-label="Cari" className="field col-span-3" />
          <div className="col-span-3 grid grid-cols-2 gap-3 text-xs opacity-80">
            <label className="flex flex-col gap-1">
              Dari tanggal
              <input type="date" name="dari" defaultValue={from ?? ""} className="field" />
            </label>
            <label className="flex flex-col gap-1">
              Sampai tanggal
              <input type="date" name="sampai" defaultValue={to ?? ""} className="field" />
            </label>
          </div>
          <p className="col-span-3 text-xs opacity-70">Bila tanggal diisi, pilihan tahun dan bulan diabaikan.</p>
          <button type="submit" className="btn col-span-3">
            Terapkan
          </button>
        </form>

        <ExportActions query={exportQuery.toString()} />

        <Link href="/laporan" className="btn-ghost self-start">
          Laporan bulanan untuk WhatsApp
        </Link>

        <p className="text-sm opacity-70">
          {filtered.length} transaksi. Urutan: terbaru di atas.
        </p>

        {/* Kartu untuk HP */}
        <ul className="flex flex-col gap-2 md:hidden">
          {pageInfo.items.map((r) => (
            <li key={r.key} className="card p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs opacity-70">
                    {formatShortDate(r.date)} · {r.trxCode}
                  </p>
                  <p className="mt-0.5 break-words text-sm font-medium">{r.uraian}</p>
                </div>
                <p className={`whitespace-nowrap text-sm font-bold ${r.type === "masuk" ? "text-[var(--accent)]" : "text-[var(--warn)]"}`}>
                  {r.type === "masuk" ? "+" : "-"}
                  {formatRupiah(r.amount)}
                </p>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs opacity-70">
                <span>Saldo {formatRupiah(r.saldo)}</span>
                <Actions r={r} />
              </div>
            </li>
          ))}
          {pageInfo.isLast ? (
            <li className="card p-3 text-sm font-semibold">
              <p>Total masuk: {formatRupiah(totals.masuk)}</p>
              <p>Total keluar: {formatRupiah(totals.keluar)}</p>
              <p>Selisih: {formatRupiah(totals.selisih)}</p>
            </li>
          ) : null}
        </ul>

        {/* Tabel untuk layar lebar */}
        <div className="card hidden overflow-x-auto md:block">
          <table className="matrix w-full text-sm">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Uraian</th>
                <th>No. TRX</th>
                <th className="text-right">Masuk</th>
                <th className="text-right">Keluar</th>
                <th className="text-right">Saldo</th>
                {canEdit ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {pageInfo.items.map((r) => (
                <tr key={r.key}>
                  <td className="whitespace-nowrap">{formatShortDate(r.date)}</td>
                  <td>{r.uraian}</td>
                  <td className="whitespace-nowrap text-xs opacity-70">{r.trxCode}</td>
                  <td className="whitespace-nowrap text-right">{r.type === "masuk" ? formatRupiah(r.amount) : ""}</td>
                  <td className="whitespace-nowrap text-right">{r.type === "keluar" ? formatRupiah(r.amount) : ""}</td>
                  <td className="whitespace-nowrap text-right">{formatRupiah(r.saldo)}</td>
                  {canEdit ? (
                    <td>
                      <Actions r={r} />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            {pageInfo.isLast ? (
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={3}>TOTAL</td>
                  <td className="whitespace-nowrap text-right">{formatRupiah(totals.masuk)}</td>
                  <td className="whitespace-nowrap text-right">{formatRupiah(totals.keluar)}</td>
                  <td className="whitespace-nowrap text-right">{formatRupiah(totals.selisih)}</td>
                  {canEdit ? <td /> : null}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>

        {filtered.length === 0 ? <p className="py-6 text-center text-sm opacity-70">Belum ada transaksi.</p> : null}

        {pageInfo.pages > 1 ? (
          <nav className="flex items-center justify-between text-sm" aria-label="Halaman">
            {pageInfo.page > 1 ? (
              <Link href={`/riwayat?${query({ hal: String(pageInfo.page - 1) })}`} className="link-tap underline">
                Sebelumnya
              </Link>
            ) : (
              <span />
            )}
            <span className="opacity-70">
              Halaman {pageInfo.page} dari {pageInfo.pages}
            </span>
            {pageInfo.page < pageInfo.pages ? (
              <Link href={`/riwayat?${query({ hal: String(pageInfo.page + 1) })}`} className="link-tap underline">
                Berikutnya
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </div>
    </AppShell>
  );
}
