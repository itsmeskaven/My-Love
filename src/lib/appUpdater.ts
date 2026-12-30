import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

export function getCurrentAppVersion(): string {
  return (Constants.expoConfig?.version ?? '1.0.0').replace(/^v/, '').trim();
}

export function getUpdateChannelLabel(): string {
  return Updates.channel || 'preview';
}

export function getShortUpdateId(): string {
  if (!Updates.updateId) return 'Embedded Build';
  return Updates.updateId.slice(0, 8);
}

/**
 * Cek, unduh, dan reload OTA langsung di dalam aplikasi via expo-updates
 * tanpa perlu download/install APK manual.
 */
export async function checkFetchAndReloadOta(callbacks?: {
  onStatus?: (statusText: string) => void;
}): Promise<'reloaded' | 'up_to_date' | 'dev_disabled'> {
  if (__DEV__ || !Updates.isEnabled) {
    return 'dev_disabled';
  }

  callbacks?.onStatus?.('Memeriksa pembaruan...');
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) {
    return 'up_to_date';
  }

  callbacks?.onStatus?.('Mengunduh pembaruan di dalam aplikasi...');
  const fetched = await Updates.fetchUpdateAsync();
  if (fetched.isNew) {
    callbacks?.onStatus?.('Menerapkan pembaruan & memuat ulang...');
    await Updates.reloadAsync();
    return 'reloaded';
  }

  return 'up_to_date';
}
