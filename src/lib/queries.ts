import { MONTHLY_AMOUNT_KEY, parseMonthlyAmount } from "./monthly-amount";
import { ANNOUNCEMENT_KEY, parseAnnouncement, type Announcement } from "./announcement";
import { and, asc, desc, eq, gte, inArray, like, lte, or, sql } from "drizzle-orm";
import { ROLE_LABEL, parseRole } from "./account";
import { proofPaymentNote } from "./proof";
import { getDb, schema } from "../db/client";
import { memberStart, type ExpenseRow, type MemberRow, type PaymentRow, type YearMonth } from "./kas";
import type { LedgerExpense, LedgerPayment } from "./ledger";

const memberColumns = {
  id: schema.members.id,
  nomorUrut: schema.members.nomorUrut,
  nama: schema.members.nama,
  whatsappNumber: schema.members.whatsappNumber,
  platform: schema.members.platform,
  isActive: schema.members.isActive,
  createdAt: schema.members.createdAt,
};

/** Bulan iuran paling awal per anggota (semua tahun). */
async function loadFirstPaid(memberId?: number): Promise<Map<number, YearMonth>> {
  const rows = await getDb()
    .select({
      memberId: schema.monthlyPayments.memberId,
      first: sql<number>`min(${schema.monthlyPayments.year} * 12 + ${schema.monthlyPayments.month} - 1)::int`,
    })
    .from(schema.monthlyPayments)
    .where(memberId === undefined ? undefined : eq(schema.monthlyPayments.memberId, memberId))
    .groupBy(schema.monthlyPayments.memberId);
  return new Map(rows.map((r) => [r.memberId, { year: Math.floor(Number(r.first) / 12), month: (Number(r.first) % 12) + 1 }]));
}

export async function loadMembers(): Promise<MemberRow[]> {
  const [rows, firstPaid] = await Promise.all([
    getDb().select(memberColumns).from(schema.members).orderBy(asc(schema.members.nomorUrut)),
    loadFirstPaid(),
  ]);
  return rows.map(({ createdAt, ...m }) => ({ ...m, mulai: memberStart(createdAt, firstPaid.get(m.id) ?? null) }));
}

export async function loadMember(id: number): Promise<MemberRow | null> {
  const [rows, firstPaid] = await Promise.all([
    getDb().select(memberColumns).from(schema.members).where(eq(schema.members.id, id)).limit(1),
    loadFirstPaid(id),
  ]);
  if (!rows[0]) return null;
  const { createdAt, ...m } = rows[0];
  return { ...m, mulai: memberStart(createdAt, firstPaid.get(m.id) ?? null) };
}

export async function loadPayments(year: number): Promise<PaymentRow[]> {
  return getDb()
    .select({
      memberId: schema.monthlyPayments.memberId,
      year: schema.monthlyPayments.year,
      month: schema.monthlyPayments.month,
      amount: schema.monthlyPayments.amount,
    })
    .from(schema.monthlyPayments)
    .where(eq(schema.monthlyPayments.year, year));
}

export async function loadExpenses(year: number): Promise<ExpenseRow[]> {
  return getDb()
    .select({ expenseDate: schema.expenses.expenseDate, amount: schema.expenses.amount })
    .from(schema.expenses)
    .where(and(gte(schema.expenses.expenseDate, `${year}-01-01`), lte(schema.expenses.expenseDate, `${year}-12-31`)));
}

export async function loadTotals(): Promise<{ income: number; expense: number }> {
  const db = getDb();
  const [income] = await db
    .select({ total: sql<number>`coalesce(sum(${schema.monthlyPayments.amount}), 0)::int` })
    .from(schema.monthlyPayments);
  const [expense] = await db
    .select({ total: sql<number>`coalesce(sum(${schema.expenses.amount}), 0)::int` })
    .from(schema.expenses);
  return { income: Number(income?.total ?? 0), expense: Number(expense?.total ?? 0) };
}

export async function loadYears(): Promise<number[]> {
  const rows = await getDb()
    .selectDistinct({ year: schema.monthlyPayments.year })
    .from(schema.monthlyPayments)
    .orderBy(asc(schema.monthlyPayments.year));
  return rows.map((r) => r.year);
}

export type MemberPayment = {
  id: number;
  memberId: number;
  year: number;
  month: number;
  amount: number;
  trxCode: string;
  notes: string | null;
  paidAt: Date;
};

const paymentColumns = {
  id: schema.monthlyPayments.id,
  memberId: schema.monthlyPayments.memberId,
  year: schema.monthlyPayments.year,
  month: schema.monthlyPayments.month,
  amount: schema.monthlyPayments.amount,
  trxCode: schema.monthlyPayments.trxCode,
  notes: schema.monthlyPayments.notes,
  paidAt: schema.monthlyPayments.paidAt,
};

export async function loadMemberPayments(memberId: number, year: number): Promise<MemberPayment[]> {
  return getDb()
    .select(paymentColumns)
    .from(schema.monthlyPayments)
    .where(and(eq(schema.monthlyPayments.memberId, memberId), eq(schema.monthlyPayments.year, year)))
    .orderBy(asc(schema.monthlyPayments.month));
}

/** Semua baris iuran dari satu transaksi (kode dasar atau kode-1, kode-2, ...). */
export async function loadPaymentsByTrx(baseCode: string): Promise<MemberPayment[]> {
  return getDb()
    .select(paymentColumns)
    .from(schema.monthlyPayments)
    .where(or(eq(schema.monthlyPayments.trxCode, baseCode), like(schema.monthlyPayments.trxCode, `${baseCode}-%`)))
    .orderBy(asc(schema.monthlyPayments.month));
}

/** Peran pencatat satu transaksi iuran, untuk tulisan "Dicatat oleh" di kuitansi. */
export async function loadRecorderLabel(baseCode: string): Promise<string | undefined> {
  const [row] = await getDb()
    .select({ role: schema.users.role })
    .from(schema.monthlyPayments)
    .innerJoin(schema.users, eq(schema.users.id, schema.monthlyPayments.recordedByUserId))
    .where(or(eq(schema.monthlyPayments.trxCode, baseCode), like(schema.monthlyPayments.trxCode, `${baseCode}-%`)))
    .limit(1);
  const role = parseRole(row?.role);
  return role ? ROLE_LABEL[role] : undefined;
}

export async function loadPayment(id: number): Promise<MemberPayment | null> {
  const rows = await getDb()
    .select(paymentColumns)
    .from(schema.monthlyPayments)
    .where(eq(schema.monthlyPayments.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export type AuditRow = {
  id: number;
  actorUsername: string;
  actorRole: string;
  action: string;
  summary: string;
  createdAt: Date;
};

export async function loadAuditPage(page: number, perPage: number): Promise<{ rows: AuditRow[]; total: number }> {
  const db = getDb();
  const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.auditLogs);
  const rows = await db
    .select({
      id: schema.auditLogs.id,
      actorUsername: schema.auditLogs.actorUsername,
      actorRole: schema.auditLogs.actorRole,
      action: schema.auditLogs.action,
      summary: schema.auditLogs.summary,
      createdAt: schema.auditLogs.createdAt,
    })
    .from(schema.auditLogs)
    .orderBy(desc(schema.auditLogs.createdAt), desc(schema.auditLogs.id))
    .limit(perPage)
    .offset((page - 1) * perPage);
  return { rows, total: Number(count?.n ?? 0) };
}

export async function loadLedgerSources(): Promise<{ payments: LedgerPayment[]; expenses: LedgerExpense[] }> {
  const db = getDb();
  const payments = await db
    .select({
      id: schema.monthlyPayments.id,
      memberName: schema.members.nama,
      year: schema.monthlyPayments.year,
      month: schema.monthlyPayments.month,
      amount: schema.monthlyPayments.amount,
      trxCode: schema.monthlyPayments.trxCode,
      paidAt: schema.monthlyPayments.paidAt,
    })
    .from(schema.monthlyPayments)
    .innerJoin(schema.members, eq(schema.monthlyPayments.memberId, schema.members.id));
  const expenses = await db
    .select({
      id: schema.expenses.id,
      expenseDate: schema.expenses.expenseDate,
      category: schema.expenses.category,
      description: schema.expenses.description,
      amount: schema.expenses.amount,
      trxCode: schema.expenses.trxCode,
    })
    .from(schema.expenses);
  return { payments, expenses };
}

export type ExpenseDetail = {
  id: number;
  expenseDate: string;
  category: string;
  description: string | null;
  amount: number;
  trxCode: string;
};

export async function loadExpense(id: number): Promise<ExpenseDetail | null> {
  const rows = await getDb()
    .select({
      id: schema.expenses.id,
      expenseDate: schema.expenses.expenseDate,
      category: schema.expenses.category,
      description: schema.expenses.description,
      amount: schema.expenses.amount,
      trxCode: schema.expenses.trxCode,
    })
    .from(schema.expenses)
    .where(eq(schema.expenses.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export const PUBLIC_TOKEN_KEY = "public_token";

/** Nilai pengaturan, atau null bila belum ada (atau tabel belum dibuat lewat workflow Database). */
export async function getSetting(key: string): Promise<string | null> {
  try {
    const rows = await getDb()
      .select({ value: schema.appSettings.value })
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, key))
      .limit(1);
    return rows[0]?.value ?? null;
  } catch {
    return null;
  }
}

export async function setSetting(key: string, value: string): Promise<void> {
  await getDb()
    .insert(schema.appSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value, updatedAt: new Date() } });
}

export async function deleteSetting(key: string): Promise<void> {
  await getDb().delete(schema.appSettings).where(eq(schema.appSettings.key, key));
}

export async function loadRecentExpenses(limit: number): Promise<ExpenseDetail[]> {
  return getDb()
    .select({
      id: schema.expenses.id,
      expenseDate: schema.expenses.expenseDate,
      category: schema.expenses.category,
      description: schema.expenses.description,
      amount: schema.expenses.amount,
      trxCode: schema.expenses.trxCode,
    })
    .from(schema.expenses)
    .orderBy(desc(schema.expenses.expenseDate), desc(schema.expenses.id))
    .limit(limit);
}

export type ChangeRequestRow = {
  id: number;
  memberId: number;
  memberNama: string;
  memberWhatsapp: string | null;
  proposedNama: string | null;
  proposedWhatsapp: string | null;
  note: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: Date;
  reviewNote: string | null;
};

export async function loadChangeRequests(limit = 100): Promise<ChangeRequestRow[]> {
  return getDb()
    .select({
      id: schema.memberChangeRequests.id,
      memberId: schema.memberChangeRequests.memberId,
      memberNama: schema.members.nama,
      memberWhatsapp: schema.members.whatsappNumber,
      proposedNama: schema.memberChangeRequests.proposedNama,
      proposedWhatsapp: schema.memberChangeRequests.proposedWhatsapp,
      note: schema.memberChangeRequests.note,
      status: schema.memberChangeRequests.status,
      createdAt: schema.memberChangeRequests.createdAt,
      reviewNote: schema.memberChangeRequests.reviewNote,
    })
    .from(schema.memberChangeRequests)
    .innerJoin(schema.members, eq(schema.memberChangeRequests.memberId, schema.members.id))
    .orderBy(desc(schema.memberChangeRequests.createdAt))
    .limit(limit);
}

/** Jumlah usulan menunggu. 0 bila tabel belum dibuat (workflow Database belum dijalankan). */
export async function countPendingChangeRequests(): Promise<number> {
  try {
    const [row] = await getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.memberChangeRequests)
      .where(eq(schema.memberChangeRequests.status, "pending"));
    return Number(row?.n ?? 0);
  } catch {
    return 0;
  }
}

export async function loadAnnouncement(): Promise<Announcement | null> {
  return parseAnnouncement(await getSetting(ANNOUNCEMENT_KEY));
}

/** Id anggota yang terhubung ke akun anggota; null bila belum terhubung (atau tabel belum dibuat). */
export async function loadLinkedMemberId(userId: number): Promise<number | null> {
  try {
    const rows = await getDb()
      .select({ memberId: schema.memberAccounts.memberId })
      .from(schema.memberAccounts)
      .where(eq(schema.memberAccounts.userId, userId))
      .limit(1);
    return rows[0]?.memberId ?? null;
  } catch {
    return null;
  }
}

export type MemberAccountInfo = { userId: number; username: string; isActive: boolean };

/** Akun yang terhubung ke satu anggota; null bila belum ada (atau tabel belum dibuat). */
export async function loadMemberAccount(memberId: number): Promise<MemberAccountInfo | null> {
  try {
    const rows = await getDb()
      .select({ userId: schema.users.id, username: schema.users.username, isActive: schema.users.isActive })
      .from(schema.memberAccounts)
      .innerJoin(schema.users, eq(schema.memberAccounts.userId, schema.users.id))
      .where(eq(schema.memberAccounts.memberId, memberId))
      .limit(1);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export type MyChangeRequest = {
  id: number;
  proposedNama: string | null;
  proposedWhatsapp: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: Date;
  reviewNote: string | null;
};

/** Usulan terbaru satu anggota (tabel belum ada: daftar kosong). */
export async function loadMemberChangeRequests(memberId: number, limit = 3): Promise<MyChangeRequest[]> {
  try {
    return await getDb()
      .select({
        id: schema.memberChangeRequests.id,
        proposedNama: schema.memberChangeRequests.proposedNama,
        proposedWhatsapp: schema.memberChangeRequests.proposedWhatsapp,
        status: schema.memberChangeRequests.status,
        createdAt: schema.memberChangeRequests.createdAt,
        reviewNote: schema.memberChangeRequests.reviewNote,
      })
      .from(schema.memberChangeRequests)
      .where(eq(schema.memberChangeRequests.memberId, memberId))
      .orderBy(desc(schema.memberChangeRequests.createdAt))
      .limit(limit);
  } catch {
    return [];
  }
}

/** Id anggota yang sudah punya akun; null bila tabel akun anggota belum dibuat. */
export async function loadMembersWithAccount(): Promise<Set<number> | null> {
  try {
    const rows = await getDb().select({ memberId: schema.memberAccounts.memberId }).from(schema.memberAccounts);
    return new Set(rows.map((r) => r.memberId));
  } catch {
    return null;
  }
}

export type ProofRow = {
  id: number;
  memberId: number;
  memberNama: string;
  nomorUrut: number;
  year: number;
  months: string;
  note: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: Date;
  reviewNote: string | null;
};

const proofColumns = {
  id: schema.paymentProofs.id,
  memberId: schema.paymentProofs.memberId,
  memberNama: schema.members.nama,
  nomorUrut: schema.members.nomorUrut,
  year: schema.paymentProofs.year,
  months: schema.paymentProofs.months,
  note: schema.paymentProofs.note,
  status: schema.paymentProofs.status,
  createdAt: schema.paymentProofs.createdAt,
  reviewNote: schema.paymentProofs.reviewNote,
};

/** Bukti transfer untuk bendahara (terbaru dulu). Melempar galat bila tabel belum dibuat. */
export async function loadProofs(limit = 60): Promise<ProofRow[]> {
  return getDb()
    .select(proofColumns)
    .from(schema.paymentProofs)
    .innerJoin(schema.members, eq(schema.paymentProofs.memberId, schema.members.id))
    .orderBy(desc(schema.paymentProofs.createdAt))
    .limit(limit);
}

/** Uang yang benar-benar tercatat untuk tiap bukti yang disetujui (dari catatan iurannya). */
export async function loadProofPaidTotals(ids: number[]): Promise<Map<number, number>> {
  const totals = new Map<number, number>();
  if (ids.length === 0) return totals;
  const rows = await getDb()
    .select({ notes: schema.monthlyPayments.notes, amount: schema.monthlyPayments.amount })
    .from(schema.monthlyPayments)
    .where(inArray(schema.monthlyPayments.notes, ids.map(proofPaymentNote)));
  for (const r of rows) {
    const id = Number(r.notes?.slice(r.notes.indexOf("#") + 1));
    totals.set(id, (totals.get(id) ?? 0) + r.amount);
  }
  return totals;
}

export async function loadPendingProofCount(): Promise<number> {
  try {
    const [row] = await getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.paymentProofs)
      .where(eq(schema.paymentProofs.status, "pending"));
    return row?.n ?? 0;
  } catch {
    return 0;
  }
}

export async function loadMemberProofs(memberId: number, limit = 5): Promise<ProofRow[]> {
  try {
    return await getDb()
      .select(proofColumns)
      .from(schema.paymentProofs)
      .innerJoin(schema.members, eq(schema.paymentProofs.memberId, schema.members.id))
      .where(eq(schema.paymentProofs.memberId, memberId))
      .orderBy(desc(schema.paymentProofs.createdAt))
      .limit(limit);
  } catch {
    return [];
  }
}

/** Nominal iuran bulanan saat ini (pengaturan bendahara, bawaan Rp5.000). */
export async function loadMonthlyAmount(): Promise<number> {
  return parseMonthlyAmount(await getSetting(MONTHLY_AMOUNT_KEY));
}
