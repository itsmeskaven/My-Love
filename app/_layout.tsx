import '@/services/locationTracker';
import type { Session } from '@supabase/supabase-js';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthScreen } from '@/components/AuthScreen';
import {
  applyOtaUpdate,
  checkAppUpdate,
  getAutoUpdateEnabled,
  installApkUpdate,
} from '@/lib/appUpdater';
import { getOrCreateCoupleStats, loadLocalProfile } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  calculateHaversineMeters,
  HOME_GEOFENCE_METERS,
  initNotifications,
  isChatScreenFocused,
  sendLocalNotification,
} from '@/services/notifications';
import { Colors } from '@/theme/colors';
import { ChatMessage, UserLocation } from '@/types/models';

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(isSupabaseConfigured);
  const checkedOnLaunch = useRef(false);
  const partnerAtHomeCache = useRef<Record<string, boolean>>({});

  useEffect(() => {
    void initNotifications();

    if (!isSupabaseConfigured) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setInitializing(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setInitializing(false);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // Global Realtime Watcher: Notifikasi Pesan Baru & Geofence Rumah 50m Pasangan
  useEffect(() => {
    const userId = session?.user?.id;
    if (!isSupabaseConfigured || !userId) return;

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      try {
        const profile = await loadLocalProfile();
        const couple = await getOrCreateCoupleStats(profile.coupleCode);
        if (!active) return;

        // Seed state awal is_at_home pasangan agar tidak spam saat baru buka app
        const { data: initialLocs } = await supabase
          .from('user_locations')
          .select('*')
          .eq('couple_id', couple.id);

        for (const loc of (initialLocs as UserLocation[]) ?? []) {
          if (loc.user_id !== userId && loc.home_lat != null && loc.home_lng != null) {
            const inside =
              loc.is_at_home ??
              calculateHaversineMeters(
                loc.latitude,
                loc.longitude,
                loc.home_lat,
                loc.home_lng
              ) <= HOME_GEOFENCE_METERS;
            partnerAtHomeCache.current[loc.user_id] = inside;
          }
        }

        channel = supabase
          .channel(`global-alerts-${couple.id}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'messages',
              filter: `couple_id=eq.${couple.id}`,
            },
            (payload) => {
              const msg = payload.new as ChatMessage;
              const isFromPartner = msg.sender_id
                ? msg.sender_id !== userId
                : msg.sender_name !== profile.myName;

              if (
                isFromPartner &&
                !isChatScreenFocused() &&
                msg.status !== 'read'
              ) {
                void sendLocalNotification(
                  `💌 Pesan dari ${msg.sender_name}`,
                  msg.text || 'Mengirim pesan interaktif baru'
                );
              }
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'user_locations',
              filter: `couple_id=eq.${couple.id}`,
            },
            (payload) => {
              if (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') {
                return;
              }
              const loc = payload.new as UserLocation;
              if (
                loc.user_id === userId ||
                loc.home_lat == null ||
                loc.home_lng == null
              ) {
                return;
              }

              const dist = calculateHaversineMeters(
                loc.latitude,
                loc.longitude,
                loc.home_lat,
                loc.home_lng
              );
              const nowAtHome =
                typeof loc.is_at_home === 'boolean'
                  ? loc.is_at_home
                  : dist <= HOME_GEOFENCE_METERS;

              const prevAtHome = partnerAtHomeCache.current[loc.user_id];
              partnerAtHomeCache.current[loc.user_id] = nowAtHome;

              // Hanya kirim notifikasi jika status berpindah (masuk/keluar radius 50m)
              if (typeof prevAtHome === 'boolean' && prevAtHome !== nowAtHome) {
                const name = loc.display_name || profile.partnerName;
                void sendLocalNotification(
                  nowAtHome
                    ? `${name} sudah sampai di rumah 🏠`
                    : `${name} baru saja keluar dari rumah`,
                  nowAtHome
                    ? `${name} telah masuk radius 50m lokasi rumah.`
                    : `${name} baru saja meninggalkan radius 50m lokasi rumah.`
                );
              }
            }
          )
          .subscribe();
      } catch {
        // Abaikan saat belum terhubung ke couple room
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  useEffect(() => {
    if (initializing || checkedOnLaunch.current) return;
    checkedOnLaunch.current = true;

    (async () => {
      const autoEnabled = await getAutoUpdateEnabled();
      if (!autoEnabled) return;

      try {
        const res = await checkAppUpdate();
        if (res.kind === 'ota_available') {
          Alert.alert(
            'Pembaruan Tersedia',
            'Versi terbaru siap diterapkan langsung tanpa install ulang.',
            [
              { text: 'Nanti', style: 'cancel' },
              { text: 'Muat Ulang', onPress: () => void applyOtaUpdate() },
            ]
          );
        } else if (res.kind === 'apk_available') {
          Alert.alert(
            `Update Baru v${res.latestVersion}`,
            'Versi baru tersedia di GitHub! Update langsung tanpa perlu hapus aplikasi.',
            [
              { text: 'Nanti', style: 'cancel' },
              {
                text: 'Update Sekarang',
                onPress: () => void installApkUpdate(res.downloadUrl),
              },
            ]
          );
        }
      } catch {
        // Abaikan error cek otomatis saat offline
      }
    })();
  }, [initializing]);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {initializing ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : isSupabaseConfigured && !session ? (
        <AuthScreen />
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            headerStyle: { backgroundColor: Colors.surface },
            headerTintColor: Colors.primary,
            headerTitleStyle: { color: Colors.text, fontWeight: '700' },
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="savings"
            options={{
              headerShown: true,
              title: 'Tabungan Pasangan',
              headerBackTitle: 'Home',
            }}
          />
          <Stack.Screen
            name="calendar"
            options={{
              headerShown: true,
              title: 'Kalender Pasangan',
              headerBackTitle: 'Home',
            }}
          />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
