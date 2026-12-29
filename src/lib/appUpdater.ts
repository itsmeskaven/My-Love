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
    };

interface GithubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  body?: string;
  assets?: {
    name?: string;
    browser_download_url?: string;
  }[];
}

export function getCurrentAppVersion(): string {
  return Constants.expoConfig?.version ?? '1.0.0';
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);

  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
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

  // 1. Cek OTA JS Update (expo-updates) terlebih dahulu jika aktif di APK standalone
  if (!__DEV__ && Updates.isEnabled) {
    try {
      const ota = await Updates.checkForUpdateAsync();
      if (ota.isAvailable) {
        return { kind: 'ota_available', currentVersion };
      }
    } catch {
      // Lanjut cek GitHub Releases jika server EAS OTA tidak dikonfigurasi
    }
  }

  // 2. Cek rilis APK terbaru di GitHub Releases (itsmeskaven/My-Love)
  const response = await fetch(
    `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
      },
    }
  );

  if (response.status === 404) {
    return { kind: 'up_to_date', currentVersion };
  }

  if (!response.ok) {
    throw new Error(`Gagal menghubungi GitHub Releases (HTTP ${response.status})`);
  }

  const release = (await response.json()) as GithubReleaseResponse;
  const latestTag = release.tag_name ?? '';
  if (!latestTag) {
    return { kind: 'up_to_date', currentVersion };
  }

  const latestVersion = normalizeVersion(latestTag);
  if (compareSemver(latestVersion, currentVersion) > 0) {
    const apkAsset = release.assets?.find(
      (asset) => asset.name?.toLowerCase().endsWith('.apk') && asset.browser_download_url
    );
    const downloadUrl =
      apkAsset?.browser_download_url ??
      release.html_url ??
      `https://github.com/${GITHUB_REPO}/releases/latest`;

    return {
      kind: 'apk_available',
      currentVersion,
      latestVersion,
      downloadUrl,
      releaseNotes: (release.body ?? '').trim(),
    };
  }

  return { kind: 'up_to_date', currentVersion };
}

export async function applyOtaUpdate(): Promise<void> {
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
}

export async function installApkUpdate(downloadUrl: string): Promise<void> {
  await Linking.openURL(downloadUrl);
}
