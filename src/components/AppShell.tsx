import Link from "next/link";
import { logoutAction } from "../app/actions";
import type { SessionUser } from "../lib/auth";
import ThemeToggle from "./ThemeToggle";
import NativeInsets from "./NativeInsets";
import UpdateBanner from "./UpdateBanner";
import UserAvatar from "./UserAvatar";

const ROLE_LABEL = { bendahara: "Bendahara", ketua: "Ketua", pengawas: "Pengawas", developer: "Developer", anggota: "Anggota" } as const;
const NAV = [
  { key: "dashboard", href: "/", label: "Dashboard", title: "Dashboard" },
  { key: "anggota", href: "/anggota", label: "Anggota", title: "Anggota" },
  { key: "riwayat", href: "/riwayat", label: "Riwayat", title: "Riwayat" },
  { key: "audit", href: "/audit", label: "Audit", title: "Audit" },
  { key: "akun", href: "/ubah-password", label: "Akun", title: "Akun" },
] as const;
const MEMBER_NAV = [
  { key: "dashboard", href: "/", label: "Dashboard", title: "Dashboard" },
  { key: "saya", href: "/saya", label: "Data saya", title: "Data saya" },
  { key: "akun", href: "/ubah-password", label: "Akun", title: "Akun" },
] as const;

export type NavKey = (typeof NAV)[number]["key"] | "saya";

const ICONS: Record<NavKey, React.ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </>
  ),
  saya: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M8 10h8M8 14h5" />
    </>
  ),
  anggota: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  riwayat: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </>
  ),
  audit: (
    <>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  akun: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    </>
  ),
};

function Icon({ children, size = 20 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const TODAY = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

export default function AppShell({
  session,
  active,
  children,
}: {
  session: SessionUser;
  active: NavKey;
  children: React.ReactNode;
}) {
  const nav = session.role === "anggota" ? MEMBER_NAV : NAV;
  const title = [...NAV, ...MEMBER_NAV].find((n) => n.key === active)?.title ?? "Kas Ojol";
  return (
    <div
      className="min-h-screen pb-[calc(7rem+var(--sab))] lg:pb-10 lg:pl-72"
      style={{ paddingTop: "var(--sat)" }}
    >
      <div className="status-scrim" aria-hidden="true" />
      <NativeInsets />
      <header className="sticky z-20 px-3 pt-2 lg:px-8 lg:pt-6" style={{ top: "var(--sat)" }}>
        <div className="glass-strong mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 rounded-full px-4 sm:px-6 lg:h-auto lg:max-w-6xl lg:rounded-none lg:border-0 lg:px-0 lg:pb-2 lg:[background:none] lg:[box-shadow:none] lg:[backdrop-filter:none]">
          <div className="flex min-w-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-xl shadow-sm lg:hidden" />
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold leading-tight tracking-tight lg:text-3xl">{title}</h1>
              <p className="truncate text-[11px] font-medium opacity-60 lg:mt-1 lg:text-sm">{TODAY.format(new Date())}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
            <ThemeToggle compact />
            <form action={logoutAction}>
              <button type="submit" className="icon-btn" aria-label="Keluar" title="Keluar">
                <Icon size={18}>
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="m16 17 5-5-5-5" />
                  <path d="M21 12H9" />
                </Icon>
              </button>
            </form>
            <Link
              href="/ubah-password"
              className="shrink-0"
              aria-label={`Akun ${session.name} (${ROLE_LABEL[session.role]})`}
              title={`${session.name} (${ROLE_LABEL[session.role]})`}
            >
              <UserAvatar userId={session.id} initials={initials(session.name)} />
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-4 lg:max-w-6xl lg:px-8 lg:py-6">
        <UpdateBanner />
        {children}
      </div>

      <nav
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 lg:inset-y-0 lg:right-auto lg:w-72 lg:p-4"
        style={{ paddingBottom: "calc(0.75rem + var(--sab))" }}
        aria-label="Menu utama"
      >
        <div className="glass-strong pointer-events-auto mx-auto max-w-lg rounded-full p-1.5 lg:flex lg:h-full lg:max-w-none lg:flex-col lg:rounded-3xl lg:p-4">
          <div className="hidden items-center gap-3 px-2 pb-6 pt-2 lg:flex">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl shadow-md" />
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold leading-tight tracking-tight">Kas Ojol Sumenep</p>
              <p className="text-xs opacity-60">Buku kas iuran</p>
            </div>
          </div>
          <div className={`grid gap-1 ${nav.length === 3 ? "grid-cols-3" : "grid-cols-5"} lg:flex lg:flex-col`}>
            {nav.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                aria-current={item.key === active ? "page" : undefined}
                className={`nav-link ${item.key === active ? "nav-link-active" : ""}`}
              >
                <Icon>{ICONS[item.key]}</Icon>
                {item.label}
              </Link>
            ))}
          </div>
          <div className="mt-auto hidden flex-col gap-3 border-t border-[var(--border)] pt-4 lg:flex">
            <Link href="/ubah-password" className="flex min-w-0 items-center gap-3 rounded-2xl p-1 hover:bg-[var(--ok-bg)]" title={`${session.name} (${ROLE_LABEL[session.role]})`}>
              <UserAvatar userId={session.id} initials={initials(session.name)} size={40} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{session.name}</span>
                <span className="block text-xs opacity-60">{ROLE_LABEL[session.role]}</span>
              </span>
            </Link>
            <div className="flex items-center justify-between gap-2">
              <ThemeToggle />
              <form action={logoutAction}>
                <button type="submit" className="btn-ghost">
                  Keluar
                </button>
              </form>
            </div>
          </div>
        </div>
      </nav>
    </div>
  );
}
