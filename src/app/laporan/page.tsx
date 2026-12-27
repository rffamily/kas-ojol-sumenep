import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import ReportShare from "../../components/ReportShare";
import { getStaffSession } from "../../lib/auth";
import { buildMatrix, jakartaYearMonth, type MemberRow } from "../../lib/kas";
import { buildLedger } from "../../lib/ledger";
import { buildMonthlyReport, parseMonthParam } from "../../lib/monthly-report";
import { loadLedgerSources, loadMembers, loadPayments, loadMonthlyAmount } from "../../lib/queries";

export const dynamic = "force-dynamic";

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  const now = jakartaYearMonth(new Date());
  const picked = parseMonthParam((await searchParams).bulan) ?? now;
  const [members, payments, sources, monthlyAmount] = await Promise.all([
    loadMembers() as Promise<MemberRow[]>,
    loadPayments(picked.year),
    loadLedgerSources(),
    loadMonthlyAmount(),
  ]);
  const report = buildMonthlyReport({
    year: picked.year,
    month: picked.month,
    monthlyAmount,
    ledger: buildLedger(sources.payments, sources.expenses),
    matrix: buildMatrix(members, payments, picked.year, picked),
  });
  const prev = picked.month === 1 ? { year: picked.year - 1, month: 12 } : { year: picked.year, month: picked.month - 1 };
  const next = picked.month === 12 ? { year: picked.year + 1, month: 1 } : { year: picked.year, month: picked.month + 1 };
  const hasNext = next.year < now.year || (next.year === now.year && next.month <= now.month);
  const key = (v: { year: number; month: number }) => `${v.year}-${String(v.month).padStart(2, "0")}`;
  const value = `${picked.year}-${String(picked.month).padStart(2, "0")}`;

  return (
    <AppShell session={session} active="riwayat">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-xl font-bold">Laporan bulanan</h1>
          <span className="flex flex-wrap gap-2">
            <Link href="/rekap" className="btn-ghost">
              Rekap tahunan
            </Link>
            <Link href="/iuran-khusus" className="btn-ghost">
              Iuran khusus
            </Link>
            <Link href="/riwayat" className="btn-ghost">
              Riwayat
            </Link>
          </span>
        </div>

        <form method="get" className="card flex items-center gap-3 p-4">
          <input type="month" name="bulan" defaultValue={value} className="field flex-1" aria-label="Bulan laporan" />
          <button type="submit" className="btn-small">
            Tampilkan
          </button>
        </form>

        <div className="flex gap-2">
          <Link href={`/laporan?bulan=${key(prev)}`} className="btn-ghost flex-1 text-center">
            Bulan sebelumnya
          </Link>
          {hasNext ? (
            <Link href={`/laporan?bulan=${key(next)}`} className="btn-ghost flex-1 text-center">
              Bulan berikutnya
            </Link>
          ) : null}
        </div>

        <p className="text-sm opacity-70">
          Siap dikirim ke grup WhatsApp: berisi saldo, kas keluar, dan daftar anggota yang belum membayar iuran.
        </p>
        <ReportShare text={report.text} />
      </div>
    </AppShell>
  );
}
