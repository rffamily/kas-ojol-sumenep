import { redirect } from "next/navigation";
import AnnouncementBanner from "../../components/AnnouncementBanner";
import AppShell from "../../components/AppShell";
import ReceiptPdfButtons from "../../components/ReceiptPdfButtons";
import { getSession } from "../../lib/auth";
import { formatRupiah } from "../../lib/format";
import { MONTH_NAMES, MONTH_SHORT, PLATFORM_LABEL, countArrears, firstDueMonth, jakartaYearMonth } from "../../lib/kas";
import { memberPaymentLink, myPaymentRows } from "../../lib/member-view";
import { loadAnnouncement, loadLinkedMemberId, loadMember, loadMemberChangeRequests, loadMemberPayments, loadMemberProofs, loadMonthlyAmount } from "../../lib/queries";
import NotifyToggle from "../../components/NotifyToggle";
import ProofForm from "./proof-form";
import { monthsLabel } from "../../lib/receipt";
import { parseProofMonths } from "../../lib/proof";
import MyDataForm from "./my-data-form";
import { formatDateId, baseTrxCode } from "../../lib/receipt";

export const dynamic = "force-dynamic";

export default async function SayaPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "anggota") redirect("/");

  const memberId = await loadLinkedMemberId(session.id);
  const member = memberId ? await loadMember(memberId) : null;
  if (!member) {
    return (
      <AppShell session={session} active="saya">
        <h1 className="sr-only">Data saya</h1>
        <div className="mx-auto max-w-md">
          <p className="card p-4 text-sm">
            Akun Anda belum dihubungkan ke data anggota. Hubungi bendahara agar akun ini dihubungkan.
          </p>
        </div>
      </AppShell>
    );
  }

  const monthlyAmount = await loadMonthlyAmount();
  const now = jakartaYearMonth(new Date());
  const [payments, announcement, requests, proofs] = await Promise.all([
    loadMemberPayments(member.id, now.year),
    loadAnnouncement(),
    loadMemberChangeRequests(member.id),
    loadMemberProofs(member.id),
  ]);
  const waiting = requests.find((r) => r.status === "pending");
  const paidFlags = Array.from({ length: 12 }, (_, i) => payments.some((p) => p.month === i + 1));
  const arrears = member.isActive ? countArrears(paidFlags, now.year, now, member.mulai) : 0;
  const owed = arrears * monthlyAmount;
  const rows = myPaymentRows(payments.map((p) => ({ trxCode: baseTrxCode(p.trxCode), paidAt: p.paidAt, amount: p.amount, month: p.month })), now.year);

  return (
    <AppShell session={session} active="saya">
        <h1 className="sr-only">Data saya</h1>
      <div className="mx-auto flex max-w-md flex-col gap-4">
        {announcement ? <AnnouncementBanner text={announcement.text} by={announcement.by} at={announcement.at} /> : null}
        <section className="card p-5">
          <p className="text-sm opacity-70">
            {member.nomorUrut}. {member.nama} ({PLATFORM_LABEL[member.platform]})
          </p>
          {!member.isActive ? (
            <p className="mt-2 text-lg font-bold">Anggota nonaktif</p>
          ) : arrears === 0 ? (
            <p className="mt-2 text-2xl font-bold">Lunas {now.year}</p>
          ) : (
            <>
              <p className="mt-2 text-2xl font-bold">Belum bayar {arrears} bulan</p>
              <p className="text-sm opacity-70">{formatRupiah(owed)} sampai {MONTH_NAMES[now.month - 1]} {now.year}</p>
              <a href={memberPaymentLink(member.nomorUrut, member.nama, arrears, owed)} target="_blank" rel="noopener noreferrer" className="btn mt-3 w-full text-center">
                Bayar lewat WhatsApp bendahara
              </a>
            </>
          )}
        </section>

        {member.isActive ? (
          <ProofForm unpaidMonths={paidFlags.map((p, i) => (p ? 0 : i + 1)).filter((m) => m >= firstDueMonth(now.year, member.mulai))} waitingMonths={proofs.filter((p) => p.status === "pending" && p.year === now.year).flatMap((p) => parseProofMonths(p.months))} year={now.year} />
        ) : null}
        {proofs.length > 0 ? (
          <section className="card flex flex-col gap-2 p-4 text-sm">
            <h2 className="font-semibold">Bukti transfer saya</h2>
            {proofs.map((p) => (
              <div key={p.id} className="flex items-start justify-between gap-3 border-t border-[var(--border)] pt-2 first:border-0 first:pt-0">
                <div>
                  <p>{monthsLabel(p.year, parseProofMonths(p.months))}</p>
                  <p className="text-xs opacity-70">{formatDateId(p.createdAt)}</p>
                  {p.status === "rejected" && p.reviewNote ? <p className="text-xs opacity-70">Alasan: {p.reviewNote}</p> : null}
                </div>
                <span className={p.status === "pending" ? "badge badge-warn" : p.status === "approved" ? "badge badge-ok" : "badge badge-muted"}>
                  {p.status === "pending" ? "Menunggu" : p.status === "approved" ? "Dicatat" : "Ditolak"}
                </span>
              </div>
            ))}
          </section>
        ) : null}

        <NotifyToggle arrears={arrears} owed={owed} />

        <MyDataForm
          nama={member.nama}
          whatsapp={member.whatsappNumber ?? ""}
          pendingText={waiting ? "Pengajuan Anda menunggu persetujuan pengurus." : null}
        />
        {requests.length > 0 ? (
          <section className="card flex flex-col gap-2 p-4 text-sm">
            <h2 className="font-semibold">Pengajuan data diri</h2>
            {requests.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-3 border-t border-[var(--border)] pt-2 first:border-0 first:pt-0">
                <div className="min-w-0">
                  <p className="break-words">
                    {[r.proposedNama ? `Nama: ${r.proposedNama}` : null, r.proposedWhatsapp ? `WhatsApp: ${r.proposedWhatsapp}` : null].filter(Boolean).join(" · ")}
                  </p>
                  <p className="text-xs opacity-70">{formatDateId(r.createdAt)}</p>
                  {r.status === "rejected" && r.reviewNote ? <p className="text-xs opacity-70">Alasan: {r.reviewNote}</p> : null}
                </div>
                <span className={r.status === "pending" ? "badge badge-warn" : r.status === "approved" ? "badge badge-ok" : "badge badge-muted"}>
                  {r.status === "pending" ? "Menunggu" : r.status === "approved" ? "Disetujui" : "Ditolak"}
                </span>
              </div>
            ))}
          </section>
        ) : null}

        <section className="card p-4">
          <h2 className="mb-2 text-sm font-semibold">Iuran {now.year}</h2>
          <div className="grid grid-cols-4 gap-2">
            {paidFlags.map((paid, i) => {
              const future = i + 1 > now.month;
              return (
                <div
                  key={i}
                  className={`rounded-lg p-2 text-center text-xs ${paid ? "badge-ok" : future ? "badge-muted opacity-70" : "badge-warn"}`}
                >
                  <p className="font-medium">{MONTH_SHORT[i]}</p>
                  <p>{paid ? "Lunas" : future ? "-" : "Belum"}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card flex flex-col gap-3 p-4">
          <h2 className="text-sm font-semibold">Riwayat pembayaran {now.year}</h2>
          {rows.length === 0 ? (
            <p className="text-sm opacity-70">Belum ada pembayaran tercatat tahun ini.</p>
          ) : (
            rows.map((r) => (
              <div key={r.trxCode} className="flex flex-col gap-2 border-t border-[var(--border)] pt-3 first:border-0 first:pt-0">
                <div className="flex items-start justify-between gap-3 text-sm">
                  <div>
                    <p className="font-medium">{r.monthsLabel}</p>
                    <p className="text-xs opacity-70">
                      {formatDateId(r.paidAt)} · {r.trxCode}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold">{formatRupiah(r.total)}</p>
                </div>
                <ReceiptPdfButtons memberId={member.id} trx={r.trxCode} />
              </div>
            ))
          )}
        </section>
      </div>
    </AppShell>
  );
}
