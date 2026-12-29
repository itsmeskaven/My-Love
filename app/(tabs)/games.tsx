import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  awardCoupleXp,
  getOrCreateCoupleStats,
  loadLocalProfile,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import { CoupleStats, getTargetXp, XP_REWARDS } from '@/types/models';

type ActiveGame = 'MENU' | 'TOD' | 'TTT';
type TodCategory = 'Santai' | 'Romantis' | 'Serius';
type TodType = 'Truth' | 'Dare';
type CellSymbol = '❤️' | '⭐' | null;

interface TodCard {
  category: TodCategory;
  type: TodType;
  prompt: string;
}

const TOD_CATEGORIES: TodCategory[] = ['Santai', 'Romantis', 'Serius'];

const TOD_DECK: TodCard[] = [
  { category: 'Santai', type: 'Truth', prompt: 'Kebiasaan kecilku apa yang diam-diam paling bikin kamu gemas?' },
  { category: 'Santai', type: 'Truth', prompt: 'Makanan apa yang paling ingin kita makan bareng akhir pekan ini?' },
  { category: 'Santai', type: 'Dare', prompt: 'Tirukan ekspresi favoritku selama 15 detik!' },
  { category: 'Santai', type: 'Dare', prompt: 'Ambil selfie berdua dengan pose paling konyol sekarang juga!' },
  { category: 'Romantis', type: 'Truth', prompt: 'Momen kapan pertama kali kamu yakin jatuh cinta sama aku?' },
  { category: 'Romantis', type: 'Truth', prompt: 'Hal sederhana apa dariku yang selalu bikin kamu merasa tenang?' },
  { category: 'Romantis', type: 'Dare', prompt: 'Tatap mata pasanganmu 15 detik lalu ucapkan 3 pujian tulus.' },
  { category: 'Romantis', type: 'Dare', prompt: 'Peluk pasanganmu erat selama 20 detik tanpa bicara apa-apa.' },
  { category: 'Serius', type: 'Truth', prompt: 'Impian apa yang paling ingin kita capai berdua dalam 3 tahun ke depan?' },
  { category: 'Serius', type: 'Truth', prompt: 'Bagaimana cara terbaik aku mendukungmu saat kamu sedang lelah?' },
  { category: 'Serius', type: 'Dare', prompt: 'Ucapkan satu terima kasih terdalam atas hal yang pasanganmu lakukan bulan ini.' },
  { category: 'Serius', type: 'Dare', prompt: 'Buat satu komitmen kecil minggu ini agar hubungan kita makin hangat.' },
];

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function pickCard(
  category: TodCategory,
  type: TodType | null,
  exclude: TodCard | null
): TodCard {
  const pool = TOD_DECK.filter(
    (c) => c.category === category && (!type || c.type === type)
  );
  const filtered = pool.filter((c) => c.prompt !== exclude?.prompt);
  const source = filtered.length > 0 ? filtered : pool;
  return source[Math.floor(Math.random() * source.length)];
}

export default function GamesTabScreen() {
  const [stats, setStats] = useState<CoupleStats | null>(null);
  const [coupleCode, setCoupleCode] = useState('MYLOVE');
  const [loading, setLoading] = useState(true);
  const [savingXp, setSavingXp] = useState(false);
  const [activeGame, setActiveGame] = useState<ActiveGame>('MENU');
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);

  // State Truth or Dare
  const [todCategory, setTodCategory] = useState<TodCategory>('Santai');
  const [currentCard, setCurrentCard] = useState<TodCard>(() =>
    pickCard('Santai', null, null)
  );
  const [todClaimed, setTodClaimed] = useState(false);

  // State Tic-Tac-Toe
  const [board, setBoard] = useState<CellSymbol[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<'❤️' | '⭐'>('❤️');
  const [winner, setWinner] = useState<'❤️' | '⭐' | 'DRAW' | null>(null);
  const [winCells, setWinCells] = useState<number[]>([]);
  const [scores, setScores] = useState({ heart: 0, star: 0, draw: 0 });

  useFocusEffect(
    useCallback(() => {
      loadLocalProfile().then((p) => setCoupleCode(p.coupleCode));
    }, [])
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function loadStats() {
      setLoading(true);
      try {
        const couple = await getOrCreateCoupleStats(coupleCode);
        if (!active) return;
        setStats(couple);

        channel = supabase
          .channel(`games-stats-${couple.id}`)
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
        const msg = err instanceof Error ? err.message : 'Gagal memuat statistik';
        Alert.alert('Koneksi Bermasalah', msg);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadStats();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [coupleCode]);

  const grantRoundReward = async () => {
    if (!stats || savingXp) return;
    setSavingXp(true);
    try {
      const prevLevel = stats.level;
      const updated = await awardCoupleXp(stats.id, XP_REWARDS.MINI_GAME);
      if (updated) {
        setStats(updated);
        const leveledUp = updated.level > prevLevel;
        setRewardBanner(
          leveledUp
            ? `🎉 Level Up ke Lv.${updated.level}! (+${XP_REWARDS.MINI_GAME} XP)`
            : `+${XP_REWARDS.MINI_GAME} XP ditambahkan ke Level Pasangan! 🎉`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan XP';
      Alert.alert('Gagal Update XP', msg);
    } finally {
      setSavingXp(false);
    }
  };

  // Handler Truth or Dare
  const handleSelectCategory = (cat: TodCategory) => {
    setTodCategory(cat);
    setCurrentCard((prev) => pickCard(cat, null, prev));
    setTodClaimed(false);
    setRewardBanner(null);
  };

  const handleDrawCard = (type: TodType | null) => {
    setCurrentCard((prev) => pickCard(todCategory, type, prev));
    setTodClaimed(false);
    setRewardBanner(null);
  };

  const handleCompleteTod = async () => {
    if (todClaimed) return;
    setTodClaimed(true);
    await grantRoundReward();
  };

  // Handler Tic-Tac-Toe
  const handleCellPress = async (idx: number) => {
    if (board[idx] !== null || winner !== null) return;

    const nextBoard = [...board];
    nextBoard[idx] = turn;

    const matchedLine = WIN_LINES.find(
      ([a, b, c]) =>
        nextBoard[a] && nextBoard[a] === nextBoard[b] && nextBoard[a] === nextBoard[c]
    );

    let roundResult: '❤️' | '⭐' | 'DRAW' | null = null;
    if (matchedLine) {
      roundResult = turn;
      setWinCells(matchedLine);
      setScores((s) => ({
        ...s,
        heart: s.heart + (turn === '❤️' ? 1 : 0),
        star: s.star + (turn === '⭐' ? 1 : 0),
      }));
    } else if (nextBoard.every((cell) => cell !== null)) {
      roundResult = 'DRAW';
      setScores((s) => ({ ...s, draw: s.draw + 1 }));
    }

    setBoard(nextBoard);
    setWinner(roundResult);
    setTurn(turn === '❤️' ? '⭐' : '❤️');

    if (roundResult !== null) {
      await grantRoundReward();
    }
  };

  const handleResetTtt = () => {
    setBoard(Array(9).fill(null));
    setWinner(null);
    setWinCells([]);
    setRewardBanner(null);
  };

  const switchMode = (mode: ActiveGame) => {
    setActiveGame(mode);
    setRewardBanner(null);
  };

  const level = stats?.level ?? 1;
  const currentXp = stats?.current_xp ?? 0;
  const targetXp = getTargetXp(level);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Bar Info Level & Tombol Kembali */}
      <View style={styles.topRow}>
        {activeGame !== 'MENU' ? (
          <Pressable style={styles.backBtn} onPress={() => switchMode('MENU')}>
            <Ionicons name="arrow-back" size={20} color={Colors.text} />
            <Text style={styles.backText}>Menu</Text>
          </Pressable>
        ) : (
          <Text style={styles.heading}>Pilih Permainan</Text>
        )}

        <View style={styles.xpPill}>
          {loading ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <Text style={styles.xpPillText}>
              Lv.{level} • {currentXp}/{targetXp} XP
            </Text>
          )}
        </View>
      </View>

      {rewardBanner && (
        <View style={styles.rewardBanner}>
          <Text style={styles.rewardBannerText}>{rewardBanner}</Text>
        </View>
      )}

      {activeGame === 'MENU' && (
        <View style={styles.menuList}>
          <Pressable style={styles.menuCard} onPress={() => switchMode('TOD')}>
            <View style={styles.iconBox}>
              <Ionicons name="sparkles" size={26} color={Colors.primary} />
            </View>
            <View style={styles.menuCardBody}>
              <Text style={styles.menuTag}>🃏 3 KATEGORI</Text>
              <Text style={styles.menuTitle}>Truth or Dare Pasangan</Text>
              <Text style={styles.menuDesc}>
                Kartu acak Santai, Romantis, dan Serius • +{XP_REWARDS.MINI_GAME} XP/ronde
              </Text>
            </View>
          </Pressable>

          <Pressable style={styles.menuCard} onPress={() => switchMode('TTT')}>
            <View style={styles.iconBox}>
              <Ionicons name="grid" size={26} color={Colors.primary} />
            </View>
            <View style={styles.menuCardBody}>
              <Text style={styles.menuTag}>❤️ VS ⭐</Text>
              <Text style={styles.menuTitle}>Tic-Tac-Toe Berdua</Text>
              <Text style={styles.menuDesc}>
                Main bergantian 2 pemain di satu layar • +{XP_REWARDS.MINI_GAME} XP/ronde
              </Text>
            </View>
          </Pressable>
        </View>
      )}

      {activeGame === 'TOD' && (
        <View style={styles.gameBox}>
          <View style={styles.chipRow}>
            {TOD_CATEGORIES.map((cat) => {
              const active = todCategory === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => handleSelectCategory(cat)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.todCard}>
            <View
              style={[
                styles.todBadge,
                currentCard.type === 'Dare' && styles.todBadgeDare,
              ]}
            >
              <Text style={styles.todBadgeText}>
                {currentCard.type.toUpperCase()} • {currentCard.category}
              </Text>
            </View>
            <Text style={styles.todPrompt}>{currentCard.prompt}</Text>
          </View>

          <View style={styles.drawRow}>
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => handleDrawCard('Truth')}
            >
              <Text style={styles.secondaryBtnText}>Truth</Text>
            </Pressable>
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => handleDrawCard('Dare')}
            >
              <Text style={styles.secondaryBtnText}>Dare</Text>
            </Pressable>
            <Pressable
              style={styles.outlineBtn}
              onPress={() => handleDrawCard(null)}
            >
              <Text style={styles.outlineBtnText}>Acak</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={handleCompleteTod}
            disabled={todClaimed || savingXp}
            style={[
              styles.primaryBtn,
              (todClaimed || savingXp) && styles.primaryBtnDisabled,
            ]}
          >
            <Text style={styles.primaryBtnText}>
              {todClaimed
                ? 'XP Ronde Sudah Diklaim ✓'
                : `Selesai Ronde (+${XP_REWARDS.MINI_GAME} XP)`}
            </Text>
          </Pressable>
        </View>
      )}

      {activeGame === 'TTT' && (
        <View style={styles.gameBox}>
          <View style={styles.scoreRow}>
            <View style={styles.scoreCard}>
              <Text style={styles.scoreLabel}>❤️ Pemain 1</Text>
              <Text style={styles.scoreVal}>{scores.heart}</Text>
            </View>
            <View style={styles.scoreCard}>
              <Text style={styles.scoreLabel}>Seri</Text>
              <Text style={styles.scoreVal}>{scores.draw}</Text>
            </View>
            <View style={styles.scoreCard}>
              <Text style={styles.scoreLabel}>⭐ Pemain 2</Text>
              <Text style={styles.scoreVal}>{scores.star}</Text>
            </View>
          </View>

          <Text style={styles.turnStatus}>
            {winner === 'DRAW'
              ? 'Hasil Seri!'
              : winner
                ? `Pemenang: ${winner}!`
                : `Giliran: ${turn}`}
          </Text>

          <View style={styles.gridBoard}>
            {board.map((cell, idx) => {
              const isWin = winCells.includes(idx);
              return (
                <Pressable
                  key={idx}
                  onPress={() => handleCellPress(idx)}
                  disabled={cell !== null || winner !== null}
                  style={[styles.gridCell, isWin && styles.gridCellWin]}
                >
                  <Text style={styles.cellSymbol}>{cell ?? ''}</Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable style={styles.primaryBtn} onPress={handleResetTtt}>
            <Text style={styles.primaryBtnText}>
              {winner ? 'Main Ronde Baru' : 'Reset Papan'}
            </Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heading: { fontSize: 18, fontWeight: '700', color: Colors.text },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  backText: { fontSize: 15, fontWeight: '600', color: Colors.text },
  xpPill: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  xpPillText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  rewardBanner: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  rewardBannerText: {
    color: Colors.primaryDark,
    fontWeight: '700',
    fontSize: 13,
    textAlign: 'center',
  },
  menuList: { gap: 14 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  menuCardBody: { flex: 1 },
  menuTag: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  menuTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginTop: 2 },
  menuDesc: { fontSize: 13, color: Colors.textMuted, marginTop: 4, lineHeight: 18 },
  gameBox: { gap: 14 },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.textMuted },
  chipTextActive: { color: Colors.white },
  todCard: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    minHeight: 180,
    justifyContent: 'center',
  },
  todBadge: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    marginBottom: 16,
  },
  todBadgeDare: { backgroundColor: Colors.primaryLight },
  todBadgeText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  todPrompt: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.text,
    textAlign: 'center',
    lineHeight: 25,
  },
  drawRow: { flexDirection: 'row', gap: 8 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { fontWeight: '700', color: Colors.primaryDark, fontSize: 14 },
  outlineBtn: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  outlineBtnText: { fontWeight: '700', color: Colors.text, fontSize: 14 },
  primaryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: Colors.white, fontWeight: '700', fontSize: 15 },
  scoreRow: { flexDirection: 'row', gap: 10 },
  scoreCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  scoreLabel: { fontSize: 12, color: Colors.textMuted, fontWeight: '600' },
  scoreVal: { fontSize: 18, fontWeight: '700', color: Colors.text, marginTop: 2 },
  turnStatus: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
  },
  gridBoard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 282,
    alignSelf: 'center',
    gap: 9,
  },
  gridCell: {
    width: 88,
    height: 88,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellWin: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
    borderWidth: 2,
  },
  cellSymbol: { fontSize: 36 },
});
