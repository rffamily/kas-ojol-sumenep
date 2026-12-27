import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { DEFAULT_MONTHLY_AMOUNT, PLATFORMS, ROLES } from "../lib/constants";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ROLES }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const members = pgTable("members", {
  id: serial("id").primaryKey(),
  nomorUrut: integer("nomor_urut").notNull().unique(),
  nama: text("nama").notNull(),
  whatsappNumber: text("whatsapp_number"),
  platform: text("platform", { enum: PLATFORMS }).notNull().default("lainnya"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const monthlyPayments = pgTable(
  "monthly_payments",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    amount: integer("amount").notNull().default(DEFAULT_MONTHLY_AMOUNT),
    trxCode: text("trx_code").notNull().unique(),
    notes: text("notes"),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    recordedByUserId: integer("recorded_by_user_id").references(() => users.id),
  },
  (t) => [uniqueIndex("monthly_payments_member_year_month_uq").on(t.memberId, t.year, t.month)],
);

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  expenseDate: date("expense_date", { mode: "string" }).notNull(),
  category: text("category").notNull(),
  description: text("description"),
  amount: integer("amount").notNull(),
  trxCode: text("trx_code").notNull().unique(),
  recordedByUserId: integer("recorded_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    actorUserId: integer("actor_user_id").references(() => users.id),
    actorUsername: text("actor_username").notNull(),
    actorRole: text("actor_role").notNull(),
    action: text("action").notNull(),
    targetTable: text("target_table").notNull(),
    targetId: text("target_id"),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_created_at_idx").on(t.createdAt)],
);

/** Pengaturan aplikasi sederhana (mis. tautan Kas Terbuka). */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Usulan anggota untuk mengganti nama atau nomor WhatsApp; harus disetujui bendahara atau developer. */
export const memberChangeRequests = pgTable(
  "member_change_requests",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    proposedNama: text("proposed_nama"),
    proposedWhatsapp: text("proposed_whatsapp"),
    note: text("note"),
    status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedByUserId: integer("reviewed_by_user_id").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
  },
  (t) => [index("member_change_requests_status_idx").on(t.status)],
);

/** Foto profil akun (JPEG kecil, base64). Tabel terpisah agar tabel users tidak berubah. */
export const userAvatars = pgTable("user_avatars", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id),
  data: text("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Hubungan akun anggota ke data anggota (satu akun untuk satu anggota). Tabel terpisah agar tabel users tidak berubah. */
export const memberAccounts = pgTable("member_accounts", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id),
  memberId: integer("member_id")
    .notNull()
    .unique()
    .references(() => members.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Bukti transfer iuran dari anggota; dicatat sebagai kas masuk setelah bendahara menyetujui. Foto JPEG kecil (base64). */
export const paymentProofs = pgTable(
  "payment_proofs",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    year: integer("year").notNull(),
    months: text("months").notNull(),
    image: text("image").notNull(),
    note: text("note"),
    status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedByUserId: integer("reviewed_by_user_id").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
  },
  (t) => [index("payment_proofs_status_idx").on(t.status)],
);

/** Iuran khusus/insidental (mis. santunan, THR). Dicatat terpisah dari saldo kas bulanan. */
export const specialContributions = pgTable("special_contributions", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  amount: integer("amount").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdByUserId: integer("created_by_user_id").references(() => users.id),
});

/** Pembayaran iuran khusus per anggota (satu anggota satu kali per iuran). */
export const specialPayments = pgTable(
  "special_payments",
  {
    id: serial("id").primaryKey(),
    contributionId: integer("contribution_id")
      .notNull()
      .references(() => specialContributions.id),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    amount: integer("amount").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    recordedByUserId: integer("recorded_by_user_id").references(() => users.id),
  },
  (t) => [uniqueIndex("special_payments_unique").on(t.contributionId, t.memberId)],
);

/** Catatan anggota keluar/pindah (tanggal dan alasan). Anggota tetap tersimpan, hanya dinonaktifkan. */
export const memberExits = pgTable("member_exits", {
  memberId: integer("member_id")
    .primaryKey()
    .references(() => members.id),
  exitDate: date("exit_date").notNull(),
  reason: text("reason"),
  createdByUserId: integer("created_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
