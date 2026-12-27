"use client";

import { Component, type ReactNode } from "react";

/** Bila satu bagian halaman gagal tampil (mis. grafik di browser lama), cukup bagian itu diganti pesan kecil. */
export default class SafeBoundary extends Component<{ children: ReactNode; label?: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error("Bagian halaman gagal tampil:", error);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <p role="status" className="rounded-lg p-3 text-xs opacity-70">
        {this.props.label ?? "Bagian ini tidak bisa ditampilkan"} di browser ini. Coba perbarui browser atau buka lewat HP.
      </p>
    );
  }
}
