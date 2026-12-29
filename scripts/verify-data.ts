import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { formatRupiah, normalizeWhatsapp } from "../src/lib/format";
import { DEFAULT_MONTHLY_AMOUNT, INITIAL_BALANCE } from "../src/lib/constants";
import { buildImport, cleanName, importTrxCode, isSummaryRow, parseKasWorkbook } from "../src/lib/import-xlsx";
import { canonicalApkUrl, cleanBody, isNewerBuild, isUserFacing, parseReleaseTag, splitTitle } from "../src/lib/changelog";
import { fileNameFromDisposition, publicLinkMessage, shareMessage, whatsappTextLink } from "../src/lib/export-share";
import { LOCK_GRACE_MS, LOCK_INIT_SCRIPT, shouldLockOnResume, shouldLockOnStart } from "../src/lib/app-lock";
import { buildArrearsList, generatePublicToken, isValidTokenShape, tokensEqual, totalOwed } from "../src/lib/transparency";
import { buildMonthlyReport, parseMonthParam } from "../src/lib/monthly-report";
import { describeChange, isNoChange, validateChangeRequest } from "../src/lib/change-request";
import { validateAvatarDataUrl, AVATAR_PREFIX } from "../src/lib/avatar";
import { ROLE_LABEL, canChangeUsername, checkAccountChange, validateDisplayName, validateUsername, parseRole, validateNewAccount } from "../src/lib/account";
import { reminderLink, reminderMessage } from "../src/lib/reminder";
import { installMode } from "../src/lib/install-prompt";
import { axisLabel, clampChartYear, niceScale } from "../src/lib/chart";
import { arrearsHue, arrearsTone } from "../src/lib/arrears-color";
import { ANNOUNCEMENT_MAX, parseAnnouncement, serializeAnnouncement, validateAnnouncement } from "../src/lib/announcement";
import { BENDAHARA_WHATSAPP, generalPaymentMessage, memberPaymentMessage, paymentLink } from "../src/lib/payment";
import { SESSION_TTL_SECONDS, isSessionRevoked, issuedAtFromExp, sessionRevokeKey } from "../src/lib/session-revoke";
import { buildBackupWorkbook } from "../src/lib/backup-xlsx";
import { buildReceiptPdf, receiptPdfLines } from "../src/lib/receipt-pdf";
import { buildGroupReminder, reminderDayKey } from "../src/lib/reminder";
import { accountRequestLink, credentialMessage, generatePassword, suggestUsername } from "../src/lib/member-account";
import { myPaymentRows } from "../src/lib/member-view";
import { isStaff, canManageMemberAccounts } from "../src/lib/permissions";
import { NOTIFY_DAYS, reminderNotification } from "../src/lib/notify";
import { BULK_BATCH_SIZE, uniqueUsername } from "../src/lib/member-account";
import { parseProofMonths, proofTotal, validateProofDataUrl, validateProofMonths } from "../src/lib/proof";
import { buildLedger as buildLedgerForRecap, filterLedger as filterLedgerForRecap, normalizeQuery, parseDateParam } from "../src/lib/ledger";
import { MAX_MONTHLY_AMOUNT, parseMonthlyAmount, validateMonthlyAmountInput } from "../src/lib/monthly-amount";
import { buildYearlyRecap, pickRecapYear } from "../src/lib/yearly-recap";
import { apkFileName, isApkAsset } from "../src/lib/changelog";
import { buildSpecialText, validateExitInput, validateSpecialInput } from "../src/lib/special-contribution";
import { recapPdfLines } from "../src/lib/recap-pdf";
import { signToken, verifyToken } from "../src/lib/session-token";
import { ForbiddenError, assertCanMutate, canImport, canMutate, canPostAnnouncement, canReviewChangeRequests, errorToResponse, guardMutation } from "../src/lib/permissions";
import {
  generateExpenseCode,
  baseTrxCode,
  buildReceiptText,
  formatDateId,
  generateTrxCode,
  monthsLabel,
  rowTrxCode,
  validatePaymentInput,
  waLink,
  TRX_PATTERN,
} from "../src/lib/receipt";
import {
  buildLedger,
  filterLedger,
  formatDateTimeWib,
  ledgerTotals,
  paginate,
  parseLedgerType,
  toCsv,
  validateExpenseInput,
  wibDateString,
  type LedgerExpense,
  type LedgerPayment,
} from "../src/lib/ledger";
import { buildReportPdf, toWinAnsi } from "../src/lib/report-pdf";
import { PDFDocument } from "pdf-lib";
import { planMemberSync } from "../src/lib/import-plan";
import { createRateLimiter } from "../src/lib/rate-limit";
import {
  buildMatrix,
  computeDashboard,
  computeTrend,
  countArrears, firstDueMonth, memberStart,
  filterMatrix,
  jakartaYearMonth,
  nextNomorUrut,
  parsePlatform,
  parseStatus,
  shortAmount,
  validateMemberInput,
  type MemberRow,
  type PaymentRow,
} from "../src/lib/kas";
import { hashPassword, normalizeUsername, validateNewPassword, verifyPassword } from "../src/lib/password";

let passed = 0;
async function check(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

// Membuat berkas xlsx contoh dengan tata letak yang sama seperti "Lembar1".
async function makeSampleWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Lembar1");
  const header: (string | Date | null)[] = ["NO", "NAMA", "BULAN TAHUN"];
  ws.addRow(header);
  const months: (string | Date | null)[] = [null, null];
  for (let m = 0; m < 12; m += 1) months.push(new Date(Date.UTC(2026, m, 1)));
  ws.addRow(months);
  ws.addRow([1, "Achmad", 5000, 5000, 5000, 5000]);
  ws.addRow([2, "  Adi   Sumekar ", 5000, 0, 5000]);
  ws.addRow([3, "Irul DPR", 50000]);
  ws.addRow([4, null, 5000]);
  ws.addRow([5, "Belum Bayar"]);
  ws.addRow(["JUMLAH TOTAL", null, 20000, 5000, 5000, 5000]);
  ws.mergeCells("A8:B8"); // seperti berkas asli: A:B digabung sehingga kolom nama ikut terbaca
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}

async function main() {
  await check("formatRupiah memberi pemisah ribuan", () => {
    assert.equal(formatRupiah(1930000), "Rp 1.930.000");
    assert.equal(formatRupiah(5000), "Rp 5.000");
    assert.equal(formatRupiah(0), "Rp 0");
    assert.equal(formatRupiah(-25000), "-Rp 25.000");
  });

  await check("AppShell: header kapsul, menu bawah berikon, dan tombol aksi tema", () => {
    const shell = readFileSync("src/components/AppShell.tsx", "utf8");
    for (const key of ["dashboard", "anggota", "riwayat", "audit", "akun"]) assert.ok(shell.includes(`key: "${key}"`), key);
    assert.ok(shell.includes("glass-strong"));
    assert.ok(shell.includes("rounded-full"));
    assert.ok(shell.includes("ThemeToggle compact"));
    assert.ok(readFileSync("src/app/globals.css", "utf8").includes(".glass-strong"));
  });

  await check("AppShell: ruang atas seukuran status bar agar header tidak menutupi isi", () => {
    const shell = readFileSync("src/components/AppShell.tsx", "utf8");
    assert.ok(shell.includes('paddingTop: "var(--sat)"'));
    assert.ok(shell.includes('top: "var(--sat)"'));
  });

  await check("normalizeWhatsapp mengubah 08... menjadi 628...", () => {
    assert.equal(normalizeWhatsapp("0812-3456-7890"), "6281234567890");
    assert.equal(normalizeWhatsapp("+62 812 3456 7890"), "6281234567890");
    assert.equal(normalizeWhatsapp("81234567890"), "6281234567890");
  });

  await check("laporan bulanan: saldo akhir bulan, rincian kas keluar, dan penunggak nama lengkap", () => {
    assert.deepEqual(parseMonthParam("2026-12"), { year: 2026, month: 12 });
    assert.equal(parseMonthParam("2026-13"), null);
    assert.equal(parseMonthParam(undefined), null);
    const row = (key: string, date: string, type: "masuk" | "keluar", uraian: string, amount: number, saldo: number) => ({
      key, date, type, uraian, trxCode: key, amount, saldo, refId: 1,
    });
    const ledger = [
      row("a", "2026-11-10", "masuk", "Iuran A", 100000, 100000),
      row("b", "2026-12-02", "masuk", "Iuran B", 5000, 105000),
      row("c", "2026-12-05", "keluar", "Santunan: Anggota sakit", 25000, 80000),
      row("d", "2027-01-03", "masuk", "Iuran C", 5000, 85000),
    ];
    const base = { whatsappNumber: null, platform: "lainnya" as const, months: [], total: 0, paidCount: 0 };
    const matrix = [
      { ...base, id: 1, nomorUrut: 1, nama: "Achmad Fauzi", isActive: true, arrears: 2 },
      { ...base, id: 2, nomorUrut: 2, nama: "Budi Santoso", isActive: true, arrears: 4 },
      { ...base, id: 3, nomorUrut: 3, nama: "Citra Nonaktif", isActive: false, arrears: 9 },
    ];
    const r = buildMonthlyReport({ year: 2026, month: 12, ledger, matrix });
    assert.equal(r.saldoAkhir, 80000);
    assert.equal(r.masuk, 5000);
    assert.equal(r.keluar, 25000);
    assert.equal(r.arrearsCount, 2);
    assert.ok(r.text.includes("*LAPORAN KAS OJOL SUMENEP*") && r.text.includes("Desember 2026"));
    assert.ok(r.text.includes("Santunan: Anggota sakit: Rp 25.000"));
    assert.ok(r.text.indexOf("Budi Santoso") < r.text.indexOf("Achmad Fauzi"));
    assert.ok(!r.text.includes("Citra Nonaktif"));
    assert.ok(r.text.includes("Total sekitar Rp 30.000"));
    const nov = buildMonthlyReport({ year: 2026, month: 11, ledger, matrix: [] });
    assert.equal(nov.saldoAkhir, 100000);
    assert.ok(nov.text.includes("Semua anggota aktif sudah lunas."));
    assert.ok(readFileSync("android-native-patch/java/RfFilePlugin.java", "utf8").includes("public void shareText("));
  });

  await check("normalizeWhatsapp menolak nomor kosong atau tidak masuk akal", () => {
    assert.equal(normalizeWhatsapp(""), null);
    assert.equal(normalizeWhatsapp(null), null);
    assert.equal(normalizeWhatsapp("123"), null);
    assert.equal(normalizeWhatsapp("0"), null);
  });

  await check("konstanta awal sesuai spesifikasi", () => {
    assert.equal(DEFAULT_MONTHLY_AMOUNT, 5000);
    assert.equal(INITIAL_BALANCE, 1930000);
  });

  await check("cleanName merapikan spasi", () => {
    assert.equal(cleanName("  Adi   Sumekar "), "Adi Sumekar");
    assert.equal(cleanName(null), "");
  });

  await check("importTrxCode tetap dan unik per anggota-bulan", () => {
    assert.equal(importTrxCode(7, 2026, 3), "IMP-202603-007");
    assert.notEqual(importTrxCode(7, 2026, 3), importTrxCode(8, 2026, 3));
    assert.equal(importTrxCode(7, 2026, 3), importTrxCode(7, 2026, 3));
  });

  await check("buildImport membaca anggota dan pembayaran dari baris", () => {
    const rows: unknown[][] = [
      ["NO", "NAMA", "BULAN TAHUN"],
      [null, null, "2026-01-01", "2026-02-01"],
      [1, "Achmad", 5000, 5000],
      [2, "Aden", 5000, 0],
      [3, "", 5000, 5000],
    ];
    const r = buildImport(rows);
    assert.equal(r.members.length, 2);
    assert.equal(r.payments.length, 3);
    assert.equal(r.totalAmount, 15000);
    assert.deepEqual(r.payments[0], { nomorUrut: 1, year: 2026, month: 1, amount: 5000 });
  });

  await check("buildImport melewati baris JUMLAH TOTAL", () => {
    assert.equal(isSummaryRow("JUMLAH TOTAL"), true);
    assert.equal(isSummaryRow("Jumlah"), true);
    assert.equal(isSummaryRow("Totalianto"), false);
    const rows: unknown[][] = [
      [],
      [null, null, "2026-01-01"],
      [1, "Achmad", 5000],
      ["JUMLAH TOTAL", "JUMLAH TOTAL", 5000],
      [101, "JUMLAH TOTAL", 5000],
    ];
    const r = buildImport(rows);
    assert.equal(r.members.length, 1);
    assert.equal(r.totalAmount, 5000);
  });

  await check("buildImport menolak nomor urut ganda", () => {
    const rows: unknown[][] = [[], [null, null, "2026-01-01"], [1, "A", 5000], [1, "B", 5000]];
    assert.throws(() => buildImport(rows), /ganda/);
  });

  await check("parseKasWorkbook membaca berkas xlsx contoh", async () => {
    const buf = await makeSampleWorkbook();
    const r = await parseKasWorkbook(buf);
    assert.equal(r.members.length, 4);
    assert.equal(r.members[1].nama, "Adi Sumekar");
    assert.equal(r.payments.length, 4 + 2 + 1);
    assert.equal(r.totalAmount, 20000 + 10000 + 50000);
    const irul = r.payments.find((p) => p.nomorUrut === 3);
    assert.deepEqual(irul, { nomorUrut: 3, year: 2026, month: 1, amount: 50000 });
    assert.equal(r.payments.find((p) => p.nomorUrut === 2 && p.month === 2), undefined);
  });

  const kasNow = { year: 2026, month: 3 };
  const kasMembers: MemberRow[] = [
    { id: 1, nomorUrut: 1, nama: "Achmad", whatsappNumber: null, platform: "gojek", isActive: true },
    { id: 2, nomorUrut: 2, nama: "Aden", whatsappNumber: null, platform: "grab", isActive: true },
    { id: 3, nomorUrut: 3, nama: "Pensiun", whatsappNumber: null, platform: "shopeefood", isActive: false },
  ];
  const kasPayments: PaymentRow[] = [
    { memberId: 1, year: 2026, month: 1, amount: 5000 },
    { memberId: 1, year: 2026, month: 2, amount: 5000 },
    { memberId: 1, year: 2026, month: 3, amount: 5000 },
    { memberId: 2, year: 2026, month: 1, amount: 5000 },
    { memberId: 2, year: 2026, month: 3, amount: 50000 },
    { memberId: 2, year: 2025, month: 12, amount: 5000 },
  ];

  await check("jakartaYearMonth memakai waktu WIB (UTC+7)", () => {
    assert.deepEqual(jakartaYearMonth(new Date(Date.UTC(2026, 11, 31, 18, 0))), { year: 2027, month: 1 });
    assert.deepEqual(jakartaYearMonth(new Date(Date.UTC(2026, 11, 12, 12, 0))), { year: 2026, month: 12 });
  });

  await check("shortAmount dan countArrears", () => {
    assert.equal(shortAmount(5000), "5rb");
    assert.equal(shortAmount(2500), "2,5rb");
    assert.equal(shortAmount(500), "500");
    const paid = [true, false, true, false, false, false, false, false, false, false, false, false];
    assert.equal(countArrears(paid, 2026, kasNow), 1);
    assert.equal(countArrears(paid, 2025, kasNow), 10);
    assert.equal(countArrears(paid, 2027, kasNow), 0);
  });

  await check("tunggakan dihitung sejak bulan bergabung", () => {
    const added = new Date(Date.UTC(2026, 11, 5));
    assert.deepEqual(memberStart(added, null), { year: 2026, month: 12 });
    assert.deepEqual(memberStart(added, { year: 2026, month: 4 }), { year: 2026, month: 4 });
    const none = Array(12).fill(false) as boolean[];
    const now = { year: 2026, month: 12 };
    assert.equal(countArrears(none, 2026, now, { year: 2026, month: 12 }), 1);
    assert.equal(countArrears(none, 2026, now, { year: 2026, month: 4 }), 9);
    assert.equal(countArrears(none, 2025, now, { year: 2026, month: 4 }), 0);
    assert.equal(countArrears(none, 2027, { year: 2027, month: 2 }, { year: 2026, month: 4 }), 2);
    assert.equal(firstDueMonth(2025, { year: 2026, month: 4 }), 13);
  });

  await check("buildMatrix: bulan, total, tunggakan per anggota", () => {
    const rows = buildMatrix(kasMembers, kasPayments, 2026, kasNow);
    assert.equal(rows.length, 3);
    assert.equal(rows[0].total, 15000);
    assert.equal(rows[0].paidCount, 3);
    assert.equal(rows[0].arrears, 0);
    assert.equal(rows[1].total, 55000);
    assert.equal(rows[1].months[1], null);
    assert.equal(rows[1].arrears, 1);
    assert.equal(rows[2].arrears, 0);
  });

  await check("filterMatrix: nama, status, dan platform", () => {
    const rows = buildMatrix(kasMembers, kasPayments, 2026, kasNow);
    assert.deepEqual(filterMatrix(rows, { status: "menunggak" }).map((r) => r.id), [2]);
    assert.deepEqual(filterMatrix(rows, { status: "lunas" }).map((r) => r.id), [1]);
    assert.deepEqual(filterMatrix(rows, { status: "nonaktif" }).map((r) => r.id), [3]);
    assert.deepEqual(filterMatrix(rows, { q: "ADE" }).map((r) => r.id), [2]);
    assert.deepEqual(filterMatrix(rows, { platform: "gojek" }).map((r) => r.id), [1]);
    assert.equal(filterMatrix(rows, {}).length, 3);
    assert.equal(parseStatus("aneh"), "semua");
    assert.equal(parsePlatform("grab"), "grab");
    assert.equal(parsePlatform("aneh"), "semua");
  });

  await check("computeDashboard: saldo, bulan ini, lunas, dan tren", () => {
    const d = computeDashboard({
      members: kasMembers,
      payments: kasPayments.filter((p) => p.year === 2026),
      expenses: [{ expenseDate: "2026-03-10", amount: 20000 }],
      totalIncome: 75000,
      totalExpense: 20000,
      now: kasNow,
    });
    assert.equal(d.saldo, 55000);
    assert.equal(d.incomeThisMonth, 55000);
    assert.equal(d.activeCount, 2);
    assert.equal(d.lunasThisMonth, 2);
    assert.equal(d.menunggakThisMonth, 0);
    assert.equal(d.trend[0].income, 10000);
    assert.equal(d.trend[2].expense, 20000);
    assert.equal(d.trend.length, 12);
  });

  await check("computeTrend: per tahun dipilih", () => {
    const allPayments: PaymentRow[] = [...kasPayments, { memberId: 1, year: 2027, month: 6, amount: 7000 }];
    const t2027 = computeTrend(allPayments, [{ expenseDate: "2027-06-02", amount: 1000 }, { expenseDate: "2026-06-02", amount: 9 }], 2027);
    assert.equal(t2027[5].income, 7000);
    assert.equal(t2027[5].expense, 1000);
    assert.equal(t2027.reduce((s, p) => s + p.income, 0), 7000);
    const t2025 = computeTrend(allPayments, [], 2025);
    assert.equal(t2025[11].income, 5000);
    assert.equal(computeTrend([], [], 2030).length, 12);
  });

  await check("anggota: nomor urut berikutnya dan validasi input", () => {
    assert.equal(nextNomorUrut([]), 1);
    assert.equal(nextNomorUrut([1, 5, 3]), 6);
    const ok = validateMemberInput({ nama: "  Budi   Santoso ", whatsapp: "0812-3456-7890", platform: "grab" });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.value.nama, "Budi Santoso");
      assert.equal(ok.value.whatsappNumber, "6281234567890");
    }
    const noWa = validateMemberInput({ nama: "Budi", whatsapp: "", platform: "gojek" });
    assert.equal(noWa.ok && noWa.value.whatsappNumber, null);
    assert.equal(validateMemberInput({ nama: "B", whatsapp: "", platform: "gojek" }).ok, false);
    assert.equal(validateMemberInput({ nama: "Budi", whatsapp: "123", platform: "gojek" }).ok, false);
    assert.equal(validateMemberInput({ nama: "Budi", whatsapp: "", platform: "ojek" }).ok, false);
  });

  await check("kode transaksi: format, unik per baris, dan kode dasar", () => {
    const code = generateTrxCode(new Date(Date.UTC(2026, 11, 13, 2, 0)), () => 0);
    assert.equal(code, "TRX-20261213-AAAAA");
    assert.equal(TRX_PATTERN.test(generateTrxCode(new Date())), true);
    assert.equal(rowTrxCode(code, 0, 1), code);
    assert.equal(rowTrxCode(code, 1, 3), "TRX-20261213-AAAAA-2");
    assert.equal(baseTrxCode("TRX-20261213-AAAAA-2"), code);
    assert.equal(formatDateId(new Date(Date.UTC(2026, 11, 31, 18, 0))), "1 Januari 2027");
  });

  await check("monthsLabel merangkum bulan yang dibayar", () => {
    assert.equal(monthsLabel(2026, [3]), "Maret 2026");
    assert.equal(monthsLabel(2026, [3, 4, 5]), "Maret - Mei 2026");
    assert.equal(monthsLabel(2026, [1, 2]), "Januari, Februari 2026");
    assert.equal(monthsLabel(2026, [1, 3]), "Januari, Maret 2026");
  });

  await check("teks bukti setoran sesuai format", () => {
    const text = buildReceiptText({
      trxCode: "TRX-20261213-ABCDE",
      paidAt: new Date(Date.UTC(2026, 11, 13, 2, 0)),
      nama: "Achmad",
      platform: "gojek",
      year: 2026,
      months: [1, 2, 3],
      total: 15000,
      arrears: 0,
    });
    const lines = text.split("\n");
    assert.equal(lines[0], "🧾 *BUKTI SETORAN KAS OJOL SUMENEP*");
    assert.equal(lines[2], "No. TRX: TRX-20261213-ABCDE");
    assert.equal(lines[3], "Tanggal: 13 Desember 2026");
    assert.equal(lines[4], "Nama: Achmad (Gojek)");
    assert.equal(lines[5], "Bulan Bayar: Januari - Maret 2026");
    assert.equal(lines[6], "Nominal: Rp 15.000");
    assert.equal(lines[7], "Status: Diterima");
    assert.equal(lines[8], "Sisa Tunggakan: Lunas");
    assert.equal(lines[9], "Dicatat oleh: Bendahara");
    assert.equal(lines[11], "Terima kasih atas partisipasinya.");
    const withArrears = buildReceiptText({
      trxCode: "TRX-20261213-ABCDE",
      paidAt: new Date(),
      nama: "Aden",
      platform: "grab",
      year: 2026,
      months: [1],
      total: 5000,
      arrears: 2,
    });
    assert.equal(withArrears.includes("Sisa Tunggakan: 2 bulan"), true);
  });

  await check("tautan WhatsApp", () => {
    assert.equal(waLink("6281234567890", "Halo dunia"), "https://wa.me/6281234567890?text=Halo%20dunia");
  });

  await check("validasi pencatatan iuran", () => {
    const ok = validatePaymentInput({ memberId: "3", year: "2026", months: ["4", "3", "3"], amount: "5000", notes: " " });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.deepEqual(ok.value.months, [3, 4]);
      assert.equal(ok.value.amount, 5000);
      assert.equal(ok.value.notes, null);
    }
    const custom = validatePaymentInput({ memberId: 1, year: 2026, months: [1], amount: "Rp 50.000", notes: "tunai" });
    assert.equal(custom.ok && custom.value.amount, 50000);
    assert.equal(ok.ok && ok.value.paidDate, null);
    const dated = validatePaymentInput({ memberId: 1, year: 2026, months: [1], amount: "5000", notes: "", paidDate: "2026-12-13" });
    assert.equal(validatePaymentInput({ memberId: 1, year: 2026, months: [1], amount: "", notes: "" }).ok, false);
    assert.equal(dated.ok && dated.value.paidDate, "2026-12-13");
    assert.equal(validatePaymentInput({ memberId: 1, year: 2026, months: [1], amount: "5000", notes: "", paidDate: "2026-02-30" }).ok, false);
    assert.equal(validatePaymentInput({ memberId: 1, year: 2026, months: [], amount: "5000", notes: "" }).ok, false);
    assert.equal(validatePaymentInput({ memberId: 1, year: 2026, months: [13], amount: "5000", notes: "" }).ok, false);
    assert.equal(validatePaymentInput({ memberId: 0, year: 2026, months: [1], amount: "5000", notes: "" }).ok, false);
    assert.equal(validatePaymentInput({ memberId: 1, year: 1999, months: [1], amount: "", notes: "" }).ok, false);
    assert.equal(validatePaymentInput({ memberId: 1, year: 2026, months: [1], amount: "0", notes: "" }).ok, false);
    assert.equal(validatePaymentInput({ memberId: 1, year: 2026, months: [1], amount: "99999999999", notes: "" }).ok, false);
  });

  const ledgerPayments: LedgerPayment[] = [
    { id: 2, memberName: "Aden", year: 2026, month: 2, amount: 5000, trxCode: "TRX-20260215-AAAAA", paidAt: new Date(Date.UTC(2026, 1, 15, 3, 0)) },
    { id: 1, memberName: "Achmad", year: 2026, month: 1, amount: 5000, trxCode: "IMP-202601-001", paidAt: new Date(Date.UTC(2025, 11, 31, 18, 0)) },
  ];
  const ledgerExpenses: LedgerExpense[] = [
    { id: 1, expenseDate: "2026-02-15", category: "Santunan", description: "Anggota sakit, \"Pak Ali\"", amount: 3000, trxCode: "KLR-20260215-BBBBB" },
  ];

  await check("buku kas: terlama di atas, saldo berjalan, masuk lebih dulu di hari sama", () => {
    const rows = buildLedger(ledgerPayments, ledgerExpenses);
    assert.deepEqual(rows.map((r) => r.key), ["m1", "m2", "k1"]);
    assert.equal(rows[0].date, "2026-01-01"); // 31 Des 18:00 UTC = 1 Jan WIB
    assert.deepEqual(rows.map((r) => r.saldo), [5000, 10000, 7000]);
    assert.equal(rows[0].uraian, "Iuran Achmad Januari 2026");
    const t = ledgerTotals(rows);
    assert.deepEqual(t, { masuk: 10000, keluar: 3000, selisih: 7000 });
  });

  await check("buku kas: penyaring tahun, bulan, jenis dan halaman", () => {
    const rows = buildLedger(ledgerPayments, ledgerExpenses);
    assert.equal(filterLedger(rows, { year: 2026, month: 2 }).length, 2);
    assert.equal(filterLedger(rows, { type: "keluar" }).length, 1);
    assert.equal(filterLedger(rows, { year: 2025 }).length, 0);
    assert.equal(filterLedger(rows, { year: 2025, from: "2000-01-01" }).length, rows.length);
    assert.equal(parseLedgerType("aneh"), "semua");
    const items = Array.from({ length: 120 }, (_, i) => i);
    const p1 = paginate(items, 1, 50);
    const p3 = paginate(items, 99, 50);
    assert.equal(p1.pages, 3);
    assert.equal(p1.isLast, false);
    assert.equal(p3.page, 3);
    assert.equal(p3.isLast, true);
    assert.equal(p3.items.length, 20);
    assert.equal(paginate([], 1, 50).isLast, true);
  });

  await check("CSV: kutip, baris TOTAL hanya satu kali di akhir", () => {
    const csv = toCsv(buildLedger(ledgerPayments, ledgerExpenses));
    const lines = csv.trim().split("\r\n");
    assert.equal(lines[0], "Tanggal,Jenis,Uraian,No. TRX,Masuk,Keluar,Saldo");
    assert.equal(lines.length, 5);
    assert.equal(lines.filter((l) => l.startsWith("TOTAL")).length, 1);
    assert.equal(lines[4], "TOTAL,,,,10000,3000,7000");
    assert.equal(lines[3].includes('"Santunan: Anggota sakit, ""Pak Ali"""'), true);
  });

  await check("PDF laporan: sah, banyak halaman, karakter aneh aman", async () => {
    const many: LedgerPayment[] = Array.from({ length: 140 }, (_, i) => ({
      id: i + 1,
      memberName: i === 0 ? "Zoë ✓ Nama Sangat Panjang Sekali Untuk Menguji Pemotongan Teks Kolom" : `Anggota ${i}`,
      year: 2026,
      month: (i % 12) + 1,
      amount: 5000,
      trxCode: `IMP-2026${String((i % 12) + 1).padStart(2, "0")}-${String(i + 1).padStart(3, "0")}`,
      paidAt: new Date(Date.UTC(2026, i % 12, 5)),
    }));
    const bytes = await buildReportPdf({
      title: "Laporan Kas Ojol Sumenep",
      subtitle: "Periode: 2026",
      rows: buildLedger(many, ledgerExpenses),
      generatedAt: "Dicetak uji",
    });
    assert.equal(Buffer.from(bytes.slice(0, 5)).toString("latin1"), "%PDF-");
    const doc = await PDFDocument.load(bytes);
    assert.equal(doc.getPageCount() >= 3, true);
    assert.equal(toWinAnsi("Zoë ✓"), "Zoë ?");
  });

  await check("kas keluar: validasi, kode, dan tanggal WIB", () => {
    const ok = validateExpenseInput({ tanggal: "2026-12-13", kategori: "Santunan", keterangan: "  Sakit   ", nominal: "Rp 150.000" });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.value.amount, 150000);
      assert.equal(ok.value.description, "Sakit");
    }
    assert.equal(validateExpenseInput({ tanggal: "2026-02-30", kategori: "Santunan", keterangan: "", nominal: "1000" }).ok, false);
    assert.equal(validateExpenseInput({ tanggal: "", kategori: "Santunan", keterangan: "", nominal: "1000" }).ok, false);
    assert.equal(validateExpenseInput({ tanggal: "2026-12-13", kategori: "Judi", keterangan: "", nominal: "1000" }).ok, false);
    assert.equal(validateExpenseInput({ tanggal: "2026-12-13", kategori: "Lainnya", keterangan: "", nominal: "0" }).ok, false);
    assert.equal(generateExpenseCode(new Date(Date.UTC(2026, 11, 13, 2, 0)), () => 0), "KLR-20261213-AAAAA");
    assert.equal(wibDateString(new Date(Date.UTC(2026, 11, 31, 18, 0))), "2027-01-01");
    assert.equal(formatDateTimeWib(new Date(Date.UTC(2026, 11, 12, 17, 35))), "13 Des 2026 00:35");
  });

  await check("manifest PWA lengkap dan service worker tidak menyimpan halaman", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8"));
    assert.equal(manifest.name, "Kas Ojol Sumenep");
    assert.equal(manifest.short_name, "Kas Ojol");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.lang, "id");
    assert.equal(manifest.icons.length, 3);
    assert.ok(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable"));
    const worker = readFileSync("public/sw.js", "utf8");
    assert.ok(worker.includes("/offline.html"));
    assert.ok(worker.includes('req.method !== "GET"'));
    assert.ok(existsSync("public/offline.html"));
  });

  await check("ikon aplikasi ada dengan ukuran PNG yang benar dan favicon valid", () => {
    const pngSize = (path: string) => {
      const buf = readFileSync(path);
      assert.equal(buf.subarray(1, 4).toString("ascii"), "PNG");
      return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    };
    assert.deepEqual(pngSize("public/icons/icon-192.png"), [192, 192]);
    assert.deepEqual(pngSize("public/icons/icon-512.png"), [512, 512]);
    assert.deepEqual(pngSize("public/icons/maskable-512.png"), [512, 512]);
    assert.deepEqual(pngSize("public/icons/apple-icon.png"), [180, 180]);
    const ico = readFileSync("public/favicon.ico");
    assert.equal(ico.readUInt16LE(0), 0);
    assert.equal(ico.readUInt16LE(2), 1);
    assert.equal(ico.readUInt16LE(4), 3);
  });

  await check("cangkang Android: konfigurasi, kode native, dan workflow tanpa rahasia", () => {
    const cap = JSON.parse(readFileSync("capacitor.config.json", "utf8"));
    assert.equal(cap.appId, "com.kasojol.sumenep");
    assert.equal(cap.webDir, "native-web");
    assert.ok(cap.server.url.startsWith("https://"));
    assert.equal(cap.server.cleartext, false);
    assert.ok(existsSync("native-web/index.html"));
    for (const f of ["MainActivity", "RfSystemBarsPlugin", "RfFilePlugin", "DownloadHelper"]) {
      const src = readFileSync(`android-native-patch/java/${f}.java`, "utf8");
      assert.ok(src.startsWith("package com.kasojol.sumenep;"), f);
    }
    const wf = readFileSync(".github/workflows/native.yml", "utf8");
    assert.ok(wf.includes("name: Build APK Native"));
    assert.ok(wf.includes("200 + GITHUB_RUN_NUMBER"));
    assert.ok(!/postgres(ql)?:\/\//.test(wf));
    assert.ok(!wf.includes("DATABASE_URL"));
    assert.ok(!wf.includes("AUTH_SECRET"));
  });

  await check("workflow pembuat kunci Android tidak menampilkan rahasia", () => {
    const wf = readFileSync(".github/workflows/buat-kunci-android.yml", "utf8");
    assert.ok(wf.includes("workflow_dispatch"));
    assert.ok(wf.includes("add-mask"));
    assert.ok(wf.includes("secrets.GH_PAT"));
    assert.ok(!/echo[^\n]*\$PASS/.test(wf.replace("echo \"::add-mask::$PASS\"", "")));
  });

  await check("changelog: judul, deskripsi bersih, tag rilis, dan perbandingan versi", () => {
    assert.deepEqual(splitTitle("feat: tema Liquid Glass"), { kind: "feat", text: "Tema Liquid Glass" });
    assert.deepEqual(splitTitle("fix(ui): perbaiki tombol"), { kind: "fix", text: "Perbaiki tombol" });
    assert.deepEqual(splitTitle("Judul bebas"), { kind: "chore", text: "Judul bebas" });
    const body = "Tampilan baru.\n\nClaude-Session: https://claude.ai/x\nCo-Authored-By: Claude <a@b>\n🤖 Generated\n\n\n\nSelesai.";
    assert.equal(cleanBody(body), "Tampilan baru.\n\nSelesai.");
    assert.equal(cleanBody(null), "");
    assert.deepEqual(parseReleaseTag("native-v1.2.0-12"), { version: "1.2.0", run: 12, versionCode: 212 });
    assert.equal(parseReleaseTag("v1.0.0"), null);
    assert.equal(isNewerBuild(212, 213), true);
    assert.equal(isNewerBuild(213, 213), false);
    assert.equal(isNewerBuild(300, 213), false);
    assert.equal(isNewerBuild(Number.NaN, 213), false);
    assert.equal(isUserFacing("chore: versi 1.0.0"), false);
    assert.equal(isUserFacing("feat: fitur baru"), true);
    assert.ok(readFileSync("android-native-patch/java/RfAppPlugin.java", "utf8").includes('name = "RfApp"'));
  });

  await check("ekspor: nama berkas, teks bagikan, dan aksi berbagi WhatsApp tersedia", () => {
    assert.equal(fileNameFromDisposition('attachment; filename="kas-ojol-sumenep-2026-12.pdf"', "pdf"), "kas-ojol-sumenep-2026-12.pdf");
    assert.equal(fileNameFromDisposition(null, "csv"), "kas-ojol-sumenep.csv");
    assert.equal(fileNameFromDisposition('attachment; filename="../a:b.csv"', "csv"), ".._a_b.csv");
    assert.equal(shareMessage("pdf"), "Laporan kas Ojol Sumenep (PDF).");
    assert.equal(whatsappTextLink("Halo & selamat"), "https://wa.me/?text=Halo%20%26%20selamat");
    const plugin = readFileSync("android-native-patch/java/RfFilePlugin.java", "utf8");
    assert.ok(plugin.includes("public void share("));
    assert.ok(plugin.includes("com.whatsapp"));
    const riwayat = readFileSync("src/app/riwayat/page.tsx", "utf8");
    assert.ok(riwayat.includes("<ExportActions"));
  });

  await check("bilah status menyatu: inset native dikirim ke CSS", () => {
    assert.equal(JSON.parse(readFileSync("capacitor.config.json", "utf8")).android.adjustMarginsForEdgeToEdge, "disable");
    const bars = readFileSync("android-native-patch/java/RfSystemBarsPlugin.java", "utf8");
    assert.ok(bars.includes("public void getInsets("));
    assert.ok(readFileSync("android-native-patch/java/MainActivity.java", "utf8").includes("setDecorFitsSystemWindows(false)"));
    const css = readFileSync("src/app/globals.css", "utf8");
    assert.ok(css.includes("--inset-top") && css.includes(".status-scrim"));
    assert.ok(readFileSync("src/components/NativeInsets.tsx", "utf8").includes("RfSystemBars"));
  });

  await check("kunci aplikasi: aturan kunci saat mulai dan kembali ke aplikasi", () => {
    assert.equal(shouldLockOnStart(true, false), true);
    assert.equal(shouldLockOnStart(true, true), false);
    assert.equal(shouldLockOnStart(false, false), false);
    assert.equal(shouldLockOnResume(true, LOCK_GRACE_MS), true);
    assert.equal(shouldLockOnResume(true, LOCK_GRACE_MS - 1), false);
    assert.equal(shouldLockOnResume(false, 10 * LOCK_GRACE_MS), false);
    assert.ok(LOCK_INIT_SCRIPT.includes("kas-kunci") && LOCK_INIT_SCRIPT.includes("kas-terbuka"));
    const plugin = readFileSync("android-native-patch/java/RfBiometricPlugin.java", "utf8");
    assert.ok(plugin.includes('name = "RfBiometric"') && plugin.includes("BiometricPrompt"));
    assert.ok(readFileSync(".github/workflows/native.yml", "utf8").includes("androidx.biometric:biometric"));
    assert.ok(readFileSync("src/app/layout.tsx", "utf8").includes("<AppLock />"));
  });

  await check("pembaruan dalam aplikasi: plugin unduh dan pasang, izin, dan batas alamat", () => {
    const plugin = readFileSync("android-native-patch/java/RfUpdatePlugin.java", "utf8");
    assert.ok(plugin.includes('name = "RfUpdate"'));
    assert.ok(plugin.includes("https://github.com/aliimron1909/kas-ojol-sumenep/releases/download/"));
    assert.ok(plugin.includes("canRequestPackageInstalls"));
    assert.ok(plugin.includes("https://github.com/rffamily/kas-ojol-sumenep/releases/download/"));
    const tail = "kas-ojol-sumenep/releases/download/native-v1.3.1-85/kas-ojol-sumenep-v1.3.1.apk";
    assert.equal(canonicalApkUrl(`https://github.com/rffamily/${tail}`), `https://github.com/aliimron1909/${tail}`);
    assert.equal(canonicalApkUrl(`https://github.com/aliimron1909/${tail}`), `https://github.com/aliimron1909/${tail}`);
    assert.equal(canonicalApkUrl(`https://github.com/orang-lain/${tail}`), `https://github.com/orang-lain/${tail}`);
    const wf = readFileSync(".github/workflows/native.yml", "utf8");
    assert.ok(wf.includes("REQUEST_INSTALL_PACKAGES"));
    assert.ok(wf.includes("rf_updates"));
    assert.ok(readFileSync("android-native-patch/java/MainActivity.java", "utf8").includes("RfUpdatePlugin"));
    const banner = readFileSync("src/components/UpdateFlow.tsx", "utf8");
    assert.ok(banner.includes('"RfUpdate", "start"') && banner.includes('"RfUpdate", "install"'));
  });

  await check("Kas Terbuka: token tautan, daftar tunggakan nama lengkap, dan pesan WhatsApp", () => {
    const token = generatePublicToken();
    assert.equal(token.length, 32);
    assert.ok(isValidTokenShape(token));
    assert.notEqual(token, generatePublicToken());
    assert.ok(!isValidTokenShape("pendek") && !isValidTokenShape(`${token}x`) && !isValidTokenShape(12345));
    assert.ok(tokensEqual(token, token));
    assert.ok(!tokensEqual(token, `${token.slice(0, 31)}${token[31] === "A" ? "B" : "A"}`));
    assert.ok(!tokensEqual(token, null) && !tokensEqual("", ""));
    const base = { whatsappNumber: null, platform: "lainnya" as const, months: [], total: 0, paidCount: 0 };
    const rows = buildArrearsList([
      { ...base, id: 1, nomorUrut: 1, nama: "Achmad Fauzi", isActive: true, arrears: 2 },
      { ...base, id: 2, nomorUrut: 2, nama: "Budi Santoso", isActive: true, arrears: 5 },
      { ...base, id: 3, nomorUrut: 3, nama: "Citra Dewi", isActive: false, arrears: 9 },
      { ...base, id: 4, nomorUrut: 4, nama: "Dedi Lunas", isActive: true, arrears: 0 },
      { ...base, id: 5, nomorUrut: 5, nama: "Eko Prasetyo", isActive: true, arrears: 5 },
    ]);
    assert.deepEqual(rows.map((r) => r.nama), ["Budi Santoso", "Eko Prasetyo", "Achmad Fauzi"]);
    assert.equal(rows[0].owed, 25000);
    assert.equal(totalOwed(rows), 60000);
    assert.ok(publicLinkMessage("https://x.id/terbuka/abc").endsWith("https://x.id/terbuka/abc"));
  });

  await check("usulan ubah data anggota: validasi, tanpa perubahan, dan ringkasan", () => {
    const ok = validateChangeRequest({ memberId: "7", nama: "  Budi   Santoso ", whatsapp: "0812-3456-7890", note: " pindah HP " });
    assert.ok(ok.ok);
    if (ok.ok) {
      assert.deepEqual(ok.value, { memberId: 7, nama: "Budi Santoso", whatsapp: "6281234567890", note: "pindah HP" });
    }
    const onlyWa = validateChangeRequest({ memberId: 1, nama: "", whatsapp: "081234567890", note: "" });
    assert.ok(onlyWa.ok && onlyWa.value.nama === null);
    assert.equal(validateChangeRequest({ memberId: 1, nama: "", whatsapp: "", note: "" }).ok, false);
    assert.equal(validateChangeRequest({ memberId: 0, nama: "Budi", whatsapp: "", note: "" }).ok, false);
    assert.equal(validateChangeRequest({ memberId: 1, nama: "B", whatsapp: "", note: "" }).ok, false);
    assert.equal(validateChangeRequest({ memberId: 1, nama: "", whatsapp: "123", note: "" }).ok, false);
    assert.equal(validateChangeRequest({ memberId: 1, nama: "Budi", whatsapp: "", note: "x".repeat(201) }).ok, false);
    const cur = { nama: "Budi", whatsappNumber: "6281200000000" };
    assert.equal(isNoChange(cur, { nama: "Budi", whatsapp: null }), true);
    assert.equal(isNoChange(cur, { nama: null, whatsapp: "6281200000000" }), true);
    assert.equal(isNoChange(cur, { nama: "Budi Santoso", whatsapp: null }), false);
    assert.equal(
      describeChange(cur, { nama: "Budi Santoso", whatsapp: "6281234567890" }),
      'nama "Budi" menjadi "Budi Santoso" dan nomor WhatsApp 6281200000000 menjadi 6281234567890',
    );
    for (const role of ["bendahara", "ketua", "pengawas", "developer"] as const) assert.equal(canReviewChangeRequests(role), true, role);
    assert.equal(canReviewChangeRequests(null), false);
    assert.equal(canReviewChangeRequests(undefined), false);
    assert.equal(canMutate("ketua"), false);
    assert.ok(readFileSync("src/app/usulan/actions.ts", "utf8").includes("requireReviewer"));
  });

  // Kelola akun dan pengingat tunggakan
  {
    const okAcc = validateNewAccount({ name: "  Budi  Santoso ", username: " Budi.S ", password: "kata-sandi-1", role: "ketua" });
    assert.ok(okAcc.ok);
    if (okAcc.ok) {
      assert.equal(okAcc.value.name, "Budi Santoso");
      assert.equal(okAcc.value.username, "budi.s");
    }
    assert.equal(validateNewAccount({ name: "B", username: "budi", password: "kata-sandi-1", role: "ketua" }).ok, false);
    assert.equal(validateNewAccount({ name: "Budi", username: "Bu di", password: "kata-sandi-1", role: "ketua" }).ok, false);
    assert.equal(validateNewAccount({ name: "Budi", username: "budi", password: "pendek", role: "ketua" }).ok, false);
    assert.equal(validateNewAccount({ name: "Budi", username: "budi", password: "kata-sandi-1", role: "raja" }).ok, false);
    assert.equal(parseRole("pengawas"), "pengawas");
    assert.equal(parseRole("x"), null);
    assert.equal(ROLE_LABEL.developer, "Developer");

    const accts = [
      { id: 1, role: "developer" as const, isActive: true },
      { id: 2, role: "bendahara" as const, isActive: true },
      { id: 3, role: "developer" as const, isActive: false },
    ];
    assert.equal(checkAccountChange(accts, 2, 1, { isActive: false }), null);
    assert.ok(checkAccountChange(accts, 1, 1, { isActive: false }));
    assert.ok(checkAccountChange(accts, 1, 2, { role: "ketua" }));
    assert.equal(checkAccountChange(accts, 3, 1, { isActive: true }), null);
    assert.ok(checkAccountChange(accts, 99, 1, {}));

    const msg = reminderMessage("Budi", 3, 15000);
    assert.ok(msg.includes("Budi") && msg.includes("3 bulan") && msg.includes("Rp 15.000"));
    const link = reminderLink("0812-3456-7890", msg);
    assert.ok(link && link.startsWith("https://wa.me/6281234567890?text="));
    assert.equal(reminderLink(null, msg), null);
    assert.equal(reminderLink("123", msg), null);
  }

  // Profil: nama, username, foto
  {
    const nm = validateDisplayName("  Siti   Aminah ");
    assert.ok(nm.ok);
    if (nm.ok) assert.equal(nm.value, "Siti Aminah");
    assert.equal(validateDisplayName("A").ok, false);
    assert.equal(validateDisplayName("x".repeat(61)).ok, false);
    const un = validateUsername(" Siti.A ");
    assert.ok(un.ok);
    if (un.ok) assert.equal(un.value, "siti.a");
    assert.equal(validateUsername("a b").ok, false);
    assert.equal(validateUsername("ab").ok, false);
    assert.equal(canChangeUsername("developer"), false);
    assert.equal(canChangeUsername("bendahara"), true);

    const jpegB64 = "/9j/" + "A".repeat(96);
    const goodPhoto = validateAvatarDataUrl(AVATAR_PREFIX + jpegB64);
    assert.ok(goodPhoto.ok);
    assert.equal(validateAvatarDataUrl("data:image/png;base64," + jpegB64).ok, false);
    assert.equal(validateAvatarDataUrl(AVATAR_PREFIX + "AAAA" + "A".repeat(96)).ok, false);
    assert.equal(validateAvatarDataUrl(AVATAR_PREFIX + "/9j/!!!!").ok, false);
    assert.equal(validateAvatarDataUrl(AVATAR_PREFIX + "/9j/" + "A".repeat(4 * 60000)).ok, false);
    assert.equal(validateAvatarDataUrl(null).ok, false);
  }

  // Saran pasang aplikasi
  {
    const androidUa = "Mozilla/5.0 (Linux; Android 14; Redmi) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
    const iphoneUa = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
    const desktopUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36";
    assert.equal(installMode(androidUa, false, false), "apk");
    assert.equal(installMode(iphoneUa, false, false), "ios");
    assert.equal(installMode(desktopUa, false, false), "none");
    assert.equal(installMode(androidUa, true, false), "none");
    assert.equal(installMode(androidUa, false, true), "none");
  }

  // Grafik: skala sumbu dan batas tahun
  {
    const sc = niceScale(250_000);
    assert.equal(sc.top, 300_000);
    assert.deepEqual(sc.ticks, [0, 100_000, 200_000, 300_000]);
    const big = niceScale(325_000_000);
    assert.equal(big.top, 400_000_000);
    assert.ok(big.ticks[0] === 0 && big.ticks.length >= 3);
    assert.equal(niceScale(0).top, 100_000);
    assert.equal(axisLabel(0), "0rb");
    assert.equal(axisLabel(50_000), "50rb");
    assert.equal(axisLabel(300_000_000), "300jt");
    assert.equal(axisLabel(1_500_000), "1,5jt");
    assert.equal(clampChartYear(2027, 2026, 2025), 2026);
    assert.equal(clampChartYear(2025, 2026, 2025), 2025);
    assert.equal(clampChartYear(2020, 2026, 2025), 2025);
    assert.equal(clampChartYear(Number.NaN, 2026, 2025), 2026);
    assert.equal(clampChartYear(2026, 2026, 2030), 2026);
  }

  // Warna tunggakan
  {
    assert.equal(arrearsHue(1, 6), 52);
    assert.equal(arrearsHue(6, 6), 0);
    assert.ok(arrearsHue(3, 6) < arrearsHue(2, 6));
    assert.equal(arrearsHue(1, 1), 52);
    assert.equal(arrearsHue(5, 1), 52);
    assert.equal(arrearsHue(99, 6), 0);
    assert.ok(arrearsTone(2, 6).bg.startsWith("hsla("));
    assert.notEqual(arrearsTone(1, 6).stripe, arrearsTone(6, 6).stripe);
  }

  // Pengumuman pengurus
  {
    const ok = validateAnnouncement("  Iuran Desember sampai tgl 20.\n\n\n\nTerima kasih  ");
    assert.ok(ok.ok);
    if (ok.ok) assert.equal(ok.text, "Iuran Desember sampai tgl 20.\n\nTerima kasih");
    const empty = validateAnnouncement("   ");
    assert.ok(empty.ok);
    if (empty.ok) assert.equal(empty.text, "");
    assert.equal(validateAnnouncement("x".repeat(ANNOUNCEMENT_MAX + 1)).ok, false);
    const saved = parseAnnouncement(serializeAnnouncement({ text: "Halo", by: "Ali (Developer)", at: "2026-12-14T00:00:00.000Z" }));
    assert.equal(saved?.text, "Halo");
    assert.equal(parseAnnouncement("bukan json"), null);
    assert.equal(parseAnnouncement(JSON.stringify({ text: "  " })), null);
    assert.equal(parseAnnouncement(null), null);
    assert.equal(canPostAnnouncement("pengawas"), true);
    assert.equal(canPostAnnouncement(null), false);
  }

  // Pembayaran lewat WhatsApp bendahara
  {
    assert.equal(BENDAHARA_WHATSAPP, "6285230304386");
    assert.ok(paymentLink(generalPaymentMessage()).startsWith("https://wa.me/6285230304386?text="));
    const pm = memberPaymentMessage(12, "Budi", 3, 15000);
    assert.ok(pm.includes("Budi") && pm.includes("no. 12") && pm.includes("3 bulan") && pm.includes("Rp 15.000"));
    assert.ok(paymentLink(pm).includes(encodeURIComponent("Budi")));
  }

  // Keluar dari semua perangkat
  {
    const issued = 1_000_000_000_000;
    const expAt = issued + SESSION_TTL_SECONDS * 1000;
    assert.equal(issuedAtFromExp(expAt), issued);
    assert.equal(isSessionRevoked(expAt, null), false);
    assert.equal(isSessionRevoked(expAt, "bukan-angka"), false);
    assert.equal(isSessionRevoked(expAt, String(issued - 1)), false);
    assert.equal(isSessionRevoked(expAt, String(issued)), false);
    assert.equal(isSessionRevoked(expAt, String(issued + 1)), true);
    assert.equal(sessionRevokeKey(7), "sessions_valid_from:7");
  }

  await check("cadangan Excel memuat semua sheet dan angka benar", async () => {
    const buf = await buildBackupWorkbook({
      members: [{ nomorUrut: 1, nama: "Budi", whatsappNumber: "6281234567890", platform: "lainnya", isActive: true }],
      payments: [{ nomorUrut: 1, nama: "Budi", year: 2026, month: 3, amount: 5000, trxCode: "TRX-20261214-ABCDE", notes: null, paidAt: new Date("2026-12-14T03:00:00Z") }],
      expenses: [{ expenseDate: "2026-12-10", category: "Santunan", description: "Anggota sakit", amount: 2000, trxCode: "KLR-20261210-ZZZZZ" }],
      generatedAt: new Date("2026-12-14T03:00:00Z"),
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    assert.deepEqual(wb.worksheets.map((w) => w.name), ["Ringkasan", "Anggota", "Iuran", "Kas keluar"]);
    assert.equal(wb.getWorksheet("Ringkasan")!.getCell("B8").value, 3000);
    assert.equal(wb.getWorksheet("Iuran")!.getRow(2).getCell(6).value, "Maret");
    assert.equal(wb.getWorksheet("Iuran")!.getRow(2).getCell(7).value, 5000);
    assert.equal(wb.getWorksheet("Kas keluar")!.getRow(2).getCell(3).value, "Santunan");
  });

  await check("kuitansi PDF berisi data dan berformat PDF", async () => {
    const input = { trxCode: "TRX-20261214-ABCDE", paidAt: new Date("2026-12-14T03:00:00Z"), nama: "Budi", platform: "gojek" as const, year: 2026, months: [11, 12], total: 10000, arrears: 0 };
    const lines = receiptPdfLines(input);
    assert.equal(lines.find((l) => l[0] === "Bulan dibayar")![1], "November, Desember 2026");
    assert.equal(lines.find((l) => l[0] === "Sisa tunggakan")![1], "Lunas");
    const pdf = await buildReceiptPdf(input);
    assert.equal(Buffer.from(pdf.slice(0, 5)).toString("latin1"), "%PDF-");
  });

  await check("pengingat grup memuat daftar, total, dan kondisi lunas", () => {
    const text = buildGroupReminder([{ nomorUrut: 3, nama: "Siti", months: 2, owed: 10000 }, { nomorUrut: 5, nama: "Andi", months: 1, owed: 5000 }], 2026, "14 Desember 2026");
    assert.ok(text.includes("3. Siti - 2 bulan"));
    assert.ok(text.includes("2 anggota"));
    assert.ok(text.includes(formatRupiah(15000)));
    assert.ok(buildGroupReminder([], 2026, "14 Desember 2026").includes("sudah lunas"));
    assert.equal(reminderDayKey("2026-12-14"), "kas_diingatkan_2026-12-14");
  });

  await check("akun anggota: peran, izin, dan pembuatan akun", () => {
    assert.equal(isStaff("anggota"), false);
    assert.equal(isStaff("ketua"), true);
    assert.equal(isStaff(null), false);
    assert.equal(canMutate("anggota"), false);
    assert.equal(canReviewChangeRequests("anggota"), false);
    assert.equal(canPostAnnouncement("anggota"), false);
    assert.equal(canManageMemberAccounts("bendahara"), true);
    assert.equal(canManageMemberAccounts("developer"), true);
    assert.equal(canManageMemberAccounts("ketua"), false);
    assert.equal(canManageMemberAccounts("anggota"), false);
    assert.equal(suggestUsername("Budi Santoso", 12), "budisantoso12");
    assert.equal(suggestUsername("A", 7), "anggota7");
    const pw = generatePassword(() => 0.5);
    assert.equal(pw.length, 8);
    assert.ok(generatePassword().length === 8);
    const ok = validateNewAccount({ name: "Budi", username: suggestUsername("Budi", 3), password: pw, role: "anggota" });
    assert.equal(ok.ok, true);
    assert.ok(credentialMessage("Budi", "budi3", "abc23456").includes("Username: budi3"));
    assert.ok(accountRequestLink().startsWith("https://wa.me/6285230304386?text="));
  });

  await check("data saya: iuran dikelompokkan per transaksi, terbaru di atas", () => {
    const rows = myPaymentRows(
      [
        { trxCode: "TRX-20260101-AAAAA", paidAt: new Date("2026-01-05T03:00:00Z"), amount: 5000, month: 1 },
        { trxCode: "TRX-20260301-BBBBB", paidAt: new Date("2026-03-05T03:00:00Z"), amount: 5000, month: 2 },
        { trxCode: "TRX-20260301-BBBBB", paidAt: new Date("2026-03-05T03:00:00Z"), amount: 5000, month: 3 },
      ],
      2026,
    );
    assert.equal(rows.length, 2);
    assert.equal(rows[0].trxCode, "TRX-20260301-BBBBB");
    assert.equal(rows[0].total, 10000);
    assert.equal(rows[0].monthsLabel, "Februari, Maret 2026");
  });

  await check("halaman dan API pengurus tidak bisa dibuka akun anggota", () => {
    const staffFiles = [
      "src/app/anggota/page.tsx",
      "src/app/anggota/baru/page.tsx",
      "src/app/anggota/[id]/iuran/page.tsx",
      "src/app/anggota/[id]/bukti/page.tsx",
      "src/app/anggota/[id]/ubah/page.tsx",
      "src/app/anggota/[id]/akun/page.tsx",
      "src/app/riwayat/page.tsx",
      "src/app/audit/page.tsx",
      "src/app/laporan/page.tsx",
      "src/app/tunggakan/page.tsx",
      "src/app/usulan/page.tsx",
      "src/app/kas-masuk/baru/page.tsx",
      "src/app/kas-keluar/baru/page.tsx",
      "src/app/kas-keluar/[id]/ubah/page.tsx",
      "src/app/akun-kelola/page.tsx",
      "src/app/api/ekspor/shared.ts",
    ];
    for (const f of staffFiles) {
      const src = readFileSync(f, "utf8");
      assert.ok(src.includes("getStaffSession()"), `${f} harus memakai getStaffSession`);
      assert.ok(!/\bgetSession\(\)/.test(src), `${f} tidak boleh memakai getSession`);
    }
    assert.ok(!readFileSync("src/app/page.tsx", "utf8").includes('redirect("/saya")'));
    const shell = readFileSync("src/components/AppShell.tsx", "utf8");
    assert.ok(shell.includes("MEMBER_NAV") && shell.includes('"grid-cols-3"'));
    const actions = readFileSync("src/app/saya/actions.ts", "utf8");
    assert.ok(actions.includes('session.role !== "anggota"') && actions.includes("loadLinkedMemberId"));
    const kuitansi = readFileSync("src/app/api/kuitansi/[id]/route.ts", "utf8");
    assert.ok(kuitansi.includes("loadLinkedMemberId"));
  });

  await check("pengingat notifikasi: isi sesuai tunggakan dan kode native terpasang", () => {
    assert.equal(reminderNotification(0, 0, "27 Desember 2026"), null);
    const n = reminderNotification(2, 10000, "27 Desember 2026")!;
    assert.ok(n.body.includes("2 bulan") && n.body.includes(formatRupiah(10000)));
    assert.equal(NOTIFY_DAYS, "1,10,20");
    const plugin = readFileSync("android-native-patch/java/RfNotifyPlugin.java", "utf8");
    assert.ok(plugin.includes('name = "RfNotify"'));
    assert.ok(readFileSync("android-native-patch/java/MainActivity.java", "utf8").includes("RfNotifyPlugin.class"));
    const flow = readFileSync(".github/workflows/native.yml", "utf8");
    assert.ok(flow.includes("POST_NOTIFICATIONS") && flow.includes("NotifyReceiver"));
  });

  await check("akun massal: username unik dan ukuran kelompok", () => {
    assert.equal(uniqueUsername("budi1", new Set()), "budi1");
    assert.equal(uniqueUsername("budi1", new Set(["budi1"])), "budi12");
    assert.equal(uniqueUsername("a".repeat(30), new Set(["a".repeat(30)])).length, 30);
    assert.ok(BULK_BATCH_SIZE > 0 && BULK_BATCH_SIZE <= 30);
    const page = readFileSync("src/app/anggota/akun-massal/page.tsx", "utf8");
    assert.ok(page.includes("getStaffSession()") && page.includes("canManageMemberAccounts"));
  });

  await check("bukti transfer: validasi foto dan bulan", () => {
    assert.equal(validateProofDataUrl("data:image/png;base64,AAAA").ok, false);
    assert.equal(validateProofDataUrl("data:image/jpeg;base64,/9j/4AAQ").ok, true);
    assert.equal(validateProofDataUrl("data:image/jpeg;base64,AAAA").ok, false);
    assert.equal(validateProofDataUrl("data:image/jpeg;base64,/9j/" + "A".repeat(600 * 1024)).ok, false);
    const ok = validateProofMonths(["3", "1", "3"], [2]);
    assert.deepEqual(ok.ok ? ok.months : null, [1, 3]);
    assert.equal(validateProofMonths([], []).ok, false);
    assert.equal(validateProofMonths(["2"], [2]).ok, false);
    assert.equal(validateProofMonths(["13", "abc"], []).ok, false);
    assert.equal(proofTotal([1, 2, 3]), 3 * DEFAULT_MONTHLY_AMOUNT);
    assert.deepEqual(parseProofMonths("1,2,x,14"), [1, 2]);
    const actions = readFileSync("src/app/konfirmasi/actions.ts", "utf8");
    assert.ok(actions.includes("requireBendahara"));
    assert.ok(readFileSync("src/app/konfirmasi/page.tsx", "utf8").includes("getStaffSession()"));
    assert.ok(readFileSync("src/app/api/bukti-transfer/[id]/route.ts", "utf8").includes("loadLinkedMemberId"));
  });

  await check("laporan bulanan punya navigasi bulan dan halaman anggota rapi", () => {
    const lap = readFileSync("src/app/laporan/page.tsx", "utf8");
    assert.ok(lap.includes("Bulan sebelumnya") && lap.includes("hasNext"));
    const saya = readFileSync("src/app/saya/page.tsx", "utf8");
    assert.ok(saya.includes("ProofForm") && saya.includes("NotifyToggle") && saya.includes("MyDataForm"));
  });

  await check("riwayat: cari nama/kode dan rentang tanggal", () => {
    const rows = buildLedgerForRecap(
      [
        { id: 1, memberName: "Budi Santoso", year: 2026, month: 1, amount: 5000, trxCode: "TRX-20260105-AAAAA", paidAt: new Date("2026-01-05T03:00:00Z") },
        { id: 2, memberName: "Siti", year: 2026, month: 2, amount: 5000, trxCode: "TRX-20260210-BBBBB", paidAt: new Date("2026-02-10T03:00:00Z") },
      ],
      [{ id: 1, expenseDate: "2026-02-15", category: "Santunan", description: "Anggota sakit", amount: 2000, trxCode: "KLR-20260215-ZZZZZ" }],
    );
    assert.equal(filterLedgerForRecap(rows, { q: normalizeQuery("  BUDI ") }).length, 1);
    assert.equal(filterLedgerForRecap(rows, { q: "bbbbb" }).length, 1);
    assert.equal(filterLedgerForRecap(rows, { from: "2026-02-01", to: "2026-02-10" }).length, 1);
    assert.equal(filterLedgerForRecap(rows, { from: "2026-02-01" }).length, 2);
    assert.equal(parseDateParam("2026-02-30"), undefined);
    assert.equal(parseDateParam("2026-02-28"), "2026-02-28");
    assert.equal(parseDateParam("abc"), undefined);
    const recap = buildYearlyRecap({
      year: 2026,
      ledger: rows,
      matrix: [
        { id: 1, nomorUrut: 1, nama: "Budi", whatsappNumber: null, platform: "lainnya", isActive: true, months: [5000, 5000, ...Array(10).fill(null)], total: 10000, paidCount: 2, arrears: 0 },
        { id: 2, nomorUrut: 2, nama: "Siti", whatsappNumber: null, platform: "lainnya", isActive: true, months: [5000, null, ...Array(10).fill(null)], total: 5000, paidCount: 1, arrears: 1 },
      ],
      cutoffMonth: 2,
    });
    assert.equal(recap.masuk, 10000);
    assert.equal(recap.keluar, 2000);
    assert.equal(recap.saldoAkhir, 8000);
    assert.equal(recap.saldoAwal, 0);
    assert.deepEqual(recap.disciplined, ["Budi"]);
    assert.equal(recap.arrearsCount, 1);
    assert.ok(recap.text.includes("Saldo akhir") && recap.text.includes("1 dari 2"));
  });

  await check("nominal iuran: validasi dan nilai bawaan", () => {
    assert.equal(parseMonthlyAmount(null), DEFAULT_MONTHLY_AMOUNT);
    assert.equal(parseMonthlyAmount("abc"), DEFAULT_MONTHLY_AMOUNT);
    assert.equal(parseMonthlyAmount("10000"), 10000);
    assert.equal(parseMonthlyAmount("10"), DEFAULT_MONTHLY_AMOUNT);
    const ok = validateMonthlyAmountInput("10.000");
    assert.deepEqual(ok.ok ? ok.amount : null, 10000);
    assert.equal(validateMonthlyAmountInput("7250").ok, false);
    assert.equal(validateMonthlyAmountInput("500").ok, false);
    assert.equal(validateMonthlyAmountInput(String(MAX_MONTHLY_AMOUNT + 500)).ok, false);
    assert.equal(validateMonthlyAmountInput("abc").ok, false);
    assert.ok(readFileSync("src/app/nominal-actions.ts", "utf8").includes("requireBendahara"));
    assert.ok(readFileSync("src/app/rekap/page.tsx", "utf8").includes("getStaffSession()"));
    assert.ok(readFileSync("src/app/page.tsx", "utf8").includes("Perlu tindakan"));
  });

  await check("nama APK memuat versi dan pembaruan masih mengenali nama lama", () => {
    assert.equal(apkFileName("1.3.2"), "kas-ojol-sumenep-v1.3.2.apk");
    assert.equal(isApkAsset("kas-ojol-sumenep-v1.3.2.apk"), true);
    assert.equal(isApkAsset("kas-ojol-sumenep-1.3.2.apk"), true);
    assert.equal(isApkAsset("kas-ojol-sumenep.apk"), true);
    assert.equal(isApkAsset("lain.apk"), false);
    assert.equal(isApkAsset("kas-ojol-sumenep-v1.3.2.apk.zip"), false);
    const flow = readFileSync(".github/workflows/native.yml", "utf8");
    assert.ok(flow.includes('"kas-ojol-sumenep-v${APP_VERSION}.apk"'));
  });

  await check("paket akhir tahun: iuran khusus, anggota keluar, rekap PDF, pengaman galat, alasan tolak", () => {
    const okInput = validateSpecialInput({ title: "  Santunan   sakit ", amount: "Rp 20.000" });
    assert.ok(okInput.ok && okInput.value.title === "Santunan sakit" && okInput.value.amount === 20000);
    assert.equal(validateSpecialInput({ title: "ab", amount: "20000" }).ok, false);
    assert.equal(validateSpecialInput({ title: "Santunan", amount: "500" }).ok, false);
    const txt = buildSpecialText({ title: "Santunan", amount: 20000, paid: ["Andi", "Budi"], unpaid: ["Citra"] });
    assert.ok(txt.includes("Santunan".toUpperCase()) && txt.includes("Sudah bayar (2)") && txt.includes("Belum bayar (1)") && txt.includes(formatRupiah(40000)));
    const exitOk = validateExitInput({ date: "2026-12-01", reason: " pindah  kota " }, "2026-12-25");
    assert.ok(exitOk.ok && exitOk.reason === "pindah kota");
    assert.equal(validateExitInput({ date: "2027-01-01", reason: "" }, "2026-12-25").ok, false);
    assert.equal(validateExitInput({ date: "2026-02-30", reason: "" }, "2026-12-25").ok, false);
    assert.equal(pickRecapYear("1999", 2026), 2026);
    assert.equal(pickRecapYear("2025", 2026), 2025);
    const lines = recapPdfLines(
      { year: 2026, saldoAwal: 0, saldoAkhir: 1000, masuk: 1000, keluar: 0, months: [{ month: 1, masuk: 1000, keluar: 0 }], expenses: [], disciplined: [], activeCount: 2, arrearsCount: 1, text: "" },
      12,
    );
    assert.ok(lines.some((l) => l.startsWith("Saldo akhir")) && lines.some((l) => l.includes("menunggak")));
    for (const f of ["src/app/iuran-khusus/page.tsx", "src/app/iuran-khusus/[id]/page.tsx", "src/app/api/ekspor/rekap-pdf/route.ts"]) {
      assert.ok(readFileSync(f, "utf8").includes("getStaffSession()"), `${f} harus memakai getStaffSession`);
    }
    const sa = readFileSync("src/app/iuran-khusus/actions.ts", "utf8");
    assert.ok(sa.split("requireBendahara()").length >= 3);
    assert.ok(readFileSync("src/app/anggota/actions.ts", "utf8").includes("markMemberExitAction"));
    assert.ok(readFileSync("src/app/error.tsx", "utf8").length > 0 && readFileSync("src/app/global-error.tsx", "utf8").length > 0);
    assert.ok(readFileSync("src/components/SafeBoundary.tsx", "utf8").includes("getDerivedStateFromError"));
    assert.ok(readFileSync("src/app/usulan/actions.ts", "utf8").includes('"alasan"'));
    assert.ok(readFileSync("src/app/page.tsx", "utf8").includes("lg:grid-cols-3"));
  });

  const secret = "rahasia-uji-yang-panjangnya-lebih-dari-32-karakter";
  const user = { uid: 1, username: "bendahara_sumenep", name: "Bendahara", role: "bendahara" as const };

  await check("token sesi: tanda tangan benar diterima", () => {
    const token = signToken(user, secret, 1000, 5000);
    const payload = verifyToken(token, secret, 2000);
    assert.equal(payload?.uid, 1);
    assert.equal(payload?.role, "bendahara");
  });

  await check("token sesi: kedaluwarsa, rahasia salah, dan dirusak ditolak", () => {
    const token = signToken(user, secret, 1000, 5000);
    assert.equal(verifyToken(token, secret, 6000), null);
    assert.equal(verifyToken(token, "rahasia-lain-yang-juga-panjang-sekali-ya", 2000), null);
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...user, role: "bendahara", uid: 2, exp: 99999 })).toString("base64url");
    assert.equal(verifyToken(`${forged}.${sig}`, secret, 2000), null);
    assert.equal(verifyToken(`${body}.`, secret, 2000), null);
    assert.equal(verifyToken("bukan-token", secret, 2000), null);
  });

  await check("hak akses: hanya bendahara boleh mengubah data", () => {
    assert.equal(canMutate("bendahara"), true);
    assert.equal(canMutate("developer"), true);
    assert.equal(guardMutation("developer"), 200);
    assert.equal(canMutate("ketua"), false);
    assert.equal(canMutate("pengawas"), false);
    assert.equal(canMutate(null), false);
    assert.equal(guardMutation("bendahara"), 200);
    assert.equal(guardMutation("ketua"), 403);
    assert.equal(guardMutation("pengawas"), 403);
    assert.equal(guardMutation(null), 401);
  });

  await check("penjaga melempar galat 403 dan respons HTTP 403 untuk non-bendahara", async () => {
    assert.doesNotThrow(() => assertCanMutate("bendahara"));
    assert.throws(() => assertCanMutate("ketua"), (e: unknown) => e instanceof ForbiddenError && e.status === 403);
    let caught: unknown = null;
    try {
      assertCanMutate("pengawas");
    } catch (e) {
      caught = e;
    }
    assert.equal(errorToResponse(caught).status, 403);
  });

  await check("impor Excel: hanya developer dan rencana sinkron anggota", () => {
    assert.equal(canImport("developer"), true);
    assert.equal(canImport("bendahara"), false);
    assert.equal(canImport("ketua"), false);
    assert.equal(canImport(null), false);
    const plan = planMemberSync(
      [
        { id: 10, nomorUrut: 1, nama: "Achmad" },
        { id: 11, nomorUrut: 2, nama: "Adn" },
        { id: 12, nomorUrut: 9, nama: "Lama" },
      ],
      [
        { nomorUrut: 1, nama: "Achmad" },
        { nomorUrut: 2, nama: "Aden" },
        { nomorUrut: 3, nama: "Baru" },
      ],
    );
    assert.deepEqual(plan.toInsert, [{ nomorUrut: 3, nama: "Baru" }]);
    assert.deepEqual(plan.toRename, [{ id: 11, nama: "Aden", from: "Adn" }]);
    assert.equal(plan.unchanged, 1);
    assert.equal(plan.missingFromFile, 1);
  });

  await check("pembatas login: percobaan ke-6 diblokir lalu pulih", () => {
    const limiter = createRateLimiter(5, 1000);
    for (let i = 0; i < 5; i += 1) assert.equal(limiter.check("a", 100 + i).allowed, true);
    assert.equal(limiter.check("a", 200).allowed, false);
    assert.equal(limiter.check("b", 200).allowed, true);
    assert.equal(limiter.check("a", 1200).allowed, true);
    limiter.reset("a");
    assert.equal(limiter.check("a", 1201).allowed, true);
  });

  await check("kata sandi: hash, verifikasi, dan aturan kata sandi baru", async () => {
    assert.equal(normalizeUsername("  Bendahara_Sumenep "), "bendahara_sumenep");
    const h = await hashPassword("rahasia123");
    assert.notEqual(h, "rahasia123");
    assert.equal(await verifyPassword("rahasia123", h), true);
    assert.equal(await verifyPassword("salah", h), false);
    assert.notEqual(validateNewPassword("lama", "pendek", "pendek"), null);
    assert.notEqual(validateNewPassword("lama", "panjangbaru1", "beda"), null);
    assert.notEqual(validateNewPassword("sama12345", "sama12345", "sama12345"), null);
    assert.equal(validateNewPassword("lama", "panjangbaru1", "panjangbaru1"), null);
  });

  const realPath = "data/Kas Ojol Sumenep.xlsx";
  if (existsSync(realPath)) {
    await check("berkas asli: 91 anggota dan total Rp 1.930.000", async () => {
      const r = await parseKasWorkbook(readFileSync(realPath));
      assert.equal(r.members.length, 91);
      assert.equal(r.totalAmount, 1930000);
    });
  } else {
    console.log("lewati - berkas asli tidak ada (tidak disimpan di repo publik)");
  }

  console.log(`\n${passed} pengujian lulus`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
