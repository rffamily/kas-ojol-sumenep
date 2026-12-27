import { getSession } from "../../../../lib/auth";
import { countArrears, jakartaYearMonth } from "../../../../lib/kas";
import { loadLinkedMemberId, loadMember, loadMemberPayments, loadPaymentsByTrx, loadRecorderLabel } from "../../../../lib/queries";
import { TRX_PATTERN } from "../../../../lib/receipt";
import { buildReceiptPdf } from "../../../../lib/receipt-pdf";

export const dynamic = "force-dynamic";

/** Kuitansi PDF satu transaksi. Pengurus boleh mengunduh semua; anggota hanya miliknya sendiri. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const session = await getSession();
  if (!session) return Response.json({ error: "Silakan masuk terlebih dahulu" }, { status: 401 });

  const memberId = Number((await params).id);
  if (session.role === "anggota" && (await loadLinkedMemberId(session.id)) !== memberId) {
    return Response.json({ error: "Akses ditolak" }, { status: 403 });
  }
  const trx = new URL(req.url).searchParams.get("trx") ?? "";
  if (!Number.isInteger(memberId) || memberId <= 0 || !TRX_PATTERN.test(trx)) {
    return Response.json({ error: "Transaksi tidak valid" }, { status: 400 });
  }
  const [member, rows] = await Promise.all([loadMember(memberId), loadPaymentsByTrx(trx)]);
  const own = rows.filter((r) => r.memberId === memberId);
  if (!member || own.length === 0) return Response.json({ error: "Transaksi tidak ditemukan" }, { status: 404 });

  const year = own[0].year;
  const yearPayments = await loadMemberPayments(memberId, year);
  const paidFlags = Array.from({ length: 12 }, (_, i) => yearPayments.some((p) => p.month === i + 1));
  const arrears = member.isActive ? countArrears(paidFlags, year, jakartaYearMonth(new Date()), member.mulai) : 0;

  const pdf = await buildReceiptPdf({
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
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="kuitansi-${trx}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
