"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "../../db/client";
import { validateNewAccount } from "../../lib/account";
import { writeAudit } from "../../lib/audit";
import { getSession } from "../../lib/auth";
import { loadMember, loadMemberAccount, loadMembers, loadMembersWithAccount } from "../../lib/queries";
import { BULK_BATCH_SIZE, generatePassword, suggestUsername, uniqueUsername } from "../../lib/member-account";
import { normalizeWhatsapp } from "../../lib/format";
import { canManageMemberAccounts } from "../../lib/permissions";
import { hashPassword } from "../../lib/password";
import type { FormState } from "../actions";

export type AccountFormState = FormState & { whatsappText?: string };

async function requireManager() {
  const session = await getSession();
  if (!session || !canManageMemberAccounts(session.role)) return null;
  return session;
}

export async function createMemberAccountAction(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const session = await requireManager();
  if (!session) return { error: "Hanya bendahara dan developer yang boleh membuat akun anggota" };
  const memberId = Number(formData.get("memberId"));
  const member = Number.isInteger(memberId) ? await loadMember(memberId) : null;
  if (!member) return { error: "Anggota tidak ditemukan" };
  if (await loadMemberAccount(memberId)) return { error: "Anggota ini sudah punya akun" };

  const parsed = validateNewAccount({
    name: member.nama,
    username: formData.get("username"),
    password: formData.get("password"),
    role: "anggota",
  });
  if (!parsed.ok) return { error: parsed.error };
  const v = parsed.value;

  const db = getDb();
  const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, v.username)).limit(1);
  if (taken) return { error: "Username sudah dipakai, pilih yang lain" };

  const [created] = await db
    .insert(schema.users)
    .values({ name: v.name, username: v.username, passwordHash: await hashPassword(v.password), role: "anggota" })
    .returning({ id: schema.users.id });
  if (!created) return { error: "Gagal membuat akun" };
  try {
    await db.insert(schema.memberAccounts).values({ userId: created.id, memberId });
  } catch {
    await db.delete(schema.users).where(eq(schema.users.id, created.id));
    return { error: "Fitur ini belum siap. Hubungi developer aplikasi." };
  }
  await writeAudit(session, {
    action: "tambah_akun_anggota",
    targetTable: "users",
    targetId: created.id,
    summary: `Membuat akun anggota ${v.username} untuk ${member.nama} (no. ${member.nomorUrut})`,
  });
  revalidatePath(`/anggota/${memberId}/akun`);
  return { ok: `Akun ${v.username} dibuat. Kirim username dan kata sandi ke anggota.` };
}

async function loadOwnedAccount(memberId: number) {
  const account = await loadMemberAccount(memberId);
  return account;
}

export async function resetMemberPasswordAction(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const session = await requireManager();
  if (!session) return { error: "Hanya bendahara dan developer yang boleh mengelola akun anggota" };
  const memberId = Number(formData.get("memberId"));
  const password = String(formData.get("password") ?? "");
  const account = Number.isInteger(memberId) ? await loadOwnedAccount(memberId) : null;
  if (!account) return { error: "Akun anggota tidak ditemukan" };
  if (password.length < 8) return { error: "Kata sandi minimal 8 karakter" };
  await getDb().update(schema.users).set({ passwordHash: await hashPassword(password) }).where(eq(schema.users.id, account.userId));
  await writeAudit(session, {
    action: "ganti_sandi_akun_anggota",
    targetTable: "users",
    targetId: account.userId,
    summary: `Mengganti kata sandi akun anggota ${account.username}`,
  });
  return { ok: "Kata sandi diganti. Kirim kata sandi baru ke anggota." };
}

export async function toggleMemberAccountAction(formData: FormData): Promise<void> {
  const session = await requireManager();
  if (!session) return;
  const memberId = Number(formData.get("memberId"));
  const account = Number.isInteger(memberId) ? await loadOwnedAccount(memberId) : null;
  if (!account) return;
  await getDb().update(schema.users).set({ isActive: !account.isActive }).where(eq(schema.users.id, account.userId));
  await writeAudit(session, {
    action: account.isActive ? "nonaktifkan_akun_anggota" : "aktifkan_akun_anggota",
    targetTable: "users",
    targetId: account.userId,
    summary: `${account.isActive ? "Menonaktifkan" : "Mengaktifkan"} akun anggota ${account.username}`,
  });
  revalidatePath(`/anggota/${memberId}/akun`);
}

export type BulkCreated = { memberId: number; nomorUrut: number; nama: string; username: string; password: string; whatsapp: string | null };
export type BulkState = FormState & { created?: BulkCreated[]; remaining?: number };

/** Membuat akun untuk beberapa anggota aktif yang belum punya akun (per kelompok, agar tidak kehabisan waktu). */
export async function createBulkAccountsAction(_prev: BulkState, _formData: FormData): Promise<BulkState> {
  const session = await requireManager();
  if (!session) return { error: "Hanya bendahara dan developer yang boleh membuat akun anggota" };
  const linked = await loadMembersWithAccount();
  if (!linked) return { error: "Fitur ini belum siap. Hubungi developer aplikasi." };

  const all = (await loadMembers()).filter((m) => m.isActive && !linked.has(m.id));
  const batch = all.slice(0, BULK_BATCH_SIZE);
  if (batch.length === 0) return { ok: "Semua anggota aktif sudah punya akun.", created: [], remaining: 0 };

  const db = getDb();
  const taken = new Set((await db.select({ username: schema.users.username }).from(schema.users)).map((u) => u.username));
  const created: BulkCreated[] = [];
  for (const m of batch) {
    const username = uniqueUsername(suggestUsername(m.nama, m.nomorUrut), taken);
    const password = generatePassword();
    const [user] = await db
      .insert(schema.users)
      .values({ name: m.nama.slice(0, 60), username, passwordHash: await hashPassword(password), role: "anggota" })
      .returning({ id: schema.users.id });
    if (!user) continue;
    try {
      await db.insert(schema.memberAccounts).values({ userId: user.id, memberId: m.id });
    } catch {
      await db.delete(schema.users).where(eq(schema.users.id, user.id));
      continue;
    }
    taken.add(username);
    created.push({ memberId: m.id, nomorUrut: m.nomorUrut, nama: m.nama, username, password, whatsapp: normalizeWhatsapp(m.whatsappNumber) });
  }
  await writeAudit(session, {
    action: "tambah_akun_anggota_massal",
    targetTable: "users",
    targetId: null,
    summary: `Membuat ${created.length} akun anggota sekaligus`,
  });
  revalidatePath("/anggota");
  return { ok: `${created.length} akun dibuat. Kirim username dan kata sandi ke tiap anggota.`, created, remaining: all.length - created.length };
}
