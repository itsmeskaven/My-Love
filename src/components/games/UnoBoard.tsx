import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Defs,
  Line,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  UNO_COLOR_PALETTE,
  UnoCard,
  type UnoBaseColor,
  type UnoCardColor,
  type UnoCardItem,
  type UnoCardValue,
} from '@/components/games/UnoCard';
import type { GameRoom } from '@/types/models';
import {
  getUnoMuted,
  playUnoSfx,
  startUnoBgm,
  stopUnoBgm,
  toggleUnoMute,
} from '@/utils/unoAudio';

export interface UnoRoomState {
  hostId: string;
  hostName: string;
  guestId: string | null;
  guestName: string | null;
  deck: UnoCardItem[];
  topCard: UnoCardItem;
  prevTopCard?: UnoCardItem | null;
  activeColor: UnoBaseColor;
  hands: Record<string, UnoCardItem[]>;
  unoSafe?: Record<string, boolean>;
  scores?: Record<string, number>;
  roundNumber?: number;
  lastActionId?: string;
  lastLog: string;
}

const BASE_COLORS: UnoBaseColor[] = ['R', 'G', 'B', 'Y'];
const COLORED_VALUES: UnoCardValue[] = [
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

function formatValueHuman(val: UnoCardValue): string {
  if (val === 'SKIP') return 'Skip';
  if (val === 'REVERSE') return 'Reverse';
  if (val === 'PLUS2') return '+2';
  if (val === 'PLUS3') return 'Wild +3';
  if (val === 'PLUS4') return 'Wild +4';
  if (val === 'WILD') return 'Wild';
  return val;
}

export function buildShuffledUnoDeck(): UnoCardItem[] {
  const cards: UnoCardItem[] = [];
  let seq = 1;

  for (const color of BASE_COLORS) {
    for (const value of COLORED_VALUES) {
      cards.push({ id: `${color}-${value}-${seq++}`, color, value });
      if (value !== '0') {
        cards.push({ id: `${color}-${value}-${seq++}`, color, value });
      }
    }
  }

  // Kartu Hitam Spesial (4x Wild, 2x +3, 4x +4 seperti 4 Colors / unoonline.co)
  for (let i = 0; i < 4; i++) {
    cards.push({ id: `W-WILD-${seq++}`, color: 'W', value: 'WILD' });
  }
  for (let i = 0; i < 2; i++) {
    cards.push({ id: `W-PLUS3-${seq++}`, color: 'W', value: 'PLUS3' });
  }
  for (let i = 0; i < 4; i++) {
    cards.push({ id: `W-PLUS4-${seq++}`, color: 'W', value: 'PLUS4' });
  }

  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }
  return cards;
}

function pickInitialNumberCard(deck: UnoCardItem[]): UnoCardItem {
  const idx = deck.findIndex(
    (c) =>
      c.color !== 'W' &&
      c.value !== 'SKIP' &&
      c.value !== 'REVERSE' &&
      c.value !== 'PLUS2'
  );
  const [picked] = deck.splice(idx >= 0 ? idx : 0, 1);
  if (picked.color === 'W') {
    return { ...picked, color: 'R', value: '1' };
  }
  return picked;
}

export function createWaitingUnoState(
  hostId: string,
  hostName: string
): UnoRoomState {
  const deck = buildShuffledUnoDeck();
  const hostHand = deck.splice(0, 7);
  const topCard = pickInitialNumberCard(deck);

  return {
    hostId,
    hostName,
    guestId: null,
    guestName: null,
    deck,
    topCard,
    prevTopCard: null,
    activeColor: (topCard.color === 'W' ? 'R' : topCard.color) as UnoBaseColor,
    hands: { [hostId]: hostHand },
    unoSafe: {},
    scores: { [hostId]: 0 },
    roundNumber: 1,
    lastActionId: `init_${Date.now()}`,
    lastLog: 'Menunggu pasangan bergabung ke meja 4 Colors...',
  };
}

export function attachGuestToUnoState(
  state: UnoRoomState,
  guestId: string,
  guestName: string
): UnoRoomState {
  const deckCopy = [...state.deck];
  const guestHand = deckCopy.splice(0, 7);
  const resolvedActive: UnoBaseColor =
    state.activeColor ??
    ((state.topCard.color === 'W' ? 'R' : state.topCard.color) as UnoBaseColor);

  return {
    ...state,
    guestId,
    guestName,
    deck: deckCopy,
    activeColor: resolvedActive,
    hands: {
      ...state.hands,
      [guestId]: guestHand,
    },
    unoSafe: state.unoSafe ?? {},
    scores: {
      ...(state.scores ?? {}),
      [state.hostId]: state.scores?.[state.hostId] ?? 0,
      [guestId]: state.scores?.[guestId] ?? 0,
    },
    lastActionId: `join_${Date.now()}`,
    lastLog: `${guestName} duduk di meja! Giliran ${state.hostName}.`,
  };
}

export function createNextUnoRoundState(
  prevState: UnoRoomState,
  starterId: string
): UnoRoomState {
  const deck = buildShuffledUnoDeck();
  const hostHand = deck.splice(0, 7);
  const guestHand = prevState.guestId ? deck.splice(0, 7) : [];
  const topCard = pickInitialNumberCard(deck);
  const nextRound = (prevState.roundNumber ?? 1) + 1;
  const starterName =
    starterId === prevState.hostId
      ? prevState.hostName
      : prevState.guestName || 'Pasangan';

  const hands: Record<string, UnoCardItem[]> = {
    [prevState.hostId]: hostHand,
  };
  if (prevState.guestId) {
    hands[prevState.guestId] = guestHand;
  }

  return {
    ...prevState,
    deck,
    topCard,
    prevTopCard: null,
    activeColor: (topCard.color === 'W' ? 'R' : topCard.color) as UnoBaseColor,
    hands,
    unoSafe: {},
    roundNumber: nextRound,
    lastActionId: `round_${nextRound}_${Date.now()}`,
    lastLog: `Ronde #${nextRound} dimulai! Giliran ${starterName}.`,
  };
}

function drawFromDeck(
  deckInput: UnoCardItem[],
  count: number
): { drawn: UnoCardItem[]; nextDeck: UnoCardItem[] } {
  let pool = [...deckInput];
  if (pool.length < count) {
    pool = [...pool, ...buildShuffledUnoDeck()];
  }
  const drawn = pool.splice(0, count);
  return { drawn, nextDeck: pool };
}

export function canPlayUnoCard(
  card: UnoCardItem,
  topCard: UnoCardItem,
  activeColor: UnoBaseColor
): boolean {
  if (
    card.color === 'W' ||
    card.value === 'WILD' ||
    card.value === 'PLUS3' ||
    card.value === 'PLUS4'
  ) {
    return true;
  }
  return card.color === activeColor || card.value === topCard.value;
}

interface FlyingCardAnimState {
  card?: UnoCardItem;
  variant: 'face' | 'back';
  key: string;
}

interface UnoBoardProps {
  room: GameRoom<UnoRoomState>;
  myUserId: string;
  myName: string;
  partnerProfileName?: string | null;
  busy: boolean;
  onExit: () => void;
  onUpdateRoom: (
    nextState: UnoRoomState,
    nextTurnId: string | null,
    winnerName?: string | null
  ) => Promise<void>;
  onStartNextRound: (
    nextState: UnoRoomState,
    starterUserId: string
  ) => Promise<void>;
}

export function UnoBoard({
  room,
  myUserId,
  myName,
  partnerProfileName,
  busy,
  onExit,
  onUpdateRoom,
  onStartNextRound,
}: UnoBoardProps) {
  const state = room.state;
  const activeColor: UnoBaseColor =
    state.activeColor ??
    ((state.topCard.color === 'W' ? 'R' : state.topCard.color) as UnoBaseColor);

  const opponentId =
    myUserId === state.hostId ? state.guestId : state.hostId;
  const opponentName =
    partnerProfileName?.trim() ||
    (myUserId === state.hostId
      ? state.guestName || 'Pasangan'
      : state.hostName) ||
    'Pasangan';

  const myHand = useMemo(
    () => state.hands?.[myUserId] ?? [],
    [myUserId, state.hands]
  );
  const opponentHand = useMemo(
    () => (opponentId ? state.hands?.[opponentId] ?? [] : []),
    [opponentId, state.hands]
  );

  const myStars = state.scores?.[myUserId] ?? 0;
  const opponentStars = opponentId ? state.scores?.[opponentId] ?? 0 : 0;

  const isMyTurn =
    room.status === 'PLAYING' && room.turn_user_id === myUserId && !busy;
  const isOpponentTurn =
    room.status === 'PLAYING' && room.turn_user_id === opponentId;

  const [muted, setMuted] = useState<boolean>(() => getUnoMuted());
  const [unoArmedLocal, setUnoArmedLocal] = useState(false);
  const [pendingWildCard, setPendingWildCard] = useState<UnoCardItem | null>(
    null
  );
  const [flyingCard, setFlyingCard] = useState<FlyingCardAnimState | null>(
    null
  );

  const turnPulse = useRef(new Animated.Value(0.4)).current;
  const unoBtnPulse = useRef(new Animated.Value(1)).current;
  const flyPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const flyScale = useRef(new Animated.Value(1)).current;
  const flyOpacity = useRef(new Animated.Value(0)).current;

  const prevTopCardIdRef = useRef<string>(state.topCard.id);
  const prevStatusRef = useRef<string>(room.status);

  // Start BGM saat masuk meja Uno, stop otomatis saat keluar
  useEffect(() => {
    void startUnoBgm();
    return () => {
      stopUnoBgm();
    };
  }, []);

  // Animasi denyut giliran (Turn Pulse)
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(turnPulse, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(turnPulse, {
          toValue: 0.35,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [turnPulse]);

  const myUnoSafe = Boolean(state.unoSafe?.[myUserId]) || unoArmedLocal;
  const canPressUnoButton =
    room.status === 'PLAYING' &&
    (myHand.length === 2 || (myHand.length === 1 && !state.unoSafe?.[myUserId]));

  // Denyut tombol belah ketupat "1" ketika kartu tersisa 1-2 dan belum ditekan
  useEffect(() => {
    if (!canPressUnoButton || myUnoSafe) {
      unoBtnPulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(unoBtnPulse, {
          toValue: 1.16,
          duration: 420,
          useNativeDriver: true,
        }),
        Animated.timing(unoBtnPulse, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [canPressUnoButton, myUnoSafe, unoBtnPulse]);

  const triggerFlightAnimation = (params: {
    from: { x: number; y: number };
    to: { x: number; y: number };
    card?: UnoCardItem;
    variant: 'face' | 'back';
  }) => {
    setFlyingCard({
      card: params.card,
      variant: params.variant,
      key: `${Date.now()}_${Math.random()}`,
    });
    flyPos.setValue(params.from);
    flyScale.setValue(0.86);
    flyOpacity.setValue(1);

    Animated.parallel([
      Animated.timing(flyPos, {
        toValue: params.to,
        duration: 290,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(flyScale, {
        toValue: 1,
        duration: 290,
        useNativeDriver: true,
      }),
    ]).start(() => {
      flyOpacity.setValue(0);
      setFlyingCard(null);
    });
  };

  // Deteksi kartu baru dari lawan via Realtime & kemenangan ronde
  useEffect(() => {
    if (state.topCard.id !== prevTopCardIdRef.current) {
      prevTopCardIdRef.current = state.topCard.id;
      playUnoSfx('card_slide');
      if (room.turn_user_id === myUserId) {
        triggerFlightAnimation({
          from: { x: 0, y: -165 },
          to: { x: 50, y: 0 },
          card: state.topCard,
          variant: 'face',
        });
      }
    }
    if (prevStatusRef.current !== 'FINISHED' && room.status === 'FINISHED') {
      playUnoSfx('win_chime');
    }
    prevStatusRef.current = room.status;
  }, [myUserId, room.status, room.turn_user_id, state.topCard]);

  // Reset local arming jika kartu kembali > 2
  useEffect(() => {
    if (myHand.length > 2 && unoArmedLocal) {
      setUnoArmedLocal(false);
    }
  }, [myHand.length, unoArmedLocal]);

  /**
   * Cek apakah ada pemain yang memiliki sisa 1 kartu tetapi lupa menekan tombol "1"
   * sebelum giliran ini lewat -> otomatis kena penalti +2 kartu!
   */
  const applyForgotUnoPenaltyIfNeeded = (
    deckPool: UnoCardItem[],
    handsMap: Record<string, UnoCardItem[]>,
    unoSafeMap: Record<string, boolean>
  ): {
    deck: UnoCardItem[];
    hands: Record<string, UnoCardItem[]>;
    unoSafe: Record<string, boolean>;
    penaltyNote: string | null;
  } => {
    let nextDeck = [...deckPool];
    const nextHands = { ...handsMap };
    const nextSafe = { ...unoSafeMap };
    const notes: string[] = [];

    const checkIds = [myUserId, opponentId].filter(
      (id): id is string => Boolean(id)
    );
    for (const uid of checkIds) {
      const h = nextHands[uid] ?? [];
      if (h.length === 1 && !nextSafe[uid]) {
        const drawnRes = drawFromDeck(nextDeck, 2);
        nextDeck = drawnRes.nextDeck;
        nextHands[uid] = [...h, ...drawnRes.drawn];
        nextSafe[uid] = false;
        const pName = uid === myUserId ? myName : opponentName;
        notes.push(`⚠️ ${pName} lupa tekan "1" (+2 kartu penalti!)`);
      }
    }

    return {
      deck: nextDeck,
      hands: nextHands,
      unoSafe: nextSafe,
      penaltyNote: notes.length > 0 ? notes.join(' · ') : null,
    };
  };

  const commitPlayCard = async (
    card: UnoCardItem,
    chosenColor?: UnoBaseColor
  ) => {
    if (!isMyTurn || !opponentId) return;

    playUnoSfx('card_slide');
    prevTopCardIdRef.current = card.id;
    triggerFlightAnimation({
      from: { x: 0, y: 165 },
      to: { x: 50, y: 0 },
      card,
      variant: 'face',
    });

    // Pertama: terapkan penalti jika lawan sebelumnya sisa 1 kartu & lupa tekan "1",
    // atau jika saya sendiri sudah di 1 kartu dari turn sebelumnya & lupa tekan "1" (kecuali saya baru habis 0 kartu? Tidak: jika sudah di 1 kartu & belum tekan "1", cek sebelum main!)
    let workingDeck = [...state.deck];
    let workingHands: Record<string, UnoCardItem[]> = {
      ...state.hands,
      [myUserId]: [...myHand],
      [opponentId]: [...opponentHand],
    };
    let workingSafe: Record<string, boolean> = {
      ...(state.unoSafe ?? {}),
    };

    // Jika lawan di 1 kartu & lupa tekan "1", lawan kena +2 sekarang saat giliran berpindah
    if (
      (workingHands[opponentId]?.length ?? 0) === 1 &&
      !workingSafe[opponentId]
    ) {
      const pen = drawFromDeck(workingDeck, 2);
      workingDeck = pen.nextDeck;
      workingHands[opponentId] = [...workingHands[opponentId], ...pen.drawn];
    }

    // Jika saya SUDAH di 1 kartu sebelum langkah ini dan lupa tekan "1" sama sekali, saya kena penalti +2 & tidak jadi menang instan!
    if (myHand.length === 1 && !workingSafe[myUserId] && !unoArmedLocal) {
      const pen = drawFromDeck(workingDeck, 2);
      workingDeck = pen.nextDeck;
      const penalizedHand = [
        ...myHand.filter((c) => c.id !== card.id),
        ...pen.drawn,
      ];
      workingHands[myUserId] = penalizedHand;
      workingSafe[myUserId] = false;

      const resolvedColor: UnoBaseColor =
        chosenColor ??
        ((card.color === 'W' ? activeColor : card.color) as UnoBaseColor);

      const penalizedState: UnoRoomState = {
        ...state,
        deck: workingDeck,
        prevTopCard: state.topCard,
        topCard: card,
        activeColor: resolvedColor,
        hands: workingHands,
        unoSafe: workingSafe,
        lastActionId: `pen_${Date.now()}`,
        lastLog: `⚠️ ${myName} lupa menekan tombol "1"! Kena penalti +2 kartu.`,
      };
      setUnoArmedLocal(false);
      await onUpdateRoom(penalizedState, opponentId, null);
      return;
    }

    const remainingMyHand = workingHands[myUserId].filter(
      (c) => c.id !== card.id
    );
    workingHands[myUserId] = remainingMyHand;

    const isWin = remainingMyHand.length === 0;

    if (remainingMyHand.length === 1) {
      // Aman jika sudah tekan tombol "1" saat 2 kartu (unoArmedLocal)
      workingSafe[myUserId] = unoArmedLocal;
    } else {
      workingSafe[myUserId] = false;
    }
    setUnoArmedLocal(false);

    const nextActiveColor: UnoBaseColor =
      chosenColor ??
      ((card.color === 'W' ? activeColor : card.color) as UnoBaseColor);

    let nextTurn: string | null = opponentId;
    const colorLabel = UNO_COLOR_PALETTE[nextActiveColor].label;
    let actionNote = `${myName}: ${formatValueHuman(card.value)} (${colorLabel})`;

    if (!isWin) {
      if (card.value === 'SKIP' || card.value === 'REVERSE') {
        nextTurn = myUserId;
        actionNote += ` · Giliran ${myName} lagi!`;
      } else if (
        card.value === 'PLUS2' ||
        card.value === 'PLUS3' ||
        card.value === 'PLUS4'
      ) {
        const drawCount =
          card.value === 'PLUS4' ? 4 : card.value === 'PLUS3' ? 3 : 2;
        const res = drawFromDeck(workingDeck, drawCount);
        workingDeck = res.nextDeck;
        workingHands[opponentId] = [
          ...(workingHands[opponentId] ?? []),
          ...res.drawn,
        ];
        workingSafe[opponentId] = false;
        nextTurn = myUserId;
        actionNote += ` · ${opponentName} +${drawCount} kartu!`;
      }
    } else {
      nextTurn = null;
      actionNote = `🏆 ${myName} memenangkan ronde! (+1 ⭐ & +25 XP)`;
    }

    const nextScores = {
      ...(state.scores ?? {}),
      [myUserId]: (state.scores?.[myUserId] ?? 0) + (isWin ? 1 : 0),
    };

    const nextState: UnoRoomState = {
      ...state,
      deck: workingDeck,
      prevTopCard: state.topCard,
      topCard: card,
      activeColor: nextActiveColor,
      hands: workingHands,
      unoSafe: workingSafe,
      scores: nextScores,
      lastActionId: `play_${Date.now()}`,
      lastLog: actionNote,
    };

    await onUpdateRoom(nextState, nextTurn, isWin ? myName : null);
  };

  const handleTapHandCard = (card: UnoCardItem) => {
    if (!isMyTurn || !opponentId) return;
    if (!canPlayUnoCard(card, state.topCard, activeColor)) return;

    if (
      card.color === 'W' ||
      card.value === 'WILD' ||
      card.value === 'PLUS3' ||
      card.value === 'PLUS4'
    ) {
      playUnoSfx('button_pop');
      setPendingWildCard(card);
      return;
    }

    void commitPlayCard(card);
  };

  const handleDrawFromDeck = async () => {
    if (!isMyTurn || !opponentId) return;

    playUnoSfx('card_slide');
    triggerFlightAnimation({
      from: { x: -50, y: 0 },
      to: { x: 0, y: 165 },
      variant: 'back',
    });

    const penChecked = applyForgotUnoPenaltyIfNeeded(
      state.deck,
      state.hands,
      state.unoSafe ?? {}
    );

    const { drawn, nextDeck } = drawFromDeck(penChecked.deck, 1);
    const updatedMyHand = [...(penChecked.hands[myUserId] ?? []), ...drawn];
    penChecked.hands[myUserId] = updatedMyHand;
    penChecked.unoSafe[myUserId] = false;
    setUnoArmedLocal(false);

    const logText = penChecked.penaltyNote
      ? `${myName} ambil 1 kartu · ${penChecked.penaltyNote}`
      : `${myName} mengambil 1 kartu dari deck.`;

    const nextState: UnoRoomState = {
      ...state,
      deck: nextDeck,
      hands: penChecked.hands,
      unoSafe: penChecked.unoSafe,
      lastActionId: `draw_${Date.now()}`,
      lastLog: logText,
    };

    await onUpdateRoom(nextState, opponentId, null);
  };

  const handlePressUnoDiamond = async () => {
    if (!canPressUnoButton) return;
    playUnoSfx('button_pop');
    setUnoArmedLocal(true);

    // Jika kartu saya sudah tersisa 1 di meja, langsung simpan status aman ke Supabase
    if (myHand.length === 1 && !state.unoSafe?.[myUserId]) {
      const nextState: UnoRoomState = {
        ...state,
        unoSafe: {
          ...(state.unoSafe ?? {}),
          [myUserId]: true,
        },
        lastLog: `🔥 UNO! ${myName} menekan tombol "1"!`,
      };
      await onUpdateRoom(nextState, room.turn_user_id, null);
    }
  };

  const handleToggleAudio = () => {
    const nextMuted = toggleUnoMute();
    setMuted(nextMuted);
  };

  const screenW = Dimensions.get('window').width;
  const screenH = Dimensions.get('window').height;

  // Hitung overlap kartu lawan (atas) agar selalu rapat & muat elegan
  const oppCount = Math.max(1, opponentHand.length);
  const oppOverlap = Math.min(
    30,
    Math.max(18, 48 - Math.floor((screenW - 80) / Math.max(2, oppCount)))
  );

  // Hitung overlap kartu saya (bawah)
  const myCount = Math.max(1, myHand.length);
  const myOverlap = myCount <= 5 ? 14 : myCount <= 9 ? 24 : 30;

  return (
    <View style={styles.tableRoot}>
      {/* === BACKGROUND MEJA BIRU LAUT GRADASI RADIAL + POLA TEKSTUR HALUS === */}
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${screenW} ${screenH}`}
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <RadialGradient
            id="oceanTableGrad"
            cx="50%"
            cy="48%"
            rx="68%"
            ry="62%"
          >
            <Stop offset="0%" stopColor="#0B4E8A" />
            <Stop offset="58%" stopColor="#073664" />
            <Stop offset="100%" stopColor="#042442" />
          </RadialGradient>
        </Defs>
        <Rect width={screenW} height={screenH} fill="url(#oceanTableGrad)" />

        {/* Pola tekstur belah ketupat tipis di latar meja */}
        <Polygon
          points={`${screenW * 0.5},45 ${screenW - 24},${screenH * 0.48} ${screenW * 0.5},${screenH - 45} 24,${screenH * 0.48}`}
          stroke="rgba(140, 208, 255, 0.07)"
          strokeWidth={1.5}
          fill="none"
        />
        <Polygon
          points={`${screenW * 0.5},125 ${screenW - 84},${screenH * 0.48} ${screenW * 0.5},${screenH - 125} 84,${screenH * 0.48}`}
          stroke="rgba(140, 208, 255, 0.05)"
          strokeWidth={1}
          fill="none"
        />
        <Line
          x1={0}
          y1={screenH * 0.48}
          x2={screenW}
          y2={screenH * 0.48}
          stroke="rgba(140, 208, 255, 0.04)"
          strokeWidth={1}
        />
      </Svg>

      {/* === TOP CONTROLS (KELUAR, STATUS LOG, & TOMBOL MUTE MUSIK 🔊/🔇) === */}
      <View style={styles.topControls}>
        <Pressable onPress={onExit} style={styles.glassIconBtn}>
          <Ionicons name="arrow-back" size={18} color="#E6F4FF" />
          <Text style={styles.exitBtnText}>Keluar</Text>
        </Pressable>

        <View style={styles.logPill}>
          <Text style={styles.logPillText} numberOfLines={1}>
            {state.lastLog}
          </Text>
        </View>

        <Pressable onPress={handleToggleAudio} style={styles.muteBtn}>
          <Text style={styles.muteEmoji}>{muted ? '🔇' : '🔊'}</Text>
        </Pressable>
      </View>

      {/* === AREA LAWAN (ATAS): KARTU TERTUTUP MENUMPUK + GARIS + NAMA & BINTANG SKOR === */}
      <View style={styles.opponentSection}>
        <View style={styles.opponentCardsRow}>
          {opponentHand.map((c, idx) => (
            <View
              key={c.id || `opp_${idx}`}
              style={{ marginLeft: idx === 0 ? 0 : -oppOverlap }}
            >
              <UnoCard variant="back" size="sm" />
            </View>
          ))}
        </View>

        {/* Garis pembatas lawan dengan Turn Pulse */}
        <View style={styles.dividerWrap}>
          <View style={styles.dividerBaseLine} />
          {isOpponentTurn ? (
            <Animated.View
              style={[styles.dividerGlowLine, { opacity: turnPulse }]}
            />
          ) : null}
        </View>

        <View style={styles.playerInfoRow}>
          <View style={styles.nameCluster}>
            <Text
              style={[
                styles.playerNameText,
                isOpponentTurn && styles.playerNameActive,
              ]}
            >
              {opponentName}
            </Text>
            {opponentHand.length === 1 ? (
              <View style={styles.unoAlertChip}>
                <Text style={styles.unoAlertText}>UNO!</Text>
              </View>
            ) : (
              <Text style={styles.cardCountSub}>
                ({opponentHand.length} kartu)
              </Text>
            )}
          </View>

          <View style={styles.starBadge}>
            <Ionicons name="star" size={14} color="#FFD43B" />
            <Text style={styles.starScoreText}>{opponentStars}</Text>
          </View>
        </View>
      </View>

      {/* === AREA TENGAH (MEJA UTAMA): KOTAK DECK & KARTU AKTIF + INDIKATOR WARNA & TOMBOL "1" === */}
      <View style={styles.centerTableArea}>
        <View style={styles.centerRow}>
          {/* Bingkai Kotak Tipis Transparan (Deck Ambil Kiri + Kartu Aktif Kanan) */}
          <View style={styles.centerCardsFrame}>
            {/* Deck Ambil (Kiri) */}
            <Pressable
              onPress={handleDrawFromDeck}
              disabled={!isMyTurn}
              style={[styles.deckStackWrap, !isMyTurn && styles.deckIdle]}
            >
              <View style={styles.deckShadowLayer2}>
                <UnoCard variant="back" size="lg" />
              </View>
              <View style={styles.deckShadowLayer1}>
                <UnoCard variant="back" size="lg" />
              </View>
              <UnoCard variant="back" size="lg" playable={isMyTurn} />
              {isMyTurn ? (
                <View style={styles.drawHintPill}>
                  <Text style={styles.drawHintText}>AMBIL</Text>
                </View>
              ) : null}
            </Pressable>

            {/* Kartu Buang / Aktif (Kanan) */}
            <View style={styles.discardStackWrap}>
              {state.prevTopCard ? (
                <View style={styles.prevDiscardUnderlay}>
                  <UnoCard card={state.prevTopCard} size="lg" />
                </View>
              ) : null}
              <UnoCard card={state.topCard} size="lg" />
            </View>
          </View>

          {/* Kolom Kanan Meja: Belah Ketupat Warna Aktif + Tombol Belah Ketupat "1" */}
          <View style={styles.sideDiamondsCol}>
            {/* Indikator Warna Aktif (Belah Ketupat) */}
            <View style={styles.diamondSlotWrap}>
              <View
                style={[
                  styles.colorDiamond,
                  { backgroundColor: UNO_COLOR_PALETTE[activeColor].main },
                ]}
              >
                <View style={styles.colorDiamondInnerShine} />
              </View>
            </View>

            {/* Tombol Belah Ketupat "1" (UNO / Last Card) */}
            <Animated.View
              style={[
                styles.diamondSlotWrap,
                { transform: [{ scale: unoBtnPulse }] },
              ]}
            >
              <Pressable
                onPress={handlePressUnoDiamond}
                disabled={!canPressUnoButton}
                style={[
                  styles.unoOneDiamond,
                  canPressUnoButton && !myUnoSafe
                    ? styles.unoOneDiamondReady
                    : myUnoSafe && myHand.length <= 2
                      ? styles.unoOneDiamondSafe
                      : styles.unoOneDiamondIdle,
                ]}
              >
                <Text style={styles.unoOneText}>
                  {myUnoSafe && myHand.length <= 2 ? '✓1' : '1'}
                </Text>
              </Pressable>
            </Animated.View>
          </View>
        </View>

        {/* Animasi Kartu Meluncur (Play / Draw Flight Overlay) */}
        {flyingCard ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.flyingCardOverlay,
              {
                opacity: flyOpacity,
                transform: [
                  { translateX: flyPos.x },
                  { translateY: flyPos.y },
                  { scale: flyScale },
                ],
              },
            ]}
          >
            <UnoCard
              card={flyingCard.card}
              variant={flyingCard.variant}
              size="md"
            />
          </Animated.View>
        ) : null}
      </View>

      {/* === AREA PEMAIN (BAWAH): NAMA & BINTANG SKOR + KARTU TANGAN MENUMPUK === */}
      <View style={styles.mySection}>
        <View style={styles.playerInfoRow}>
          <View style={styles.nameCluster}>
            <Text
              style={[
                styles.playerNameText,
                isMyTurn && styles.playerNameActive,
              ]}
            >
              {myName}
            </Text>
            <View
              style={[
                styles.turnChip,
                isMyTurn ? styles.turnChipMyTurn : styles.turnChipWait,
              ]}
            >
              <Text style={styles.turnChipText}>
                {room.status === 'FINISHED'
                  ? 'SELESAI'
                  : isMyTurn
                    ? 'GILIRANMU'
                    : 'MENUNGGU'}
              </Text>
            </View>
          </View>

          <View style={styles.starBadge}>
            <Ionicons name="star" size={14} color="#FFD43B" />
            <Text style={styles.starScoreText}>{myStars}</Text>
          </View>
        </View>

        {/* Garis pembatas saya dengan Turn Pulse */}
        <View style={styles.dividerWrap}>
          <View style={styles.dividerBaseLine} />
          {isMyTurn ? (
            <Animated.View
              style={[styles.dividerGlowLine, { opacity: turnPulse }]}
            />
          ) : null}
        </View>

        {/* Barisan Kartu Saya (Saling Menumpuk Horizontal) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.myHandScroll}
        >
          {myHand.map((card, idx) => {
            const playable =
              isMyTurn && canPlayUnoCard(card, state.topCard, activeColor);
            return (
              <Pressable
                key={card.id}
                onPress={() => handleTapHandCard(card)}
                disabled={!playable}
                style={[
                  { marginLeft: idx === 0 ? 0 : -myOverlap },
                  playable ? styles.myCardLifted : styles.myCardResting,
                ]}
              >
                <UnoCard
                  card={card}
                  size="md"
                  playable={playable}
                  dimmed={!playable}
                />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* === MODAL COLOR PICKER BELAH KETUPAT (SAAT KARTU WILD / +3 / +4 DIMAINKAN) === */}
      <Modal
        visible={pendingWildCard !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingWildCard(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.colorPickerCard}>
            <Text style={styles.pickerTitle}>Pilih Warna Aktif</Text>
            <View style={styles.diamondCluster}>
              {(['R', 'B', 'Y', 'G'] as UnoBaseColor[]).map((col) => (
                <Pressable
                  key={col}
                  onPress={() => {
                    const cardToPlay = pendingWildCard;
                    setPendingWildCard(null);
                    if (cardToPlay) {
                      playUnoSfx('button_pop');
                      void commitPlayCard(cardToPlay, col);
                    }
                  }}
                  style={[
                    styles.pickerDiamondBtn,
                    { backgroundColor: UNO_COLOR_PALETTE[col].main },
                  ]}
                >
                  <Text style={styles.pickerDiamondLabel}>
                    {UNO_COLOR_PALETTE[col].label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={() => setPendingWildCard(null)}
              style={styles.cancelWildBtn}
            >
              <Text style={styles.cancelWildText}>Batal</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* === OVERLAY KEMENANGAN RONDE (+25 XP & SKOR BINTANG) === */}
      {room.status === 'FINISHED' ? (
        <View style={styles.winOverlay}>
          <View style={styles.winModalCard}>
            <Text style={styles.winTrophy}>🏆</Text>
            <Text style={styles.winTitle}>
              {room.winner_name} Menang!
            </Text>
            <Text style={styles.winSub}>
              Hadiah +25 XP Pasangan & +1 ⭐ Skor Bintang ditambahkan!
            </Text>

            <View style={styles.scoreBoardRow}>
              <View style={styles.scoreBox}>
                <Text style={styles.scoreBoxName}>{myName}</Text>
                <Text style={styles.scoreBoxVal}>⭐ {myStars}</Text>
              </View>
              <View style={styles.scoreBox}>
                <Text style={styles.scoreBoxName}>{opponentName}</Text>
                <Text style={styles.scoreBoxVal}>⭐ {opponentStars}</Text>
              </View>
            </View>

            <Pressable
              disabled={busy}
              onPress={() => {
                const nextRoundState = createNextUnoRoundState(state, myUserId);
                void onStartNextRound(nextRoundState, myUserId);
              }}
              style={styles.playAgainBtn}
            >
              <Ionicons name="refresh" size={18} color="#042442" />
              <Text style={styles.playAgainText}>Main Ronde Berikutnya</Text>
            </Pressable>

            <Pressable onPress={onExit} style={styles.leaveTableBtn}>
              <Text style={styles.leaveTableText}>Kembali ke Menu Game</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tableRoot: {
    flex: 1,
    backgroundColor: '#042442',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    gap: 8,
    zIndex: 20,
  },
  glassIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(173, 222, 255, 0.28)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  exitBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E6F4FF',
  },
  logPill: {
    flex: 1,
    backgroundColor: 'rgba(2, 19, 38, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(140, 205, 255, 0.22)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  logPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#CBE8FF',
    textAlign: 'center',
  },
  muteBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(173, 222, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  muteEmoji: {
    fontSize: 16,
  },
  opponentSection: {
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 6,
  },
  opponentCardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 76,
  },
  dividerWrap: {
    width: '100%',
    height: 3,
    justifyContent: 'center',
  },
  dividerBaseLine: {
    width: '100%',
    height: 1.5,
    backgroundColor: 'rgba(150, 212, 255, 0.26)',
  },
  dividerGlowLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#5EE2FF',
    shadowColor: '#5EE2FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 8,
  },
  playerInfoRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  nameCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playerNameText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: 'rgba(225, 242, 255, 0.82)',
  },
  playerNameActive: {
    color: '#FFFFFF',
  },
  cardCountSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(180, 218, 250, 0.72)',
  },
  unoAlertChip: {
    backgroundColor: '#E52521',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#FFD43B',
  },
  unoAlertText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  starBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(3, 22, 44, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 212, 59, 0.45)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  starScoreText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFE066',
  },
  centerTableArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  centerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  centerCardsFrame: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(155, 215, 255, 0.28)',
    backgroundColor: 'rgba(3, 22, 43, 0.28)',
  },
  deckStackWrap: {
    width: 88,
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckIdle: {
    opacity: 0.85,
  },
  deckShadowLayer2: {
    position: 'absolute',
    left: -5,
    top: 4,
    opacity: 0.55,
  },
  deckShadowLayer1: {
    position: 'absolute',
    left: -2.5,
    top: 2,
    opacity: 0.78,
  },
  drawHintPill: {
    position: 'absolute',
    bottom: -8,
    backgroundColor: '#38BDF8',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  drawHintText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#042442',
  },
  discardStackWrap: {
    width: 88,
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prevDiscardUnderlay: {
    position: 'absolute',
    transform: [{ rotate: '-9deg' }, { translateX: -4 }],
    opacity: 0.55,
  },
  sideDiamondsCol: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  diamondSlotWrap: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDiamond: {
    width: 40,
    height: 40,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 5,
  },
  colorDiamondInnerShine: {
    width: '100%',
    height: '45%',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  unoOneDiamond: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '45deg' }],
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 5,
    elevation: 6,
  },
  unoOneDiamondIdle: {
    backgroundColor: 'rgba(15, 48, 82, 0.72)',
    borderColor: 'rgba(176, 218, 250, 0.42)',
  },
  unoOneDiamondReady: {
    backgroundColor: '#F59F00',
    borderColor: '#FFFFFF',
  },
  unoOneDiamondSafe: {
    backgroundColor: '#25A63A',
    borderColor: '#FFFFFF',
  },
  unoOneText: {
    transform: [{ rotate: '-45deg' }],
    fontSize: 17,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  flyingCardOverlay: {
    position: 'absolute',
    zIndex: 50,
  },
  mySection: {
    paddingHorizontal: 18,
    gap: 7,
  },
  turnChip: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 99,
  },
  turnChipMyTurn: {
    backgroundColor: '#38BDF8',
  },
  turnChipWait: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  turnChipText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#042442',
  },
  myHandScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingTop: 16,
    paddingBottom: 6,
    paddingHorizontal: 10,
  },
  myCardLifted: {
    transform: [{ translateY: -12 }],
  },
  myCardResting: {
    transform: [{ translateY: 0 }],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 14, 28, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  colorPickerCard: {
    width: 280,
    backgroundColor: '#08335E',
    borderRadius: 24,
    padding: 22,
    borderWidth: 2,
    borderColor: 'rgba(160, 218, 255, 0.45)',
    alignItems: 'center',
    gap: 18,
  },
  pickerTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  diamondCluster: {
    width: 196,
    height: 196,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 22,
    padding: 12,
  },
  pickerDiamondBtn: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerDiamondLabel: {
    transform: [{ rotate: '-45deg' }],
    fontSize: 12,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  cancelWildBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  cancelWildText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D5ECFF',
  },
  winOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(2, 14, 28, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    zIndex: 80,
  },
  winModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#093866',
    borderRadius: 26,
    padding: 22,
    borderWidth: 2,
    borderColor: '#5EE2FF',
    alignItems: 'center',
    gap: 10,
  },
  winTrophy: {
    fontSize: 44,
  },
  winTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  winSub: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#C2E4FF',
    textAlign: 'center',
  },
  scoreBoardRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginVertical: 6,
  },
  scoreBox: {
    flex: 1,
    backgroundColor: 'rgba(3, 20, 40, 0.55)',
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 212, 59, 0.4)',
  },
  scoreBoxName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D5ECFF',
  },
  scoreBoxVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFE066',
    marginTop: 4,
  },
  playAgainBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFD43B',
    paddingVertical: 13,
    borderRadius: 16,
    marginTop: 4,
  },
  playAgainText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#042442',
  },
  leaveTableBtn: {
    paddingVertical: 8,
  },
  leaveTableText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#B8DEFF',
  },
});
