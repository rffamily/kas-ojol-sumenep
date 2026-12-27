"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "../../db/client";
import { canChangeUsername, validateDisplayName, validateUsername } from "../../lib/account";
import { writeAudit } from "../../lib/audit";
import { getSession } from "../../lib/auth";
import { validateAvatarDataUrl } from "../../lib/avatar";
import { verifyPassword } from "../../lib/password";
import { createRateLimiter } from "../../lib/rate-limit";
import type { FormState } from "../actions";

const NO_SESSION: FormState = { error: "Sesi berakhir, silakan masuk lagi" };
const usernameLimiter = createRateLimiter(5, 15 * 60 * 1000);

export async function updateNameAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return NO_SESSION;
  const parsed = validateDisplayName(formData.get("name"));
  if (!parsed.ok) return { error: parsed.error };
  if (parsed.value === session.name) return { ok: "Nama tidak berubah" };
  await getDb().update(schema.users).set({ name: parsed.value }).where(eq(schema.users.id, session.id));
  await writeAudit(session, {
    action: "ubah_nama_akun",
    targetTable: "users",
    targetId: session.id,
    summary: `Mengubah nama tampilan dari ${session.name} menjadi ${parsed.value}`,
  });
  revalidatePath("/", "layout");
  return { ok: "Nama berhasil diubah" };
}

export async function updateUsernameAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return NO_SESSION;
  if (!canChangeUsername(session.role)) return { error: "Username akun developer tetap dan tidak bisa diubah" };

  const key = String(session.id);
  const limit = usernameLimiter.check(key, Date.now());
  if (!limit.allowed) return { error: "Terlalu banyak percobaan. Coba lagi beberapa menit lagi" };

  const parsed = validateUsername(formData.get("username"));
  if (!parsed.ok) return { error: parsed.error };
  if (parsed.value === session.username) return { ok: "Username tidak berubah" };

  const db = getDb();
  const [me] = await db.select({ hash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, session.id)).limit(1);
  if (!me || !(await verifyPassword(String(formData.get("password") ?? ""), me.hash))) {
    return { error: "Kata sandi salah" };
  }
  const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, parsed.value)).limit(1);
  if (taken) return { error: "Username sudah dipakai" };

  await db.update(schema.users).set({ username: parsed.value }).where(eq(schema.users.id, session.id));
  usernameLimiter.reset(key);
  await writeAudit(session, {
    action: "ubah_username_akun",
    targetTable: "users",
    targetId: session.id,
    summary: `Mengubah username dari ${session.username} menjadi ${parsed.value}`,
  });
  revalidatePath("/", "layout");
  return { ok: "Username berhasil diubah. Gunakan username baru saat masuk berikutnya" };
}

export async function saveAvatarAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return NO_SESSION;
  const parsed = validateAvatarDataUrl(formData.get("avatar"));
  if (!parsed.ok) return { error: parsed.error };
  try {
    await getDb()
      .insert(schema.userAvatars)
      .values({ userId: session.id, data: parsed.base64 })
      .onConflictDoUpdate({ target: schema.userAvatars.userId, set: { data: parsed.base64, updatedAt: new Date() } });
  } catch {
    return { error: "Fitur ini belum siap. Hubungi developer aplikasi." };
  }
  await writeAudit(session, {
    action: "ubah_foto_akun",
    targetTable: "user_avatars",
    targetId: session.id,
    summary: "Mengganti foto profil",
  });
  revalidatePath("/", "layout");
  return { ok: "Foto profil disimpan" };
}

export async function removeAvatarAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return NO_SESSION;
  try {
    await getDb().delete(schema.userAvatars).where(eq(schema.userAvatars.userId, session.id));
  } catch {
    return { error: "Fitur foto belum siap" };
  }
  await writeAudit(session, {
    action: "hapus_foto_akun",
    targetTable: "user_avatars",
    targetId: session.id,
    summary: "Menghapus foto profil",
  });
  revalidatePath("/", "layout");
  return { ok: "Foto profil dihapus" };
}
