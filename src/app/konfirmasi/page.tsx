import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import { getStaffSession } from "../../lib/auth";
import { formatRupiah } from "../../lib/format";
import { formatDateTimeWib } from "../../lib/ledger";
import { canMutate } from "../../lib/permissions";
import { parseProofMonths, proofTotal } from "../../lib/proof";
import { loadProofs, type ProofRow, loadMonthlyAmount, loadProofPaidTotals } from "../../lib/queries";
import { monthsLabel } from "../../lib/receipt";
import ReviewButtons from "./review-buttons";

export const dynamic = "force-dynamic";

const STATUS_LABEL = { pending: "Menunggu", approved: "Dicatat", rejected: "Ditolak" } as const;

/** total: perkiraan untuk bukti yang menunggu, atau uang yang tercatat untuk yang sudah disetujui; kosong bila tidak ada. */
function Item({ p, canDecide, total }: { p: ProofRow; canDecide: boolean; total: number | undefined }) {
  const months = parseProofMonths(p.months);
  return (
    <li className="card flex flex-col gap-2 p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">
          {p.nomorUrut}. {p.memberNama}
        </p>
        <span className={p.status === "pending" ? "badge badge-warn" : p.status === "approved" ? "badge badge-ok" : "badge badge-muted"}>{STATUS_LABEL[p.status]}</span>
      </div>
      <p>
        {monthsLabel(p.year, months)}
        {total === undefined ? null : (
          <>
            {" "}
            · <b>{formatRupiah(total)}</b>
          </>
        )}
      </p>
      {p.note ? <p className="text-xs opacity-70">Catatan: {p.note}</p> : null}
      {p.reviewNote ? <p className="text-xs opacity-70">Alasan tolak: {p.reviewNote}</p> : null}
      <p className="text-xs opacity-70">Dikirim {formatDateTimeWib(p.createdAt)} WIB</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/bukti-transfer/${p.id}`} alt="Bukti transfer" loading="lazy" className="max-h-72 rounded-lg border border-[var(--border)] object-contain" />
      {p.status === "pending" && canDecide ? <ReviewButtons id={p.id} /> : null}
    </li>
  );
}

export default async function KonfirmasiPage() {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  let rows: ProofRow[] = [];
  let ready = true;
  try {
    rows = await loadProofs();
  } catch {
    ready = false;
  }
  const monthlyAmount = await loadMonthlyAmount();
  const pending = rows.filter((r) => r.status === "pending");
  const done = rows.filter((r) => r.status !== "pending").slice(0, 20);
  const canDecide = canMutate(session.role);
  const paidTotals = await loadProofPaidTotals(done.filter((r) => r.status === "approved").map((r) => r.id));

  return (
    <AppShell session={session} active="anggota">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Konfirmasi bukti transfer</h1>
          <Link href="/anggota" className="btn-ghost">
            Anggota
          </Link>
        </div>
        {!ready ? (
          <p className="card p-4 text-sm">
            {session.role === "developer"
              ? "Tabel belum siap. Jalankan workflow Database (tabel dan seed) di GitHub Actions."
              : "Halaman ini belum bisa dimuat. Coba lagi; bila tetap gagal, hubungi developer."}
          </p>
        ) : (
          <>
            <p className="text-sm opacity-70">Bukti dikirim anggota dari akunnya. Cocokkan dengan mutasi rekening, lalu setujui agar iuran tercatat sebagai kas masuk.</p>
            <h2 className="text-sm font-semibold">Menunggu ({pending.length})</h2>
            {pending.length === 0 ? (
              <p className="text-sm opacity-70">Tidak ada bukti baru.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {pending.map((p) => (
                  <Item key={p.id} p={p} canDecide={canDecide} total={proofTotal(parseProofMonths(p.months), monthlyAmount)} />
                ))}
              </ul>
            )}
            {done.length > 0 ? (
              <>
                <h2 className="text-sm font-semibold">Riwayat</h2>
                <ul className="flex flex-col gap-3">
                  {done.map((p) => (
                    <Item key={p.id} p={p} canDecide={false} total={paidTotals.get(p.id)} />
                  ))}
                </ul>
              </>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}
