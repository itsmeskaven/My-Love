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
  createInitialSnakesState,
  SnakesLaddersGame,
  SnakesLaddersState,
} from '@/components/games/SnakesLaddersGame';
import {
  attachGuestToUnoState,
  createWaitingUnoState,
  UnoBoard,
  UnoRoomState,
} from '@/components/games/UnoBoard';
import {
  awardCoupleXp,
  ensureCoupleContext,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import {
  CoupleStats,
  GameRoom,
  getTargetXp,
  OnlineGameType,
  XP_REWARDS,
} from '@/types/models';

type ScreenMode = 'MENU' | 'SNAKES_LADDERS' | 'UNO' | 'TTT';
type CellSymbol = '❤️' | '⭐' | null;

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

export default function GamesTabScreen() {
  const [myName, setMyName] = useState('Saya');
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [myUserId, setMyUserId] = useState<string>('');
  const [stats, setStats] = useState<CoupleStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<ScreenMode>('MENU');
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);

  // Room Online Real-time (Ular Tangga & Uno)
  const [roomsByType, setRoomsByType] = useState<
    Partial<Record<OnlineGameType, GameRoom>>
  >({});
  const [joinedRoomId, setJoinedRoomId] = useState<string | null>(null);

  // Tic-Tac-Toe lokal
  const [board, setBoard] = useState<CellSymbol[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<'❤️' | '⭐'>('❤️');
  const [winner, setWinner] = useState<'❤️' | '⭐' | 'DRAW' | null>(null);
  const [winCells, setWinCells] = useState<number[]>([]);

  useFocusEffect(
    useCallback(() => {
      ensureCoupleContext()
        .then((ctx) => {
          setMyName(ctx.me.display_name || 'Saya');
          setPartnerName(ctx.partner?.display_name || null);
          setMyUserId(ctx.userId);
          setStats(ctx.couple);
        })
        .catch(() => {});
    }, [])
  );

  const fetchLatestRooms = useCallback(async (coupleId: string) => {
    const { data, error } = await supabase
      .from('game_rooms')
      .select('*')
      .eq('couple_id', coupleId)
      .order('updated_at', { ascending: false })
      .limit(10);

    if (error || !data) return;

    const latest: Partial<Record<OnlineGameType, GameRoom>> = {};
    for (const row of data as GameRoom[]) {
      if (!latest[row.game_type]) {
        latest[row.game_type] = row;
      }
    }
    setRoomsByType(latest);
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

        setMyUserId(ctx.userId);
        setMyName(ctx.me.display_name || 'Saya');
        setPartnerName(ctx.partner?.display_name || null);
        setStats(ctx.couple);
        await fetchLatestRooms(ctx.couple.id);

        channel = supabase
          .channel(`games-online-${ctx.couple.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'game_rooms',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            (payload) => {
              if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                const updatedRoom = payload.new as GameRoom;
                setRoomsByType((prev) => ({
                  ...prev,
                  [updatedRoom.game_type]: updatedRoom,
                }));
              } else {
                void fetchLatestRooms(ctx.couple.id);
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
          .subscribe();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat game.';
        Alert.alert('Games', msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [fetchLatestRooms]);

  const grantWinnerXp = async (winnerLabel: string) => {
    if (!stats) return;
    const prevLevel = stats.level;
    const updated = await awardCoupleXp(stats.id, XP_REWARDS.MINI_GAME);
    if (updated) {
      setStats(updated);
      setRewardBanner(
        updated.level > prevLevel
          ? `🎉 ${winnerLabel} menang! Level Up ke Lv.${updated.level} (+${XP_REWARDS.MINI_GAME} XP)`
          : `🎉 ${winnerLabel} menang! +${XP_REWARDS.MINI_GAME} XP ditambahkan`
      );
    }
  };

  // === Lobby Actions: Buat Room Baru / Gabung Room Aktif ===
  const handleCreateOnlineRoom = async (gameType: OnlineGameType) => {
    if (!stats || !myUserId || busy) return;
    setBusy(true);
    setRewardBanner(null);

    try {
      const initialState =
        gameType === 'SNAKES_LADDERS'
          ? createInitialSnakesState(myUserId, myName)
          : createWaitingUnoState(myUserId, myName);

      const { data, error } = await supabase
        .from('game_rooms')
        .insert({
          couple_id: stats.id,
          game_type: gameType,
          status: 'WAITING',
          turn_user_id: myUserId,
          state: initialState,
          winner_name: null,
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (error) throw error;
      const room = data as GameRoom;
      setRoomsByType((prev) => ({ ...prev, [gameType]: room }));
      setJoinedRoomId(room.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat room.';
      Alert.alert('Gagal Buat Room', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinActiveRoom = async (room: GameRoom) => {
    if (!myUserId || busy) return;

    const rawState = room.state as { hostId?: string; guestId?: string | null };
    // Jika user adalah host atau sudah terdaftar sebagai guest, langsung buka room
    if (rawState.hostId === myUserId || rawState.guestId === myUserId) {
      setJoinedRoomId(room.id);
      return;
    }

    if (room.status !== 'WAITING') {
      Alert.alert('Room Sudah Selesai', 'Silakan buat room baru untuk bermain lagi.');
      return;
    }

    setBusy(true);
    setRewardBanner(null);
    try {
      let nextState: unknown;
      if (room.game_type === 'SNAKES_LADDERS') {
        const sl = room.state as unknown as SnakesLaddersState;
        nextState = {
          ...sl,
          guestId: myUserId,
          guestName: myName,
          positions: { ...sl.positions, [myUserId]: 1 },
          lastLog: `${myName} bergabung! Giliran ${sl.hostName} melempar dadu.`,
        } satisfies SnakesLaddersState;
      } else {
        const uno = room.state as unknown as UnoRoomState;
        nextState = attachGuestToUnoState(uno, myUserId, myName);
      }

      const { data, error } = await supabase
        .from('game_rooms')
        .update({
          status: 'PLAYING',
          turn_user_id: rawState.hostId ?? myUserId,
          state: nextState,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;
      const updated = data as GameRoom;
      setRoomsByType((prev) => ({ ...prev, [room.game_type]: updated }));
      setJoinedRoomId(updated.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal bergabung ke room.';
      Alert.alert('Gagal Gabung Room', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateRoomState = async (
    room: GameRoom,
    nextState: unknown,
    nextTurnId: string | null,
    winnerName?: string | null
  ) => {
    setBusy(true);
    try {
      const isFinishing = Boolean(winnerName);
      const { data, error } = await supabase
        .from('game_rooms')
        .update({
          status: isFinishing ? 'FINISHED' : 'PLAYING',
          turn_user_id: nextTurnId,
          state: nextState,
          winner_name: winnerName ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        const updated = data as GameRoom;
        setRoomsByType((prev) => ({ ...prev, [room.game_type]: updated }));
      }

      if (isFinishing && winnerName) {
        await grantWinnerXp(winnerName);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi langkah.';
      Alert.alert('Koneksi Game', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleStartNextUnoRound = async (
    room: GameRoom,
    nextState: UnoRoomState,
    starterUserId: string
  ) => {
    setBusy(true);
    setRewardBanner(null);
    try {
      const { data, error } = await supabase
        .from('game_rooms')
        .update({
          status: 'PLAYING',
          turn_user_id: starterUserId,
          state: nextState,
          winner_name: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();
      if (error) throw error;
      if (data) {
        setRoomsByType((prev) => ({ ...prev, UNO: data as GameRoom }));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memulai ronde baru.';
      Alert.alert('Uno', msg);
    } finally {
      setBusy(false);
    }
  };

  // === Tic-Tac-Toe Lokal ===
  const handleTttCell = async (idx: number) => {
    if (board[idx] !== null || winner !== null) return;
    const nextBoard = [...board];
    nextBoard[idx] = turn;

    const line = WIN_LINES.find(
      ([a, b, c]) =>
        nextBoard[a] && nextBoard[a] === nextBoard[b] && nextBoard[a] === nextBoard[c]
    );

    let res: '❤️' | '⭐' | 'DRAW' | null = null;
    if (line) {
      res = turn;
      setWinCells(line);
    } else if (nextBoard.every((c) => c !== null)) {
      res = 'DRAW';
    }

    setBoard(nextBoard);
    setWinner(res);
    setTurn(turn === '❤️' ? '⭐' : '❤️');

    if (res) {
      await grantWinnerXp(res === 'DRAW' ? 'Ronde Seri' : `Pemenang ${res}`);
    }
  };

  const resetTtt = () => {
    setBoard(Array(9).fill(null));
    setWinner(null);
    setWinCells([]);
    setRewardBanner(null);
  };

  const level = stats?.level ?? 1;
  const currentXp = stats?.current_xp ?? 0;
  const targetXp = getTargetXp(level);

  const activeOnlineType: OnlineGameType | null =
    mode === 'SNAKES_LADDERS' || mode === 'UNO' ? mode : null;
  const activeRoom = activeOnlineType ? roomsByType[activeOnlineType] ?? null : null;
  const inActiveRoom =
    activeRoom != null &&
    joinedRoomId === activeRoom.id &&
    (activeRoom.status === 'PLAYING' || activeRoom.status === 'FINISHED');

  // Render Meja Penuh 4 Colors / Uno Online saat berada di dalam room aktif Uno
  if (mode === 'UNO' && inActiveRoom && activeRoom) {
    return (
      <UnoBoard
        room={activeRoom as unknown as GameRoom<UnoRoomState>}
        myUserId={myUserId}
        myName={myName}
        partnerProfileName={partnerName}
        busy={busy}
        onExit={() => {
          setMode('MENU');
          setJoinedRoomId(null);
          setRewardBanner(null);
        }}
        onUpdateRoom={(nextState, nextTurnId, winnerName) =>
          handleUpdateRoomState(activeRoom, nextState, nextTurnId, winnerName)
        }
        onStartNextRound={(nextState, starterId) =>
          handleStartNextUnoRound(activeRoom, nextState, starterId)
        }
      />
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Bar Header Mini Games & XP */}
      <View style={styles.topRow}>
        {mode !== 'MENU' ? (
          <Pressable
            style={styles.backBtn}
            onPress={() => {
              setMode('MENU');
              setJoinedRoomId(null);
              setRewardBanner(null);
            }}
          >
            <Ionicons name="arrow-back" size={20} color={Colors.primary} />
            <Text style={styles.backText}>Daftar Game</Text>
          </Pressable>
        ) : (
          <Text style={styles.heading}>Mini Games Pasangan</Text>
        )}

        <View style={styles.xpPill}>
          {loading ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <Text style={styles.xpPillText}>
              Lv.{level} · {currentXp}/{targetXp} XP
            </Text>
          )}
        </View>
      </View>

      {rewardBanner && (
        <View style={styles.rewardBanner}>
          <Text style={styles.rewardBannerText}>{rewardBanner}</Text>
        </View>
      )}

      {/* MENU PILIHAN GAME (Truth or Dare sudah dihapus) */}
      {mode === 'MENU' && (
        <View style={styles.menuList}>
          <Pressable
            style={styles.menuCard}
            onPress={() => setMode('SNAKES_LADDERS')}
          >
            <View style={styles.iconBox}>
              <Ionicons name="dice" size={26} color={Colors.primary} />
            </View>
            <View style={styles.menuBody}>
              <Text style={styles.menuTag}>ONLINE REAL-TIME · 2 HP</Text>
              <Text style={styles.menuTitle}>Ular Tangga Pasangan</Text>
              <Text style={styles.menuDesc}>
                Papan 1–100 (5 tangga & 5 ular), lempar dadu bergantian live · +25 XP
              </Text>
            </View>
          </Pressable>

          <Pressable style={styles.menuCard} onPress={() => setMode('UNO')}>
            <View style={styles.iconBox}>
              <Ionicons name="albums" size={26} color={Colors.primary} />
            </View>
            <View style={styles.menuBody}>
              <Text style={styles.menuTag}>ONLINE REAL-TIME · 4 COLORS</Text>
              <Text style={styles.menuTitle}>Uno 4 Colors Pasangan</Text>
              <Text style={styles.menuDesc}>
                Meja 4 Colors (Wild, +3/+4, Skip, Reverse, tombol &quot;1&quot;, &amp; musik Lo-Fi) · +25 XP
              </Text>
            </View>
          </Pressable>

          <Pressable style={styles.menuCard} onPress={() => setMode('TTT')}>
            <View style={styles.iconBox}>
              <Ionicons name="grid" size={25} color={Colors.primary} />
            </View>
            <View style={styles.menuBody}>
              <Text style={styles.menuTag}>1 LAYAR BERDUA</Text>
              <Text style={styles.menuTitle}>Tic-Tac-Toe (❤️ vs ⭐)</Text>
              <Text style={styles.menuDesc}>
                Main cepat di satu HP saat sedang bersama · +25 XP
              </Text>
            </View>
          </Pressable>
        </View>
      )}

      {/* LOBBY ATAU ARENA GAME ONLINE (ULAR TANGGA / UNO) */}
      {activeOnlineType && !inActiveRoom && (
        <View style={styles.lobbyCard}>
          <Ionicons
            name={activeOnlineType === 'SNAKES_LADDERS' ? 'dice' : 'albums'}
            size={36}
            color={Colors.primary}
          />
          <Text style={styles.lobbyTitle}>
            Lobby {activeOnlineType === 'SNAKES_LADDERS' ? 'Ular Tangga' : 'Uno Pasangan'}
          </Text>
          <Text style={styles.lobbySub}>
            Buat room baru lalu minta pasanganmu menekan &quot;Gabung Room Aktif&quot; di HP-nya.
          </Text>

          {activeRoom &&
            (activeRoom.status === 'WAITING' || activeRoom.status === 'PLAYING') && (
              <View style={styles.activeRoomBox}>
                <Text style={styles.activeRoomLabel}>
                  Room Aktif ({activeRoom.status === 'WAITING' ? 'Menunggu Pasangan' : 'Sedang Bermain'})
                </Text>
                <Pressable
                  onPress={() => handleJoinActiveRoom(activeRoom)}
                  disabled={busy}
                  style={styles.joinBtn}
                >
                  <Ionicons name="enter-outline" size={18} color={Colors.white} />
                  <Text style={styles.joinBtnText}>
                    {joinedRoomId === activeRoom.id && activeRoom.status === 'WAITING'
                      ? 'Menunggu Pasangan Masuk...'
                      : 'Gabung Room Aktif Pasangan'}
                  </Text>
                </Pressable>
              </View>
            )}

          <Pressable
            onPress={() => handleCreateOnlineRoom(activeOnlineType)}
            disabled={busy}
            style={styles.createBtn}
          >
            <Ionicons name="add-circle-outline" size={18} color={Colors.primaryDark} />
            <Text style={styles.createBtnText}>Buat Room Baru</Text>
          </Pressable>
        </View>
      )}

      {mode === 'SNAKES_LADDERS' && inActiveRoom && activeRoom && (
        <View style={styles.arenaWrap}>
          <SnakesLaddersGame
            room={activeRoom as unknown as GameRoom<SnakesLaddersState>}
            myUserId={myUserId}
            myName={myName}
            busy={busy}
            onUpdateRoom={(nextState, nextTurnId, winnerName) =>
              handleUpdateRoomState(activeRoom, nextState, nextTurnId, winnerName)
            }
          />
          {activeRoom.status === 'FINISHED' && (
            <Pressable
              onPress={() => handleCreateOnlineRoom('SNAKES_LADDERS')}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Buat Room Ular Tangga Baru</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* TIC-TAC-TOE LOKAL */}
      {mode === 'TTT' && (
        <View style={styles.arenaWrap}>
          <Text style={styles.turnStatus}>
            {winner === 'DRAW'
              ? 'Hasil Seri!'
              : winner
                ? `Pemenang: ${winner}!`
                : `Giliran: ${turn}`}
          </Text>

          <View style={styles.gridBoard}>
            {board.map((cell, idx) => (
              <Pressable
                key={idx}
                onPress={() => handleTttCell(idx)}
                disabled={cell !== null || winner !== null}
                style={[
                  styles.gridCell,
                  winCells.includes(idx) && styles.gridCellWin,
                ]}
              >
                <Text style={styles.cellSymbol}>{cell ?? ''}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable style={styles.primaryBtn} onPress={resetTtt}>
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
  content: { padding: 16, paddingBottom: 36 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  heading: { fontSize: 18, fontWeight: '700', color: Colors.text },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  backText: { fontSize: 14, fontWeight: '700', color: Colors.primary },
  xpPill: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  xpPillText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  rewardBanner: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  rewardBannerText: {
    color: Colors.primaryDark,
    fontWeight: '700',
    fontSize: 13,
    textAlign: 'center',
  },
  menuList: { gap: 13 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 2,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 15,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  menuBody: { flex: 1 },
  menuTag: { fontSize: 10.5, fontWeight: '700', color: Colors.primary },
  menuTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginTop: 2 },
  menuDesc: { fontSize: 12.5, color: Colors.textMuted, marginTop: 4, lineHeight: 18 },
  lobbyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    gap: 10,
  },
  lobbyTitle: { fontSize: 18, fontWeight: '800', color: Colors.text },
  lobbySub: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  activeRoomBox: {
    width: '100%',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.secondary,
    gap: 10,
    marginTop: 6,
  },
  activeRoomLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
  },
  joinBtnText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  createBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 4,
  },
  createBtnText: { color: Colors.primaryDark, fontWeight: '700', fontSize: 14 },
  arenaWrap: { gap: 14 },
  primaryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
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
