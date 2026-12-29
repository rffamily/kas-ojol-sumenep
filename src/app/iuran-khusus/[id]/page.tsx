import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import AppShell from "../../../components/AppShell";
import ReportShare from "../../../components/ReportShare";
import { getDb, schema } from "../../../db/client";
import { getStaffSession } from "../../../lib/auth";
import { formatRupiah } from "../../../lib/format";
import { canMutate } from "../../../lib/permissions";
import { loadMembers } from "../../../lib/queries";
import { buildSpecialText } from "../../../lib/special-contribution";
import EditSpecialCard from "./edit-card";
import MemberToggleList from "./member-toggle-list";

export const dynamic = "force-dynamic";

export default async function SpecialDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getStaffSession();
  if (!session) redirect("/login");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const db = getDb();
  const [c] = await db.select().from(schema.specialContributions).where(eq(schema.specialContributions.id, id)).limit(1);
  if (!c) notFound();
  const [payments, members] = await Promise.all([
    db.select({ memberId: schema.specialPayments.memberId }).from(schema.specialPayments).where(eq(schema.specialPayments.contributionId, id)),
    loadMembers(),
  ]);
  const paidSet = new Set(payments.map((p) => p.memberId));
  const active = members.filter((m) => m.isActive || paidSet.has(m.id));
  const paid = active.filter((m) => paidSet.has(m.id));
  const unpaid = active.filter((m) => !paidSet.has(m.id));
  const mutate = canMutate(session.role);
  const text = buildSpecialText({ title: c.title, amount: c.amount, paid: paid.map((m) => m.nama), unpaid: unpaid.map((m) => m.nama) });

  return (
    <AppShell session={session} active="riwayat">
      <div className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <h1 className="text-xl font-bold">{c.title}</h1>
          <Link href="/iuran-khusus" className="btn-ghost">
            Semua iuran
          </Link>
        </div>
        <section className="card p-4 text-sm">
          <p>Nominal: {formatRupiah(c.amount)} per anggota</p>
          <p className="font-semibold">
            Terkumpul: {formatRupiah(paid.length * c.amount)} ({paid.length} dari {active.length} anggota)
          </p>
          <p className="mt-1 text-xs opacity-70">Dicatat terpisah dari saldo kas bulanan.</p>
        </section>
        {mutate ? <EditSpecialCard key={`${c.title}-${c.amount}`} id={c.id} title={c.title} amount={c.amount} paidCount={payments.length} /> : null}
        <MemberToggleList contributionId={c.id} members={active.map((m) => ({ id: m.id, nama: m.nama, isPaid: paidSet.has(m.id) }))} canMutate={mutate} />
        <ReportShare text={text} />
      </div>
    </AppShell>
  );
}
