import { redirect } from "next/navigation";
import { getSession } from "../../lib/auth";
import { APP_NAME } from "../../lib/constants";
import NativeInsets from "../../components/NativeInsets";
import ThemeToggle from "../../components/ThemeToggle";
import { accountRequestLink } from "../../lib/member-account";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getSession()) redirect("/");

  return (
    <main
      className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-4"
      style={{ paddingTop: "var(--sat)", paddingBottom: "var(--sab)" }}
    >
      <NativeInsets />
      <div className="flex justify-end">
        <ThemeToggle />
      </div>
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={96} height={96} className="mx-auto mb-3 h-24 w-24 rounded-3xl shadow-lg" />
        <h1 className="text-2xl font-bold">{APP_NAME}</h1>
        <p className="mt-1 text-sm opacity-70">Masuk dengan akun pengurus atau anggota</p>
      </div>
      <LoginForm />
      <p className="text-center text-sm opacity-80">
        Anggota belum punya akun?{" "}
        <a href={accountRequestLink()} target="_blank" rel="noopener noreferrer" className="font-medium underline">
          Minta akun lewat WhatsApp
        </a>
      </p>
    </main>
  );
}
