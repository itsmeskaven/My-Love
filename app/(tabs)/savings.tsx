import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getOrCreateCoupleStats, loadLocalProfile } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import { CoupleStats, SavingsGoal } from '@/types/models';

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

export default function SavingsScreen() {
  const [couple, setCouple] = useState<CoupleStats | null>(null);
  const [myName, setMyName] = useState('Aku');
  const [coupleCode, setCoupleCode] = useState('MYLOVE');
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [targetDraft, setTargetDraft] = useState('');

  const [depositTarget, setDepositTarget] = useState<SavingsGoal | null>(null);
  const [amountDraft, setAmountDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');

  useFocusEffect(
    useCallback(() => {
      loadLocalProfile().then((p) => {
        setMyName(p.myName);
        setCoupleCode(p.coupleCode);
      });
    }, [])
  );

  const fetchGoals = useCallback(async (coupleId: string) => {
    const { data, error } = await supabase
      .from('savings_goals')
      .select('*')
      .eq('couple_id', coupleId)
      .order('created_at', { ascending: false });
    if (!error && data) {
      setGoals(data as SavingsGoal[]);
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
        const stats = await getOrCreateCoupleStats(coupleCode);
        if (!active) return;
        setCouple(stats);
        await fetchGoals(stats.id);

        channel = supabase
          .channel(`savings-${stats.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'savings_goals',
              filter: `couple_id=eq.${stats.id}`,
            },
            () => {
              void fetchGoals(stats.id);
            }
          )
          .subscribe();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat tabungan.';
        Alert.alert('Tabungan', msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [coupleCode, fetchGoals]);

  const handleCreateGoal = async () => {
    const cleanTitle = titleDraft.trim();
    const targetNum = Number(targetDraft.replace(/[^0-9]/g, ''));
    if (!cleanTitle || !targetNum || !couple) return;

    const { error } = await supabase.from('savings_goals').insert({
      couple_id: couple.id,
      title: cleanTitle,
      target_amount: targetNum,
      current_amount: 0,
    });

    if (error) {
      Alert.alert('Gagal Menyimpan', error.message);
      return;
    }
    setTitleDraft('');
    setTargetDraft('');
    setShowCreateModal(false);
    await fetchGoals(couple.id);
  };

  const handleAddDeposit = async () => {
    const goal = depositTarget;
    const addNum = Number(amountDraft.replace(/[^0-9]/g, ''));
    if (!goal || !addNum || !couple) return;

    const nextAmount = Number(goal.current_amount || 0) + addNum;
    const { error: txErr } = await supabase.from('savings_transactions').insert({
      goal_id: goal.id,
      couple_id: couple.id,
      amount: addNum,
      note: noteDraft.trim() || null,
      added_by: myName,
    });

    if (txErr) {
      Alert.alert('Gagal Menabung', txErr.message);
      return;
    }

    await supabase
      .from('savings_goals')
      .update({ current_amount: nextAmount })
      .eq('id', goal.id);

    setAmountDraft('');
    setNoteDraft('');
    setDepositTarget(null);
    await fetchGoals(couple.id);
  };

  return (
    <View style={styles.screen}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={goals}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Ionicons name="wallet-outline" size={34} color={Colors.primary} />
              <Text style={styles.emptyTitle}>Belum ada target tabungan</Text>
              <Text style={styles.emptySub}>
                Mulai buat target liburan, kencan, atau masa depan berdua.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const target = Math.max(1, Number(item.target_amount || 0));
            const current = Number(item.current_amount || 0);
            const pct = Math.min(100, Math.round((current / target) * 100));

            return (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.goalTitle}>{item.title}</Text>
                  <Text style={styles.pctBadge}>{pct}%</Text>
                </View>
                <Text style={styles.amountText}>
                  {formatRupiah(current)} / {formatRupiah(target)}
                </Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%` }]} />
                </View>
                <Pressable
                  style={styles.addTxBtn}
                  onPress={() => setDepositTarget(item)}
                >
                  <Ionicons name="add-circle-outline" size={17} color={Colors.primaryDark} />
                  <Text style={styles.addTxText}>Tambah Tabungan</Text>
                </Pressable>
              </View>
            );
          }}
        />
      )}

      <Pressable style={styles.fab} onPress={() => setShowCreateModal(true)}>
        <Ionicons name="add" size={26} color={Colors.white} />
      </Pressable>

      {/* Modal Target Baru */}
      <Modal visible={showCreateModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Target Tabungan Baru</Text>
            <TextInput
              value={titleDraft}
              onChangeText={setTitleDraft}
              placeholder="Contoh: Liburan ke Bali"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={targetDraft}
              onChangeText={setTargetDraft}
              keyboardType="numeric"
              placeholder="Target nominal (Rp)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <View style={styles.modalRow}>
              <Pressable onPress={() => setShowCreateModal(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable onPress={handleCreateGoal} style={styles.saveBtn}>
                <Text style={styles.saveText}>Simpan</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Setor Tabungan */}
      <Modal visible={Boolean(depositTarget)} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Setor ke {depositTarget?.title}</Text>
            <TextInput
              value={amountDraft}
              onChangeText={setAmountDraft}
              keyboardType="numeric"
              placeholder="Nominal setoran (Rp)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              placeholder="Catatan singkat (opsional)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <View style={styles.modalRow}>
              <Pressable onPress={() => setDepositTarget(null)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable onPress={handleAddDeposit} style={styles.saveBtn}>
                <Text style={styles.saveText}>Tambah</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, gap: 14, paddingBottom: 92 },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  emptySub: { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 2,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goalTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, flex: 1 },
  pctBadge: {
    backgroundColor: Colors.primaryLight,
    color: Colors.primaryDark,
    fontWeight: '700',
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  amountText: { fontSize: 13, color: Colors.textMuted, marginTop: 6 },
  track: {
    height: 8,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    marginTop: 10,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 99 },
  addTxBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    paddingVertical: 10,
    borderRadius: 12,
  },
  addTxText: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 20,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(59,43,46,0.38)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
  },
  modalRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9 },
  cancelText: { color: Colors.textMuted, fontWeight: '600' },
  saveBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
  },
  saveText: { color: Colors.white, fontWeight: '700' },
});
