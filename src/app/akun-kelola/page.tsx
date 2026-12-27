import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import { ROLE_LABEL, canChangeUsername } from "../../lib/account";
import { getStaffSession } from "../../lib/auth";
import { ROLES } from "../../lib/constants";
import { getDb, schema } from "../../db/client";
import { canImport } from "../../lib/permissions";
import ConfirmForm from "../../components/ConfirmForm";
import SubmitButton from "../../components/SubmitButton";
import { changeRoleAction, toggleActiveAction } from "./actions";
import { CreateAccountForm, RenameUsernameForm, ResetPasswordForm } from "./forms";

export const dynamic = "force-dynamic";

export default async function KelolaAkunPage() {
  const session = await getStaffSession();
  if (!session) redirect("/login");
  if (!canImport(session.role)) redirect("/ubah-password");

  const users = await getDb()
    .select({
      id: schema.users.id,
      name: schema.users.name,
      username: schema.users.username,
      role: schema.users.role,
      isActive: schema.users.isActive,
    })
    .from(schema.users)
    .orderBy(schema.users.id);

  return (
    <AppShell session={session} active="akun">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Kelola akun</h1>
          <Link href="/ubah-password" className="btn-ghost">
            Akun
          </Link>
        </div>
        <p className="text-sm opacity-70">
          Hanya developer yang bisa menambah akun, mengubah peran, menonaktifkan, atau mengganti kata sandi. Semua tercatat di log audit.
        </p>
        <ul className="flex flex-col gap-3">
          {users.map((u) => (
            <li key={u.id} className={`card p-4 ${u.isActive ? "" : "opacity-70"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{u.name}</p>
                  <p className="text-xs opacity-70">@{u.username}</p>
                </div>
                <span className={`badge ${u.isActive ? "badge-ok" : "badge-muted"}`}>{u.isActive ? "Aktif" : "Nonaktif"}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ConfirmForm action={changeRoleAction} message={`Simpan peran untuk ${u.username}? Hak aksesnya ikut berubah.`} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={u.id} />
                  <select name="role" defaultValue={u.role} className="field !w-auto" aria-label={`Peran ${u.username}`}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                  <SubmitButton className="btn-ghost">Simpan peran</SubmitButton>
                </ConfirmForm>
                <ConfirmForm action={toggleActiveAction} message={u.isActive ? `Nonaktifkan akun ${u.username}? Akun ini tidak bisa masuk lagi sampai diaktifkan.` : null}>
                  <input type="hidden" name="id" value={u.id} />
                  <SubmitButton className="btn-ghost">{u.isActive ? "Nonaktifkan" : "Aktifkan"}</SubmitButton>
                </ConfirmForm>
              </div>
              {canChangeUsername(u.role) ? <RenameUsernameForm id={u.id} username={u.username} /> : null}
              <ResetPasswordForm id={u.id} />
            </li>
          ))}
        </ul>
        <CreateAccountForm />
      </div>
    </AppShell>
  );
}
