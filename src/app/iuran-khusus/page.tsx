import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, sql } from "drizzle-orm";
import AppShell from "../../components/AppShell";
import { getDb, schema } from "../../db/client";
import { getStaffSession } from "../../lib/auth";
import { formatRupiah } from "../../lib/format";
import { canMutate } from "../../lib/permissions";
import CreateSpecialForm from "./create-form";

export const dynamic = "force-dynamic";

export default async function SpecialListPage() {
  const session = await getStaffSession();
  if (!session) redirect("/login");

  let rows: { id: number; title: string; amount: number; paidCount: number }[] = [];
  let missing = false;
  try {
    const db = getDb();
    const list = await db.select().from(schema.specialContributions).orderBy(desc(schema.specialContributions.id)).limit(50);
    const counts = await db
      .select({ id: schema.specialPayments.contributionId, n: sql<number>`count(*)::int` })
      .from(schema.specialPayments)
      .groupBy(schema.specialPayments.contributionId);
    const map = new Map(counts.map((c) => [c.id, Number(c.n)]));
    rows = list.map((c) => ({ id: c.id, title: c.title, amount: c.amount, paidCount: map.get(c.id) ?? 0 }));
  } catch {
    missing = true;
  }

  return (
    <AppShell session={session} active="riwayat">
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">Iuran khusus</h1>
        <p className="text-sm opacity-70">Iuran insidental (santunan, THR, dan sejenisnya). Dana dicatat terpisah dan tidak menambah saldo kas bulanan.</p>
        {missing ? (
          <p className="card p-4 text-sm">
            {session.role === "developer"
              ? "Tabel belum siap. Jalankan workflow Database (tabel dan seed) di GitHub Actions."
              : "Halaman ini belum bisa dimuat. Coba lagi; bila tetap gagal, hubungi developer."}
          </p>
        ) : rows.length === 0 ? (
          <p className="card p-4 text-sm opacity-70">Belum ada iuran khusus.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/iuran-khusus/${r.id}`} className="card flex items-center justify-between gap-3 p-4">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.title}</span>
                    <span className="block text-xs opacity-70">{formatRupiah(r.amount)} per anggota</span>
                  </span>
                  <span className="text-sm">{r.paidCount} sudah bayar</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {canMutate(session.role) && !missing ? <CreateSpecialForm /> : null}
      </div>
    </AppShell>
  );
}
