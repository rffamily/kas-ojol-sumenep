import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AppShell from "../../../../components/AppShell";
import ConfirmForm from "../../../../components/ConfirmForm";
import SubmitButton from "../../../../components/SubmitButton";
import { getStaffSession } from "../../../../lib/auth";
import { normalizeWhatsapp } from "../../../../lib/format";
import { suggestUsername } from "../../../../lib/member-account";
import { canManageMemberAccounts } from "../../../../lib/permissions";
import { loadMember, loadMemberAccount } from "../../../../lib/queries";
import { toggleMemberAccountAction } from "../../akun-actions";
import { CreateMemberAccountForm, ResetMemberPasswordForm } from "./forms";

export const dynamic = "force-dynamic";

export default async function MemberAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getStaffSession();
  if (!session) redirect("/login");
  if (!canManageMemberAccounts(session.role)) redirect("/anggota");

  const memberId = Number((await params).id);
  if (!Number.isInteger(memberId) || memberId <= 0) notFound();
  const member = await loadMember(memberId);
  if (!member) notFound();
  const account = await loadMemberAccount(memberId);
  const number = normalizeWhatsapp(member.whatsappNumber);

  return (
    <AppShell session={session} active="anggota">
      <div className="mx-auto flex max-w-sm flex-col gap-4">
        <h1 className="text-xl font-bold">Akun anggota</h1>
        <p className="text-sm opacity-70">
          {member.nomorUrut}. {member.nama}. Anggota dengan akun hanya bisa melihat data dirinya sendiri (iuran, tunggakan, kuitansi).
        </p>
        {account ? (
          <>
            <div className="card flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-medium">@{account.username}</p>
                <p className="text-xs opacity-70">{account.isActive ? "Akun aktif" : "Akun nonaktif"}</p>
              </div>
              <ConfirmForm
                action={toggleMemberAccountAction}
                message={account.isActive ? `Nonaktifkan akun @${account.username}? Anggota ini tidak bisa masuk sampai diaktifkan lagi.` : null}
              >
                <input type="hidden" name="memberId" value={memberId} />
                <SubmitButton className="btn-ghost">{account.isActive ? "Nonaktifkan" : "Aktifkan"}</SubmitButton>
              </ConfirmForm>
            </div>
            <ResetMemberPasswordForm memberId={memberId} nama={member.nama} number={number} username={account.username} />
          </>
        ) : (
          <CreateMemberAccountForm memberId={memberId} nama={member.nama} number={number} suggestedUsername={suggestUsername(member.nama, member.nomorUrut)} />
        )}
        <Link href="/anggota" className="link-tap text-center text-sm underline">
          Kembali ke daftar anggota
        </Link>
      </div>
    </AppShell>
  );
}
