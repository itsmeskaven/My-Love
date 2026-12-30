import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Colors } from '@/theme/colors';
import { GameRoom } from '@/types/models';

export type UnoColor = 'R' | 'G' | 'B' | 'Y';
export type UnoValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'SKIP'
  | 'REVERSE'
  | 'PLUS2';

export interface UnoCard {
  id: string;
  color: UnoColor;
  value: UnoValue;
}

export interface UnoRoomState {
  hostId: string;
  hostName: string;
  guestId: string | null;
  guestName: string | null;
  deck: UnoCard[];
  topCard: UnoCard;
  hands: Record<string, UnoCard[]>;
  lastLog: string;
}

const UNO_COLORS: UnoColor[] = ['R', 'G', 'B', 'Y'];
const UNO_VALUES: UnoValue[] = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'SKIP',
  'REVERSE',
  'PLUS2',
];

const COLOR_HEX: Record<UnoColor, string> = {
  R: '#E11D48',
  G: '#16A34A',
  B: '#2563EB',
  Y: '#D97706',
};

const COLOR_NAME: Record<UnoColor, string> = {
  R: 'Merah',
  G: 'Hijau',
  B: 'Biru',
  Y: 'Kuning',
};

function formatCardLabel(val: UnoValue): string {
  if (val === 'SKIP') return '⊘ Skip';
  if (val === 'REVERSE') return '⇄ Rev';
  if (val === 'PLUS2') return '+2';
  return val;
}

export function buildShuffledUnoDeck(): UnoCard[] {
  const cards: UnoCard[] = [];
  let seq = 1;
  for (const color of UNO_COLORS) {
    for (const value of UNO_VALUES) {
      cards.push({ id: `${color}-${value}-${seq++}`, color, value });
      if (value !== '0') {
        cards.push({ id: `${color}-${value}-${seq++}`, color, value });
      }
    }
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }
  return cards;
}

export function createWaitingUnoState(
  hostId: string,
  hostName: string
): UnoRoomState {
  const deck = buildShuffledUnoDeck();
  const hostHand = deck.splice(0, 7);
  const firstIdx = deck.findIndex(
    (c) => c.value !== 'SKIP' && c.value !== 'REVERSE' && c.value !== 'PLUS2'
  );
  const [topCard] = deck.splice(firstIdx >= 0 ? firstIdx : 0, 1);

  return {
    hostId,
    hostName,
    guestId: null,
    guestName: null,
    deck,
    topCard,
    hands: { [hostId]: hostHand },
    lastLog: 'Menunggu pasangan bergabung ke room Uno...',
  };
}

export function attachGuestToUnoState(
  state: UnoRoomState,
  guestId: string,
  guestName: string
): UnoRoomState {
  const deckCopy = [...state.deck];
  const guestHand = deckCopy.splice(0, 7);
  return {
    ...state,
    guestId,
    guestName,
    deck: deckCopy,
    hands: {
      ...state.hands,
      [guestId]: guestHand,
    },
    lastLog: `${guestName} bergabung! Giliran ${state.hostName} memulai.`,
  };
}

function drawFromDeck(
  deckInput: UnoCard[],
  count: number
): { drawn: UnoCard[]; nextDeck: UnoCard[] } {
  let pool = [...deckInput];
  if (pool.length < count) {
    pool = [...pool, ...buildShuffledUnoDeck()];
  }
  const drawn = pool.splice(0, count);
  return { drawn, nextDeck: pool };
}

export function canPlayUnoCard(card: UnoCard, topCard: UnoCard): boolean {
  return card.color === topCard.color || card.value === topCard.value;
}

interface Props {
  room: GameRoom<UnoRoomState>;
  myUserId: string;
  myName: string;
  busy: boolean;
  onUpdateRoom: (
    nextState: UnoRoomState,
    nextTurnId: string | null,
    winnerName?: string | null
  ) => Promise<void>;
}

export function UnoCoupleGame({
  room,
  myUserId,
  myName,
  busy,
  onUpdateRoom,
}: Props) {
  const state = room.state;
  const opponentId =
    myUserId === state.hostId ? state.guestId : state.hostId;
  const opponentName =
    myUserId === state.hostId
      ? state.guestName || 'Pasangan'
      : state.hostName;

  const myHand = state.hands?.[myUserId] ?? [];
  const opponentHand = opponentId ? state.hands?.[opponentId] ?? [] : [];
  const isMyTurn =
    room.status === 'PLAYING' && room.turn_user_id === myUserId && !busy;

  const handlePlayCard = async (card: UnoCard) => {
    if (!isMyTurn || !opponentId) return;
    if (!canPlayUnoCard(card, state.topCard)) return;

    const remainingMyHand = myHand.filter((c) => c.id !== card.id);
    const isWin = remainingMyHand.length === 0;

    let nextDeck = [...state.deck];
    let nextOpponentHand = [...opponentHand];
    let nextTurn: string | null = opponentId;
    let actionNote = `${myName} mengeluarkan ${COLOR_NAME[card.color]} ${formatCardLabel(
      card.value
    )}`;

    if (!isWin) {
      if (card.value === 'SKIP' || card.value === 'REVERSE') {
        // Dalam Uno 2 pemain, Skip & Reverse melewati giliran lawan -> jalan lagi!
        nextTurn = myUserId;
        actionNote += ` (${opponentName} dilewati, giliran ${myName} lagi!)`;
      } else if (card.value === 'PLUS2') {
        const res = drawFromDeck(nextDeck, 2);
        nextDeck = res.nextDeck;
        nextOpponentHand = [...nextOpponentHand, ...res.drawn];
        nextTurn = myUserId;
        actionNote += ` (${opponentName} +2 kartu & giliran ${myName} lagi!)`;
      }
    } else {
      nextTurn = null;
      actionNote = `🏆 UNO! ${myName} menghabiskan semua kartu!`;
    }

    const nextState: UnoRoomState = {
      ...state,
      deck: nextDeck,
      topCard: card,
      hands: {
        ...state.hands,
        [myUserId]: remainingMyHand,
        [opponentId]: nextOpponentHand,
      },
      lastLog: actionNote,
    };

    await onUpdateRoom(nextState, nextTurn, isWin ? myName : null);
  };

  const handleDrawCard = async () => {
    if (!isMyTurn || !opponentId) return;

    const { drawn, nextDeck } = drawFromDeck(state.deck, 1);
    const nextMyHand = [...myHand, ...drawn];

    const nextState: UnoRoomState = {
      ...state,
      deck: nextDeck,
      hands: {
        ...state.hands,
        [myUserId]: nextMyHand,
      },
      lastLog: `${myName} mengambil 1 kartu dari deck.`,
    };

    await onUpdateRoom(nextState, opponentId, null);
  };

  const turnName =
    room.turn_user_id === myUserId ? 'Kamu' : opponentName;

  return (
    <View style={styles.wrap}>
      {/* Bar Lawan */}
      <View style={styles.opponentBar}>
        <View>
          <Text style={styles.opponentTitle}>{opponentName}</Text>
          <Text style={styles.opponentSub}>
            {opponentHand.length === 1
              ? '🔥 UNO! Sisa 1 kartu!'
              : `${opponentHand.length} kartu di tangan`}
          </Text>
        </View>
        <View style={styles.turnBadge}>
          <Text style={styles.turnBadgeText}>
            {room.status === 'FINISHED'
              ? 'Selesai'
              : `Giliran: ${turnName}`}
          </Text>
        </View>
      </View>

      {/* Log Aksi */}
      <View style={styles.logBox}>
        <Text style={styles.logText}>{state.lastLog}</Text>
      </View>

      {/* Meja Tengah: Kartu Aktif & Tombol Ambil Deck */}
      <View style={styles.tableArea}>
        <View style={styles.centerCardCol}>
          <Text style={styles.tableCaption}>Kartu Tengah</Text>
          <View
            style={[
              styles.unoCardBig,
              { backgroundColor: COLOR_HEX[state.topCard.color] },
            ]}
          >
            <Text style={styles.bigCardColor}>
              {COLOR_NAME[state.topCard.color]}
            </Text>
            <Text style={styles.bigCardVal}>
              {formatCardLabel(state.topCard.value)}
            </Text>
          </View>
        </View>

        <View style={styles.centerCardCol}>
          <Text style={styles.tableCaption}>Deck ({state.deck.length})</Text>
          <Pressable
            onPress={handleDrawCard}
            disabled={!isMyTurn}
            style={[styles.deckPile, !isMyTurn && styles.deckDisabled]}
          >
            <Text style={styles.deckTitle}>+1</Text>
            <Text style={styles.deckSub}>Ambil Kartu</Text>
          </Pressable>
        </View>
      </View>

      {/* Kartu di Tangan Saya */}
      {room.status === 'FINISHED' ? (
        <View style={styles.winBanner}>
          <Text style={styles.winText}>
            🎉 Pemenang Uno: {room.winner_name}! (+25 XP)
          </Text>
        </View>
      ) : (
        <View style={styles.handSection}>
          <View style={styles.handHeader}>
            <Text style={styles.handTitle}>
              Kartu Kamu ({myHand.length})
              {myHand.length === 1 ? ' • 🔥 UNO!' : ''}
            </Text>
            <Text style={styles.handHint}>
              {isMyTurn ? 'Ketuk kartu yang menyala' : `Menunggu ${opponentName}`}
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.handRow}
          >
            {myHand.map((card) => {
              const playable = isMyTurn && canPlayUnoCard(card, state.topCard);
              return (
                <Pressable
                  key={card.id}
                  onPress={() => handlePlayCard(card)}
                  disabled={!playable}
                  style={[
                    styles.handCard,
                    { backgroundColor: COLOR_HEX[card.color] },
                    playable ? styles.handCardPlayable : styles.handCardDim,
                  ]}
                >
                  <Text style={styles.handCardColor}>
                    {COLOR_NAME[card.color]}
                  </Text>
                  <Text style={styles.handCardVal}>
                    {formatCardLabel(card.value)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  opponentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  opponentTitle: { fontSize: 15, fontWeight: '700', color: Colors.text },
  opponentSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  turnBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Colors.secondary,
  },
  turnBadgeText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  logBox: {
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
  tableArea: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 22,
    paddingVertical: 10,
  },
  centerCardCol: { alignItems: 'center', gap: 6 },
  tableCaption: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  unoCardBig: {
    width: 108,
    height: 150,
    borderRadius: 18,
    padding: 12,
    justifyContent: 'space-between',
    borderWidth: 3,
    borderColor: Colors.white,
    elevation: 4,
  },
  bigCardColor: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },
  bigCardVal: {
    fontSize: 26,
    fontWeight: '900',
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 22,
  },
  deckPile: {
    width: 108,
    height: 150,
    borderRadius: 18,
    backgroundColor: Colors.text,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.secondary,
    gap: 4,
  },
  deckDisabled: { opacity: 0.45 },
  deckTitle: { fontSize: 26, fontWeight: '900', color: Colors.white },
  deckSub: { fontSize: 12, fontWeight: '700', color: Colors.secondary },
  handSection: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  handHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  handTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  handHint: { fontSize: 11, color: Colors.textMuted },
  handRow: { gap: 10, paddingVertical: 4 },
  handCard: {
    width: 78,
    height: 114,
    borderRadius: 14,
    padding: 9,
    justifyContent: 'space-between',
    borderWidth: 2.5,
    borderColor: Colors.white,
  },
  handCardPlayable: {
    transform: [{ translateY: -4 }],
    elevation: 4,
  },
  handCardDim: { opacity: 0.5 },
  handCardColor: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },
  handCardVal: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 14,
  },
  winBanner: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.secondary,
    alignItems: 'center',
  },
  winText: { fontSize: 15, fontWeight: '800', color: Colors.primaryDark },
});
