import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Tabs, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  awardCoupleXp,
  ensureCoupleContext,
  fetchCoupleMembersPair,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { CallType, startOutgoingCall } from '@/services/callService';
import {
  isChatScreenFocused,
  setChatScreenFocused,
} from '@/services/notifications';
import { Colors } from '@/theme/colors';
import {
  ChatMessage,
  CoupleMemberProfile,
  CoupleStats,
  getTargetXp,
  MessageType,
  XP_REWARDS,
} from '@/types/models';

const REACTION_OPTIONS = ['❤️', '🥰', '😂', '🥺', '🔥', '👍'];

const QUICK_ACTIONS: {
  emoji: string;
  label: string;
  text: string;
  type: MessageType;
}[] = [
  { emoji: '🤗', label: 'Peluk', text: '🤗 Mengirim pelukan hangat!', type: 'INTERACTIVE_EMOJI' },
  { emoji: '🥺', label: 'Kangen', text: '🥺 Lagi kangen banget sama kamu!', type: 'INTERACTIVE_EMOJI' },
  { emoji: '😘', label: 'Cium', text: '😘 Muach! Cium sayang buat kamu!', type: 'INTERACTIVE_EMOJI' },
  { emoji: '👉', label: 'Poke', text: '👉 Mencolek sayang!', type: 'POKE' },
];

export default function ChatTabScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [me, setMe] = useState<CoupleMemberProfile | null>(null);
  const [partner, setPartner] = useState<CoupleMemberProfile | null>(null);
  const [stats, setStats] = useState<CoupleStats | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [showQuickBar, setShowQuickBar] = useState(false);
  const [reactionTarget, setReactionTarget] = useState<ChatMessage | null>(null);

  const burstScale = useRef(new Animated.Value(0)).current;
  const [burstInfo, setBurstInfo] = useState<{ emoji: string; label: string } | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerSpringBurst = useCallback(
    (emoji: string, label: string) => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      setBurstInfo({ emoji, label });
      burstScale.setValue(0.3);

      Animated.spring(burstScale, {
        toValue: 1,
        friction: 4,
        tension: 90,
        useNativeDriver: true,
      }).start();

      burstTimerRef.current = setTimeout(() => {
        Animated.timing(burstScale, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }).start(() => setBurstInfo(null));
      }, 1150);
    },
    [burstScale]
  );

  const markUnreadFromPartnerAsRead = useCallback(
    async (coupleId: string, uid: string | null) => {
      if (!isSupabaseConfigured || !uid) return;
      await supabase
        .from('messages')
        .update({ status: 'read', read_at: new Date().toISOString() })
        .eq('couple_id', coupleId)
        .neq('sender_id', uid)
        .neq('status', 'read');
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      setChatScreenFocused(true);
      if (stats?.id && myUserId) {
        void markUnreadFromPartnerAsRead(stats.id, myUserId);
        void fetchCoupleMembersPair(stats.id, myUserId).then((pair) => {
          if (pair.me) setMe(pair.me);
          setPartner(pair.partner);
        });
      }
      return () => {
        setChatScreenFocused(false);
      };
    }, [stats?.id, myUserId, markUnreadFromPartnerAsRead])
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;

    async function setupRoom() {
      setLoading(true);
      try {
        const ctx = await ensureCoupleContext();
        if (!active) return;

        setMyUserId(ctx.userId);
        setMe(ctx.me);
        setPartner(ctx.partner);
        setStats(ctx.couple);

        const { data: initialMsgs, error: msgErr } = await supabase
          .from('messages')
          .select('*')
          .eq('couple_id', ctx.couple.id)
          .order('created_at', { ascending: true })
          .limit(150);

        if (msgErr) throw msgErr;
        if (!active) return;
        setMessages((initialMsgs as ChatMessage[]) ?? []);

        if (isChatScreenFocused()) {
          void markUnreadFromPartnerAsRead(ctx.couple.id, ctx.userId);
        }

        realtimeChannel = supabase
          .channel(`room-chat-${ctx.couple.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'messages',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            (payload) => {
              if (payload.eventType === 'INSERT') {
                const incoming = payload.new as ChatMessage;
                setMessages((prev) =>
                  prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
                );

                if (incoming.sender_id && incoming.sender_id !== ctx.userId) {
                  if (incoming.message_type !== 'TEXT') {
                    const emoji = incoming.message_type === 'POKE' ? '👉' : '💖';
                    triggerSpringBurst(
                      emoji,
                      `${incoming.sender_name}: ${incoming.text ?? ''}`
                    );
                  }
                  if (isChatScreenFocused()) {
                    void markUnreadFromPartnerAsRead(ctx.couple.id, ctx.userId);
                  }
                }
              } else if (payload.eventType === 'UPDATE') {
                const updated = payload.new as ChatMessage;
                setMessages((prev) =>
                  prev.map((m) => (m.id === updated.id ? updated : m))
                );
              } else if (payload.eventType === 'DELETE') {
                const removedId = (payload.old as { id?: string }).id;
                if (removedId) {
                  setMessages((prev) => prev.filter((m) => m.id !== removedId));
                }
              }
            }
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'couple_stats',
              filter: `id=eq.${ctx.couple.id}`,
            },
            (payload) => {
              setStats(payload.new as CoupleStats);
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'couple_members',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            async () => {
              const pair = await fetchCoupleMembersPair(
                ctx.couple.id,
                ctx.userId
              );
              if (pair.me) setMe(pair.me);
              setPartner(pair.partner);
            }
          )
          .subscribe();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Gagal memuat ruang chat';
        Alert.alert('Koneksi Bermasalah', message);
      } finally {
        if (active) setLoading(false);
      }
    }

    setupRoom();

    return () => {
      active = false;
      if (realtimeChannel) {
        supabase.removeChannel(realtimeChannel);
      }
    };
  }, [markUnreadFromPartnerAsRead, triggerSpringBurst]);

  const myName = me?.display_name || 'Saya';
  const partnerName = partner?.display_name || 'Pasangan';
  const myAvatarUrl = me?.avatar_url ?? null;
  const partnerAvatarUrl = partner?.avatar_url ?? null;

  const handleStartCall = async (callType: CallType) => {
    try {
      await startOutgoingCall({
        callType,
        partnerName,
        partnerAvatar: partnerAvatarUrl,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memulai panggilan.';
      Alert.alert('Panggilan', msg);
    }
  };

  const handleSendMessage = async (
    rawText: string,
    type: MessageType = 'TEXT',
    burstEmoji?: string
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed || !stats) return;

    if (type === 'TEXT') setInputText('');
    setShowQuickBar(false);

    if (type !== 'TEXT') {
      triggerSpringBurst(
        burstEmoji ?? '💖',
        `${trimmed} (+${XP_REWARDS.INTERACTIVE} XP)`
      );
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      couple_id: stats.id,
      sender_id: myUserId,
      sender_name: myName,
      text: trimmed,
      message_type: type,
      reaction: null,
      status: 'pending',
      read_at: null,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    const { data: inserted, error } = await supabase
      .from('messages')
      .insert({
        couple_id: stats.id,
        sender_id: myUserId,
        sender_name: myName,
        text: trimmed,
        message_type: type,
        status: 'delivered',
      })
      .select('*')
      .single();

    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      Alert.alert('Gagal Mengirim', error.message);
      return;
    }

    if (inserted) {
      const realMsg = inserted as ChatMessage;
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        return withoutTemp.some((m) => m.id === realMsg.id)
          ? withoutTemp.map((m) => (m.id === realMsg.id ? realMsg : m))
          : [...withoutTemp, realMsg];
      });
    }

    const xpGain = type === 'TEXT' ? XP_REWARDS.TEXT_CHAT : XP_REWARDS.INTERACTIVE;
    const updatedStats = await awardCoupleXp(stats.id, xpGain);
    if (updatedStats) setStats(updatedStats);
  };

  const handleSelectReaction = async (emoji: string) => {
    const target = reactionTarget;
    if (!target || target.id.startsWith('temp-')) return;
    setReactionTarget(null);

    const nextReaction = target.reaction === emoji ? null : emoji;
    setMessages((prev) =>
      prev.map((m) => (m.id === target.id ? { ...m, reaction: nextReaction } : m))
    );

    const { error } = await supabase
      .from('messages')
      .update({ reaction: nextReaction })
      .eq('id', target.id);

    if (error) {
      Alert.alert('Gagal Update Reaksi', error.message);
    }
  };

  const level = stats?.level ?? 1;
  const currentXp = stats?.current_xp ?? 0;
  const targetXp = getTargetXp(level);
  const xpRatio = Math.min(1, Math.max(0, currentXp / targetXp));
  const streakDays = stats?.streak_days ?? 0;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <Tabs.Screen options={{ headerShown: false }} />

      {/* Header Pasangan + Tombol Voice Call & Video Call */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.headerTopRow}>
          <Pressable
            onPress={() => router.navigate('/')}
            style={styles.homeBackBtn}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={22} color={Colors.primary} />
          </Pressable>

          <Pressable
            style={styles.partnerRow}
            onPress={() => router.navigate('/profile')}
          >
            <AvatarBadge
              uri={partnerAvatarUrl}
              fallbackName={partnerName}
              size={38}
            />
            <View style={styles.partnerInfo}>
              <Text style={styles.partnerName} numberOfLines={1}>
                {partnerName}
              </Text>
              <Text style={styles.subStats}>
                Lv.{level} · 🔥 {streakDays} Hari
              </Text>
            </View>
          </Pressable>

          <View style={styles.callActionsRow}>
            <Pressable
              onPress={() => void handleStartCall('voice')}
              style={styles.callIconBtn}
              hitSlop={6}
            >
              <Ionicons name="call" size={19} color={Colors.primary} />
            </Pressable>
            <Pressable
              onPress={() => void handleStartCall('video')}
              style={styles.callIconBtn}
              hitSlop={6}
            >
              <Ionicons name="videocam" size={20} color={Colors.primary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.xpRow}>
          <View style={styles.xpTrack}>
            <View style={[styles.xpFill, { width: `${xpRatio * 100}%` }]} />
          </View>
          <Text style={styles.xpLabel}>
            {currentXp}/{targetXp} XP
          </Text>
        </View>
      </View>

      {/* Daftar Pesan */}
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: true })
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Mulai sapa {partnerName} atau tekan ikon telepon/video di atas! 💕
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isMine = myUserId
              ? item.sender_id
                ? item.sender_id === myUserId
                : item.sender_name === myName
              : item.sender_name === myName;

            return (
              <MessageBubble
                item={item}
                isMine={isMine}
                displaySenderName={isMine ? myName : partnerName}
                avatarUrl={isMine ? myAvatarUrl : partnerAvatarUrl}
                onLongPress={() => setReactionTarget(item)}
              />
            );
          }}
        />
      )}

      {/* Bar Reaksi saat Long-Press Pesan */}
      {reactionTarget && (
        <View style={styles.reactionBar}>
          <Text style={styles.reactionHint}>Reaksi:</Text>
          {REACTION_OPTIONS.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => handleSelectReaction(emoji)}
              style={[
                styles.reactionChoice,
                reactionTarget.reaction === emoji && styles.reactionChoiceActive,
              ]}
            >
              <Text style={styles.reactionEmojiText}>{emoji}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setReactionTarget(null)}
            style={styles.closeReactionBtn}
          >
            <Ionicons name="close" size={18} color={Colors.textMuted} />
          </Pressable>
        </View>
      )}

      {/* Bar Poke & Emoticon Interaktif (+15 XP) */}
      {showQuickBar && (
        <View style={styles.quickBar}>
          {QUICK_ACTIONS.map((action) => (
            <Pressable
              key={action.label}
              style={styles.quickChip}
              onPress={() => handleSendMessage(action.text, action.type, action.emoji)}
            >
              <Text style={styles.quickChipText}>
                {action.emoji} {action.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* Input Bar */}
      <View style={styles.inputBar}>
        <Pressable
          onPress={() => setShowQuickBar((v) => !v)}
          style={[styles.pokeBtn, showQuickBar && styles.pokeBtnActive]}
        >
          <Ionicons
            name="sparkles"
            size={20}
            color={showQuickBar ? Colors.white : Colors.primary}
          />
        </Pressable>

        <TextInput
          value={inputText}
          onChangeText={setInputText}
          placeholder="Tulis pesan sayang... (+5 XP)"
          placeholderTextColor={Colors.textMuted}
          style={styles.input}
          multiline
          maxLength={600}
        />

        <Pressable
          onPress={() => handleSendMessage(inputText, 'TEXT')}
          disabled={!inputText.trim() || !stats}
          style={[
            styles.sendBtn,
            (!inputText.trim() || !stats) && styles.sendBtnDisabled,
          ]}
        >
          <Ionicons name="send" size={18} color={Colors.white} />
        </Pressable>
      </View>

      {/* Overlay Animasi Spring saat Poke / Interactive Emoji */}
      {burstInfo && (
        <View pointerEvents="none" style={styles.burstBackdrop}>
          <Animated.View
            style={[
              styles.burstCard,
              { transform: [{ scale: burstScale }], opacity: burstScale },
            ]}
          >
            <Text style={styles.burstEmoji}>{burstInfo.emoji}</Text>
            <Text style={styles.burstLabel} numberOfLines={2}>
              {burstInfo.label}
            </Text>
          </Animated.View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function AvatarBadge({
  uri,
  fallbackName,
  size,
}: {
  uri: string | null;
  fallbackName: string;
  size: number;
}) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        contentFit="cover"
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: Colors.secondary,
        }}
      />
    );
  }

  return (
    <View
      style={[
        styles.avatarFallback,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: Math.round(size * 0.42) }]}>
        {(fallbackName || '?').slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

function MessageBubble({
  item,
  isMine,
  displaySenderName,
  avatarUrl,
  onLongPress,
}: {
  item: ChatMessage;
  isMine: boolean;
  displaySenderName: string;
  avatarUrl: string | null;
  onLongPress: () => void;
}) {
  const isInteractive = item.message_type !== 'TEXT';
  const popAnim = useRef(new Animated.Value(isInteractive ? 0.82 : 1)).current;

  useEffect(() => {
    if (isInteractive) {
      Animated.spring(popAnim, {
        toValue: 1,
        friction: 4,
        tension: 110,
        useNativeDriver: true,
      }).start();
    }
  }, [isInteractive, popAnim]);

  const timeStr = new Date(item.created_at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const deliveryStatus = item.status ?? 'delivered';

  return (
    <Animated.View
      style={[
        styles.msgOuterRow,
        isMine ? styles.msgOuterMine : styles.msgOuterPartner,
        isInteractive && { transform: [{ scale: popAnim }] },
      ]}
    >
      {!isMine && (
        <View style={styles.bubbleAvatarLeft}>
          <AvatarBadge
            uri={avatarUrl}
            fallbackName={displaySenderName}
            size={28}
          />
        </View>
      )}

      <View
        style={[
          styles.bubbleCol,
          isMine ? styles.bubbleColMine : styles.bubbleColPartner,
        ]}
      >
        <Pressable
          onLongPress={onLongPress}
          delayLongPress={220}
          style={[
            styles.bubble,
            isInteractive
              ? styles.bubbleInteractive
              : isMine
                ? styles.bubbleMine
                : styles.bubblePartner,
          ]}
        >
          {!isMine && <Text style={styles.senderTag}>{displaySenderName}</Text>}
          <Text
            style={[
              styles.msgText,
              isInteractive
                ? styles.msgTextInteractive
                : isMine
                  ? styles.msgTextMine
                  : styles.msgTextPartner,
            ]}
          >
            {item.text}
          </Text>

          <View style={styles.metaFooter}>
            <Text
              style={[
                styles.timeText,
                isMine && !isInteractive
                  ? styles.timeTextMine
                  : styles.timeTextPartner,
              ]}
            >
              {timeStr}
            </Text>

            {isMine && (
              <Text
                style={[
                  styles.tickText,
                  deliveryStatus === 'pending'
                    ? styles.tickPending
                    : deliveryStatus === 'read'
                      ? isInteractive
                        ? styles.tickReadOnLight
                        : styles.tickReadOnMine
                      : isInteractive
                        ? styles.tickDeliveredOnLight
                        : styles.tickDeliveredOnMine,
                ]}
              >
                {deliveryStatus === 'pending' ? '⏳' : '✓✓'}
              </Text>
            )}
          </View>
        </Pressable>

        {item.reaction ? (
          <Pressable onLongPress={onLongPress} style={styles.reactionPill}>
            <Text style={styles.reactionPillText}>{item.reaction}</Text>
          </Pressable>
        ) : null}
      </View>

      {isMine && (
        <View style={styles.bubbleAvatarRight}>
          <AvatarBadge
            uri={avatarUrl}
            fallbackName={displaySenderName}
            size={28}
          />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  homeBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  avatarFallback: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontWeight: '700', color: Colors.primaryDark },
  partnerInfo: { marginLeft: 10, flex: 1 },
  partnerName: { fontSize: 15.5, fontWeight: '700', color: Colors.text },
  subStats: { fontSize: 11.5, color: Colors.textMuted, marginTop: 1, fontWeight: '600' },
  callActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  callIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  xpRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 },
  xpTrack: {
    flex: 1,
    height: 6,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    overflow: 'hidden',
  },
  xpFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 99 },
  xpLabel: { fontSize: 11, fontWeight: '600', color: Colors.textMuted },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingHorizontal: 12, paddingVertical: 12, gap: 11 },
  emptyBox: { paddingVertical: 48, alignItems: 'center' },
  emptyText: { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  msgOuterRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  msgOuterMine: { justifyContent: 'flex-end' },
  msgOuterPartner: { justifyContent: 'flex-start' },
  bubbleAvatarLeft: { marginRight: 7, marginBottom: 2 },
  bubbleAvatarRight: { marginLeft: 7, marginBottom: 2 },
  bubbleCol: { maxWidth: '76%' },
  bubbleColMine: { alignItems: 'flex-end' },
  bubbleColPartner: { alignItems: 'flex-start' },
  bubble: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 18,
  },
  bubbleMine: { backgroundColor: Colors.primary, borderBottomRightRadius: 4 },
  bubblePartner: {
    backgroundColor: Colors.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bubbleInteractive: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
  },
  senderTag: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    marginBottom: 2,
  },
  msgText: { fontSize: 15, lineHeight: 20 },
  msgTextMine: { color: Colors.white },
  msgTextPartner: { color: Colors.text },
  msgTextInteractive: { color: Colors.primaryDark, fontWeight: '600' },
  metaFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 4,
    marginTop: 3,
  },
  timeText: { fontSize: 10 },
  timeTextMine: { color: 'rgba(255,255,255,0.78)' },
  timeTextPartner: { color: Colors.textMuted },
  tickText: { fontSize: 11, fontWeight: '800' },
  tickPending: { fontSize: 10 },
  tickDeliveredOnMine: { color: 'rgba(255,255,255,0.58)' },
  tickDeliveredOnLight: { color: '#9CA3AF' },
  tickReadOnMine: { color: '#BAE6FD' },
  tickReadOnLight: { color: '#2563EB' },
  reactionPill: {
    marginTop: 2,
    backgroundColor: Colors.surface,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  reactionPillText: { fontSize: 13 },
  reactionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 8,
  },
  reactionHint: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  reactionChoice: { padding: 5, borderRadius: 16 },
  reactionChoiceActive: { backgroundColor: Colors.primaryLight },
  reactionEmojiText: { fontSize: 20 },
  closeReactionBtn: { marginLeft: 'auto', padding: 4 },
  quickBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  quickChip: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
  },
  quickChipText: { fontSize: 13, fontWeight: '600', color: Colors.primaryDark },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 8,
  },
  pokeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pokeBtnActive: { backgroundColor: Colors.primary },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 96,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 14,
    color: Colors.text,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.45 },
  burstBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burstCard: {
    backgroundColor: 'rgba(252, 236, 239, 0.96)',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.secondary,
    maxWidth: '80%',
  },
  burstEmoji: { fontSize: 44 },
  burstLabel: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
    textAlign: 'center',
  },
});
