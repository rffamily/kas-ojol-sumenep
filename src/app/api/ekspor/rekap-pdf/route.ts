import { getStaffSession } from "../../../../lib/auth";
import { jakartaYearMonth } from "../../../../lib/kas";
import { buildRecapPdf } from "../../../../lib/recap-pdf";
import { loadYearlyRecap, pickRecapYear } from "../../../../lib/recap-data";

export const dynamic = "force-dynamic";

/** Rekap tahunan PDF. Semua pengurus boleh mengunduh. */
export async function GET(req: Request): Promise<Response> {
  const session = await getStaffSession();
  if (!session) return Response.json({ error: "Silakan masuk terlebih dahulu" }, { status: 401 });
  const now = jakartaYearMonth(new Date());
  const year = pickRecapYear(new URL(req.url).searchParams.get("tahun"), now.year);
  const { recap, cutoff } = await loadYearlyRecap(year);
  const stamp = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const pdf = await buildRecapPdf(recap, cutoff, stamp);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="rekap-kas-${year}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
