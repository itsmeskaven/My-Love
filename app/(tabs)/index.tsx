import { Ionicons } from '@expo/vector-icons';
import { Href, Tabs, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getOrCreateCoupleStats,
  loadLocalProfile,
  LocalCoupleProfile,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import { CoupleStats, getTargetXp } from '@/types/models';

interface MenuCardItem {
  key: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: Href;
}

const MENU_ITEMS: MenuCardItem[] = [
  {
    key: 'chat',
    title: 'Chat',
    subtitle: 'Obrolan & reaksi cinta',
    icon: 'chatbubble-ellipses',
    href: '/chat',
  },
  {
    key: 'memories',
    title: 'Memories',
    subtitle: 'Album foto & video kita',
    icon: 'images',
    href: '/memories',
  },
  {
    key: 'location',
    title: 'Live Location',
    subtitle: 'Peta & jarak real-time',
    icon: 'location',
    href: '/location',
  },
  {
    key: 'games',
    title: 'Mini Games',
    subtitle: 'Main berdua +25 XP',
    icon: 'game-controller',
    href: '/games',
  },
  {
    key: 'savings',
    title: 'Tabungan',
    subtitle: 'Target impian bersama',
    icon: 'wallet',
    href: '/savings',
  },
  {
    key: 'calendar',
    title: 'Kalender',
    subtitle: 'Jadwal & hari spesial',
    icon: 'calendar-clear',
    href: '/calendar',
  },
  {
    key: 'settings',
    title: 'Settings',
    subtitle: 'Profil & cek update APK',
    icon: 'settings',
    href: '/settings',
  },
];

export default function HomeHubScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [profile, setProfile] = useState<LocalCoupleProfile>({
    coupleCode: 'MYLOVE',
    myName: 'Aku',
    partnerName: 'Sayang',
  });
  const [stats, setStats] = useState<CoupleStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  useFocusEffect(
    useCallback(() => {
      loadLocalProfile().then(setProfile);
    }, [])
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoadingStats(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      setLoadingStats(true);
      try {
        const couple = await getOrCreateCoupleStats(profile.coupleCode);
        if (!active) return;
        setStats(couple);

        channel = supabase
          .channel(`home-stats-${couple.id}`)
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'couple_stats',
              filter: `id=eq.${couple.id}`,
            },
            (payload) => {
              setStats(payload.new as CoupleStats);
            }
          )
          .subscribe();
      } catch {
        // Biarkan nilai default jika offline sementara
      } finally {
        if (active) setLoadingStats(false);
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [profile.coupleCode]);

  const level = stats?.level ?? 1;
  const currentXp = stats?.current_xp ?? 0;
  const targetXp = getTargetXp(level);
  const xpPercent = Math.min(100, Math.max(0, (currentXp / targetXp) * 100));
  const streakDays = stats?.streak_days ?? 1;

  return (
    <View style={styles.screen}>
      <Tabs.Screen options={{ headerShown: false }} />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 18 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Sapaan Hangat */}
        <View style={styles.greetingRow}>
          <View style={styles.greetingCol}>
            <Text style={styles.greetingTitle}>Hai, Sayang 💕</Text>
            <Text style={styles.greetingSub}>
              {profile.myName} & {profile.partnerName} · Ruang {profile.coupleCode}
            </Text>
          </View>
          <View style={styles.logoBadge}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.logoImg}
              resizeMode="contain"
            />
          </View>
        </View>

        {/* Kartu Ringkasan Level, XP Bar & Streak Pasangan */}
        <View style={styles.statsCard}>
          <View style={styles.statsTopRow}>
            <View>
              <Text style={styles.statsLabel}>Perjalanan Cinta Kita</Text>
              <View style={styles.levelRow}>
                <Text style={styles.levelTitle}>Level {level}</Text>
                {loadingStats && (
                  <ActivityIndicator
                    size="small"
                    color={Colors.primary}
                    style={styles.loaderInline}
                  />
                )}
              </View>
            </View>

            <View style={styles.streakPill}>
              <Ionicons name="flame" size={16} color={Colors.primary} />
              <Text style={styles.streakText}>{streakDays} Hari Streak</Text>
            </View>
          </View>

          <View style={styles.xpBarTrack}>
            <View style={[styles.xpBarFill, { width: `${xpPercent}%` }]} />
          </View>

          <View style={styles.xpFooterRow}>
            <Text style={styles.xpHint}>Kumpulkan XP lewat chat & mini games</Text>
            <Text style={styles.xpCounter}>
              {currentXp} / {targetXp} XP
            </Text>
          </View>
        </View>

        {/* Grid Menu 2 Kolom */}
        <Text style={styles.sectionTitle}>Menu Ruang Berdua</Text>

        <View style={styles.grid}>
          {MENU_ITEMS.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => router.navigate(item.href)}
              style={({ pressed }) => [
                styles.menuCard,
                pressed && styles.menuCardPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <Ionicons name={item.icon} size={23} color={Colors.primary} />
              </View>
              <Text style={styles.menuTitle}>{item.title}</Text>
              <Text style={styles.menuSubtitle} numberOfLines={2}>
                {item.subtitle}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  greetingCol: {
    flex: 1,
    marginRight: 12,
  },
  greetingTitle: {
    fontSize: 25,
    fontWeight: '800',
    color: Colors.text,
  },
  greetingSub: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 3,
    fontWeight: '500',
  },
  logoBadge: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 2,
  },
  logoImg: {
    width: 34,
    height: 34,
  },
  statsCard: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 3,
    marginBottom: 22,
  },
  statsTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statsLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  levelTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.text,
  },
  loaderInline: {
    marginLeft: 8,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  streakText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  xpBarTrack: {
    height: 9,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    marginTop: 14,
    overflow: 'hidden',
  },
  xpBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 99,
  },
  xpFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  xpHint: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  xpCounter: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  menuCard: {
    width: '48.2%',
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 2,
  },
  menuCardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  menuIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  menuSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 3,
    lineHeight: 16,
  },
});
