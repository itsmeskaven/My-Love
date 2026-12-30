import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Colors } from '@/theme/colors';
import { GameRoom } from '@/types/models';

export interface SnakesLaddersState {
  hostId: string;
  hostName: string;
  guestId: string | null;
  guestName: string | null;
  positions: Record<string, number>;
  lastDice: number | null;
  lastLog: string;
}

// 5 Tangga (naik) & 5 Ular (turun)
export const LADDERS: Record<number, number> = {
  4: 25,
  13: 46,
  33: 49,
  50: 69,
  74: 92,
};

export const SNAKES: Record<number, number> = {
  27: 5,
  40: 3,
  54: 31,
  76: 58,
  97: 65,
};

const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export function createInitialSnakesState(
  hostId: string,
  hostName: string
): SnakesLaddersState {
  return {
    hostId,
    hostName,
    guestId: null,
    guestName: null,
    positions: { [hostId]: 1 },
    lastDice: null,
    lastLog: 'Menunggu pasangan bergabung ke room...',
  };
}

// Konversi nomor kotak (1..100) ke koordinat grid (col 0..9, rowFromTop 0..9)
function cellToGridCoords(cell: number): { col: number; rowFromTop: number } {
  const clamped = Math.min(100, Math.max(1, cell));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const posInRow = zeroBased % 10;
  const col = rowFromBottom % 2 === 0 ? posInRow : 9 - posInRow;
  const rowFromTop = 9 - rowFromBottom;
  return { col, rowFromTop };
}

// Susun array 10 baris x 10 kolom dari atas (100..91) ke bawah (1..10)
const BOARD_ROWS: number[][] = Array.from({ length: 10 }, (_, rTop) => {
  const rBottom = 9 - rTop;
  const start = rBottom * 10 + 1;
  const row = Array.from({ length: 10 }, (__, idx) => start + idx);
  return rBottom % 2 === 0 ? row : row.reverse();
});

interface Props {
  room: GameRoom<SnakesLaddersState>;
  myUserId: string;
  myName: string;
  busy: boolean;
  onUpdateRoom: (
    nextState: SnakesLaddersState,
    nextTurnId: string | null,
    winnerName?: string | null
  ) => Promise<void>;
}

export function SnakesLaddersGame({
  room,
  myUserId,
  myName,
  busy,
  onUpdateRoom,
}: Props) {
  const state = room.state;
  const [boardPx, setBoardPx] = useState(310);

  const hostPos = state.positions?.[state.hostId] ?? 1;
  const guestPos = state.guestId ? state.positions?.[state.guestId] ?? 1 : 1;

  const hostXY = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const guestXY = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const diceScale = useRef(new Animated.Value(1)).current;

  const cellSize = boardPx / 10;

  useEffect(() => {
    const h = cellToGridCoords(hostPos);
    Animated.spring(hostXY, {
      toValue: { x: h.col * cellSize, y: h.rowFromTop * cellSize },
      friction: 6,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, [hostPos, cellSize, hostXY]);

  useEffect(() => {
    const g = cellToGridCoords(guestPos);
    Animated.spring(guestXY, {
      toValue: { x: g.col * cellSize, y: g.rowFromTop * cellSize },
      friction: 6,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, [guestPos, cellSize, guestXY]);

  const isMyTurn =
    room.status === 'PLAYING' && room.turn_user_id === myUserId && !busy;

  const handleRollDice = async () => {
    if (!isMyTurn || !state.guestId) return;

    Animated.sequence([
      Animated.timing(diceScale, {
        toValue: 1.25,
        duration: 110,
        useNativeDriver: true,
      }),
      Animated.spring(diceScale, {
        toValue: 1,
        friction: 4,
        useNativeDriver: true,
      }),
    ]).start();

    const dice = Math.floor(Math.random() * 6) + 1;
    const currentPos = state.positions?.[myUserId] ?? 1;
    let rawNext = currentPos + dice;
    if (rawNext > 100) {
      rawNext = 200 - rawNext; // pantul mundur jika lewat 100
    }

    let finalPos = rawNext;
    let note = `${myName} lempar dadu ${dice} (${currentPos} → ${rawNext})`;

    if (LADDERS[rawNext]) {
      finalPos = LADDERS[rawNext];
      note = `${myName} dapat ${dice}! Naik tangga ${rawNext} ↗ ${finalPos}`;
    } else if (SNAKES[rawNext]) {
      finalPos = SNAKES[rawNext];
      note = `${myName} dapat ${dice}! Kena ular ${rawNext} ↘ ${finalPos}`;
    }

    const nextPositions = {
      ...state.positions,
      [myUserId]: finalPos,
    };

    const opponentId =
      myUserId === state.hostId ? state.guestId : state.hostId;
    const isWinner = finalPos === 100;

    const nextState: SnakesLaddersState = {
      ...state,
      positions: nextPositions,
      lastDice: dice,
      lastLog: isWinner ? `🏆 ${myName} mencapai kotak 100 dan menang!` : note,
    };

    await onUpdateRoom(
      nextState,
      isWinner ? null : opponentId,
      isWinner ? myName : null
    );
  };

  const onBoardLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 100) setBoardPx(w);
  };

  const turnName =
    room.turn_user_id === state.hostId
      ? state.hostName
      : state.guestName || 'Pasangan';

  return (
    <View style={styles.wrap}>
      {/* Info Pemain & Posisi */}
      <View style={styles.playersRow}>
        <View
          style={[
            styles.playerPill,
            room.turn_user_id === state.hostId &&
              room.status === 'PLAYING' &&
              styles.playerPillActive,
          ]}
        >
          <Text style={styles.pawnIcon}>❤️</Text>
          <View style={styles.playerCol}>
            <Text style={styles.playerName} numberOfLines={1}>
              {state.hostName}
            </Text>
            <Text style={styles.playerPos}>Kotak {hostPos}</Text>
          </View>
        </View>

        <View
          style={[
            styles.playerPill,
            room.turn_user_id === state.guestId &&
              room.status === 'PLAYING' &&
              styles.playerPillActive,
          ]}
        >
          <Text style={styles.pawnIcon}>⭐</Text>
          <View style={styles.playerCol}>
            <Text style={styles.playerName} numberOfLines={1}>
              {state.guestName ?? 'Menunggu...'}
            </Text>
            <Text style={styles.playerPos}>
              {state.guestId ? `Kotak ${guestPos}` : '-'}
            </Text>
          </View>
        </View>
      </View>

      {/* Log Aksi Terakhir */}
      <View style={styles.logBanner}>
        <Text style={styles.logText}>{state.lastLog}</Text>
      </View>

      {/* Papan 10x10 (1 - 100) */}
      <View style={[styles.board, { height: boardPx }]} onLayout={onBoardLayout}>
        {BOARD_ROWS.map((row, rIdx) => (
          <View key={rIdx} style={styles.boardRow}>
            {row.map((num) => {
              const ladderTo = LADDERS[num];
              const snakeTo = SNAKES[num];
              const isDark = (rIdx + row.indexOf(num)) % 2 === 1;
              return (
                <View
                  key={num}
                  style={[
                    styles.cell,
                    isDark && styles.cellAlt,
                    ladderTo ? styles.cellLadder : null,
                    snakeTo ? styles.cellSnake : null,
                    num === 100 ? styles.cellGoal : null,
                  ]}
                >
                  <Text style={styles.cellNum}>{num}</Text>
                  {ladderTo ? (
                    <Text style={styles.ladderTag}>🪜{ladderTo}</Text>
                  ) : snakeTo ? (
                    <Text style={styles.snakeTag}>🐍{snakeTo}</Text>
                  ) : num === 100 ? (
                    <Text style={styles.goalTag}>🏆</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}

        {/* Pion Animasi Real-time */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pawnFloating,
            {
              width: cellSize,
              height: cellSize,
              transform: hostXY.getTranslateTransform(),
            },
          ]}
        >
          <Text style={styles.floatingEmoji}>❤️</Text>
        </Animated.View>

        {state.guestId && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.pawnFloating,
              {
                width: cellSize,
                height: cellSize,
                transform: guestXY.getTranslateTransform(),
              },
            ]}
          >
            <Text style={[styles.floatingEmoji, styles.guestOffset]}>⭐</Text>
          </Animated.View>
        )}
      </View>

      {/* Kontrol Lempar Dadu */}
      {room.status === 'FINISHED' ? (
        <View style={styles.finishedBox}>
          <Text style={styles.finishedTitle}>
            🎉 Pemenang: {room.winner_name}! (+25 XP)
          </Text>
        </View>
      ) : (
        <View style={styles.controlsRow}>
          <Animated.View
            style={[styles.diceBox, { transform: [{ scale: diceScale }] }]}
          >
            <Text style={styles.diceFace}>
              {state.lastDice ? DICE_FACES[state.lastDice - 1] : '🎲'}
            </Text>
          </Animated.View>

          <Pressable
            onPress={handleRollDice}
            disabled={!isMyTurn}
            style={[styles.rollBtn, !isMyTurn && styles.rollBtnDisabled]}
          >
            <Text style={styles.rollBtnText}>
              {isMyTurn
                ? '🎲 Lempar Dadu Sekarang!'
                : `Menunggu giliran ${turnName}...`}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  playersRow: { flexDirection: 'row', gap: 10 },
  playerPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  playerPillActive: {
    borderColor: Colors.primary,
    borderWidth: 2,
    backgroundColor: Colors.primaryLight,
  },
  pawnIcon: { fontSize: 20 },
  playerCol: { flex: 1 },
  playerName: { fontSize: 13, fontWeight: '700', color: Colors.text },
  playerPos: { fontSize: 11, color: Colors.textMuted, fontWeight: '600' },
  logBanner: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  logText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  board: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    position: 'relative',
  },
  boardRow: { flex: 1, flexDirection: 'row' },
  cell: {
    flex: 1,
    borderWidth: 0.4,
    borderColor: Colors.border,
    padding: 1,
    justifyContent: 'space-between',
  },
  cellAlt: { backgroundColor: Colors.surfaceMuted },
  cellLadder: { backgroundColor: '#DCFCE7' },
  cellSnake: { backgroundColor: '#FFE4E6' },
  cellGoal: { backgroundColor: '#FEF3C7' },
  cellNum: { fontSize: 8, fontWeight: '700', color: Colors.textMuted },
  ladderTag: { fontSize: 7.5, fontWeight: '800', color: '#15803D', textAlign: 'right' },
  snakeTag: { fontSize: 7.5, fontWeight: '800', color: '#BE123C', textAlign: 'right' },
  goalTag: { fontSize: 10, textAlign: 'center' },
  pawnFloating: {
    position: 'absolute',
    top: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingEmoji: { fontSize: 16 },
  guestOffset: { marginLeft: 5, marginTop: 4 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  diceBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diceFace: { fontSize: 28 },
  rollBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
  },
  rollBtnDisabled: { backgroundColor: Colors.textMuted, opacity: 0.55 },
  rollBtnText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  finishedBox: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.secondary,
    alignItems: 'center',
  },
  finishedTitle: { fontSize: 15, fontWeight: '800', color: Colors.primaryDark },
});
