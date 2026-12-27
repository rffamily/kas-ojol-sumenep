import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import { getStaffSession } from "../../lib/auth";
import { PLATFORMS } from "../../lib/constants";
import { formatRupiah } from "../../lib/format";
import {
  MONTH_NAMES,
  MONTH_SHORT,
  PLATFORM_LABEL,
  buildMatrix,
  filterMatrix,
  jakartaYearMonth,
  parsePlatform,
  parseStatus,
  shortAmount,
  type MatrixRow,
  type YearMonth,
} from "../../lib/kas";
import { canImport, canMutate } from "../../lib/permissions";
import { countPendingChangeRequests, loadMembers, loadPendingProofCount, loadPayments, loadYears, loadMonthlyAmount } from "../../lib/queries";
import ImportPanel from "./import-panel";

export const dynamic = "force-dynamic";

type SearchParams = { tahun?: string; q?: string; status?: string; platform?: string };

function isFuture(year: number, month: number, now: YearMonth): boolean {
  return year > now.year || (year === now.year && month > now.month);
}

function cellText(amount: number | null, year: number, month: number, now: YearMonth, monthly: number): string {
  if (amount !== null) return amount === monthly ? "✓" : shortAmount(amount);
  return isFuture(year, month, now) ? "" : "–";
}

function StatusBadge({ row }: { row: MatrixRow }) {
  if (!row.isActive) return <span className="badge badge-muted">Nonaktif</span>;
  if (row.arrears === 0) return <span className="badge badge-ok">Lunas</span>;
  return <span className="badge badge-warn">Tunggak {row.arrears} bln</span>;
}

export default async function AnggotaPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  const sp = await searchParams;
  const now = jakartaYearMonth(new Date());
  const yearParam = Number(sp.tahun);
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100 ? yearParam : now.year;
  const status = parseStatus(sp.status);
  const platform = parsePlatform(sp.platform);
  const q = (sp.q ?? "").slice(0, 60);
  const canEdit = canMutate(session.role);

  const [members, payments, years, pendingChanges, pendingProofs, monthlyAmount] = await Promise.all([
    loadMembers(),
    loadPayments(year),
    loadYears(),
    countPendingChangeRequests(),
    loadPendingProofCount(),
    loadMonthlyAmount(),
  ]);
  const all = buildMatrix(members, payments, year, now);
  const rows = filterMatrix(all, { q, status, platform });
  const yearOptions = [...new Set([...years, now.year, year])].sort((a, b) => a - b);
  const monthTotals = Array.from({ length: 12 }, (_, i) => rows.reduce((sum, r) => sum + (r.months[i] ?? 0), 0));
  const grandTotal = rows.reduce((sum, r) => sum + r.total, 0);

  return (
    <AppShell session={session} active="anggota">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Anggota dan iuran {year}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/tunggakan" className="btn-ghost">
              Tunggakan
            </Link>
            <Link href="/usulan" className="btn-ghost">
              Usulan{pendingChanges > 0 ? ` (${pendingChanges})` : ""}
            </Link>
            {canEdit ? (
              <Link href="/anggota/baru" className="btn-small">
                + Tambah
              </Link>
            ) : null}
          </div>
        </div>

        <Link href="/konfirmasi" className="btn-ghost text-center">
          Konfirmasi bukti transfer{pendingProofs > 0 ? ` (${pendingProofs})` : ""}
        </Link>
        {canEdit ? (
          <Link href="/anggota/akun-massal" className="btn-ghost text-center">
            Buat akun anggota massal
          </Link>
        ) : null}

        {canImport(session.role) ? <ImportPanel /> : null}

        <form method="get" className="card grid grid-cols-2 gap-3 p-4 md:grid-cols-5">
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Cari nama"
            aria-label="Cari nama"
            className="field col-span-2 md:col-span-2"
          />
          <select name="tahun" defaultValue={String(year)} aria-label="Tahun" className="field">
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={status} aria-label="Status" className="field">
            <option value="semua">Semua status</option>
            <option value="lunas">Lunas</option>
            <option value="menunggak">Menunggak</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
          <select name="platform" defaultValue={platform} aria-label="Platform" className="field col-span-2 md:col-span-1">
            <option value="semua">Semua platform</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABEL[p]}
              </option>
            ))}
          </select>
          <button type="submit" className="btn col-span-2 md:col-span-5">
            Terapkan
          </button>
        </form>

        <p className="text-sm opacity-70">
          Menampilkan {rows.length} dari {all.length} anggota. Total iuran tampil: {formatRupiah(grandTotal)}
        </p>

        {/* Tampilan kartu untuk HP */}
        <ul className="flex flex-col gap-3 md:hidden">
          {rows.map((r) => (
            <li key={r.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {r.nomorUrut}. {r.nama}
                  </p>
                  <p className="text-xs opacity-70">
                    {PLATFORM_LABEL[r.platform]} · Jumlah {formatRupiah(r.total)}
                  </p>
                </div>
                <StatusBadge row={r} />
              </div>
              <div className="mt-3 grid grid-cols-6 gap-1.5">
                {r.months.map((amount, i) => (
                  <div
                    key={MONTH_NAMES[i]}
                    title={`${MONTH_NAMES[i]} ${year}`}
                    className={`month-chip ${amount !== null ? "month-chip-paid" : ""}`}
                  >
                    <span className="text-[10px] opacity-70">{MONTH_SHORT[i]}</span>
                    <span className="text-xs font-semibold">{cellText(amount, year, i + 1, now, monthlyAmount)}</span>
                  </div>
                ))}
              </div>
              {canEdit ? (
                <div className="mt-3 flex gap-4 text-sm">
                  {r.isActive ? (
                    <Link href={`/anggota/${r.id}/iuran?tahun=${year}`} className="link-tap font-semibold underline">
                      Catat iuran
                    </Link>
                  ) : null}
                  <Link href={`/anggota/${r.id}/ubah`} className="link-tap underline">
                    Ubah
                  </Link>
                </div>
              ) : null}
            </li>
          ))}
        </ul>

        {/* Tabel matriks untuk layar lebar */}
        <div className="card hidden overflow-x-auto md:block">
          <table className="matrix w-full text-sm">
            <thead>
              <tr>
                <th className="sticky-col">Nama</th>
                <th>Platform</th>
                {MONTH_SHORT.map((m) => (
                  <th key={m} className="text-center">
                    {m}
                  </th>
                ))}
                <th className="text-right">Jumlah</th>
                {canEdit ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.isActive ? "" : "opacity-70"}>
                  <td className="sticky-col whitespace-nowrap font-medium">
                    {r.nomorUrut}. {r.nama}
                  </td>
                  <td className="whitespace-nowrap">{PLATFORM_LABEL[r.platform]}</td>
                  {r.months.map((amount, i) => (
                    <td
                      key={MONTH_NAMES[i]}
                      className={`text-center ${amount !== null ? "cell-paid" : "opacity-70"}`}
                      title={`${MONTH_NAMES[i]} ${year}`}
                    >
                      {cellText(amount, year, i + 1, now, monthlyAmount)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap text-right font-semibold">{formatRupiah(r.total)}</td>
                  {canEdit ? (
                    <td className="whitespace-nowrap">
                      {r.isActive ? (
                        <Link href={`/anggota/${r.id}/iuran?tahun=${year}`} className="link-tap mr-3 font-semibold underline">
                          Catat iuran
                        </Link>
                      ) : null}
                      <Link href={`/anggota/${r.id}/ubah`} className="link-tap underline">
                        Ubah
                      </Link>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td className="sticky-col">JUMLAH</td>
                <td />
                {monthTotals.map((t, i) => (
                  <td key={MONTH_NAMES[i]} className="text-center">
                    {t ? shortAmount(t) : "–"}
                  </td>
                ))}
                <td className="whitespace-nowrap text-right">{formatRupiah(grandTotal)}</td>
                {canEdit ? <td /> : null}
              </tr>
            </tfoot>
          </table>
        </div>

        {rows.length === 0 ? <p className="py-6 text-center text-sm opacity-70">Tidak ada anggota yang cocok.</p> : null}
      </div>
    </AppShell>
  );
}
