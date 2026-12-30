import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ensureCoupleContext } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import { CoupleStats, MemoryItem } from '@/types/models';
import {
  MULTI_MEDIA_PICKER_OPTIONS,
  PickedMediaItem,
  uploadMultipleMemories,
} from '@/utils/mediaCompressor';

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_GAP = 4;
const CELL_SIZE = (SCREEN_WIDTH - GRID_GAP * 4) / 3;

function VideoPreviewPlayer({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <VideoView
      player={player}
      nativeControls
      contentFit="contain"
      style={styles.detailMedia}
    />
  );
}

export default function MemoriesTabScreen() {
  const [couple, setCouple] = useState<CoupleStats | null>(null);
  const [myName, setMyName] = useState('Saya');
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [pendingBatch, setPendingBatch] = useState<PickedMediaItem[]>([]);
  const [captionDraft, setCaptionDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState({
    current: 0,
    total: 0,
    filePct: 0,
  });

  const [selectedMemory, setSelectedMemory] = useState<MemoryItem | null>(null);

  useFocusEffect(
    useCallback(() => {
      ensureCoupleContext()
        .then((ctx) => {
          setMyName(ctx.me.display_name || 'Saya');
          setCouple(ctx.couple);
        })
        .catch(() => {});
    }, [])
  );

  const fetchMemories = useCallback(async (coupleId: string) => {
    const { data, error } = await supabase
      .from('memories')
      .select('*')
      .eq('couple_id', coupleId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setMemories(data as MemoryItem[]);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      setLoading(true);
      try {
        const ctx = await ensureCoupleContext();
        if (!active) return;
        setMyName(ctx.me.display_name || 'Saya');
        setCouple(ctx.couple);
        await fetchMemories(ctx.couple.id);

        channel = supabase
          .channel(`memories-${ctx.couple.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'memories',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            () => {
              void fetchMemories(ctx.couple.id);
            }
          )
          .subscribe();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat kenangan.';
        Alert.alert('Memories', msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [fetchMemories]);

  const handlePickMedia = async () => {
    if (uploading) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Izin Galeri Diperlukan',
        'Izinkan akses galeri untuk memilih foto atau video kenangan.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync(
      MULTI_MEDIA_PICKER_OPTIONS
    );
    if (result.canceled || result.assets.length === 0) return;

    const picked: PickedMediaItem[] = result.assets.map((asset) => ({
      uri: asset.uri,
      isVideo:
        asset.type === 'video' || Boolean(asset.mimeType?.startsWith('video/')),
    }));

    setCaptionDraft('');
    setPendingBatch(picked);
  };

  const handleConfirmUpload = async () => {
    if (pendingBatch.length === 0 || !couple || uploading) return;

    const batch = [...pendingBatch];
    const caption = captionDraft.trim() || null;
    setPendingBatch([]);
    setUploading(true);
    setUploadStatus({ current: 1, total: batch.length, filePct: 5 });

    try {
      const uploadedList = await uploadMultipleMemories(
        batch,
        couple.id,
        (current, total, filePct) => {
          setUploadStatus({ current, total, filePct });
        }
      );

      const rows = uploadedList.map((u) => ({
        couple_id: couple.id,
        media_url: u.publicUrl,
        is_video: u.isVideo,
        caption,
        uploaded_by: myName,
      }));

      const { error } = await supabase.from('memories').insert(rows);
      if (error) throw error;

      await fetchMemories(couple.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah media.';
      Alert.alert('Upload Gagal', msg);
    } finally {
      setUploading(false);
      setUploadStatus({ current: 0, total: 0, filePct: 0 });
      setCaptionDraft('');
    }
  };

  const handleDeleteMemory = (item: MemoryItem) => {
    Alert.alert('Hapus Kenangan?', 'Foto/video ini akan dihapus dari galeri pasangan.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setSelectedMemory(null);
          await supabase.from('memories').delete().eq('id', item.id);
          if (couple) await fetchMemories(couple.id);
        },
      },
    ]);
  };

  const overallPercent =
    uploadStatus.total > 0
      ? Math.min(
          100,
          Math.round(
            (((uploadStatus.current - 1) * 100 + uploadStatus.filePct) /
              (uploadStatus.total * 100)) *
              100
          )
        )
      : 0;

  return (
    <View style={styles.screen}>
      {/* Banner Progress Multiple Upload */}
      {uploading && (
        <View style={styles.uploadBanner}>
          <View style={styles.uploadRow}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.uploadText}>
              Mengunggah {uploadStatus.current}/{uploadStatus.total}... ({overallPercent}%)
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${overallPercent}%` }]} />
          </View>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={memories}
          keyExtractor={(item) => item.id}
          numColumns={3}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.columnWrap}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Ionicons name="images-outline" size={38} color={Colors.primary} />
              <Text style={styles.emptyTitle}>Belum ada foto atau video</Text>
              <Text style={styles.emptySub}>
                Tekan tombol + di kanan bawah untuk memilih banyak foto & video sekaligus tanpa batas ukuran/durasi.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setSelectedMemory(item)}
              style={styles.gridCell}
            >
              {item.is_video ? (
                <View style={styles.videoPlaceholder}>
                  <Ionicons name="videocam" size={28} color={Colors.primary} />
                  <Text style={styles.videoTagText}>Video</Text>
                </View>
              ) : (
                <Image
                  source={{ uri: item.media_url }}
                  contentFit="cover"
                  transition={180}
                  style={styles.cellImage}
                />
              )}

              {item.is_video && (
                <View style={styles.playBadge}>
                  <Ionicons name="play" size={13} color={Colors.white} />
                </View>
              )}
            </Pressable>
          )}
        />
      )}

      <Pressable
        onPress={handlePickMedia}
        disabled={uploading}
        style={[styles.fab, uploading && styles.fabDisabled]}
      >
        <Ionicons name="add" size={28} color={Colors.white} />
      </Pressable>

      {/* Modal Konfirmasi & Caption Multiple Upload */}
      <Modal
        visible={pendingBatch.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingBatch([])}
      >
        <View style={styles.modalBg}>
          <View style={styles.captionCard}>
            <Text style={styles.modalTitle}>
              Unggah {pendingBatch.length} Media Kenangan
            </Text>
            <Text style={styles.batchSummary}>
              {pendingBatch.filter((i) => !i.isVideo).length} Foto ·{' '}
              {pendingBatch.filter((i) => i.isVideo).length} Video dipilih
            </Text>
            <TextInput
              value={captionDraft}
              onChangeText={setCaptionDraft}
              placeholder="Tulis caption bersama untuk momen ini... (opsional)"
              placeholderTextColor={Colors.textMuted}
              multiline
              maxLength={250}
              style={styles.captionInput}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setPendingBatch([])}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable onPress={handleConfirmUpload} style={styles.uploadBtn}>
                <Ionicons name="cloud-upload-outline" size={17} color={Colors.white} />
                <Text style={styles.uploadBtnText}>
                  Upload ({pendingBatch.length})
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Preview Foto / Player Video */}
      <Modal
        visible={Boolean(selectedMemory)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMemory(null)}
      >
        <View style={styles.viewerBg}>
          {selectedMemory && (
            <View style={styles.viewerCard}>
              <View style={styles.viewerTopBar}>
                <Text style={styles.viewerMeta}>
                  Oleh {selectedMemory.uploaded_by} ·{' '}
                  {new Date(selectedMemory.created_at).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </Text>
                <View style={styles.viewerTopActions}>
                  <Pressable
                    onPress={() => handleDeleteMemory(selectedMemory)}
                    style={styles.iconBtn}
                  >
                    <Ionicons name="trash-outline" size={19} color={Colors.error} />
                  </Pressable>
                  <Pressable
                    onPress={() => setSelectedMemory(null)}
                    style={styles.iconBtn}
                  >
                    <Ionicons name="close" size={21} color={Colors.text} />
                  </Pressable>
                </View>
              </View>

              {selectedMemory.is_video ? (
                <VideoPreviewPlayer url={selectedMemory.media_url} />
              ) : (
                <Image
                  source={{ uri: selectedMemory.media_url }}
                  contentFit="contain"
                  style={styles.detailMedia}
                />
              )}

              {selectedMemory.caption ? (
                <Text style={styles.viewerCaption}>{selectedMemory.caption}</Text>
              ) : null}
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  uploadBanner: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 7,
  },
  uploadRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  uploadText: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
  progressTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 99 },
  gridContent: { padding: GRID_GAP, paddingBottom: 92 },
  columnWrap: { gap: GRID_GAP, marginBottom: GRID_GAP },
  gridCell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cellImage: { width: '100%', height: '100%' },
  videoPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryLight,
    gap: 4,
  },
  videoTagText: { fontSize: 11, fontWeight: '700', color: Colors.primaryDark },
  playBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(59,43,46,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    margin: 16,
    backgroundColor: Colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  emptySub: { fontSize: 13, color: Colors.textMuted, textAlign: 'center', lineHeight: 19 },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabDisabled: { opacity: 0.5 },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(59,43,46,0.42)',
    justifyContent: 'center',
    padding: 20,
  },
  captionCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginBottom: 4 },
  batchSummary: { fontSize: 12, color: Colors.primary, fontWeight: '600', marginBottom: 10 },
  captionInput: {
    minHeight: 74,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9 },
  cancelText: { color: Colors.textMuted, fontWeight: '600' },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
  },
  uploadBtnText: { color: Colors.white, fontWeight: '700' },
  viewerBg: {
    flex: 1,
    backgroundColor: 'rgba(30,20,22,0.82)',
    justifyContent: 'center',
    padding: 16,
  },
  viewerCard: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  viewerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  viewerMeta: { fontSize: 12, fontWeight: '600', color: Colors.textMuted, flex: 1 },
  viewerTopActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: { padding: 5 },
  detailMedia: { width: '100%', height: 360, backgroundColor: '#120C0E' },
  viewerCaption: {
    padding: 14,
    fontSize: 14,
    color: Colors.text,
    lineHeight: 20,
  },
});
