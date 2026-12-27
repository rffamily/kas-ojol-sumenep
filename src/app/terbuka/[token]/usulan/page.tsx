import PublicPage from "../../../../components/PublicPage";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PUBLIC_TOKEN_KEY, getSetting, loadMembers } from "../../../../lib/queries";
import { isValidTokenShape, tokensEqual } from "../../../../lib/transparency";
import ChangeForm from "./change-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Usulan ubah data - Kas Ojol Sumenep",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function UsulanPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isValidTokenShape(token) || !tokensEqual(token, await getSetting(PUBLIC_TOKEN_KEY))) notFound();

  const members = (await loadMembers()).filter((m) => m.isActive).map((m) => ({ id: m.id, nama: m.nama }));

  return (
    <PublicPage width="md">
      <div>
        <h1 className="text-lg font-extrabold">Usulan ubah data</h1>
        <p className="mt-1 text-sm opacity-70">
          Ajukan penggantian nama atau nomor WhatsApp Anda. Data baru berlaku setelah disetujui salah satu pengurus (bendahara, ketua, pengawas, atau developer).
        </p>
      </div>
      <ChangeForm token={token} members={members} />
      <Link href={`/terbuka/${token}`} className="link-tap text-center text-sm underline">
        Kembali ke Kas Terbuka
      </Link>
    </PublicPage>
  );
}
