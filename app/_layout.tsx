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
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(isSupabaseConfigured);
  const checkedOnLaunch = useRef(false);

  useEffect(() => {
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
