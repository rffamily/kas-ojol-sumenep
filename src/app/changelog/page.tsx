import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import { getSession } from "../../lib/auth";
import { KIND_LABEL, cleanBody, splitTitle } from "../../lib/changelog";
import { APP_VERSION } from "../../lib/constants";
import { formatDateId } from "../../lib/receipt";
import { fetchChangelog } from "../../lib/github";

export const dynamic = "force-dynamic";

export default async function ChangelogPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const items = await fetchChangelog();

  return (
    <AppShell session={session} active="akun">
      <div className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Apa yang baru</h1>
            <p className="text-sm opacity-70">Versi aplikasi {APP_VERSION}</p>
          </div>
          <Link href="/ubah-password" className="btn-ghost">
            Akun
          </Link>
        </div>

        {items.length === 0 ? (
          <p className="card p-4 text-sm opacity-80">Riwayat perubahan belum bisa dimuat. Coba lagi nanti.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item) => {
              const { kind, text } = splitTitle(item.title);
              const body = cleanBody(item.body);
              return (
                <li key={item.number} className="card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className={kind === "feat" ? "badge badge-ok" : kind === "fix" ? "badge badge-warn" : "badge badge-muted"}>
                      {KIND_LABEL[kind]}
                    </span>
                    <span className="text-xs opacity-70">{formatDateId(new Date(item.mergedAt))}</span>
                  </div>
                  <p className="mt-2 font-semibold">{text}</p>
                  {body ? <p className="mt-1 whitespace-pre-line text-sm opacity-80">{body}</p> : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
