import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { applyXpAndLevelUp, CoupleStats } from '@/types/models';

const SESSION_STORAGE_KEY = 'mylove_couple_profile_v1';

export interface LocalCoupleProfile {
  coupleCode: string;
  myName: string;
  partnerName: string;
}

const DEFAULT_PROFILE: LocalCoupleProfile = {
  coupleCode: 'MYLOVE',
  myName: 'Aku',
  partnerName: 'Sayang',
};

function storageKeyForUser(userId?: string | null): string {
  return userId ? `${SESSION_STORAGE_KEY}_${userId}` : SESSION_STORAGE_KEY;
}

export async function loadLocalProfile(): Promise<LocalCoupleProfile> {
  try {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>;
    const fallbackName =
      meta.name || user?.email?.split('@')[0] || DEFAULT_PROFILE.myName;
    const fallbackPartner = meta.partner_name || DEFAULT_PROFILE.partnerName;
    const fallbackCode = (meta.couple_code || DEFAULT_PROFILE.coupleCode).toUpperCase();

    const raw = await AsyncStorage.getItem(storageKeyForUser(user?.id));
    if (!raw) {
      return {
        coupleCode: fallbackCode,
        myName: fallbackName,
        partnerName: fallbackPartner,
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalCoupleProfile>;
    return {
      coupleCode: (parsed.coupleCode || fallbackCode).trim().toUpperCase(),
      myName: (parsed.myName || fallbackName).trim(),
      partnerName: (parsed.partnerName || fallbackPartner).trim(),
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export async function saveLocalProfile(
  profile: LocalCoupleProfile,
  explicitUserId?: string
): Promise<LocalCoupleProfile> {
  const userId =
    explicitUserId ?? (await supabase.auth.getUser()).data.user?.id ?? null;
  const normalized: LocalCoupleProfile = {
    coupleCode: (profile.coupleCode || 'MYLOVE').trim().toUpperCase(),
    myName: (profile.myName || 'Aku').trim(),
    partnerName: (profile.partnerName || 'Sayang').trim(),
  };
  await AsyncStorage.setItem(storageKeyForUser(userId), JSON.stringify(normalized));
  return normalized;
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeNextStreak(lastActiveDate: string | null | undefined, currentStreak: number): {
  streak_days: number;
  last_active_date: string;
} {
  const today = getTodayIsoLocal();
  if (!lastActiveDate) {
    return { streak_days: Math.max(1, currentStreak), last_active_date: today };
  }
  if (lastActiveDate === today) {
    return { streak_days: Math.max(1, currentStreak), last_active_date: today };
  }

  const lastMs = Date.parse(`${lastActiveDate}T00:00:00`);
  const todayMs = Date.parse(`${today}T00:00:00`);
  const diffDays = Math.round((todayMs - lastMs) / 86_400_000);

  return {
    streak_days: diffDays === 1 ? Math.max(1, currentStreak) + 1 : 1,
    last_active_date: today,
  };
}

export async function getOrCreateCoupleStats(coupleCode: string): Promise<CoupleStats> {
  const code = coupleCode.trim().toUpperCase();

  const { data, error } = await supabase.rpc('join_or_create_couple', {
    p_couple_code: code,
  });

  if (error) throw error;
  return data as CoupleStats;
}

export async function awardCoupleXp(coupleId: string, gainedXp: number): Promise<CoupleStats | null> {
  const { data: current, error } = await supabase
    .from('couple_stats')
    .select('*')
    .eq('id', coupleId)
    .single();

  if (error || !current) return null;

  const stats = current as CoupleStats;
  const { level, current_xp } = applyXpAndLevelUp(stats.level, stats.current_xp, gainedXp);
  const { streak_days, last_active_date } = computeNextStreak(
    stats.last_active_date,
    stats.streak_days
  );

  const { data: updated } = await supabase
    .from('couple_stats')
    .update({
      level,
      current_xp,
      streak_days,
      last_active_date,
    })
    .eq('id', coupleId)
    .select('*')
    .single();

  return (updated as CoupleStats) ?? null;
}
