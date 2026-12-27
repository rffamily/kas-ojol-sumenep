import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AppShell from "../../../../components/AppShell";
import { getStaffSession } from "../../../../lib/auth";
import { formatRupiah } from "../../../../lib/format";
import { MONTH_NAMES, PLATFORM_LABEL, firstDueMonth, jakartaYearMonth } from "../../../../lib/kas";
import { wibDateString } from "../../../../lib/ledger";
import { canMutate } from "../../../../lib/permissions";
import { loadMember, loadMemberPayments, loadMonthlyAmount } from "../../../../lib/queries";
import { TRX_PATTERN, baseTrxCode } from "../../../../lib/receipt";
import DeletePaymentButton from "./delete-button";
import PaymentForm from "./payment-form";

export const dynamic = "force-dynamic";

export default async function PaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tahun?: string }>;
}) {
  const session = await getStaffSession();
  if (!session) redirect("/login");
  if (!canMutate(session.role)) redirect("/anggota");

  const { id } = await params;
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId <= 0) notFound();
  const member = await loadMember(memberId);
  if (!member) notFound();
  const monthlyAmount = await loadMonthlyAmount();

  const now = jakartaYearMonth(new Date());
  const yearParam = Number((await searchParams).tahun);
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100 ? yearParam : now.year;

  const payments = await loadMemberPayments(memberId, year);
  const paid: Record<number, number> = {};
  for (const p of payments) paid[p.month] = (paid[p.month] ?? 0) + p.amount;
  const defaultMonth = year === now.year && paid[now.month] === undefined ? now.month : null;

  return (
    <AppShell session={session} active="anggota">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <div>
          <h1 className="text-xl font-bold">Catat iuran</h1>
          <p className="text-sm opacity-70">
            {member.nomorUrut}. {member.nama} · {PLATFORM_LABEL[member.platform]} · Tahun {year}
          </p>
          <p className="mt-1 flex gap-3 text-xs">
            <Link href={`/anggota/${memberId}/iuran?tahun=${year - 1}`} className="link-tap underline">
              {year - 1}
            </Link>
            <Link href={`/anggota/${memberId}/iuran?tahun=${year + 1}`} className="link-tap underline">
              {year + 1}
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
          <p className="card p-4 text-sm">Anggota nonaktif. Aktifkan lebih dulu lewat menu Ubah untuk mencatat iuran.</p>
        )}

        <section className="card p-4">
          <h2 className="mb-2 text-sm font-semibold">Riwayat iuran {year}</h2>
          {payments.length === 0 ? (
            <p className="text-sm opacity-70">Belum ada iuran tercatat.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border)]">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {MONTH_NAMES[p.month - 1]} · {formatRupiah(p.amount)}
                    </p>
                    <p className="truncate text-xs opacity-70">{p.trxCode}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {TRX_PATTERN.test(baseTrxCode(p.trxCode)) ? (
                      <Link href={`/anggota/${memberId}/bukti?trx=${baseTrxCode(p.trxCode)}`} className="link-tap text-sm underline">
                        Bukti
                      </Link>
                    ) : null}
                    <DeletePaymentButton paymentId={p.id} label={`${MONTH_NAMES[p.month - 1]} ${year}`} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Link href="/anggota" className="link-tap text-center text-sm underline">
          Kembali ke daftar anggota
        </Link>
      </div>
    </AppShell>
  );
}
