import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import { getStaffSession } from "../../lib/auth";
import { formatDateTimeWib } from "../../lib/ledger";
import { canReviewChangeRequests } from "../../lib/permissions";
import { loadChangeRequests, type ChangeRequestRow } from "../../lib/queries";
import { approveChangeAction, rejectChangeAction } from "./actions";

export const dynamic = "force-dynamic";

const STATUS_LABEL = { pending: "Menunggu", approved: "Disetujui", rejected: "Ditolak" } as const;

function Item({ r, canDecide }: { r: ChangeRequestRow; canDecide: boolean }) {
  return (
    <li className="card flex flex-col gap-2 p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">{r.memberNama}</p>
        <span className={r.status === "pending" ? "badge badge-warn" : r.status === "approved" ? "badge badge-ok" : "badge badge-muted"}>
          {STATUS_LABEL[r.status]}
        </span>
      </div>
      {r.proposedNama ? (
        <p>
          Nama: <span className="opacity-60">{r.memberNama}</span> → <b>{r.proposedNama}</b>
        </p>
      ) : null}
      {r.proposedWhatsapp ? (
        <p>
          WhatsApp: <span className="opacity-60">{r.memberWhatsapp ?? "(kosong)"}</span> → <b>{r.proposedWhatsapp}</b>
        </p>
      ) : null}
      {r.note ? <p className="text-xs opacity-70">Catatan: {r.note}</p> : null}
      {r.status === "rejected" && r.reviewNote ? <p className="text-xs opacity-70">Alasan tolak: {r.reviewNote}</p> : null}
      <p className="text-xs opacity-50">Diajukan {formatDateTimeWib(r.createdAt)} WIB</p>
      {r.status === "pending" && canDecide ? (
        <div className="flex gap-2">
          <form action={approveChangeAction}>
            <input type="hidden" name="id" value={r.id} />
            <button type="submit" className="btn-small">
              Setujui
            </button>
          </form>
          <form action={rejectChangeAction} className="flex items-center gap-2">
            <input type="hidden" name="id" value={r.id} />
            <input name="alasan" maxLength={200} placeholder="Alasan tolak (opsional)" aria-label="Alasan tolak" className="field !py-1 text-xs" />
            <button type="submit" className="btn-ghost">
              Tolak
            </button>
          </form>
        </div>
      ) : null}
    </li>
  );
}

export default async function UsulanPage() {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  let rows: ChangeRequestRow[] = [];
  let ready = true;
  try {
    rows = await loadChangeRequests();
  } catch {
    ready = false;
  }
  const canDecide = canReviewChangeRequests(session.role);
  const pending = rows.filter((r) => r.status === "pending");
  const done = rows.filter((r) => r.status !== "pending");

  return (
    <AppShell session={session} active="anggota">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Usulan ubah data</h1>
          <Link href="/anggota" className="btn-ghost">
            Anggota
          </Link>
        </div>
        {!ready ? (
          <p className="card p-4 text-sm">Fitur belum siap. Jalankan workflow Database (tabel dan seed) di GitHub Actions.</p>
        ) : (
          <>
            <p className="text-sm opacity-70">
              Usulan dari anggota lewat tautan Kas Terbuka. Data berubah hanya setelah salah satu akun (bendahara, ketua, pengawas, atau developer) menyetujui.
            </p>
            <h2 className="text-sm font-semibold">Menunggu ({pending.length})</h2>
            {pending.length === 0 ? (
              <p className="text-sm opacity-70">Tidak ada usulan baru.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {pending.map((r) => (
                  <Item key={r.id} r={r} canDecide={canDecide} />
                ))}
              </ul>
            )}
            {done.length > 0 ? (
              <>
                <h2 className="text-sm font-semibold">Riwayat</h2>
                <ul className="flex flex-col gap-3">
                  {done.map((r) => (
                    <Item key={r.id} r={r} canDecide={false} />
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
