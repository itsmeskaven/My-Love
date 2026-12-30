import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  applyXpAndLevelUp,
  CoupleMemberProfile,
  CoupleStats,
} from '@/types/models';

export interface CoupleContextData {
  userId: string;
  couple: CoupleStats;
  me: CoupleMemberProfile;
  partner: CoupleMemberProfile | null;
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeNextStreak(
  lastActiveDate: string | null | undefined,
  currentStreak: number
): { streak_days: number; last_active_date: string } {
  const today = getTodayIsoLocal();
  if (!lastActiveDate || lastActiveDate === today) {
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

export async function ensureCoupleContext(
  initialDisplayName?: string
): Promise<CoupleContextData> {
  if (!isSupabaseConfigured) {
    return {
      userId: 'preview-user',
      couple: {
        id: 'preview-couple',
        couple_code: 'MYLOVE',
        level: 1,
        current_xp: 0,
        streak_days: 1,
        last_active_date: getTodayIsoLocal(),
      },
      me: {
        couple_id: 'preview-couple',
        user_id: 'preview-user',
        display_name: 'Aku',
        avatar_url: null,
      },
      partner: null,
    };
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) {
    throw new Error('Sesi login tidak ditemukan.');
  }

  const { data: coupleData, error: rpcErr } = await supabase.rpc(
    'ensure_couple_membership',
    {
      p_display_name: initialDisplayName ?? null,
    }
  );
  if (rpcErr) throw rpcErr;

  const couple = coupleData as CoupleStats;

  const { data: memberRows, error: memErr } = await supabase
    .from('couple_members')
    .select('*')
    .eq('couple_id', couple.id);

  if (memErr) throw memErr;

  const members = (memberRows as CoupleMemberProfile[]) ?? [];
  const fallbackName =
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split('@')[0] ||
    'Saya';

  const me: CoupleMemberProfile = members.find((m) => m.user_id === user.id) ?? {
    couple_id: couple.id,
    user_id: user.id,
    display_name: fallbackName,
    avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
  };

  const partner = members.find((m) => m.user_id !== user.id) ?? null;

  return {
    userId: user.id,
    couple,
    me: {
      ...me,
      display_name: me.display_name?.trim() || fallbackName,
    },
    partner,
  };
}

export async function fetchCoupleMembersPair(
  coupleId: string,
  myUserId: string
): Promise<{
  me: CoupleMemberProfile | null;
  partner: CoupleMemberProfile | null;
}> {
  const { data } = await supabase
    .from('couple_members')
    .select('*')
    .eq('couple_id', coupleId);
  const rows = (data as CoupleMemberProfile[]) ?? [];
  return {
    me: rows.find((m) => m.user_id === myUserId) ?? null,
    partner: rows.find((m) => m.user_id !== myUserId) ?? null,
  };
}

export async function updateMyOwnProfile(params: {
  coupleId: string;
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
}): Promise<void> {
  const cleanName = params.displayName.trim();
  if (!cleanName) {
    throw new Error('Nama profil tidak boleh kosong.');
  }

  const patch: { display_name: string; avatar_url?: string | null } = {
    display_name: cleanName,
  };
  if (params.avatarUrl !== undefined) {
    patch.avatar_url = params.avatarUrl;
  }

  const { error } = await supabase
    .from('couple_members')
    .update(patch)
    .eq('couple_id', params.coupleId)
    .eq('user_id', params.userId);

  if (error) throw error;

  // Sinkronkan juga nama/avatar pada baris user_locations jika sudah ada
  await supabase
    .from('user_locations')
    .update(patch)
    .eq('user_id', params.userId);

  await supabase.auth.updateUser({
    data: {
      name: cleanName,
      ...(params.avatarUrl !== undefined ? { avatar_url: params.avatarUrl } : {}),
    },
  });
}

export async function awardCoupleXp(
  coupleId: string,
  gainedXp: number
): Promise<CoupleStats | null> {
  const { data: current, error } = await supabase
    .from('couple_stats')
    .select('*')
    .eq('id', coupleId)
    .single();

  if (error || !current) return null;

  const stats = current as CoupleStats;
  const { level, current_xp } = applyXpAndLevelUp(
    stats.level,
    stats.current_xp,
    gainedXp
  );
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
