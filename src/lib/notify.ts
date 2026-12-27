import { formatRupiah } from "./format";

/** Tanggal pengingat tiap bulan (pukul 09.00) selama masih ada tunggakan. */
export const NOTIFY_DAYS = "1,10,20";
export const NOTIFY_STORAGE_KEY = "kas_pengingat_iuran";

/**
 * Isi notifikasi sesuai tunggakan anggota; null bila sudah lunas (tidak perlu pengingat).
 * Notifikasi tersimpan di HP dan bisa muncul setelah anggota membayar, jadi tanggal hitungnya disebut.
 */
export function reminderNotification(arrears: number, owed: number, checkedOn: string): { title: string; body: string } | null {
  if (arrears <= 0) return null;
  return {
    title: "Pengingat iuran kas",
    body: `Per ${checkedOn}, iuran Anda belum dibayar ${arrears} bulan (${formatRupiah(owed)}). Sudah bayar? Buka menu Data saya untuk memperbarui.`,
  };
}
