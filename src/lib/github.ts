import { GITHUB_REPO, canonicalApkUrl, isApkAsset, isUserFacing, parseReleaseTag, type ChangeItem } from "./changelog";

const API = `https://api.github.com/repos/${GITHUB_REPO}`;
const HEADERS = { Accept: "application/vnd.github+json", "User-Agent": "kas-ojol-sumenep" };

type PullJson = { number: number; title: string; body: string | null; merged_at: string | null };
type ReleaseJson = { tag_name: string; assets?: { name: string; browser_download_url: string }[] };

/** PR yang sudah di-merge ke main = isi Changelog. Gagal jaringan => daftar kosong. */
export async function fetchChangelog(limit = 30): Promise<ChangeItem[]> {
  try {
    const res = await fetch(`${API}/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=${limit}`, {
      headers: HEADERS,
      next: { revalidate: 600 },
    });
    if (!res.ok) return [];
    const list = (await res.json()) as PullJson[];
    return list
      .filter((p) => p.merged_at && isUserFacing(p.title))
      .map((p) => ({ number: p.number, title: p.title, body: p.body ?? "", mergedAt: p.merged_at as string }))
      .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt));
  } catch {
    return [];
  }
}

export type LatestApk = { version: string; versionCode: number; url: string };

export async function fetchLatestApk(): Promise<LatestApk | null> {
  try {
    const res = await fetch(`${API}/releases/latest`, { headers: HEADERS, next: { revalidate: 300 } });
    if (!res.ok) return null;
    const rel = (await res.json()) as ReleaseJson;
    const info = parseReleaseTag(rel.tag_name);
    const asset = rel.assets?.find((a) => isApkAsset(a.name));
    if (!info || !asset) return null;
    return { version: info.version, versionCode: info.versionCode, url: canonicalApkUrl(asset.browser_download_url) };
  } catch {
    return null;
  }
}
