export type MessageType = 'TEXT' | 'INTERACTIVE_EMOJI' | 'POKE';
export type MessageDeliveryStatus = 'pending' | 'delivered' | 'read';

export interface CoupleMemberProfile {
  couple_id: string;
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  joined_at?: string;
}

export interface CoupleStats {
  id: string;
  couple_code: string;
  level: number;
  current_xp: number;
  streak_days: number;
  last_active_date: string;
}

export interface ChatMessage {
  id: string;
  couple_id: string;
  sender_id?: string | null;
  sender_name: string;
  text: string | null;
  message_type: MessageType;
  reaction: string | null;
  status?: MessageDeliveryStatus;
  read_at?: string | null;
  created_at: string;
}

export interface MemoryItem {
  id: string;
  couple_id: string;
  media_url: string;
  is_video: boolean;
  caption: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface UserLocation {
  user_id: string;
  couple_id: string;
  display_name: string;
  latitude: number;
  longitude: number;
  battery_level: number | null;
  is_sharing: boolean;
  home_lat?: number | null;
  home_lng?: number | null;
  is_at_home?: boolean | null;
  avatar_url?: string | null;
  updated_at: string;
}

export interface SavingsGoal {
  id: string;
  couple_id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  created_at: string;
}

export interface SavingsTransaction {
  id: string;
  goal_id: string;
  couple_id: string;
  amount: number;
  note: string | null;
  added_by: string;
  created_at: string;
}

export type EventCategory = 'DATE' | 'ANNIVERSARY' | 'REMINDER' | 'OTHER';

export interface CoupleEvent {
  id: string;
  couple_id: string;
  title: string;
  event_date: string;
  event_time: string | null;
  category: EventCategory;
  note: string | null;
  created_at: string;
}

export type OnlineGameType = 'SNAKES_LADDERS' | 'UNO';
export type GameRoomStatus = 'WAITING' | 'PLAYING' | 'FINISHED';

export interface GameRoom<TState = Record<string, unknown>> {
  id: string;
  couple_id: string;
  game_type: OnlineGameType;
  status: GameRoomStatus;
  turn_user_id: string | null;
  state: TState;
  winner_name: string | null;
  updated_at: string;
}

export const XP_REWARDS = {
  TEXT_CHAT: 5,
  INTERACTIVE: 15,
  MINI_GAME: 25,
} as const;

export function getTargetXp(level: number): number {
  return 100 * Math.max(1, level);
}

export function applyXpAndLevelUp(
  level: number,
  currentXp: number,
  addedXp: number
): { level: number; current_xp: number } {
  let nextLevel = Math.max(1, level);
  let remainingXp = Math.max(0, currentXp + addedXp);

  while (remainingXp >= getTargetXp(nextLevel)) {
    remainingXp -= getTargetXp(nextLevel);
    nextLevel += 1;
  }

  return { level: nextLevel, current_xp: remainingXp };
}
