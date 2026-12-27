export const GITHUB_REPO = "aliimron1909/kas-ojol-sumenep";
export const APK_NAME = "kas-ojol-sumenep.apk";

/** Nama berkas APK di Releases: kas-ojol-sumenep-v1.3.2.apk (rilis lama: kas-ojol-sumenep.apk). */
export function isApkAsset(name: string): boolean {
  return /^kas-ojol-sumenep(-v?\d+(\.\d+)*)?\.apk$/.test(name);
}

export function apkFileName(version: string): string {
  return `kas-ojol-sumenep-v${version}.apk`;
}

export type ChangeKind = "feat" | "fix" | "chore";
export const KIND_LABEL: Record<ChangeKind, string> = { feat: "Baru", fix: "Perbaikan", chore: "Lainnya" };

export type ChangeItem = { number: number; title: string; body: string; mergedAt: string };

/** Memecah judul "feat: ..." menjadi jenis dan teks yang dibaca pengguna. */
export function splitTitle(title: string): { kind: ChangeKind; text: string } {
  const m = /^(feat|fix|chore)(\([^)]*\))?!?:\s*(.+)$/i.exec(title.trim());
  if (!m) return { kind: "chore", text: title.trim() };
  const text = m[3].trim();
  return { kind: m[1].toLowerCase() as ChangeKind, text: text.charAt(0).toUpperCase() + text.slice(1) };
}

/** Membuang jejak penulis, tautan sesi, dan baris kosong berlebih dari deskripsi PR. */
export function cleanBody(body: string | null | undefined): string {
  if (!body) return "";
  return body
    .split(/\r?\n/)
    .filter((line) => !/^\s*(co-authored-by|claude-session|🤖|https?:\/\/)/i.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Aplikasi Android yang sudah terpasang hanya menerima alamat unduhan akun lama.
 * Setelah repo dipindahkan, GitHub memberi alamat akun baru; kembalikan ke alamat lama (GitHub meneruskannya).
 */
export function canonicalApkUrl(url: string): string {
  return url.replace(
    /^https:\/\/github\.com\/rffamily\/kas-ojol-sumenep\/releases\/download\//,
    `https://github.com/${GITHUB_REPO}/releases/download/`,
  );
}

/** Tag rilis APK: native-v1.0.0-12 -> versionCode 212 (200 + nomor run). */
export function parseReleaseTag(tag: string): { version: string; run: number; versionCode: number } | null {
  const m = /^native-v(\d+\.\d+\.\d+)-(\d+)$/.exec(tag);
  if (!m) return null;
  const run = Number(m[2]);
  return { version: m[1], run, versionCode: 200 + run };
}

export function isNewerBuild(installedCode: number, latestCode: number): boolean {
  return Number.isFinite(installedCode) && Number.isFinite(latestCode) && latestCode > installedCode;
}

/** Perubahan internal tanpa arti bagi pengguna tidak ditampilkan. */
export function isUserFacing(title: string): boolean {
  return !/^chore(\([^)]*\))?:\s*(versi|kunci versi)/i.test(title.trim());
}
