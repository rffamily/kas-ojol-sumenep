import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../../components/AppShell";
import { getStaffSession } from "../../../lib/auth";
import { BULK_BATCH_SIZE } from "../../../lib/member-account";
import { canManageMemberAccounts } from "../../../lib/permissions";
import { loadMembers, loadMembersWithAccount } from "../../../lib/queries";
import BulkAccounts from "./bulk";

export const dynamic = "force-dynamic";

export default async function BulkAccountsPage() {
  const session = await getStaffSession();
  if (!session) redirect("/login");
  if (!canManageMemberAccounts(session.role)) redirect("/anggota");

  const linked = await loadMembersWithAccount();
  const members = await loadMembers();
  const active = members.filter((m) => m.isActive);
  const waiting = linked ? active.filter((m) => !linked.has(m.id)).length : 0;

  return (
    <AppShell session={session} active="anggota">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <h1 className="text-xl font-bold">Akun anggota massal</h1>
        {!linked ? (
          <p className="card p-4 text-sm">
            {session.role === "developer"
              ? "Tabel akun anggota belum siap. Jalankan workflow Database (tabel dan seed) di GitHub Actions."
              : "Fitur ini belum siap. Hubungi developer aplikasi."}
          </p>
        ) : (
          <>
            <p className="text-sm opacity-70">
              {waiting} dari {active.length} anggota aktif belum punya akun. Akun dibuat {BULK_BATCH_SIZE} sekaligus dengan username dari nama dan kata sandi acak. Setelah itu kirim ke tiap anggota lewat WhatsApp. Kata sandi hanya tampil sekali di halaman ini.
            </p>
            <BulkAccounts waiting={waiting} />
          </>
        )}
        <Link href="/anggota" className="link-tap text-center text-sm underline">
          Kembali ke daftar anggota
        </Link>
      </div>
    </AppShell>
  );
}
