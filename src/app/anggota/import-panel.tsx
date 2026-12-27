"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { formatRupiah } from "../../lib/format";
import { applyImportAction, previewImportAction, type ImportSummary } from "./import-actions";

export default function ImportPanel() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(kind: "preview" | "apply") {
    if (!file) return;
    const data = new FormData();
    data.set("file", file);
    setMessage(null);
    startTransition(async () => {
      if (kind === "preview") {
        const res = await previewImportAction(data);
        if (res.ok) setSummary(res.summary);
        else {
          setSummary(null);
          setMessage({ kind: "error", text: res.error });
        }
      } else {
        const res = await applyImportAction(data);
        if (res.ok) {
          setSummary(null);
          setFile(null);
          setMessage({ kind: "ok", text: res.message });
          router.refresh();
        } else {
          setMessage({ kind: "error", text: res.error });
        }
      }
    });
  }

  return (
    <details className="card p-4">
      <summary className="min-h-[2.75rem] cursor-pointer content-center text-sm font-semibold">Impor Excel (khusus developer)</summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-xs opacity-70">
          Pilih berkas Kas Ojol Sumenep.xlsx. Anggota baru ditambah dan nama yang berbeda diperbarui. Iuran hasil impor lama diganti
          dengan isi berkas. Iuran yang dicatat manual lewat aplikasi tidak diubah.
        </p>
        <label htmlFor="berkas-impor" className="text-sm font-medium">
          Berkas Excel (.xlsx)
        </label>
        <input
          id="berkas-impor"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setSummary(null);
            setMessage(null);
          }}
          className="text-sm"
        />
        <button type="button" disabled={!file || pending} onClick={() => run("preview")} className="btn">
          {pending && !summary ? "Memeriksa..." : "Periksa berkas"}
        </button>

        {summary ? (
          <div className="flex flex-col gap-2 rounded-xl border p-3 text-sm" style={{ borderColor: "var(--border)" }}>
            <p className="font-semibold">Ringkasan berkas</p>
            <ul className="list-inside list-disc">
              <li>{summary.members} anggota ({summary.newMembers} baru, {summary.renamed} ganti nama, {summary.unchanged} sama)</li>
              <li>
                {summary.payments} iuran, total {formatRupiah(summary.total)}
              </li>
              <li>
                Saat ini di aplikasi: {summary.currentImportedPayments} iuran impor, total{" "}
                {formatRupiah(summary.currentImportedTotal)}
              </li>
              {summary.missingFromFile > 0 ? (
                <li>{summary.missingFromFile} anggota di aplikasi tidak ada di berkas (dibiarkan)</li>
              ) : null}
            </ul>
            {summary.sample.length ? (
              <ul className="list-inside list-disc text-xs opacity-80">
                {summary.sample.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            ) : null}
            <button type="button" disabled={pending} onClick={() => run("apply")} className="btn">
              {pending ? "Menerapkan..." : "Terapkan impor"}
            </button>
          </div>
        ) : null}

        {message ? (
          <p
            role={message.kind === "error" ? "alert" : "status"}
            className={`text-sm ${message.kind === "error" ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}
          >
            {message.text}
          </p>
        ) : null}
      </div>
    </details>
  );
}
