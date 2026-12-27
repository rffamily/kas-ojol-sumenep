import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AppShell from "../../../components/AppShell";
import { getStaffSession } from "../../../lib/auth";
import { PLATFORM_LABEL, firstDueMonth, jakartaYearMonth } from "../../../lib/kas";
import { wibDateString } from "../../../lib/ledger";
import { canMutate } from "../../../lib/permissions";
import { loadMember, loadMemberPayments, loadMembers, loadMonthlyAmount } from "../../../lib/queries";
import PaymentForm from "../../anggota/[id]/iuran/payment-form";
import MemberPicker from "./member-picker";

export const dynamic = "force-dynamic";

export default async function NewIncomePage({
  searchParams,
}: {
  searchParams: Promise<{ anggota?: string; tahun?: string }>;
}) {
  const session = await getStaffSession();
  if (!session) redirect("/login");
  if (!canMutate(session.role)) redirect("/riwayat");

  const sp = await searchParams;
  const now = jakartaYearMonth(new Date());
  const yearParam = Number(sp.tahun);
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100 ? yearParam : now.year;
  const memberId = Number(sp.anggota);

  // Langkah 1: cari dan pilih anggota.
  if (!sp.anggota) {
    const members = (await loadMembers()).filter((m) => m.isActive);
    return (
      <AppShell session={session} active="dashboard">
        <div className="mx-auto flex max-w-md flex-col gap-4">
          <div>
            <h1 className="text-xl font-bold">Catat kas masuk</h1>
            <p className="text-sm opacity-70">Cari dan pilih anggota yang membayar iuran.</p>
          </div>
          <MemberPicker members={members} year={year} />
        </div>
      </AppShell>
    );
  }

  // Langkah 2: pilih bulan, tanggal, dan nominal.
  if (!Number.isInteger(memberId) || memberId <= 0) notFound();
  const member = await loadMember(memberId);
  if (!member) notFound();
  const monthlyAmount = await loadMonthlyAmount();

  const payments = await loadMemberPayments(memberId, year);
  const paid: Record<number, number> = {};
  for (const p of payments) paid[p.month] = (paid[p.month] ?? 0) + p.amount;
  const defaultMonth = year === now.year && paid[now.month] === undefined ? now.month : null;

  return (
    <AppShell session={session} active="dashboard">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <div>
          <h1 className="text-xl font-bold">Catat kas masuk</h1>
          <p className="text-sm opacity-70">
            {member.nomorUrut}. {member.nama} · {PLATFORM_LABEL[member.platform]} · Tahun {year}
          </p>
          <p className="mt-1 flex gap-4 text-xs">
            <Link href={`/kas-masuk/baru?anggota=${memberId}&tahun=${year - 1}`} className="link-tap underline">
              {year - 1}
            </Link>
            <Link href={`/kas-masuk/baru?anggota=${memberId}&tahun=${year + 1}`} className="link-tap underline">
              {year + 1}
            </Link>
            <Link href={`/kas-masuk/baru?tahun=${year}`} className="link-tap underline">
              Ganti anggota
            </Link>
          </p>
        </div>
        {member.isActive ? (
          <PaymentForm
            memberId={memberId}
            year={year}
            paid={paid}
            defaultMonth={defaultMonth}
            defaultAmount={monthlyAmount}
            today={wibDateString(new Date())}
            firstMonth={firstDueMonth(year, member.mulai)}
          />
        ) : (
          <p className="card p-4 text-sm">Anggota nonaktif. Aktifkan lebih dulu lewat menu Ubah di tab Anggota.</p>
        )}
      </div>
    </AppShell>
  );
}
