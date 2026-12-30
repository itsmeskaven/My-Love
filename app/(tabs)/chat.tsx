import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Tabs, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { compressAndUploadAvatar } from '@/utils/mediaCompressor';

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
  const [profile, setProfile] = useState<LocalCoupleProfile>({
    coupleCode: 'MYLOVE',
    myName: 'Aku',
    partnerName: 'Sayang',
  });
  const [stats, setStats] = useState<CoupleStats | null>(null);
  const [members, setMembers] = useState<CoupleMemberProfile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [showQuickBar, setShowQuickBar] = useState(false);
  const [reactionTarget, setReactionTarget] = useState<ChatMessage | null>(null);

  // Modal pengaturan identitas & foto profil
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

  const markUnreadFromPartnerAsRead = useCallback(
    async (coupleId: string, uid: string | null, myName: string) => {
      if (!isSupabaseConfigured) return;
      const nowIso = new Date().toISOString();

      let query = supabase
        .from('messages')
        .update({ status: 'read', read_at: nowIso })
        .eq('couple_id', coupleId)
        .neq('status', 'read');

      if (uid) {
        query = query.or(`sender_id.neq.${uid},and(sender_id.is.null,sender_name.neq.${myName})`);
      } else {
        query = query.neq('sender_name', myName);
      }

      await query;
    },
    []
  );

  const fetchMembers = useCallback(async (coupleId: string) => {
    const { data } = await supabase
      .from('couple_members')
      .select('*')
      .eq('couple_id', coupleId);
    if (data) {
      setMembers(data as CoupleMemberProfile[]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setChatScreenFocused(true);
      loadLocalProfile().then((p) => {
        setProfile(p);
        if (stats?.id) {
          void markUnreadFromPartnerAsRead(stats.id, myUserId, p.myName);
        }
      });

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
        const [{ data: userRes }, couple] = await Promise.all([
          supabase.auth.getUser(),
          getOrCreateCoupleStats(profile.coupleCode),
        ]);
        if (!active) return;

        const uid = userRes.user?.id ?? null;
        setMyUserId(uid);
        setStats(couple);

        // Sinkronkan display_name saya ke couple_members
        if (uid) {
          await supabase
            .from('couple_members')
            .update({ display_name: profile.myName })
            .eq('couple_id', couple.id)
            .eq('user_id', uid);
        }

        await fetchMembers(couple.id);

        const { data: initialMsgs, error: msgErr } = await supabase
          .from('messages')
          .select('*')
          .eq('couple_id', couple.id)
          .order('created_at', { ascending: true })
          .limit(150);

        if (msgErr) throw msgErr;
        if (!active) return;
        setMessages((initialMsgs as ChatMessage[]) ?? []);

        if (isChatScreenFocused()) {
          void markUnreadFromPartnerAsRead(couple.id, uid, profile.myName);
        }

        realtimeChannel = supabase
          .channel(`room-chat-${couple.id}`)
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

                const isFromPartner = uid
                  ? incoming.sender_id !== uid
                  : incoming.sender_name !== profile.myName;

                if (isFromPartner) {
                  if (incoming.message_type !== 'TEXT') {
                    const emoji = incoming.message_type === 'POKE' ? '👉' : '💖';
                    triggerSpringBurst(
                      emoji,
                      `${incoming.sender_name}: ${incoming.text ?? ''}`
                    );
                  }
                  if (isChatScreenFocused()) {
                    void markUnreadFromPartnerAsRead(couple.id, uid, profile.myName);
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
              filter: `id=eq.${couple.id}`,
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
              filter: `couple_id=eq.${couple.id}`,
            },
            () => {
              void fetchMembers(couple.id);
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
  }, [
    profile.coupleCode,
    profile.myName,
    fetchMembers,
    markUnreadFromPartnerAsRead,
    triggerSpringBurst,
  ]);

  const myMember = useMemo(
    () => members.find((m) => m.user_id === myUserId) ?? null,
    [members, myUserId]
  );

  const partnerMember = useMemo(
    () => members.find((m) => m.user_id !== myUserId) ?? null,
    [members, myUserId]
  );

  const myAvatarUrl = myMember?.avatar_url ?? null;
  const partnerAvatarUrl = partnerMember?.avatar_url ?? null;

  const handlePickAndUploadAvatar = async () => {
    if (!stats || !myUserId || uploadingAvatar) return;

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Izin Galeri Diperlukan', 'Izinkan galeri untuk memilih foto profil.');
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (res.canceled || res.assets.length === 0) return;

    setUploadingAvatar(true);
    try {
      const avatarUrl = await compressAndUploadAvatar(
        res.assets[0].uri,
        stats.id,
        myUserId
      );

      const { error } = await supabase
        .from('couple_members')
        .update({
          display_name: profile.myName,
          avatar_url: avatarUrl,
        })
        .eq('couple_id', stats.id)
        .eq('user_id', myUserId);

      if (error) throw error;

      await supabase.auth.updateUser({
        data: { avatar_url: avatarUrl },
      });

      await fetchMembers(stats.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah foto profil.';
      Alert.alert('Foto Profil', msg);
    } finally {
      setUploadingAvatar(false);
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

    // Optimistic message dengan status 'pending' (⏳)
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      couple_id: stats.id,
      sender_id: myUserId,
      sender_name: profile.myName,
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
        sender_name: profile.myName,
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
    if (stats && myUserId) {
      await supabase
        .from('couple_members')
        .update({ display_name: saved.myName })
        .eq('couple_id', stats.id)
        .eq('user_id', myUserId);
      await fetchMembers(stats.id);
    }
    setShowSetupModal(false);
  };

  const level = stats?.level ?? 1;
  const currentXp = stats?.current_xp ?? 0;
  const targetXp = getTargetXp(level);
  const xpRatio = Math.min(1, Math.max(0, currentXp / targetXp));
  const streakDays = stats?.streak_days ?? 0;
  const shownPartnerName = partnerMember?.display_name || profile.partnerName;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <Tabs.Screen options={{ headerShown: false }} />

      {/* Header Pasangan, Avatar, Level, Streak & XP Bar */}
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
            <AvatarBadge
              uri={partnerAvatarUrl}
              fallbackName={shownPartnerName}
              size={40}
            />
            <View style={styles.partnerInfo}>
              <Text style={styles.partnerName} numberOfLines={1}>
                {shownPartnerName}
              </Text>
              <Text style={styles.coupleCodeSub}>
                Kode: {profile.coupleCode} · Foto & Profil ✎
              </Text>
            </View>
          </Pressable>

          <View style={styles.badgesRow}>
            <View style={styles.streakBadge}>
              <Text style={styles.streakText}>🔥 {streakDays}</Text>
            </View>
            <View style={styles.levelBadge}>
              <Text style={styles.levelText}>Lv.{level}</Text>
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
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: true })
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Mulai sapa {shownPartnerName} atau kirim Poke untuk dapat XP! 💕
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isMine = myUserId
              ? item.sender_id
                ? item.sender_id === myUserId
                : item.sender_name === profile.myName
              : item.sender_name === profile.myName;

            return (
              <MessageBubble
                item={item}
                isMine={isMine}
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

      {/* Modal Foto Profil & Pengaturan Pasangan */}
      <Modal
        visible={showSetupModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSetupModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Foto Profil & Ruang Pasangan</Text>

            <View style={styles.avatarEditorRow}>
              <AvatarBadge
                uri={myAvatarUrl}
                fallbackName={profile.myName}
                size={56}
              />
              <Pressable
                onPress={handlePickAndUploadAvatar}
                disabled={uploadingAvatar}
                style={styles.uploadAvatarBtn}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color={Colors.primaryDark} />
                ) : (
                  <>
                    <Ionicons name="camera" size={17} color={Colors.primaryDark} />
                    <Text style={styles.uploadAvatarText}>
                      {myAvatarUrl ? 'Ganti Foto Profil' : 'Upload Foto Profil'}
                    </Text>
                  </>
                )}
              </Pressable>
            </View>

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
  avatarUrl,
  onLongPress,
}: {
  item: ChatMessage;
  isMine: boolean;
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
            fallbackName={item.sender_name}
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
            fallbackName={item.sender_name}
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
  coupleCodeSub: { fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  badgesRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  streakBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
  },
  streakText: { fontSize: 11.5, fontWeight: '700', color: Colors.primaryDark },
  levelBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  levelText: { fontSize: 11.5, fontWeight: '700', color: Colors.white },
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(59,43,46,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: Colors.text, marginBottom: 12 },
  avatarEditorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  uploadAvatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  uploadAvatarText: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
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
