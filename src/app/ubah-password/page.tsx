import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell, { initials } from "../../components/AppShell";
import MonthlyAmountCard from "../../components/MonthlyAmountCard";
import BackupCard from "../../components/BackupCard";
import AnnouncementForm from "../../components/AnnouncementForm";
import LogoutAllCard from "../../components/LogoutAllCard";
import LockToggle from "../../components/LockToggle";
import AccountCard from "../../components/AccountCard";
import PublicLinkCard from "../../components/PublicLinkCard";
import VersionCard from "../../components/VersionCard";
import ThemeToggle from "../../components/ThemeToggle";
import { ROLE_LABEL, canChangeUsername } from "../../lib/account";
import { getSession } from "../../lib/auth";
import { APP_VERSION } from "../../lib/constants";
import { canImport, canMutate, canPostAnnouncement, isStaff } from "../../lib/permissions";
import { PUBLIC_TOKEN_KEY, getSetting, loadAnnouncement, loadMonthlyAmount } from "../../lib/queries";
import { logoutAction } from "../actions";
import PasswordForm from "./password-form";

export const dynamic = "force-dynamic";

export default async function AkunPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  let publicUrl: string | null = null;
  if (canMutate(session.role)) {
    const token = await getSetting(PUBLIC_TOKEN_KEY);
    if (token) {
      const h = await headers();
      const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
      const proto = h.get("x-forwarded-proto") ?? "https";
      publicUrl = `${proto}://${host}/terbuka/${token}`;
    }
  }

  const announcement = canPostAnnouncement(session.role) ? await loadAnnouncement() : null;

  return (
    <AppShell session={session} active="akun">
      <h1 className="sr-only">Akun</h1>
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <AccountCard
          userId={session.id}
          initials={initials(session.name)}
          name={session.name}
          username={session.username}
          canEditUsername={canChangeUsername(session.role)}
          roleLabel={ROLE_LABEL[session.role]}
          logoutSlot={
            <form action={logoutAction}>
              <button type="submit" className="btn-ghost">
                Keluar
              </button>
            </form>
          }
        >
          <PasswordForm />
        </AccountCard>

        {isStaff(session.role) ? (
        <section className="card flex flex-col p-2 text-sm">
          <Link href="/tunggakan" className="rounded-lg px-3 py-3 font-medium">
            Daftar tunggakan dan pengingat
          </Link>
          <Link href="/usulan" className="rounded-lg px-3 py-3 font-medium">
            Usulan ubah data anggota
          </Link>
          <Link href="/laporan" className="rounded-lg px-3 py-3 font-medium">
            Laporan bulanan
          </Link>
          {canImport(session.role) ? (
            <Link href="/akun-kelola" className="rounded-lg px-3 py-3 font-medium">
              Kelola akun
            </Link>
          ) : null}
        </section>
        ) : null}

        <section className="card flex items-center justify-between gap-3 p-4 text-sm">
          <span>Tema tampilan</span>
          <ThemeToggle />
        </section>

        {canPostAnnouncement(session.role) ? <AnnouncementForm current={announcement?.text ?? ""} /> : null}

        {canMutate(session.role) ? <MonthlyAmountCard amount={await loadMonthlyAmount()} /> : null}
        {canMutate(session.role) ? <BackupCard /> : null}

        <LockToggle />
        <LogoutAllCard />
        {canMutate(session.role) ? <PublicLinkCard url={publicUrl} /> : null}

        <VersionCard version={APP_VERSION} />
      </div>
    </AppShell>
  );
}
