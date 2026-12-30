import '@/services/locationTracker';
import type { Session } from '@supabase/supabase-js';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthScreen } from '@/components/AuthScreen';
import { CallOverlayModal } from '@/components/CallOverlayModal';
import { checkFetchAndReloadOta } from '@/lib/appUpdater';
import { ensureCoupleContext } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  initCallSignaling,
  teardownCallSignaling,
} from '@/services/callService';
import { fetchAndUpsertLocation } from '@/services/locationTracker';
import {
  calculateHaversineMeters,
  HOME_ENTER_RADIUS_METERS,
  HOME_EXIT_DEBOUNCE_COUNT,
  HOME_EXIT_RADIUS_METERS,
  initNotifications,
  isChatScreenFocused,
  sendLocalNotification,
} from '@/services/notifications';
import { Colors } from '@/theme/colors';
import { ChatMessage, UserLocation } from '@/types/models';

interface PartnerLocSnapshot {
  homeLat: number | null;
  homeLng: number | null;
  isAtHome: boolean | null;
  outsideStreak: number;
}

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(isSupabaseConfigured);
  const checkedOtaOnBoot = useRef(false);
  const partnerSnapshots = useRef<Record<string, PartnerLocSnapshot>>({});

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
      if (!nextSession) {
        teardownCallSignaling();
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // Force update lokasi setiap aplikasi dibuka / kembali ke foreground
  useEffect(() => {
    if (!session?.user?.id) return;
    void fetchAndUpsertLocation();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void fetchAndUpsertLocation();
      }
    });
    return () => sub.remove();
  }, [session?.user?.id]);

  // Global Realtime: Signaling Call, Notifikasi Chat, & Notifikasi Perubahan Lokasi/Rumah Pasangan
  useEffect(() => {
    const userId = session?.user?.id;
    if (!isSupabaseConfigured || !userId) return;

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      try {
        const ctx = await ensureCoupleContext();
        if (!active) return;

        initCallSignaling({
          coupleId: ctx.couple.id,
          userId: ctx.userId,
          myName: ctx.me.display_name || 'Saya',
          myAvatar: ctx.me.avatar_url ?? null,
        });

        // Seed snapshot lokasi rumah & status is_at_home pasangan
        const { data: initialLocs } = await supabase
          .from('user_locations')
          .select('*')
          .eq('couple_id', ctx.couple.id);

        for (const loc of (initialLocs as UserLocation[]) ?? []) {
          if (loc.user_id !== userId) {
            const hasHome = loc.home_lat != null && loc.home_lng != null;
            const atHome = hasHome
              ? loc.is_at_home ??
                calculateHaversineMeters(
                  loc.latitude,
                  loc.longitude,
                  loc.home_lat!,
                  loc.home_lng!
                ) <= HOME_ENTER_RADIUS_METERS
              : null;

            partnerSnapshots.current[loc.user_id] = {
              homeLat: loc.home_lat ?? null,
              homeLng: loc.home_lng ?? null,
              isAtHome: atHome,
              outsideStreak: 0,
            };
          }
        }

        channel = supabase
          .channel(`global-alerts-${ctx.couple.id}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'messages',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            (payload) => {
              const msg = payload.new as ChatMessage;
              const isFromPartner = msg.sender_id
                ? msg.sender_id !== userId
                : msg.sender_name !== (ctx.me.display_name || '');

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
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            (payload) => {
              if (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') {
                return;
              }
              const loc = payload.new as UserLocation;
              if (loc.user_id === userId) return;

              const name =
                loc.display_name || ctx.partner?.display_name || 'Pasangan';
              const prev = partnerSnapshots.current[loc.user_id];
              const nextHomeLat = loc.home_lat ?? null;
              const nextHomeLng = loc.home_lng ?? null;
              const hasHome = nextHomeLat != null && nextHomeLng != null;

              let nextOutsideStreak = prev?.outsideStreak ?? 0;
              let nextIsAtHome: boolean | null = null;

              if (hasHome) {
                if (typeof loc.is_at_home === 'boolean') {
                  // Nilai is_at_home dari pengirim sudah melewati filter <=35m & hysteresis 45m/75m x2
                  nextIsAtHome = loc.is_at_home;
                  nextOutsideStreak = 0;
                } else {
                  const dist = calculateHaversineMeters(
                    loc.latitude,
                    loc.longitude,
                    nextHomeLat,
                    nextHomeLng
                  );
                  const wasHome =
                    prev?.isAtHome ?? dist <= HOME_ENTER_RADIUS_METERS;
                  if (wasHome) {
                    if (dist > HOME_EXIT_RADIUS_METERS) {
                      nextOutsideStreak += 1;
                      if (nextOutsideStreak >= HOME_EXIT_DEBOUNCE_COUNT) {
                        nextIsAtHome = false;
                        nextOutsideStreak = 0;
                      } else {
                        nextIsAtHome = true;
                      }
                    } else {
                      nextOutsideStreak = 0;
                      nextIsAtHome = true;
                    }
                  } else {
                    nextOutsideStreak = 0;
                    nextIsAtHome = dist <= HOME_ENTER_RADIUS_METERS;
                  }
                }
              }

              partnerSnapshots.current[loc.user_id] = {
                homeLat: nextHomeLat,
                homeLng: nextHomeLng,
                isAtHome: nextIsAtHome,
                outsideStreak: nextOutsideStreak,
              };

              if (!prev) return;

              const hadHome = prev.homeLat != null && prev.homeLng != null;
              if (!hadHome && hasHome) {
                void sendLocalNotification(
                  'Lokasi Rumah Baru 🏠',
                  `${name} menetapkan lokasi rumahnya di peta.`
                );
                return;
              }
              if (hadHome && !hasHome) {
                void sendLocalNotification(
                  'Lokasi Rumah Dihapus 🏠',
                  `${name} menghapus titik lokasi rumahnya.`
                );
                return;
              }
              if (hadHome && hasHome) {
                const homeMovedMeters = calculateHaversineMeters(
                  prev.homeLat!,
                  prev.homeLng!,
                  nextHomeLat,
                  nextHomeLng
                );
                if (homeMovedMeters > 5) {
                  void sendLocalNotification(
                    'Lokasi Rumah Diperbarui 🏠',
                    `${name} memperbarui titik lokasi rumahnya.`
                  );
                  return;
                }
              }

              if (
                hasHome &&
                typeof prev.isAtHome === 'boolean' &&
                typeof nextIsAtHome === 'boolean' &&
                prev.isAtHome !== nextIsAtHome
              ) {
                void sendLocalNotification(
                  nextIsAtHome
                    ? `${name} sampai di rumah 🏠`
                    : `${name} keluar dari rumah 🚗`,
                  nextIsAtHome
                    ? `${name} telah masuk radius 50m lokasi rumah.`
                    : `${name} baru saja keluar dari radius 50m lokasi rumah.`
                );
              }
            }
          )
          .subscribe();
      } catch {
        // Abaikan jika belum ada koneksi
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  // Cek & pasang OTA otomatis di latar belakang saat aplikasi dibuka
  useEffect(() => {
    if (initializing || checkedOtaOnBoot.current) return;
    checkedOtaOnBoot.current = true;
    void checkFetchAndReloadOta().catch(() => {});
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
        <>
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
              name="profile"
              options={{
                headerShown: true,
                title: 'Profil Saya',
                headerBackTitle: 'Home',
              }}
            />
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
            <Stack.Screen
              name="garden"
              options={{
                headerShown: false,
                animation: 'fade',
              }}
            />
          </Stack>
          <CallOverlayModal />
        </>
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
