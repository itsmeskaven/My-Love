import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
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
  getOrCreateCoupleStats,
  loadLocalProfile,
  LocalCoupleProfile,
  saveLocalProfile,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import {
  ChatMessage,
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

  const [profile, setProfile] = useState<LocalCoupleProfile>({
    coupleCode: 'MYLOVE',
    myName: 'Aku',
    partnerName: 'Sayang',
  });
  const [stats, setStats] = useState<CoupleStats | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [showQuickBar, setShowQuickBar] = useState(false);
  const [reactionTarget, setReactionTarget] = useState<ChatMessage | null>(null);

  // Modal pengaturan identitas pasangan
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [draftMyName, setDraftMyName] = useState('');
  const [draftPartnerName, setDraftPartnerName] = useState('');
  const [draftCode, setDraftCode] = useState('');

  // Animasi skala spring untuk Poke / Interactive Emoji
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

  // Load profil lokal saat pertama dibuka
  useEffect(() => {
    loadLocalProfile().then(setProfile);
  }, []);

  // Init couple_stats, fetch messages, & subscribe Supabase Realtime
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
        const couple = await getOrCreateCoupleStats(profile.coupleCode);
        if (!active) return;
        setStats(couple);

        const { data: initialMsgs, error: msgErr } = await supabase
          .from('messages')
          .select('*')
          .eq('couple_id', couple.id)
          .order('created_at', { ascending: true })
          .limit(150);

        if (msgErr) throw msgErr;
        if (!active) return;
        setMessages((initialMsgs as ChatMessage[]) ?? []);

        realtimeChannel = supabase
          .channel(`room-${couple.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'messages',
              filter: `couple_id=eq.${couple.id}`,
            },
            (payload) => {
              if (payload.eventType === 'INSERT') {
                const incoming = payload.new as ChatMessage;
                setMessages((prev) =>
                  prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
                );

                if (
                  incoming.sender_name !== profile.myName &&
                  incoming.message_type !== 'TEXT'
                ) {
                  const emoji = incoming.message_type === 'POKE' ? '👉' : '💖';
                  triggerSpringBurst(emoji, `${incoming.sender_name}: ${incoming.text ?? ''}`);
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
              filter: `id=eq.${couple.id}`,
            },
            (payload) => {
              setStats(payload.new as CoupleStats);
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
  }, [profile.coupleCode, profile.myName, triggerSpringBurst]);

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
      triggerSpringBurst(burstEmoji ?? '💖', `${trimmed} (+${XP_REWARDS.INTERACTIVE} XP)`);
    }

    const { data: inserted, error } = await supabase
      .from('messages')
      .insert({
        couple_id: stats.id,
        sender_name: profile.myName,
        text: trimmed,
        message_type: type,
      })
      .select('*')
      .single();

    if (error) {
      Alert.alert('Gagal Mengirim', error.message);
      return;
    }

    if (inserted) {
      const msg = inserted as ChatMessage;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    }

    const xpGain = type === 'TEXT' ? XP_REWARDS.TEXT_CHAT : XP_REWARDS.INTERACTIVE;
    const updatedStats = await awardCoupleXp(stats.id, xpGain);
    if (updatedStats) setStats(updatedStats);
  };

  const handleSelectReaction = async (emoji: string) => {
    const target = reactionTarget;
    if (!target) return;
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

  const openProfileModal = () => {
    setDraftMyName(profile.myName);
    setDraftPartnerName(profile.partnerName);
    setDraftCode(profile.coupleCode);
    setShowSetupModal(true);
  };

  const handleSaveProfile = async () => {
    const saved = await saveLocalProfile({
      coupleCode: draftCode,
      myName: draftMyName,
      partnerName: draftPartnerName,
    });
    setProfile(saved);
    setShowSetupModal(false);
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

      {/* Header Pasangan, Level, Streak & XP Bar */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.headerTopRow}>
          <Pressable
            onPress={() => router.navigate('/')}
            style={styles.homeBackBtn}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={22} color={Colors.primary} />
          </Pressable>

          <Pressable style={styles.partnerRow} onPress={openProfileModal}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {profile.partnerName.slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={styles.partnerInfo}>
              <Text style={styles.partnerName} numberOfLines={1}>
                {profile.partnerName}
              </Text>
              <Text style={styles.coupleCodeSub}>
                Kode: {profile.coupleCode} • Saya: {profile.myName} ✎
              </Text>
            </View>
          </Pressable>

          <View style={styles.badgesRow}>
            <View style={styles.streakBadge}>
              <Text style={styles.streakText}>🔥 {streakDays} Hari</Text>
            </View>
            <View style={styles.levelBadge}>
              <Text style={styles.levelText}>Lv. {level}</Text>
            </View>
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
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Mulai sapa {profile.partnerName} atau kirim Poke untuk dapat XP! 💕
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <MessageBubble
              item={item}
              isMine={item.sender_name === profile.myName}
              onLongPress={() => setReactionTarget(item)}
            />
          )}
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
          <Pressable onPress={() => setReactionTarget(null)} style={styles.closeReactionBtn}>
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

      {/* Modal Pengaturan Nama & Kode Pasangan */}
      <Modal
        visible={showSetupModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSetupModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Pengaturan Ruang Pasangan</Text>

            <Text style={styles.fieldLabel}>Nama Panggilan Kamu</Text>
            <TextInput
              value={draftMyName}
              onChangeText={setDraftMyName}
              style={styles.modalInput}
              placeholder="Contoh: Budi"
            />

            <Text style={styles.fieldLabel}>Nama Panggilan Pasangan</Text>
            <TextInput
              value={draftPartnerName}
              onChangeText={setDraftPartnerName}
              style={styles.modalInput}
              placeholder="Contoh: Sari"
            />

            <Text style={styles.fieldLabel}>Kode Pasangan (sama di 2 HP)</Text>
            <TextInput
              value={draftCode}
              onChangeText={setDraftCode}
              autoCapitalize="characters"
              style={styles.modalInput}
              placeholder="MYLOVE"
            />

            <View style={styles.modalActions}>
              <Pressable
                style={styles.logoutBtn}
                onPress={async () => {
                  setShowSetupModal(false);
                  await supabase.auth.signOut();
                }}
              >
                <Text style={styles.logoutBtnText}>Logout</Text>
              </Pressable>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setShowSetupModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={handleSaveProfile}>
                <Text style={styles.saveBtnText}>Simpan</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function MessageBubble({
  item,
  isMine,
  onLongPress,
}: {
  item: ChatMessage;
  isMine: boolean;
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

  return (
    <Animated.View
      style={[
        styles.msgRow,
        isMine ? styles.msgRowMine : styles.msgRowPartner,
        isInteractive && { transform: [{ scale: popAnim }] },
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
        {!isMine && <Text style={styles.senderTag}>{item.sender_name}</Text>}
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
        <Text
          style={[
            styles.timeText,
            isMine && !isInteractive ? styles.timeTextMine : styles.timeTextPartner,
          ]}
        >
          {timeStr}
        </Text>
      </Pressable>

      {item.reaction ? (
        <Pressable onLongPress={onLongPress} style={styles.reactionPill}>
          <Text style={styles.reactionPillText}>{item.reaction}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 16,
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
  partnerRow: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: Colors.primaryDark },
  partnerInfo: { marginLeft: 10, flex: 1 },
  partnerName: { fontSize: 16, fontWeight: '700', color: Colors.text },
  coupleCodeSub: { fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  badgesRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  streakBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  streakText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  levelBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  levelText: { fontSize: 12, fontWeight: '700', color: Colors.white },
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
  listContent: { paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  emptyBox: { paddingVertical: 48, alignItems: 'center' },
  emptyText: { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  msgRow: { width: '100%' },
  msgRowMine: { alignItems: 'flex-end' },
  msgRowPartner: { alignItems: 'flex-start' },
  bubble: {
    maxWidth: '78%',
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
  senderTag: { fontSize: 11, fontWeight: '700', color: Colors.primary, marginBottom: 2 },
  msgText: { fontSize: 15, lineHeight: 20 },
  msgTextMine: { color: Colors.white },
  msgTextPartner: { color: Colors.text },
  msgTextInteractive: { color: Colors.primaryDark, fontWeight: '600' },
  timeText: { fontSize: 10, alignSelf: 'flex-end', marginTop: 3 },
  timeTextMine: { color: 'rgba(255,255,255,0.75)' },
  timeTextPartner: { color: Colors.textMuted },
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
    backgroundColor: 'rgba(255, 228, 230, 0.96)',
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: Colors.text, marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: Colors.textMuted, marginTop: 8 },
  modalInput: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: Colors.text,
  },
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 18,
  },
  logoutBtn: { marginRight: 'auto', paddingVertical: 9, paddingHorizontal: 6 },
  logoutBtnText: { color: Colors.error, fontWeight: '700' },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9 },
  cancelBtnText: { color: Colors.textMuted, fontWeight: '600' },
  saveBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
  },
  saveBtnText: { color: Colors.white, fontWeight: '700' },
});
