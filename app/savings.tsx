import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getOrCreateCoupleStats, loadLocalProfile } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import { CoupleStats, SavingsGoal, SavingsTransaction } from '@/types/models';

type TxKind = 'DEPOSIT' | 'WITHDRAW';

function formatRupiah(amount: number): string {
  const abs = Math.round(Math.abs(amount));
  const prefix = amount < 0 ? '-Rp ' : 'Rp ';
  return `${prefix}${abs.toLocaleString('id-ID')}`;
}

export default function SavingsScreen() {
  const [couple, setCouple] = useState<CoupleStats | null>(null);
  const [myName, setMyName] = useState('Aku');
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [transactions, setTransactions] = useState<SavingsTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modal Tambah Target Baru
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');

  // Modal Setor / Tarik
  const [txModal, setTxModal] = useState<{
    goal: SavingsGoal;
    kind: TxKind;
  } | null>(null);
  const [txAmount, setTxAmount] = useState('');
  const [txNote, setTxNote] = useState('');

  const fetchSavingsData = useCallback(async (coupleId: string) => {
    const [goalsRes, txRes] = await Promise.all([
      supabase
        .from('savings_goals')
        .select('*')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false }),
      supabase
        .from('savings_transactions')
        .select('*')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    if (!goalsRes.error && goalsRes.data) {
      setGoals(goalsRes.data as SavingsGoal[]);
    }
    if (!txRes.error && txRes.data) {
      setTransactions(txRes.data as SavingsTransaction[]);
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
        const profile = await loadLocalProfile();
        if (!active) return;
        setMyName(profile.myName);

        const stats = await getOrCreateCoupleStats(profile.coupleCode);
        if (!active) return;
        setCouple(stats);
        await fetchSavingsData(stats.id);

        channel = supabase
          .channel(`savings-room-${stats.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'savings_goals',
              filter: `couple_id=eq.${stats.id}`,
            },
            () => {
              void fetchSavingsData(stats.id);
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'savings_transactions',
              filter: `couple_id=eq.${stats.id}`,
            },
            () => {
              void fetchSavingsData(stats.id);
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
  }, [fetchSavingsData]);

  const summary = useMemo(() => {
    let totalSaved = 0;
    let totalTarget = 0;
    for (const g of goals) {
      totalSaved += Number(g.current_amount || 0);
      totalTarget += Number(g.target_amount || 0);
    }
    const overallPct =
      totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;
    return { totalSaved, totalTarget, overallPct };
  }, [goals]);

  const goalTitleMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const g of goals) map[g.id] = g.title;
    return map;
  }, [goals]);

  const handleCreateGoal = async () => {
    const cleanTitle = goalTitle.trim();
    const targetNum = Number(goalTarget.replace(/[^0-9]/g, ''));
    if (!cleanTitle || targetNum <= 0 || !couple || saving) {
      Alert.alert('Input Belum Lengkap', 'Isi nama target dan nominal target > 0.');
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.from('savings_goals').insert({
        couple_id: couple.id,
        title: cleanTitle,
        target_amount: targetNum,
        current_amount: 0,
      });
      if (error) throw error;

      setGoalTitle('');
      setGoalTarget('');
      setShowGoalModal(false);
      await fetchSavingsData(couple.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat target.';
      Alert.alert('Gagal', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitTransaction = async () => {
    if (!txModal || !couple || saving) return;
    const rawNum = Number(txAmount.replace(/[^0-9]/g, ''));
    if (!rawNum || rawNum <= 0) {
      Alert.alert('Nominal Tidak Valid', 'Masukkan nominal lebih besar dari 0.');
      return;
    }

    const { goal, kind } = txModal;
    const currentVal = Number(goal.current_amount || 0);
    if (kind === 'WITHDRAW' && rawNum > currentVal) {
      Alert.alert('Saldo Tidak Cukup', 'Nominal penarikan melebihi saldo target ini.');
      return;
    }

    const signedAmount = kind === 'DEPOSIT' ? rawNum : -rawNum;
    const nextBalance = Math.max(0, currentVal + signedAmount);

    setSaving(true);
    try {
      const { error: txErr } = await supabase.from('savings_transactions').insert({
        goal_id: goal.id,
        couple_id: couple.id,
        amount: signedAmount,
        note: txNote.trim() || null,
        added_by: myName,
      });
      if (txErr) throw txErr;

      const { error: goalErr } = await supabase
        .from('savings_goals')
        .update({ current_amount: nextBalance })
        .eq('id', goal.id);
      if (goalErr) throw goalErr;

      setTxAmount('');
      setTxNote('');
      setTxModal(null);
      await fetchSavingsData(couple.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan transaksi.';
      Alert.alert('Gagal', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGoal = (goal: SavingsGoal) => {
    Alert.alert('Hapus Target?', `Hapus "${goal.title}" beserta riwayatnya?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('savings_goals').delete().eq('id', goal.id);
          if (couple) await fetchSavingsData(couple.id);
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {/* Kartu Total Tabungan Bersama */}
          <View style={styles.totalCard}>
            <View style={styles.totalHeader}>
              <View>
                <Text style={styles.totalLabel}>Total Tabungan Bersama</Text>
                <Text style={styles.totalValue}>{formatRupiah(summary.totalSaved)}</Text>
              </View>
              <View style={styles.overallBadge}>
                <Text style={styles.overallBadgeText}>{summary.overallPct}%</Text>
              </View>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${summary.overallPct}%` }]} />
            </View>
            <Text style={styles.totalSub}>
              Dari total target {formatRupiah(summary.totalTarget)} ({goals.length} target)
            </Text>
          </View>

          {/* Header Daftar Target + Tombol Tambah */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Daftar Target Impian</Text>
            <Pressable
              onPress={() => setShowGoalModal(true)}
              style={styles.newGoalBtn}
            >
              <Ionicons name="add" size={17} color={Colors.white} />
              <Text style={styles.newGoalBtnText}>Target Baru</Text>
            </Pressable>
          </View>

          {goals.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="wallet-outline" size={36} color={Colors.primary} />
              <Text style={styles.emptyTitle}>Belum ada target tabungan</Text>
              <Text style={styles.emptySub}>
                Tekan &quot;Target Baru&quot; untuk mulai menabung rencana indah berdua.
              </Text>
            </View>
          ) : (
            goals.map((item) => {
              const target = Math.max(1, Number(item.target_amount || 0));
              const current = Number(item.current_amount || 0);
              const pct = Math.min(100, Math.round((current / target) * 100));

              return (
                <View key={item.id} style={styles.goalCard}>
                  <View style={styles.goalTop}>
                    <View style={styles.goalTitleCol}>
                      <Text style={styles.goalTitle}>{item.title}</Text>
                      <Text style={styles.goalAmounts}>
                        {formatRupiah(current)} / {formatRupiah(target)}
                      </Text>
                    </View>
                    <Text style={styles.pctPill}>{pct}%</Text>
                    <Pressable
                      onPress={() => handleDeleteGoal(item)}
                      hitSlop={8}
                      style={styles.deleteBtn}
                    >
                      <Ionicons name="trash-outline" size={17} color={Colors.textMuted} />
                    </Pressable>
                  </View>

                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${pct}%` }]} />
                  </View>

                  <View style={styles.actionRow}>
                    <Pressable
                      style={styles.depositBtn}
                      onPress={() => {
                        setTxAmount('');
                        setTxNote('');
                        setTxModal({ goal: item, kind: 'DEPOSIT' });
                      }}
                    >
                      <Ionicons name="arrow-up-circle" size={17} color={Colors.white} />
                      <Text style={styles.depositBtnText}>Setor</Text>
                    </Pressable>

                    <Pressable
                      style={styles.withdrawBtn}
                      onPress={() => {
                        setTxAmount('');
                        setTxNote('');
                        setTxModal({ goal: item, kind: 'WITHDRAW' });
                      }}
                    >
                      <Ionicons
                        name="arrow-down-circle-outline"
                        size={17}
                        color={Colors.primaryDark}
                      />
                      <Text style={styles.withdrawBtnText}>Tarik</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}

          {/* Riwayat Transaksi */}
          {transactions.length > 0 && (
            <View style={styles.txSection}>
              <Text style={styles.sectionTitle}>Riwayat Transaksi Terbaru</Text>
              {transactions.map((tx) => {
                const amt = Number(tx.amount);
                const isDeposit = amt >= 0;
                return (
                  <View key={tx.id} style={styles.txRow}>
                    <View
                      style={[
                        styles.txIcon,
                        isDeposit ? styles.txIconIn : styles.txIconOut,
                      ]}
                    >
                      <Ionicons
                        name={isDeposit ? 'add' : 'remove'}
                        size={16}
                        color={isDeposit ? '#15803D' : Colors.error}
                      />
                    </View>
                    <View style={styles.txBody}>
                      <Text style={styles.txTitle}>
                        {goalTitleMap[tx.goal_id] ?? 'Tabungan'} · Oleh {tx.added_by}
                      </Text>
                      {tx.note ? (
                        <Text style={styles.txNote}>{tx.note}</Text>
                      ) : null}
                      <Text style={styles.txTime}>
                        {new Date(tx.created_at).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.txAmount,
                        isDeposit ? styles.txAmountIn : styles.txAmountOut,
                      ]}
                    >
                      {isDeposit ? `+${formatRupiah(amt)}` : formatRupiah(amt)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {/* Modal Tambah Target */}
      <Modal
        visible={showGoalModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowGoalModal(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Tambah Target Tabungan</Text>
            <Text style={styles.label}>Nama Target</Text>
            <TextInput
              value={goalTitle}
              onChangeText={setGoalTitle}
              placeholder="Contoh: Liburan ke Jepang"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <Text style={styles.label}>Target Nominal (Rp)</Text>
            <TextInput
              value={goalTarget}
              onChangeText={setGoalTarget}
              keyboardType="numeric"
              placeholder="Contoh: 15000000"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowGoalModal(false)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={handleCreateGoal}
                disabled={saving}
                style={styles.saveBtn}
              >
                <Text style={styles.saveText}>Simpan</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Setor / Tarik Nominal */}
      <Modal
        visible={Boolean(txModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setTxModal(null)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {txModal?.kind === 'DEPOSIT' ? 'Setor Tabungan' : 'Tarik Tabungan'} ·{' '}
              {txModal?.goal.title}
            </Text>
            <Text style={styles.label}>Nominal (Rp)</Text>
            <TextInput
              value={txAmount}
              onChangeText={setTxAmount}
              keyboardType="numeric"
              placeholder="Contoh: 250000"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <Text style={styles.label}>Catatan</Text>
            <TextInput
              value={txNote}
              onChangeText={setTxNote}
              placeholder={
                txModal?.kind === 'DEPOSIT'
                  ? 'Contoh: Sisihan gajian bulan ini'
                  : 'Contoh: Pembayaran DP tiket'
              }
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setTxModal(null)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={handleSubmitTransaction}
                disabled={saving}
                style={styles.saveBtn}
              >
                <Text style={styles.saveText}>
                  {txModal?.kind === 'DEPOSIT' ? 'Setor Sekarang' : 'Tarik Dana'}
                </Text>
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
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  totalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 3,
  },
  totalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  totalValue: { fontSize: 24, fontWeight: '800', color: Colors.text, marginTop: 3 },
  overallBadge: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  overallBadgeText: { fontSize: 13, fontWeight: '800', color: Colors.primaryDark },
  totalSub: { fontSize: 12, color: Colors.textMuted, marginTop: 8 },
  track: {
    height: 9,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    marginTop: 12,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 99 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  newGoalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 99,
  },
  newGoalBtnText: { fontSize: 12, fontWeight: '700', color: Colors.white },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: Colors.text },
  emptySub: { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  goalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.13,
    shadowRadius: 10,
    elevation: 2,
  },
  goalTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  goalTitleCol: { flex: 1 },
  goalTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  goalAmounts: { fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
  pctPill: {
    backgroundColor: Colors.primaryLight,
    color: Colors.primaryDark,
    fontWeight: '700',
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  deleteBtn: { padding: 4 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  depositBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    borderRadius: 12,
  },
  depositBtnText: { color: Colors.white, fontWeight: '700', fontSize: 13 },
  withdrawBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingVertical: 10,
    borderRadius: 12,
  },
  withdrawBtnText: { color: Colors.primaryDark, fontWeight: '700', fontSize: 13 },
  txSection: { marginTop: 8, gap: 10 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 11,
  },
  txIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txIconIn: { backgroundColor: '#DCFCE7' },
  txIconOut: { backgroundColor: '#FEE2E2' },
  txBody: { flex: 1 },
  txTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  txNote: { fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  txTime: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  txAmount: { fontSize: 13, fontWeight: '800' },
  txAmountIn: { color: '#15803D' },
  txAmountOut: { color: Colors.error },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(59,43,46,0.4)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '600', color: Colors.textMuted, marginTop: 8, marginBottom: 4 },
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
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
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
