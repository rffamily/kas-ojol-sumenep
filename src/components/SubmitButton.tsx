"use client";

import { useFormStatus } from "react-dom";

/** Tombol kirim yang terkunci dan berganti teks selama form diproses. */
export default function SubmitButton({ className, pendingText = "Menyimpan...", children }: { className: string; pendingText?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingText : children}
    </button>
  );
}
