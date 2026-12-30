import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { ensureCoupleContext } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  calculateHaversineMeters,
  HOME_ENTER_RADIUS_METERS,
  HOME_EXIT_DEBOUNCE_COUNT,
  HOME_EXIT_RADIUS_METERS,
  MAX_PLAUSIBLE_SPEED_KMH,
  MAX_VALID_GPS_ACCURACY_METERS,
  sendLocalNotification,
} from '@/services/notifications';

export const BACKGROUND_LOCATION_TASK = 'BACKGROUND_LOCATION_TASK';
const TRACKING_CTX_KEY = 'mylove_location_tracking_ctx_v2';
const GPS_FILTER_STATE_KEY = 'mylove_gps_filter_state_v1';

interface TrackingContext {
  userId: string;
  coupleId: string;
  displayName: string;
  avatarUrl: string | null;
}

interface GpsFilterState {
  lastValidLat: number;
  lastValidLng: number;
  lastValidTs: number;
  outsideHomeStreak: number;
  pendingFastLat?: number | null;
  pendingFastLng?: number | null;
  pendingFastTs?: number | null;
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

async function loadGpsFilterState(): Promise<GpsFilterState | null> {
  try {
    const raw = await AsyncStorage.getItem(GPS_FILTER_STATE_KEY);
    return raw ? (JSON.parse(raw) as GpsFilterState) : null;
  } catch {
    return null;
  }
}

async function saveGpsFilterState(state: GpsFilterState): Promise<void> {
  try {
    await AsyncStorage.setItem(GPS_FILTER_STATE_KEY, JSON.stringify(state));
  } catch {
    // Abaikan kegagalan tulis cache lokal
  }
}

async function resolveTrackingContext(
  forceRefresh = false
): Promise<TrackingContext | null> {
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

/**
 * Validasi akurasi GPS (<= 35m), anti-teleport (> 120 km/jam tanpa perpindahan kontinu),
 * serta Hysteresis & Debounce Geofence Rumah (Masuk <= 45m, Keluar > 75m 2x berturut-turut).
 */
async function validateAndPushLocation(
  locationObj: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    timestamp?: number;
  },
  explicitCtx?: TrackingContext,
  bypassAccuracyForInitialSeed = false
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;

  // 1. Filter Akurasi GPS: tolak titik sinyal buruk > 35 meter
  if (
    !bypassAccuracyForInitialSeed &&
    locationObj.accuracy != null &&
    locationObj.accuracy > MAX_VALID_GPS_ACCURACY_METERS
  ) {
    return false;
  }

  const nowTs = locationObj.timestamp ?? Date.now();
  const filterState = await loadGpsFilterState();

  // 2. Filter Kecepatan Lompatan Tiba-tiba (> 120 km/jam tanpa perpindahan kontinu)
  if (filterState && !bypassAccuracyForInitialSeed) {
    const dtSec = Math.max(1, (nowTs - filterState.lastValidTs) / 1000);
    if (dtSec < 900) {
      const jumpMeters = calculateHaversineMeters(
        filterState.lastValidLat,
        filterState.lastValidLng,
        locationObj.latitude,
        locationObj.longitude
      );
      const speedKmh = (jumpMeters / dtSec) * 3.6;

      if (jumpMeters > 70 && speedKmh > MAX_PLAUSIBLE_SPEED_KMH) {
        // Cek apakah ini perpindahan kendaraan cepat yang kontinu dari titik kandidat sebelumnya
        const hasPendingFast =
          filterState.pendingFastLat != null &&
          filterState.pendingFastLng != null &&
          filterState.pendingFastTs != null;

        if (!hasPendingFast) {
          await saveGpsFilterState({
            ...filterState,
            pendingFastLat: locationObj.latitude,
            pendingFastLng: locationObj.longitude,
            pendingFastTs: nowTs,
          });
          return false;
        }

        const dtFromPending = Math.max(
          1,
          (nowTs - (filterState.pendingFastTs ?? nowTs)) / 1000
        );
        const distFromPending = calculateHaversineMeters(
          filterState.pendingFastLat!,
          filterState.pendingFastLng!,
          locationObj.latitude,
          locationObj.longitude
        );
        const pendingSpeedKmh = (distFromPending / dtFromPending) * 3.6;

        // Jika dari kandidat cepat pun masih melompat acak > 150 km/jam, abaikan sebagai glitch
        if (pendingSpeedKmh > 150) {
          await saveGpsFilterState({
            ...filterState,
            pendingFastLat: null,
            pendingFastLng: null,
            pendingFastTs: null,
          });
          return false;
        }
      }
    }
  }

  const ctx = explicitCtx ?? (await resolveTrackingContext());
  if (!ctx) return false;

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

  let nextIsAtHome: boolean = existing?.is_at_home ?? false;
  let nextOutsideStreak = filterState?.outsideHomeStreak ?? 0;

  // 3. Hysteresis Buffer & Debounce Geofence Rumah:
  //    - Masuk rumah hanya jika <= 45m
  //    - Keluar rumah hanya jika > 75m selama 2x update berturut-turut
  if (existing?.home_lat != null && existing?.home_lng != null) {
    const distToHome = calculateHaversineMeters(
      locationObj.latitude,
      locationObj.longitude,
      existing.home_lat,
      existing.home_lng
    );

    const prevAtHome =
      typeof existing.is_at_home === 'boolean'
        ? existing.is_at_home
        : distToHome <= HOME_ENTER_RADIUS_METERS;

    if (prevAtHome) {
      if (distToHome > HOME_EXIT_RADIUS_METERS) {
        nextOutsideStreak += 1;
        if (nextOutsideStreak >= HOME_EXIT_DEBOUNCE_COUNT) {
          nextIsAtHome = false;
          nextOutsideStreak = 0;
          void sendLocalNotification(
            'Keluar dari Rumah 🚗',
            'Kamu telah berpindah lebih dari 75m dari lokasi rumah.'
          );
        } else {
          // Tahan tetap Di Rumah sampai update ke-2 berturut-turut > 75m
          nextIsAtHome = true;
        }
      } else {
        nextOutsideStreak = 0;
        nextIsAtHome = true;
      }
    } else {
      nextOutsideStreak = 0;
      if (distToHome <= HOME_ENTER_RADIUS_METERS) {
        nextIsAtHome = true;
        void sendLocalNotification(
          'Sampai di Rumah 🏠',
          'Kamu sudah berada di lokasi rumah (≤45m).'
        );
      } else {
        nextIsAtHome = false;
      }
    }
  } else {
    nextOutsideStreak = 0;
    nextIsAtHome = false;
  }

  await saveGpsFilterState({
    lastValidLat: locationObj.latitude,
    lastValidLng: locationObj.longitude,
    lastValidTs: nowTs,
    outsideHomeStreak: nextOutsideStreak,
    pendingFastLat: null,
    pendingFastLng: null,
    pendingFastTs: null,
  });

  await supabase.from('user_locations').upsert(
    {
      user_id: ctx.userId,
      couple_id: ctx.coupleId,
      display_name: ctx.displayName,
      avatar_url: ctx.avatarUrl,
      latitude: locationObj.latitude,
      longitude: locationObj.longitude,
      battery_level: batteryLevel,
      is_sharing: true,
      is_at_home: nextIsAtHome,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  return true;
}

if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(BACKGROUND_LOCATION_TASK)) {
  TaskManager.defineTask<BackgroundLocationPayload>(
    BACKGROUND_LOCATION_TASK,
    async ({ data, error }) => {
      if (error) return;
      const locations = data?.locations ?? [];
      // Pilih sampel dengan akurasi terbaik (<= 35m) dari batch background
      const best = [...locations]
        .filter(
          (l) =>
            l?.coords &&
            (l.coords.accuracy == null ||
              l.coords.accuracy <= MAX_VALID_GPS_ACCURACY_METERS)
        )
        .sort(
          (a, b) => (a.coords.accuracy ?? 99) - (b.coords.accuracy ?? 99)
        )[0];

      if (!best?.coords) return;

      await validateAndPushLocation({
        latitude: best.coords.latitude,
        longitude: best.coords.longitude,
        accuracy: best.coords.accuracy,
        timestamp: best.timestamp,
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

export async function getLastValidCachedCoords(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  const cached = await loadGpsFilterState();
  if (!cached) return null;
  return { latitude: cached.lastValidLat, longitude: cached.lastValidLng };
}

/**
 * Foreground Force Sync: menggunakan Location.Accuracy.High agar titik GPS tajam & tidak drift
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
      accuracy: Location.Accuracy.High,
    });
    if (pos?.coords) {
      await validateAndPushLocation(
        {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        },
        ctx
      );
    }
  } catch {
    // Abaikan jika GPS sedang tidak tersedia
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

  const cachedValid = await getLastValidCachedCoords();
  let curLat = params.currentLat ?? cachedValid?.latitude;
  let curLng = params.currentLng ?? cachedValid?.longitude;

  if (curLat == null || curLng == null) {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.granted) {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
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
    HOME_ENTER_RADIUS_METERS;
  const batteryLevel = await getBatteryPercent();

  await saveGpsFilterState({
    lastValidLat: finalLat,
    lastValidLng: finalLng,
    lastValidTs: Date.now(),
    outsideHomeStreak: 0,
  });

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

  // Ambil titik awal berakurasi tinggi (Location.Accuracy.High) di foreground
  const initialPos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  }).catch(() => null);

  if (initialPos?.coords) {
    const accepted = await validateAndPushLocation(
      {
        latitude: initialPos.coords.latitude,
        longitude: initialPos.coords.longitude,
        accuracy: initialPos.coords.accuracy,
        timestamp: initialPos.timestamp,
      },
      ctx
    );
    // Jika belum pernah ada koordinat tersimpan sama sekali di DB, seed sekali saja jika akurasi <= 80m
    if (!accepted && (initialPos.coords.accuracy ?? 999) <= 80) {
      const existingCheck = await supabase
        .from('user_locations')
        .select('user_id')
        .eq('user_id', ctx.userId)
        .maybeSingle();
      if (!existingCheck.data) {
        await validateAndPushLocation(
          {
            latitude: initialPos.coords.latitude,
            longitude: initialPos.coords.longitude,
            accuracy: initialPos.coords.accuracy,
            timestamp: initialPos.timestamp,
          },
          ctx,
          true
        );
      }
    }
  }

  const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
    BACKGROUND_LOCATION_TASK
  );
  if (alreadyRunning) {
    await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  }

  // Background menggunakan Location.Accuracy.Balanced agar hemat baterai + difilter <= 35m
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
