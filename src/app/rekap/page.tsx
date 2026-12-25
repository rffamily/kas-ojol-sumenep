import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import ReportShare from "../../components/ReportShare";
import { getStaffSession } from "../../lib/auth";
import { formatRupiah } from "../../lib/format";
import { MONTH_NAMES, jakartaYearMonth } from "../../lib/kas";
import { loadYears } from "../../lib/queries";
import RecapPdfButtons from "../../components/RecapPdfButtons";
import { loadYearlyRecap, pickRecapYear } from "../../lib/recap-data";

export const dynamic = "force-dynamic";

export default async function RekapPage({ searchParams }: { searchParams: Promise<{ tahun?: string }> }) {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  const now = jakartaYearMonth(new Date());
  const year = pickRecapYear((await searchParams).tahun, now.year);
  const [{ recap, cutoff }, years] = await Promise.all([loadYearlyRecap(year), loadYears()]);
  const options = [...new Set([...years, now.year])].filter((y) => y <= now.year).sort((a, b) => b - a);
  const peak = Math.max(1, ...recap.months.map((m) => Math.max(m.masuk, m.keluar)));

  return (
    <AppShell session={session} active="riwayat">
      <div className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <h1 className="text-xl font-bold">Rekap tahunan</h1>
          <Link href="/laporan" className="btn-ghost">
            Laporan bulanan
          </Link>
        </div>

        <form method="get" className="card flex items-center gap-3 p-4">
          <select name="tahun" defaultValue={String(year)} aria-label="Tahun rekap" className="field flex-1">
            {options.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button type="submit" className="btn-small">
            Tampilkan
          </button>
        </form>

        <section className="grid grid-cols-2 gap-3">
          <div className="card p-4">
            <p className="text-xs opacity-70">Saldo awal</p>
            <p className="text-lg font-bold">{formatRupiah(recap.saldoAwal)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs opacity-70">Saldo akhir</p>
            <p className="text-lg font-bold">{formatRupiah(recap.saldoAkhir)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs opacity-70">Pemasukan iuran</p>
            <p className="text-lg font-bold">{formatRupiah(recap.masuk)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs opacity-70">Kas keluar</p>
            <p className="text-lg font-bold">{formatRupiah(recap.keluar)}</p>
          </div>
        </section>

        <section className="card flex flex-col gap-2 p-4 text-sm">
          <h2 className="font-semibold">Per bulan</h2>
          {recap.months.map((m) => (
            <div key={m.month} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-xs">
              <span>{MONTH_NAMES[m.month - 1].slice(0, 3)}</span>
              <span className="flex flex-col gap-1">
                <i className="block h-1.5 rounded-sm" style={{ width: `${(m.masuk / peak) * 100}%`, background: "var(--accent)" }} />
                <i className="block h-1.5 rounded-sm" style={{ width: `${(m.keluar / peak) * 100}%`, background: "var(--warn)" }} />
              </span>
              <span className="text-right opacity-80">
                {formatRupiah(m.masuk)} / {formatRupiah(m.keluar)}
              </span>
            </div>
          ))}
        </section>

        <p className="text-sm opacity-70">
          {recap.disciplined.length} dari {recap.activeCount} anggota aktif lunas sampai {MONTH_NAMES[cutoff - 1]} {year}.
        </p>
        <RecapPdfButtons year={year} />
        <ReportShare text={recap.text} />
      </div>
    </AppShell>
  );
}
