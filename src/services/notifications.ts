import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const HOME_GEOFENCE_METERS = 50;
export const HOME_ENTER_RADIUS_METERS = 45;
export const HOME_EXIT_RADIUS_METERS = 75;
export const HOME_EXIT_DEBOUNCE_COUNT = 2;
export const MAX_VALID_GPS_ACCURACY_METERS = 35;
export const MAX_PLAUSIBLE_SPEED_KMH = 120;
const CHANNEL_ID = 'mylove-default';

let chatScreenFocused = false;

export function setChatScreenFocused(focused: boolean): void {
  chatScreenFocused = focused;
}

export function isChatScreenFocused(): boolean {
  return chatScreenFocused;
}

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function initNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'My Love Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 220, 120, 220],
        lightColor: '#E15B78',
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    if (existing.status !== 'granted') {
      await Notifications.requestPermissionsAsync();
    }
  } catch {
    // Abaikan jika perangkat tidak mendukung notifikasi
  }
}

export async function sendLocalNotification(
  title: string,
  body: string
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
      },
      trigger: null,
    });
  } catch {
    // Abaikan jika izin notifikasi ditolak user
  }
}

export function calculateHaversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
