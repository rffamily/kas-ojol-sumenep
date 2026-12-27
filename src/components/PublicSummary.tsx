import { formatRupiah } from "../lib/format";
import { MONTH_NAMES, buildMatrix, computeDashboard, jakartaYearMonth } from "../lib/kas";
import { formatShortDate } from "../lib/ledger";
import { loadAnnouncement, loadExpenses, loadMembers, loadPayments, loadRecentExpenses, loadTotals, loadMonthlyAmount } from "../lib/queries";
import { generalPaymentMessage, memberPaymentMessage, paymentLink } from "../lib/payment";
import { arrearsTone } from "../lib/arrears-color";
import { buildArrearsList, totalOwed } from "../lib/transparency";
import AnnouncementBanner from "./AnnouncementBanner";
import MemberList, { type MemberListRow } from "./MemberList";
import SafeBoundary from "./SafeBoundary";
import TrendChart from "./TrendChart";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs opacity-70">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
      {hint ? <p className="mt-0.5 text-xs opacity-70">{hint}</p> : null}
    </div>
  );
}

/** Ringkasan kas untuk umum: saldo, tren, kas keluar, dan daftar penunggak (nama lengkap). Dipakai beranda dan Kas Terbuka. */
export default async function PublicSummary() {
  const now = jakartaYearMonth(new Date());
  const [members, payments, expenses, totals, recent, monthlyAmount] = await Promise.all([
    loadMembers(),
    loadPayments(now.year),
    loadExpenses(now.year),
    loadTotals(),
    loadRecentExpenses(30),
    loadMonthlyAmount(),
  ]);
  const d = computeDashboard({
    members,
    payments,
    expenses,
    totalIncome: totals.income,
    totalExpense: totals.expense,
    now,
  });
  const matrix = buildMatrix(members, payments, now.year, now);
  const arrears = buildArrearsList(matrix, monthlyAmount);
  const activeRows = matrix.filter((m) => m.isActive);
  const maxArrears = Math.max(1, ...activeRows.map((m) => m.arrears));
  const listRows: MemberListRow[] = activeRows.map((m) => {
    const tone = m.arrears > 0 ? arrearsTone(m.arrears, maxArrears) : null;
    return {
      id: m.id,
      nomorUrut: m.nomorUrut,
      nama: m.nama,
      months: m.arrears,
      owedText: formatRupiah(m.arrears * monthlyAmount),
      payHref:
        m.arrears > 0
          ? paymentLink(memberPaymentMessage(m.nomorUrut, m.nama, m.arrears, m.arrears * monthlyAmount))
          : null,
      bg: tone?.bg ?? null,
      stripe: tone?.stripe ?? null,
    };
  });
  const announcement = await loadAnnouncement();

  return (
    <>
      {announcement ? <AnnouncementBanner text={announcement.text} by={announcement.by} at={announcement.at} /> : null}
      <section className="card p-5">
        <p className="text-sm opacity-70">Saldo kas saat ini</p>
        <p className="mt-1 text-3xl font-bold">{formatRupiah(d.saldo)}</p>
        <p className="mt-1 text-xs opacity-70">
          Pemasukan iuran dikurangi seluruh kas keluar. Per {formatShortDate(new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10))}.
        </p>
      </section>

      <a href={paymentLink(generalPaymentMessage())} target="_blank" rel="noopener noreferrer" className="btn text-center">
        Bayar iuran lewat WhatsApp bendahara
      </a>

      <section className="grid grid-cols-2 gap-3">
        <Stat label="Total pemasukan iuran" value={formatRupiah(d.totalIncome)} />
        <Stat label="Total kas keluar" value={formatRupiah(d.totalExpense)} />
        <Stat label={`Pemasukan ${MONTH_NAMES[now.month - 1]}`} value={formatRupiah(d.incomeThisMonth)} />
        <Stat
          label="Lunas bulan ini"
          value={`${d.lunasThisMonth} dari ${d.activeCount}`}
          hint={`${d.menunggakThisMonth} anggota belum bayar`}
        />
      </section>

      <section className="card p-4">
        <h2 className="mb-2 text-sm font-semibold">Tren bulanan {now.year}</h2>
        <SafeBoundary label="Grafik"><TrendChart data={d.trend} year={now.year} initialMonth={now.month} /></SafeBoundary>
      </section>

      {recent.length > 0 ? (
      <section className="card p-4">
        <h2 className="text-sm font-semibold">Penggunaan kas (kas keluar)</h2>
        {(
          <ul className="mt-2 flex flex-col divide-y" style={{ borderColor: "var(--border)" }}>
            {recent.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{e.category}</p>
                  <p className="text-xs opacity-70">
                    {formatShortDate(e.expenseDate)}
                    {e.description ? ` · ${e.description}` : ""}
                  </p>
                </div>
                <p className="shrink-0 font-semibold" style={{ color: "var(--warn)" }}>
                  -{formatRupiah(e.amount)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      ) : null}

      <section className="card p-4">
        <h2 className="text-sm font-semibold">
          Daftar anggota ({MONTH_NAMES[0]} - {MONTH_NAMES[now.month - 1]} {now.year})
        </h2>
        <p className="mt-1 text-xs opacity-70">
          {activeRows.length} anggota aktif · {activeRows.length - arrears.length} lunas · {arrears.length} menunggak
          {arrears.length > 0 ? ` · total sekitar ${formatRupiah(totalOwed(arrears))}` : ""}
        </p>
        {arrears.length > 0 ? (
          <div className="mt-2 flex items-center gap-2 text-xs opacity-80">
            <span>Tunggakan:</span>
            <span>1 bulan</span>
            <i
              className="inline-block h-2 w-24 rounded-full"
              style={{ background: "linear-gradient(90deg, hsl(52,90%,50%), hsl(26,90%,50%), hsl(0,90%,50%))" }}
            />
            <span>paling lama</span>
          </div>
        ) : null}
        <SafeBoundary label="Daftar anggota"><MemberList rows={listRows} /></SafeBoundary>
      </section>
    </>
  );
}
