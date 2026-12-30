import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as Updates from 'expo-updates';

export const GITHUB_REPO = 'itsmeskaven/My-Love';
const AUTO_UPDATE_KEY = 'mylove_auto_check_update_v1';

export type UpdateCheckStatus =
  | {
      kind: 'ota_available';
      currentVersion: string;
    }
  | {
      kind: 'apk_available';
      currentVersion: string;
      latestVersion: string;
      downloadUrl: string;
      releaseNotes: string;
    }
  | {
      kind: 'up_to_date';
      currentVersion: string;
      latestVersion: string;
    };

interface GithubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GithubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  body?: string;
  message?: string;
  assets?: GithubReleaseAsset[];
}

export function getCurrentAppVersion(): string {
  return (Constants.expoConfig?.version ?? '1.0.0').replace(/^v/, '').trim();
}

export function cleanVersionTag(tag: string): string {
  return tag.trim().replace(/^v/, '');
}

export function compareSemver(latestRaw: string, currentRaw: string): number {
  const latestParts = cleanVersionTag(latestRaw)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const currentParts = cleanVersionTag(currentRaw)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const maxLen = Math.max(latestParts.length, currentParts.length);

  for (let i = 0; i < maxLen; i++) {
    const lv = latestParts[i] ?? 0;
    const cv = currentParts[i] ?? 0;
    if (lv > cv) return 1;
    if (lv < cv) return -1;
  }
  return 0;
}

export async function getAutoUpdateEnabled(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(AUTO_UPDATE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export async function setAutoUpdateEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(AUTO_UPDATE_KEY, enabled ? 'true' : 'false');
}

export async function checkAppUpdate(): Promise<UpdateCheckStatus> {
  const currentVersion = getCurrentAppVersion();

  // 1. Cek GitHub Releases terbaru terlebih dahulu agar rilis APK selalu terdeteksi akurat
  const response = await fetch(
    `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    }
  );

  if (!response.ok) {
    const rateRemaining = response.headers.get('x-ratelimit-remaining');
    if (response.status === 404) {
      throw new Error(
        `Repository "${GITHUB_REPO}" masih Private atau belum memiliki Release (HTTP 404). Ubah visibility repo ke Public di GitHub Settings agar APK bisa diunduh langsung.`
      );
    }
    if (response.status === 403 || response.status === 429 || rateRemaining === '0') {
      throw new Error(
        `Batas akses API GitHub tercapai / Rate-Limited (HTTP ${response.status}). Silakan coba lagi beberapa menit lagi.`
      );
    }
    if (response.status === 401) {
      throw new Error('Akses ke GitHub Releases ditolak / Unauthorized (HTTP 401).');
    }
    throw new Error(`Gagal memeriksa GitHub Releases (HTTP ${response.status}).`);
  }

  const release = (await response.json()) as GithubReleaseResponse;
  const rawTag = (release.tag_name ?? '').trim();
  if (!rawTag) {
    throw new Error('Data rilis GitHub tidak memiliki tag versi (tag_name kosong).');
  }

  const latestVersion = rawTag.replace(/^v/, '');
  const apkAsset = (release.assets ?? []).find(
    (asset) =>
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.apk') &&
      Boolean(asset.browser_download_url)
  );

  if (compareSemver(latestVersion, currentVersion) > 0) {
    if (!apkAsset?.browser_download_url) {
      throw new Error(
        `Versi baru v${latestVersion} ditemukan di GitHub Releases, tetapi file asset .apk belum tersedia pada rilis ini.`
      );
    }

    return {
      kind: 'apk_available',
      currentVersion,
      latestVersion,
      downloadUrl: apkAsset.browser_download_url,
      releaseNotes: (release.body ?? '').trim(),
    };
  }

  // 2. Jika versi APK sudah sama, cek juga OTA JS update (jika aktif)
  if (!__DEV__ && Updates.isEnabled) {
    try {
      const ota = await Updates.checkForUpdateAsync();
      if (ota.isAvailable) {
        return { kind: 'ota_available', currentVersion };
      }
    } catch {
      // Abaikan jika channel OTA tidak digunakan
    }
  }

  return {
    kind: 'up_to_date',
    currentVersion,
    latestVersion,
  };
}

export async function applyOtaUpdate(): Promise<void> {
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
}

export async function installApkUpdate(downloadUrl: string): Promise<void> {
  await Linking.openURL(downloadUrl);
}
