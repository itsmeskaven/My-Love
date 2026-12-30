import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

export const GITHUB_OWNER = 'itsmeskaven';
export const GITHUB_REPO = 'My-Love';
const GITHUB_LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

export interface GithubReleaseUpdateInfo {
  latestVersion: string;
  tagName: string;
  releaseName: string;
  apkDownloadUrl: string;
  apkName: string;
  apkSizeMb: string | null;
  releaseNotes: string | null;
  publishedAt: string | null;
}

export type UpdateCheckResult =
  | { kind: 'github_apk_available'; currentVersion: string; release: GithubReleaseUpdateInfo }
  | { kind: 'ota_reloaded'; currentVersion: string }
  | { kind: 'up_to_date'; currentVersion: string };

interface GithubAssetPayload {
  name?: string;
  browser_download_url?: string;
  content_type?: string;
  size?: number;
}

interface GithubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  assets?: GithubAssetPayload[];
  message?: string;
}

export function cleanSemVer(rawVersion: string): string {
  return rawVersion.trim().replace(/^v/i, '').split('-')[0].trim();
}

export function parseSemVerParts(version: string): [number, number, number] {
  const cleaned = cleanSemVer(version);
  const parts = cleaned.split('.').map((n) => {
    const parsed = Number.parseInt(n, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Mengembalikan 1 jika a > b, -1 jika a < b, 0 jika sama.
 */
export function compareSemVer(a: string, b: string): number {
  const [aMaj, aMin, aPat] = parseSemVerParts(a);
  const [bMaj, bMin, bPat] = parseSemVerParts(b);
  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}

export function getCurrentAppVersion(): string {
  const configVersion = Constants.expoConfig?.version;
  if (configVersion && cleanSemVer(configVersion)) {
    return cleanSemVer(configVersion);
  }
  if (Updates.runtimeVersion && /^\d+\.\d+\.\d+/.test(Updates.runtimeVersion)) {
    return cleanSemVer(Updates.runtimeVersion);
  }
  return '1.0.0';
}

export function getUpdateChannelLabel(): string {
  return Updates.channel || 'github-release';
}

export function getShortUpdateId(): string {
  if (!Updates.updateId) return 'APK Release';
  return Updates.updateId.slice(0, 8);
}

/**
 * Silent OTA check on app launch (expo-updates).
 */
export async function checkFetchAndReloadOta(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) return;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return;
    const fetched = await Updates.fetchUpdateAsync();
    if (fetched.isNew) {
      await Updates.reloadAsync();
    }
  } catch {
    // ignore silent startup OTA check errors
  }
}

/**
 * Cek rilis APK terbaru di GitHub Releases API dengan pembanding SemVer akurat,
 * lalu fallback cek OTA expo-updates jika versi APK sudah sama.
 */
export async function checkAppUpdate(callbacks?: {
  onStatus?: (statusText: string) => void;
}): Promise<UpdateCheckResult> {
  const currentVersion = getCurrentAppVersion();
  callbacks?.onStatus?.('Memeriksa rilis terbaru di GitHub...');

  let githubError: string | null = null;

  try {
    const response = await fetch(`${GITHUB_LATEST_RELEASE_URL}?t=${Date.now()}`, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Cache-Control': 'no-cache',
      },
    });

    if (response.status !== 200) {
      let apiMsg = '';
      try {
        const errBody = (await response.json()) as GithubReleasePayload;
        if (errBody?.message) apiMsg = ` (${errBody.message})`;
      } catch {
        // ignore parse failure
      }

      if (response.status === 404) {
        githubError =
          `GitHub Releases mengembalikan HTTP 404${apiMsg}: repository ${GITHUB_OWNER}/${GITHUB_REPO} masih Private atau belum memiliki Release.`;
      } else if (response.status === 403 || response.status === 429) {
        githubError =
          `GitHub API terkena batas kuota/rate-limit (HTTP ${response.status})${apiMsg}. Coba lagi beberapa menit.`;
      } else {
        githubError = `Gagal menghubungi GitHub Releases (HTTP ${response.status})${apiMsg}.`;
      }
    } else {
      const data = (await response.json()) as GithubReleasePayload;
      const rawTag = data.tag_name ?? '';
      const latestVersion = cleanSemVer(rawTag);

      if (!latestVersion) {
        githubError = 'Tag versi pada GitHub Release terbaru tidak valid.';
      } else if (compareSemVer(latestVersion, currentVersion) > 0) {
        const assets = Array.isArray(data.assets) ? data.assets : [];
        const apkAsset = assets.find(
          (asset) =>
            typeof asset.name === 'string' &&
            asset.name.toLowerCase().endsWith('.apk') &&
            typeof asset.browser_download_url === 'string' &&
            asset.browser_download_url.length > 0
        );

        if (!apkAsset || !apkAsset.browser_download_url) {
          throw new Error(
            `Rilis baru v${latestVersion} ditemukan di GitHub, tetapi file asset .apk tidak ditemukan pada rilis tersebut.`
          );
        }

        const apkSizeMb =
          typeof apkAsset.size === 'number' && apkAsset.size > 0
            ? (apkAsset.size / (1024 * 1024)).toFixed(1)
            : null;

        return {
          kind: 'github_apk_available',
          currentVersion,
          release: {
            latestVersion,
            tagName: rawTag,
            releaseName: data.name?.trim() || `My Love v${latestVersion}`,
            apkDownloadUrl: apkAsset.browser_download_url,
            apkName: apkAsset.name || 'app-release.apk',
            apkSizeMb,
            releaseNotes: data.body?.trim() || null,
            publishedAt: data.published_at || null,
          },
        };
      }
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes('asset .apk')) {
      throw err;
    }
    githubError =
      err instanceof Error
        ? `Gagal memeriksa GitHub Releases: ${err.message}`
        : 'Gagal memeriksa GitHub Releases (periksa koneksi internet).';
  }

  // Fallback / komplementer: cek OTA bundle expo-updates pada runtimeVersion yang sama
  if (!__DEV__ && Updates.isEnabled) {
    try {
      callbacks?.onStatus?.('Memeriksa patch OTA...');
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        callbacks?.onStatus?.('Mengunduh pembaruan OTA...');
        const fetched = await Updates.fetchUpdateAsync();
        if (fetched.isNew) {
          callbacks?.onStatus?.('Memuat ulang aplikasi...');
          await Updates.reloadAsync();
          return { kind: 'ota_reloaded', currentVersion };
        }
      }
    } catch (otaErr: unknown) {
      if (githubError) {
        const otaMsg = otaErr instanceof Error ? otaErr.message : 'OTA gagal';
        throw new Error(`${githubError}\n(OTA: ${otaMsg})`);
      }
    }
  }

  if (githubError) {
    throw new Error(githubError);
  }

  return { kind: 'up_to_date', currentVersion };
}
