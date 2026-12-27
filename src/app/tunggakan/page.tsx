import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import { getStaffSession } from "../../lib/auth";
import { formatRupiah } from "../../lib/format";
import { buildMatrix, jakartaYearMonth } from "../../lib/kas";
import { formatDateId } from "../../lib/receipt";
import { loadMembers, loadPayments, loadMonthlyAmount } from "../../lib/queries";
import ReminderTools from "../../components/ReminderTools";
import { buildGroupReminder, reminderDayKey, reminderLink, reminderMessage } from "../../lib/reminder";
import { buildArrearsList, totalOwed } from "../../lib/transparency";

export const dynamic = "force-dynamic";

export default async function TunggakanPage() {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  const now = jakartaYearMonth(new Date());
  const [members, payments, monthlyAmount] = await Promise.all([loadMembers(), loadPayments(now.year), loadMonthlyAmount()]);
  const arrears = buildArrearsList(buildMatrix(members, payments, now.year, now), monthlyAmount);
  const waByUrut = new Map(members.map((m) => [m.nomorUrut, m.whatsappNumber]));
  const total = totalOwed(arrears);
  const dayIso = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const groupText = buildGroupReminder(arrears, now.year, formatDateId(new Date()));
  const items = arrears.map((r) => ({
    nomorUrut: r.nomorUrut,
    nama: r.nama,
    label: `${r.months} bulan - ${formatRupiah(r.owed)}`,
    link: reminderLink(waByUrut.get(r.nomorUrut), reminderMessage(r.nama, r.months, r.owed)),
  }));

  return (
    <AppShell session={session} active="anggota">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Daftar tunggakan</h1>
          <Link href="/anggota" className="btn-ghost">
            Anggota
          </Link>
        </div>
        <div className="card p-4">
          <p className="text-sm opacity-70">Total belum dibayar tahun {now.year}</p>
          <p className="mt-1 text-2xl font-bold">{formatRupiah(total)}</p>
          <p className="mt-1 text-xs opacity-70">{arrears.length} anggota aktif menunggak.</p>
        </div>
        {arrears.length > 0 ? <ReminderTools groupText={groupText} items={items} dayKey={reminderDayKey(dayIso)} /> : null}
        {arrears.length === 0 ? (
          <p className="card p-4 text-sm">Semua anggota aktif sudah lunas. Alhamdulillah.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {arrears.map((r) => {
              const link = reminderLink(waByUrut.get(r.nomorUrut), reminderMessage(r.nama, r.months, r.owed));
              return (
                <li key={r.nomorUrut} className="card flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {r.nomorUrut}. {r.nama}
                    </p>
                    <p className="text-xs opacity-70">
                      {r.months} bulan · {formatRupiah(r.owed)}
                    </p>
                  </div>
                  {link ? (
                    <a href={link} target="_blank" rel="noopener noreferrer" className="btn-ghost shrink-0">
                      Ingatkan
                    </a>
                  ) : (
                    <span className="badge badge-muted shrink-0">Tanpa WA</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
