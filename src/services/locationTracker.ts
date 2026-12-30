import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { ensureCoupleContext } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  calculateHaversineMeters,
  HOME_GEOFENCE_METERS,
  sendLocalNotification,
} from '@/services/notifications';

export const BACKGROUND_LOCATION_TASK = 'BACKGROUND_LOCATION_TASK';
const TRACKING_CTX_KEY = 'mylove_location_tracking_ctx_v2';

interface TrackingContext {
  userId: string;
  coupleId: string;
  displayName: string;
  avatarUrl: string | null;
}

interface BackgroundLocationPayload {
  locations?: Location.LocationObject[];
}

async function getBatteryPercent(): Promise<number | null> {
  if (Platform.OS === 'web') return null;
  try {
    const level = await Battery.getBatteryLevelAsync();
    if (level < 0) return null;
    return Math.min(100, Math.max(0, Math.round(level * 100)));
  } catch {
    return null;
  }
}

async function resolveTrackingContext(forceRefresh = false): Promise<TrackingContext | null> {
  try {
    if (!forceRefresh) {
      const cached = await AsyncStorage.getItem(TRACKING_CTX_KEY);
      if (cached) {
        return JSON.parse(cached) as TrackingContext;
      }
    }

    const ctxData = await ensureCoupleContext();
    const ctx: TrackingContext = {
      userId: ctxData.userId,
      coupleId: ctxData.couple.id,
      displayName: ctxData.me.display_name || 'Saya',
      avatarUrl: ctxData.me.avatar_url ?? null,
    };
    await AsyncStorage.setItem(TRACKING_CTX_KEY, JSON.stringify(ctx));
    return ctx;
  } catch {
    return null;
  }
}

async function pushLocationToSupabase(
  coords: { latitude: number; longitude: number },
  explicitCtx?: TrackingContext
): Promise<void> {
  if (!isSupabaseConfigured) return;

  const ctx = explicitCtx ?? (await resolveTrackingContext());
  if (!ctx) return;

  const [batteryLevel, existingRes] = await Promise.all([
    getBatteryPercent(),
    supabase
      .from('user_locations')
      .select('home_lat, home_lng, is_at_home')
      .eq('user_id', ctx.userId)
      .maybeSingle(),
  ]);

  const existing = existingRes.data as {
    home_lat?: number | null;
    home_lng?: number | null;
    is_at_home?: boolean | null;
  } | null;

  let nextIsAtHome: boolean | null = existing?.is_at_home ?? false;
  if (existing?.home_lat != null && existing?.home_lng != null) {
    const distToHome = calculateHaversineMeters(
      coords.latitude,
      coords.longitude,
      existing.home_lat,
      existing.home_lng
    );
    const insideHome = distToHome <= HOME_GEOFENCE_METERS;

    if (
      typeof existing.is_at_home === 'boolean' &&
      existing.is_at_home !== insideHome
    ) {
      void sendLocalNotification(
        insideHome ? 'Sampai di Rumah 🏠' : 'Keluar dari Rumah 🚗',
        insideHome
          ? 'Kamu berada dalam radius 50m dari lokasi rumah.'
          : 'Kamu baru saja keluar dari radius 50m lokasi rumah.'
      );
    }
    nextIsAtHome = insideHome;
  }

  await supabase.from('user_locations').upsert(
    {
      user_id: ctx.userId,
      couple_id: ctx.coupleId,
      display_name: ctx.displayName,
      avatar_url: ctx.avatarUrl,
      latitude: coords.latitude,
      longitude: coords.longitude,
      battery_level: batteryLevel,
      is_sharing: true,
      is_at_home: nextIsAtHome,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
}

if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(BACKGROUND_LOCATION_TASK)) {
  TaskManager.defineTask<BackgroundLocationPayload>(
    BACKGROUND_LOCATION_TASK,
    async ({ data, error }) => {
      if (error) return;
      const latest = data?.locations?.[data.locations.length - 1];
      if (!latest?.coords) return;

      await pushLocationToSupabase({
        latitude: latest.coords.latitude,
        longitude: latest.coords.longitude,
      });
    }
  );
}

export async function isLocationSharingActive(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  } catch {
    return false;
  }
}

/**
 * Dipanggil paksa setiap aplikasi dibuka / kembali ke foreground (AppState === 'active')
 */
export async function fetchAndUpsertLocation(): Promise<void> {
  if (Platform.OS === 'web' || !isSupabaseConfigured) return;
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (!fg.granted) return;

    const active = await isLocationSharingActive();
    if (!active) return;

    const ctx = await resolveTrackingContext(true);
    if (!ctx) return;

    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    if (pos?.coords) {
      await pushLocationToSupabase(
        {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        },
        ctx
      );
    }
  } catch {
    // Abaikan jika GPS sedang tidak aktif
  }
}

export async function saveMyHomeLocation(params: {
  homeLat: number;
  homeLng: number;
  currentLat?: number;
  currentLng?: number;
}): Promise<void> {
  const ctx = await resolveTrackingContext(true);
  if (!ctx) throw new Error('Silakan login terlebih dahulu.');

  let curLat = params.currentLat;
  let curLng = params.currentLng;

  if (curLat == null || curLng == null) {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.granted) {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }).catch(() => null);
      if (pos?.coords) {
        curLat = pos.coords.latitude;
        curLng = pos.coords.longitude;
      }
    }
  }

  const finalLat = curLat ?? params.homeLat;
  const finalLng = curLng ?? params.homeLng;
  const isAtHome =
    calculateHaversineMeters(finalLat, finalLng, params.homeLat, params.homeLng) <=
    HOME_GEOFENCE_METERS;
  const batteryLevel = await getBatteryPercent();

  const { error } = await supabase.from('user_locations').upsert(
    {
      user_id: ctx.userId,
      couple_id: ctx.coupleId,
      display_name: ctx.displayName,
      avatar_url: ctx.avatarUrl,
      latitude: finalLat,
      longitude: finalLng,
      battery_level: batteryLevel,
      home_lat: params.homeLat,
      home_lng: params.homeLng,
      is_at_home: isAtHome,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) throw error;
}

export async function clearMyHomeLocation(): Promise<void> {
  const ctx = await resolveTrackingContext(true);
  if (!ctx) return;

  const { error } = await supabase
    .from('user_locations')
    .update({
      home_lat: null,
      home_lng: null,
      is_at_home: false,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', ctx.userId);

  if (error) throw error;
}

export async function startSharingLocation(): Promise<void> {
  if (Platform.OS === 'web') {
    throw new Error('Background location hanya didukung di aplikasi Android/iOS.');
  }

  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) {
    throw new Error('Izin lokasi diperlukan agar pasangan bisa melihat posisimu.');
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) {
    throw new Error(
      'Pilih "Izinkan sepanjang waktu (Allow all the time)" di pengaturan izin lokasi agar tetap aktif di latar belakang.'
    );
  }

  const ctx = await resolveTrackingContext(true);
  if (!ctx) {
    throw new Error('Silakan login terlebih dahulu sebelum berbagi lokasi.');
  }

  const initialPos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  }).catch(() => null);

  if (initialPos?.coords) {
    await pushLocationToSupabase(
      {
        latitude: initialPos.coords.latitude,
        longitude: initialPos.coords.longitude,
      },
      ctx
    );
  }

  const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
    BACKGROUND_LOCATION_TASK
  );
  if (alreadyRunning) {
    await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  }

  // Update tiap 5 menit (300000 ms) atau berpindah > 10 meter
  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 300_000,
    distanceInterval: 10,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'My Love',
      notificationBody: 'My Love sedang berbagi lokasi aktif',
      notificationColor: '#E15B78',
    },
  });
}

export async function stopSharingLocation(): Promise<void> {
  if (Platform.OS !== 'web') {
    const running = await Location.hasStartedLocationUpdatesAsync(
      BACKGROUND_LOCATION_TASK
    ).catch(() => false);
    if (running) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  }

  if (isSupabaseConfigured) {
    const ctx = await resolveTrackingContext();
    if (ctx) {
      await supabase
        .from('user_locations')
        .update({
          is_sharing: false,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', ctx.userId);
    }
  }

  await AsyncStorage.removeItem(TRACKING_CTX_KEY);
}
