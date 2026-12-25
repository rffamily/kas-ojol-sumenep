import { buildMatrix, jakartaYearMonth, type MemberRow } from "./kas";
import { buildLedger } from "./ledger";
import { loadLedgerSources, loadMembers, loadPayments } from "./queries";
import { buildYearlyRecap, pickRecapYear, type YearlyRecap } from "./yearly-recap";

/** Muat rekap satu tahun dari database. Dipakai halaman /rekap dan ekspor PDF. */
export async function loadYearlyRecap(year: number): Promise<{ recap: YearlyRecap; cutoff: number }> {
  const now = jakartaYearMonth(new Date());
  const cutoff = year === now.year ? now.month : 12;
  const [members, payments, sources] = await Promise.all([loadMembers() as Promise<MemberRow[]>, loadPayments(year), loadLedgerSources()]);
  const recap = buildYearlyRecap({
    year,
    ledger: buildLedger(sources.payments, sources.expenses),
    matrix: buildMatrix(members, payments, year, { year, month: cutoff }),
    cutoffMonth: cutoff,
  });
  return { recap, cutoff };
}

export { pickRecapYear };
