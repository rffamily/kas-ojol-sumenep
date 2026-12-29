import Link from "next/link";
import AnnouncementBanner from "../components/AnnouncementBanner";
import AppShell from "../components/AppShell";
import InstallPrompt from "../components/InstallPrompt";
import PublicPage from "../components/PublicPage";
import PublicSummary from "../components/PublicSummary";
import ThemeToggle from "../components/ThemeToggle";
import QuickAdd from "../components/QuickAdd";
import SafeBoundary from "../components/SafeBoundary";
import TrendChart from "../components/TrendChart";
import { clampChartYear } from "../lib/chart";
import { getSession } from "../lib/auth";
import { fetchLatestApk } from "../lib/github";
import { formatRupiah } from "../lib/format";
import { MONTH_NAMES, computeDashboard, computeTrend, jakartaYearMonth } from "../lib/kas";
import { accountRequestLink } from "../lib/member-account";
import { canMutate, canReviewChangeRequests } from "../lib/permissions";
import { countPendingChangeRequests, loadAnnouncement, loadExpenses, loadPendingProofCount, loadMembers, loadPayments, loadTotals, loadYears } from "../lib/queries";

export const dynamic = "force-dynamic";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs opacity-70">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
      {hint ? <p className="mt-0.5 text-xs opacity-70">{hint}</p> : null}
    </div>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ tahun?: string }> }) {
  const session = await getSession();
  if (!session) {
    const apk = await fetchLatestApk();
    return (
      <PublicPage>
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 rounded-xl shadow-sm" />
            <div>
              <h1 className="text-lg font-extrabold leading-tight">Kas Ojol Sumenep</h1>
              <p className="text-xs opacity-70">Saldo kas dan iuran yang belum dibayar</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <Link href="/login" className="btn-small">
              Masuk
            </Link>
          </div>
        </header>
        <InstallPrompt apk={apk ? { version: apk.version, url: apk.url } : null} />
        <PublicSummary />
        <p className="pb-4 text-center text-xs opacity-70">
          Pengurus masuk lewat tombol Masuk: bendahara mencatat kas, ketua dan pengawas melihat.
        </p>
        <p className="pb-4 text-center text-sm">
          Anggota ingin melihat iuran sendiri?{" "}
          <a href={accountRequestLink()} target="_blank" rel="noopener noreferrer" className="font-medium underline">
            Minta akun lewat WhatsApp
          </a>
        </p>
      </PublicPage>
    );
  }

  const now = jakartaYearMonth(new Date());
  const [members, payments, expenses, totals] = await Promise.all([
    loadMembers(),
    loadPayments(now.year),
    loadExpenses(now.year),
    loadTotals(),
  ]);
  const d = computeDashboard({
    members,
    payments,
    expenses,
    totalIncome: totals.income,
    totalExpense: totals.expense,
    now,
  });

  // Grafik tren: tahun dipilih dengan panah kiri/kanan (bawaan: tahun berjalan).
  const yearParam = Number((await searchParams).tahun);
  const years = await loadYears();
  const earliest = years.length ? Math.min(...years) : now.year;
  const chartYear = clampChartYear(yearParam, now.year, earliest);
  const announcement = await loadAnnouncement();
  const [pendingProofs, pendingChanges] = canReviewChangeRequests(session.role)
    ? await Promise.all([loadPendingProofCount(), countPendingChangeRequests()])
    : [0, 0];
  const [chartPayments, chartExpenses] =
    chartYear === now.year ? [payments, expenses] : await Promise.all([loadPayments(chartYear), loadExpenses(chartYear)]);
  const trend = computeTrend(chartPayments, chartExpenses, chartYear);
  const canPrev = chartYear > earliest;
  const canNext = chartYear < now.year;

  return (
    <AppShell session={session} active="dashboard">
      <h1 className="sr-only">Beranda</h1>
      <div className="flex flex-col gap-4 lg:grid lg:grid-flow-dense lg:grid-cols-3 lg:items-start">
        {announcement ? <div className="lg:col-span-3"><AnnouncementBanner text={announcement.text} by={announcement.by} at={announcement.at} /></div> : null}
        {pendingProofs + pendingChanges > 0 ? (
          <section className="card flex flex-col gap-2 border-l-4 border-[var(--warn)] p-4 text-sm lg:col-span-3">
            <h2 className="font-semibold">Perlu tindakan</h2>
            {pendingProofs > 0 ? (
              <Link href="/konfirmasi" className="link-tap underline">
                {pendingProofs} bukti transfer menunggu konfirmasi
              </Link>
            ) : null}
            {pendingChanges > 0 ? (
              <Link href="/usulan" className="link-tap underline">
                {pendingChanges} usulan ubah data menunggu persetujuan
              </Link>
            ) : null}
          </section>
        ) : null}
        <section className="card p-5 lg:col-start-3">
          <p className="text-sm opacity-70">Saldo Kas Bersih</p>
          <p className="mt-1 text-3xl font-bold">{formatRupiah(d.saldo)}</p>
          <p className="mt-1 text-xs opacity-70">
            {canMutate(session.role) ? "Anda dapat mencatat dan mengubah data kas." : "Akses hanya lihat."}
          </p>
        </section>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:col-start-3 lg:grid-cols-2">
          <Stat label="Total Pemasukan Iuran" value={formatRupiah(d.totalIncome)} />
          <Stat label="Total Kas Keluar" value={formatRupiah(d.totalExpense)} />
          <Stat label={`Pemasukan ${MONTH_NAMES[now.month - 1]}`} value={formatRupiah(d.incomeThisMonth)} />
          <Stat
            label="Lunas bulan ini"
            value={`${d.lunasThisMonth} dari ${d.activeCount}`}
            hint={`${d.menunggakThisMonth} anggota belum bayar`}
          />
        </section>

        <section id="tren" className="card p-4 lg:col-span-2 lg:col-start-1 lg:row-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {canPrev ? (
                <Link href={`/?tahun=${chartYear - 1}#tren`} scroll={false} aria-label={`Tahun ${chartYear - 1}`} className="arrow-btn">
                  ‹
                </Link>
              ) : (
                <span className="arrow-btn opacity-30">‹</span>
              )}
              <h2 className="min-w-[7.5rem] text-center text-sm font-semibold">Tren bulanan {chartYear}</h2>
              {canNext ? (
                <Link href={`/?tahun=${chartYear + 1}#tren`} scroll={false} aria-label={`Tahun ${chartYear + 1}`} className="arrow-btn">
                  ›
                </Link>
              ) : (
                <span className="arrow-btn opacity-30">›</span>
              )}
            </div>
            <p className="flex items-center gap-3 text-xs opacity-80">
              <span className="flex items-center gap-1">
                <i className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} /> Masuk
              </span>
              <span className="flex items-center gap-1">
                <i className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--warn)" }} /> Keluar
              </span>
            </p>
          </div>
          <SafeBoundary label="Grafik">
            <TrendChart key={chartYear} data={trend} year={chartYear} initialMonth={chartYear === now.year ? now.month : 0} />
          </SafeBoundary>
        </section>
      </div>
      {canMutate(session.role) ? <QuickAdd /> : null}
    </AppShell>
  );
}
