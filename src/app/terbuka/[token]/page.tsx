import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PublicPage from "../../../components/PublicPage";
import PublicSummary from "../../../components/PublicSummary";
import ThemeToggle from "../../../components/ThemeToggle";
import { PUBLIC_TOKEN_KEY, getSetting } from "../../../lib/queries";
import { isValidTokenShape, tokensEqual } from "../../../lib/transparency";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kas Terbuka - Kas Ojol Sumenep",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function KasTerbukaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isValidTokenShape(token)) notFound();
  const stored = await getSetting(PUBLIC_TOKEN_KEY);
  if (!tokensEqual(token, stored)) notFound();

  return (
    <PublicPage>
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 rounded-xl shadow-sm" />
          <div>
            <h1 className="text-lg font-extrabold leading-tight">Kas Terbuka</h1>
            <p className="text-xs opacity-70">Kas Ojol Sumenep · hanya lihat</p>
          </div>
        </div>
        <ThemeToggle compact />
      </header>

      <PublicSummary />

      <Link href={`/terbuka/${token}/usulan`} className="btn-ghost self-center">
        Usulkan ganti nama atau nomor WhatsApp
      </Link>

      <p className="pb-4 text-center text-xs opacity-70">
        Halaman ini hanya untuk anggota Kas Ojol Sumenep. Jangan sebarkan tautannya ke luar komunitas.
      </p>
    </PublicPage>
  );
}
