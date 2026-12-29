import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import { ROLE_LABEL, parseRole } from "../../lib/account";
import { getStaffSession } from "../../lib/auth";
import { formatDateTimeWib } from "../../lib/ledger";
import { loadAuditPage } from "../../lib/queries";

export const dynamic = "force-dynamic";

const PER_PAGE = 30;
function parsedRole(value: string): string {
  const role = parseRole(value);
  return role ? ROLE_LABEL[role] : value;
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ hal?: string }> }) {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  const requested = Math.max(1, Number((await searchParams).hal) || 1);
  const first = await loadAuditPage(requested, PER_PAGE);
  const pages = Math.max(1, Math.ceil(first.total / PER_PAGE));
  const info = { page: Math.min(requested, pages), pages };
  const data = info.page === requested ? first : await loadAuditPage(info.page, PER_PAGE);

  return (
    <AppShell session={session} active="audit">
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-xl font-bold">Log audit</h1>
          <p className="text-sm opacity-70">Catatan semua perubahan data. Terbaru di atas. Hanya bisa dilihat, tidak bisa diubah.</p>
        </div>

        {data.rows.length === 0 ? (
          <p className="py-6 text-center text-sm opacity-70">Belum ada catatan.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.rows.map((r) => (
              <li key={r.id} className="card p-3">
                <div className="flex items-center justify-between gap-2 text-xs opacity-70">
                  <span>{formatDateTimeWib(r.createdAt)} WIB</span>
                  <span className="badge badge-muted">{parsedRole(r.actorRole)}</span>
                </div>
                <p className="mt-1 break-words text-sm">{r.summary}</p>
                <p className="mt-0.5 text-xs opacity-70">oleh {r.actorUsername}</p>
              </li>
            ))}
          </ul>
        )}

        {info.pages > 1 ? (
          <nav className="flex items-center justify-between text-sm" aria-label="Halaman">
            {info.page > 1 ? (
              <Link href={`/audit?hal=${info.page - 1}`} className="link-tap underline">
                Lebih baru
              </Link>
            ) : (
              <span />
            )}
            <span className="opacity-70">
              Halaman {info.page} dari {info.pages}
            </span>
            {info.page < info.pages ? (
              <Link href={`/audit?hal=${info.page + 1}`} className="link-tap underline">
                Lebih lama
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </div>
    </AppShell>
  );
}
