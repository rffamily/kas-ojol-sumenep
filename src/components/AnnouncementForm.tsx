"use client";

import { useActionState } from "react";
import { saveAnnouncementAction } from "../app/pengumuman-actions";
import type { FormState } from "../app/actions";
import { ANNOUNCEMENT_MAX } from "../lib/announcement";

const initial: FormState = {};

export default function AnnouncementForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState(saveAnnouncementAction, initial);
  return (
    <form action={action} className="card flex flex-col gap-2 p-4 text-sm">
      <h2 className="font-semibold">Pengumuman untuk anggota</h2>
      <p className="text-xs opacity-70">Tampil di beranda dan halaman Kas Terbuka. Kosongkan lalu simpan untuk menghapus.</p>
      <label className="text-xs opacity-70">
        Isi pengumuman
        <textarea name="text" defaultValue={current} maxLength={ANNOUNCEMENT_MAX} rows={4} className="field mt-1" placeholder="Contoh: Iuran Desember dikumpulkan sampai tanggal 20." />
      </label>
      {state.error ? (
        <p role="alert" className="text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}
      {state.ok ? <p className="text-emerald-700 dark:text-emerald-400">{state.ok}</p> : null}
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Menyimpan..." : "Simpan pengumuman"}
      </button>
    </form>
  );
}
