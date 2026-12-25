import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AppShell from "../../../../components/AppShell";
import { getStaffSession } from "../../../../lib/auth";
import { canMutate } from "../../../../lib/permissions";
import { loadMember } from "../../../../lib/queries";
import { eq } from "drizzle-orm";
import { getDb, schema } from "../../../../db/client";
import ExitCard from "../../exit-card";
import MemberForm from "../../member-form";

export const dynamic = "force-dynamic";

export default async function EditMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getStaffSession();
  if (!session) redirect("/login");
  if (!canMutate(session.role)) redirect("/anggota");

  const { id } = await params;
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId <= 0) notFound();
  const member = await loadMember(memberId);
  if (!member) notFound();

  let exit: { exitDate: string; reason: string | null } | null = null;
  try {
    const [row] = await getDb().select().from(schema.memberExits).where(eq(schema.memberExits.memberId, memberId)).limit(1);
    if (row) exit = { exitDate: row.exitDate, reason: row.reason };
  } catch {
    exit = null;
  }
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

  return (
    <AppShell session={session} active="anggota">
      <div className="mx-auto max-w-sm">
        <h1 className="mb-4 text-xl font-bold">Ubah anggota</h1>
        <MemberForm member={member} />
        <ExitCard memberId={memberId} nama={member.nama} isActive={member.isActive} exitDate={exit?.exitDate ?? null} reason={exit?.reason ?? null} today={today} />
        <Link href={`/anggota/${memberId}/akun`} className="btn-ghost mt-4 block text-center">
          Akun aplikasi anggota
        </Link>
      </div>
    </AppShell>
  );
}
