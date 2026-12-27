import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AppShell from "../../../../components/AppShell";
import { getStaffSession } from "../../../../lib/auth";
import { countArrears, jakartaYearMonth } from "../../../../lib/kas";
import { loadMember, loadMemberPayments, loadPaymentsByTrx, loadRecorderLabel } from "../../../../lib/queries";
import { TRX_PATTERN, buildReceiptText, waLink } from "../../../../lib/receipt";
import ReceiptPdfButtons from "../../../../components/ReceiptPdfButtons";
import ReceiptActions from "./receipt-actions";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ trx?: string }>;
}) {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const memberId = Number(id);
  const trx = (await searchParams).trx ?? "";
  if (!Number.isInteger(memberId) || memberId <= 0 || !TRX_PATTERN.test(trx)) notFound();

  const [member, rows] = await Promise.all([loadMember(memberId), loadPaymentsByTrx(trx)]);
  const own = rows.filter((r) => r.memberId === memberId);
  if (!member || own.length === 0) notFound();

  const year = own[0].year;
  const yearPayments = await loadMemberPayments(memberId, year);
  const now = jakartaYearMonth(new Date());
  const paidFlags = Array.from({ length: 12 }, (_, i) => yearPayments.some((p) => p.month === i + 1));
  const arrears = member.isActive ? countArrears(paidFlags, year, now, member.mulai) : 0;

  const text = buildReceiptText({
    trxCode: trx,
    paidAt: own[0].paidAt,
    nama: member.nama,
    platform: member.platform,
    year,
    months: own.map((r) => r.month),
    total: own.reduce((sum, r) => sum + r.amount, 0),
    arrears,
    recordedBy: await loadRecorderLabel(trx),
  });
  const waUrl = member.whatsappNumber ? waLink(member.whatsappNumber, text) : null;

  return (
    <AppShell session={session} active="anggota">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <h1 className="text-xl font-bold">Bukti setoran</h1>
        <pre className="card whitespace-pre-wrap break-words p-5 font-mono text-sm leading-relaxed">{text}</pre>
        <ReceiptActions text={text} waUrl={waUrl} />
        <ReceiptPdfButtons memberId={memberId} trx={trx} />
        <Link href="/anggota" className="link-tap text-center text-sm underline">
          Kembali ke daftar anggota
        </Link>
      </div>
    </AppShell>
  );
}
