import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Rect,
} from 'react-native-svg';
import { BobaCharacter } from './BobaCharacter';
import type { ActiveFarmBrush } from './PlantMenuBubble';
import {
  MAX_GARDEN_PLOTS,
  getBarnUsedCount,
  getInventoryQty,
  getSeedById,
  getSiloUsedCount,
  normalizeMachineState,
  type BobaOutfit,
  type GardenInventoryRow,
  type GardenMachineRow,
  type GardenOrderRow,
  type GardenPlotRow,
  type GardenStateRow,
  type MachineId,
} from '@/services/gardenService';

export const WORLD_WIDTH = 1320;
export const WORLD_HEIGHT = 960;

const PLOT_COLS = 4;
const PLOT_ORIGIN_X = 595;
const PLOT_ORIGIN_Y = 385;
const TILE_W = 116;
const TILE_H = 64;

export interface PopParticle {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
}

interface IsometricGridProps {
  state: GardenStateRow;
  plots: GardenPlotRow[];
  inventory: GardenInventoryRow[];
  machines: GardenMachineRow[];
  orders: GardenOrderRow[];
  unlockedPlotCount: number;
  selectedPlotIndex: number | null;
  activeBrush: ActiveFarmBrush;
  bobaOutfit: BobaOutfit;
  bobaOwnerLabel: string;
  nowMs: number;
  particles: PopParticle[];
  onTapPlot: (plotIndex: number) => void;
  onBrushSweepPlots: (plotIndices: number[]) => void;
  onOpenMachine: (machineId: MachineId) => void;
  onOpenOrderBoard: () => void;
  onOpenShopTab: (tab: 'silo_barn' | 'roadside' | 'boba' | 'house') => void;
}

export function getPlotIsoCenter(plotIndex: number): { x: number; y: number } {
  const row = Math.floor(plotIndex / PLOT_COLS);
  const col = plotIndex % PLOT_COLS;
  const x = PLOT_ORIGIN_X + (col - row) * (TILE_W / 2);
  const y = PLOT_ORIGIN_Y + (col + row) * (TILE_H / 2);
  return { x, y };
}

function FloatingParticleItem({ item }: { item: PopParticle }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 1050,
      useNativeDriver: true,
    }).start();
  }, [anim]);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -54],
  });
  const opacity = anim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 1, 0],
  });
  const scale = anim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0.7, 1.12, 1],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particleWrap,
        {
          left: item.x - 60,
          top: item.y - 36,
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      <View style={[styles.particlePill, { borderColor: item.color }]}>
        <Text style={[styles.particleText, { color: item.color }]}>
          {item.text}
        </Text>
      </View>
    </Animated.View>
  );
}

/**
 * Tanaman vektor isometrik tambahan (Jagung, Kedelai, Tebu, Mawar, Kakao) & tunas muda.
 */
function CustomIsoCropSvg({
  seedId,
  isMature,
}: {
  seedId: string;
  isMature: boolean;
}) {
  if (!isMature) {
    // Tunas hijau isometrik di atas alur tanah
    return (
      <Svg width={78} height={54} viewBox="0 0 78 54" style={styles.svgCropOverlay}>
        <G>
          {[
            [26, 28],
            [39, 22],
            [52, 28],
            [39, 35],
          ].map(([cx, cy], idx) => (
            <G key={idx}>
              <Path
                d={`M${cx} ${cy + 6} Q${cx - 6} ${cy - 4} ${cx - 10} ${cy - 2}`}
                stroke="#4E9F3D"
                strokeWidth={3}
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d={`M${cx} ${cy + 6} Q${cx + 6} ${cy - 6} ${cx + 10} ${cy - 2}`}
                stroke="#6BCB56"
                strokeWidth={3}
                strokeLinecap="round"
                fill="none"
              />
            </G>
          ))}
        </G>
      </Svg>
    );
  }

  if (seedId === 'corn') {
    return (
      <Svg width={86} height={68} viewBox="0 0 86 68" style={styles.svgCropOverlay}>
        {[
          [24, 42],
          [38, 34],
          [52, 34],
          [62, 43],
          [38, 49],
          [50, 48],
        ].map(([x, y], i) => (
          <G key={i}>
            <Line
              x1={x}
              y1={y + 10}
              x2={x}
              y2={y - 14}
              stroke="#4F9A3E"
              strokeWidth={4}
              strokeLinecap="round"
            />
            <Ellipse cx={x - 3} cy={y - 3} rx={4} ry={7} fill="#F7CA3E" />
            <Ellipse cx={x + 3} cy={y - 6} rx={3.5} ry={6.5} fill="#F4B41A" />
          </G>
        ))}
      </Svg>
    );
  }

  if (seedId === 'soybean') {
    return (
      <Svg width={84} height={60} viewBox="0 0 84 60" style={styles.svgCropOverlay}>
        {[
          [25, 36],
          [42, 28],
          [58, 36],
          [35, 44],
          [50, 44],
        ].map(([x, y], i) => (
          <G key={i}>
            <Circle cx={x} cy={y} r={9} fill="#5EA847" />
            <Circle cx={x + 4} cy={y - 3} r={7} fill="#79C45B" />
            <Ellipse cx={x - 2} cy={y + 2} rx={3.5} ry={2} fill="#C6DF6C" />
          </G>
        ))}
      </Svg>
    );
  }

  if (seedId === 'sugarcane') {
    return (
      <Svg width={86} height={74} viewBox="0 0 86 74" style={styles.svgCropOverlay}>
        {[24, 34, 44, 54, 62].map((x, i) => (
          <G key={i}>
            <Line
              x1={x}
              y1={56 - (i % 2) * 5}
              x2={x}
              y2={18 + (i % 2) * 4}
              stroke="#7EC850"
              strokeWidth={4.5}
              strokeLinecap="round"
            />
            <Path
              d={`M${x} 20 Q${x + 10} 12 ${x + 15} 18`}
              stroke="#59A83A"
              strokeWidth={3}
              fill="none"
            />
          </G>
        ))}
      </Svg>
    );
  }

  if (seedId === 'rose') {
    return (
      <Svg width={84} height={62} viewBox="0 0 84 62" style={styles.svgCropOverlay}>
        {[
          [26, 36],
          [42, 28],
          [58, 36],
          [35, 45],
          [50, 45],
        ].map(([x, y], i) => (
          <G key={i}>
            <Circle cx={x} cy={y + 2} r={8.5} fill="#3E8E41" />
            <Circle cx={x - 2} cy={y - 1} r={5} fill="#E14B6E" />
            <Circle cx={x + 3} cy={y + 1} r={4} fill="#FF7597" />
          </G>
        ))}
      </Svg>
    );
  }

  // Cacao
  return (
    <Svg width={86} height={68} viewBox="0 0 86 68" style={styles.svgCropOverlay}>
      {[
        [28, 38],
        [44, 30],
        [58, 39],
        [43, 46],
      ].map(([x, y], i) => (
        <G key={i}>
          <Circle cx={x} cy={y - 4} r={10} fill="#46893B" />
          <Ellipse cx={x - 2} cy={y + 2} rx={4} ry={6} fill="#8F4F2B" />
          <Ellipse cx={x + 4} cy={y} rx={3.5} ry={5} fill="#B86B35" />
        </G>
      ))}
    </Svg>
  );
}

/**
 * Bangunan isometrik vektor bergaya Hay Day untuk Feed Mill, Dairy, & Sugar Mill.
 */
function IsoMachineBuildingSvg({ machineId }: { machineId: MachineId }) {
  if (machineId === 'feed_mill') {
    return (
      <Svg width={104} height={106} viewBox="0 0 104 106">
        <Ellipse cx={52} cy={92} rx={38} ry={12} fill="rgba(45,72,28,0.22)" />
        {/* Badan kincir pakan */}
        <Polygon points="52,32 82,48 82,84 52,96 22,84 22,48" fill="#D99B52" stroke="#6E4423" strokeWidth={2.5} />
        <Polygon points="52,14 86,46 52,60 18,46" fill="#C94A38" stroke="#6E4423" strokeWidth={2.5} />
        {/* Baling-baling kincir */}
        <Line x1={52} y1={42} x2={20} y2={16} stroke="#FFF6E5" strokeWidth={5} strokeLinecap="round" />
        <Line x1={52} y1={42} x2={84} y2={68} stroke="#FFF6E5" strokeWidth={5} strokeLinecap="round" />
        <Line x1={52} y1={42} x2={84} y2={16} stroke="#FFF6E5" strokeWidth={5} strokeLinecap="round" />
        <Line x1={52} y1={42} x2={20} y2={68} stroke="#FFF6E5" strokeWidth={5} strokeLinecap="round" />
        <Circle cx={52} cy={42} r={6} fill="#7B4B28" />
      </Svg>
    );
  }
  if (machineId === 'dairy') {
    return (
      <Svg width={104} height={100} viewBox="0 0 104 100">
        <Ellipse cx={52} cy={88} rx={40} ry={11} fill="rgba(45,72,28,0.22)" />
        <Polygon points="52,36 86,52 86,80 52,92 18,80 18,52" fill="#F5F9FC" stroke="#536878" strokeWidth={2.5} />
        <Polygon points="52,16 90,48 52,64 14,48" fill="#4F95C9" stroke="#35668B" strokeWidth={2.5} />
        {/* Tangki susu perak */}
        <Rect x={62} y={56} width={16} height={24} rx={6} fill="#D9E4EC" stroke="#536878" strokeWidth={2} />
        <Rect x={30} y={62} width={16} height={22} rx={3} fill="#8B5A2B" />
      </Svg>
    );
  }
  // Sugar Mill
  return (
    <Svg width={104} height={100} viewBox="0 0 104 100">
      <Ellipse cx={52} cy={88} rx={38} ry={11} fill="rgba(45,72,28,0.22)" />
      <Polygon points="52,38 84,54 84,82 52,92 20,82 20,54" fill="#C47D46" stroke="#633A1B" strokeWidth={2.5} />
      <Polygon points="52,20 88,50 52,64 16,50" fill="#8C522B" stroke="#522E14" strokeWidth={2.5} />
      {/* Ketel tembaga sirup */}
      <Circle cx={52} cy={66} r={14} fill="#E59A54" stroke="#633A1B" strokeWidth={2.5} />
      <Rect x={66} y={14} width={10} height={24} rx={3} fill="#7B4826" />
      <Circle cx={71} cy={9} r={5} fill="rgba(255,255,255,0.65)" />
    </Svg>
  );
}

export function IsometricGrid({
  state,
  plots,
  inventory,
  machines,
  orders,
  unlockedPlotCount,
  selectedPlotIndex,
  activeBrush,
  bobaOutfit,
  bobaOwnerLabel,
  nowMs,
  particles,
  onTapPlot,
  onBrushSweepPlots,
  onOpenMachine,
  onOpenOrderBoard,
  onOpenShopTab,
}: IsometricGridProps) {
  const win = Dimensions.get('window');
  const initialPanX = Math.round(win.width / 2 - PLOT_ORIGIN_X * 0.92);
  const initialPanY = Math.round(win.height / 2 - PLOT_ORIGIN_Y * 0.92 - 20);

  const panAnim = useRef(
    new Animated.ValueXY({ x: initialPanX, y: initialPanY })
  ).current;
  const scaleAnim = useRef(new Animated.Value(0.92)).current;

  const camRef = useRef({
    x: initialPanX,
    y: initialPanY,
    scale: 0.92,
  });
  const gestureStartRef = useRef({
    x: initialPanX,
    y: initialPanY,
    scale: 0.92,
    pinchDist: 0,
  });

  const containerRef = useRef<React.ComponentRef<typeof View>>(null);
  const containerWinOffset = useRef({ x: 0, y: 0 });
  const sweptSetRef = useRef<Set<number>>(new Set());
  const [sweptPreview, setSweptPreview] = useState<number[]>([]);

  const activeBrushRef = useRef<ActiveFarmBrush>(activeBrush);
  activeBrushRef.current = activeBrush;
  const unlockedCountRef = useRef(unlockedPlotCount);
  unlockedCountRef.current = unlockedPlotCount;
  const onSweepRef = useRef(onBrushSweepPlots);
  onSweepRef.current = onBrushSweepPlots;

  const clampCamera = useCallback(
    (nx: number, ny: number, sc: number) => {
      const sw = Dimensions.get('window').width;
      const sh = Dimensions.get('window').height;
      const minX = Math.min(40, sw - WORLD_WIDTH * sc - 40);
      const maxX = Math.max(minX, 60);
      const minY = Math.min(40, sh - WORLD_HEIGHT * sc - 60);
      const maxY = Math.max(minY, 80);
      return {
        x: Math.max(minX, Math.min(maxX, nx)),
        y: Math.max(minY, Math.min(maxY, ny)),
      };
    },
    []
  );

  const hitTestPlotAtPageCoord = useCallback(
    (pageX: number, pageY: number): number | null => {
      const localX = pageX - containerWinOffset.current.x;
      const localY = pageY - containerWinOffset.current.y;
      const wx = (localX - camRef.current.x) / camRef.current.scale;
      const wy = (localY - camRef.current.y) / camRef.current.scale;

      let bestIdx: number | null = null;
      let bestScore = 1.15;
      for (let i = 0; i < unlockedCountRef.current; i++) {
        const c = getPlotIsoCenter(i);
        const normDist =
          Math.abs(wx - c.x) / (TILE_W * 0.54) +
          Math.abs(wy - c.y) / (TILE_H * 0.62);
        if (normDist < bestScore) {
          bestScore = normDist;
          bestIdx = i;
        }
      }
      return bestIdx;
    },
    []
  );

  const refreshContainerMeasure = useCallback(() => {
    containerRef.current?.measureInWindow((x: number, y: number) => {
      containerWinOffset.current = { x, y };
    });
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => activeBrushRef.current !== null,
        onMoveShouldSetPanResponder: (evt, gs) => {
          if (activeBrushRef.current !== null) return true;
          if (evt.nativeEvent.touches.length >= 2) return true;
          return Math.hypot(gs.dx, gs.dy) > 6;
        },
        onPanResponderGrant: (evt) => {
          refreshContainerMeasure();
          if (activeBrushRef.current !== null) {
            sweptSetRef.current = new Set();
            const hit = hitTestPlotAtPageCoord(
              evt.nativeEvent.pageX,
              evt.nativeEvent.pageY
            );
            if (hit !== null) {
              sweptSetRef.current.add(hit);
              setSweptPreview([hit]);
            }
            return;
          }

          const touches = evt.nativeEvent.touches;
          let dist = 0;
          if (touches.length >= 2) {
            dist = Math.hypot(
              touches[0].pageX - touches[1].pageX,
              touches[0].pageY - touches[1].pageY
            );
          }
          gestureStartRef.current = {
            x: camRef.current.x,
            y: camRef.current.y,
            scale: camRef.current.scale,
            pinchDist: dist,
          };
        },
        onPanResponderMove: (evt, gs) => {
          if (activeBrushRef.current !== null) {
            const hit = hitTestPlotAtPageCoord(
              evt.nativeEvent.pageX,
              evt.nativeEvent.pageY
            );
            if (hit !== null && !sweptSetRef.current.has(hit)) {
              sweptSetRef.current.add(hit);
              setSweptPreview(Array.from(sweptSetRef.current));
            }
            return;
          }

          const touches = evt.nativeEvent.touches;
          if (touches.length >= 2) {
            const dist = Math.hypot(
              touches[0].pageX - touches[1].pageX,
              touches[0].pageY - touches[1].pageY
            );
            if (gestureStartRef.current.pinchDist > 10) {
              const nextScale = Math.max(
                0.58,
                Math.min(
                  1.42,
                  gestureStartRef.current.scale *
                    (dist / gestureStartRef.current.pinchDist)
                )
              );
              camRef.current.scale = nextScale;
              scaleAnim.setValue(nextScale);
            }
            return;
          }

          const clamped = clampCamera(
            gestureStartRef.current.x + gs.dx,
            gestureStartRef.current.y + gs.dy,
            camRef.current.scale
          );
          camRef.current.x = clamped.x;
          camRef.current.y = clamped.y;
          panAnim.setValue(clamped);
        },
        onPanResponderRelease: () => {
          if (activeBrushRef.current !== null) {
            const indices = Array.from(sweptSetRef.current);
            sweptSetRef.current.clear();
            setSweptPreview([]);
            if (indices.length > 0) {
              onSweepRef.current(indices);
            }
          }
        },
        onPanResponderTerminate: () => {
          sweptSetRef.current.clear();
          setSweptPreview([]);
        },
      }),
    [clampCamera, hitTestPlotAtPageCoord, panAnim, refreshContainerMeasure, scaleAnim]
  );

  const adjustZoom = (delta: number, reset = false) => {
    const nextScale = reset
      ? 0.92
      : Math.max(0.58, Math.min(1.42, camRef.current.scale + delta));
    const nextPos = reset
      ? { x: initialPanX, y: initialPanY }
      : clampCamera(camRef.current.x, camRef.current.y, nextScale);

    camRef.current = { ...nextPos, scale: nextScale };
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: nextScale,
        useNativeDriver: true,
        friction: 7,
      }),
      Animated.spring(panAnim, {
        toValue: nextPos,
        useNativeDriver: true,
        friction: 7,
      }),
    ]).start();
  };

  const siloUsed = getSiloUsedCount(inventory);
  const barnUsed = getBarnUsedCount(inventory);

  const deliverableOrderCount = useMemo(() => {
    return orders.filter(
      (o) =>
        (!o.cooldown_until ||
          new Date(o.cooldown_until).getTime() <= nowMs) &&
        o.items.length > 0 &&
        o.items.every(
          (req) =>
            getInventoryQty(inventory, req.itemType, req.itemId) >= req.quantity
        )
    ).length;
  }, [inventory, nowMs, orders]);

  const getMachineBadge = (id: MachineId) => {
    const row = machines.find((m) => m.machine_id === id);
    if (!row) return null;
    const norm = normalizeMachineState(row, nowMs);
    if (norm.completed.length > 0) {
      return { text: `✨ ${norm.completed.length} Siap!`, color: '#2E9E4F' };
    }
    if (norm.activeQueue.length > 0) {
      return { text: `⚙️ ${norm.activeQueue.length} Olah`, color: '#D9822B' };
    }
    return null;
  };

  const plotMap = useMemo(() => {
    const m = new Map<number, GardenPlotRow>();
    for (const p of plots) m.set(p.plot_index, p);
    return m;
  }, [plots]);

  return (
    <View
      ref={containerRef}
      onLayout={refreshContainerMeasure}
      style={styles.viewport}
      {...panResponder.panHandlers}
    >
      <Animated.View
        style={[
          styles.worldCanvas,
          {
            transform: [
              { translateX: panAnim.x },
              { translateY: panAnim.y },
              { scale: scaleAnim },
            ],
          },
        ]}
      >
        {/* === LATAR PETA ISOMETRIK 2.5D (PADANG RUMPUT, SUNGAI, JALAN TANAH, PAGAR & POHON) === */}
        <Svg
          width={WORLD_WIDTH}
          height={WORLD_HEIGHT}
          viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
          style={StyleSheet.absoluteFill}
        >
          {/* Padang rumput hangat bergaya Hay Day */}
          <Rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill="#9FD36A" />

          {/* Pola lembut petak padang isometrik */}
          <Polygon
            points="595,280 910,450 595,635 285,450"
            fill="#93C95E"
            opacity={0.7}
          />
          <Ellipse cx={540} cy={220} rx={360} ry={120} fill="#A9DC75" opacity={0.65} />

          {/* Sungai berkelok & kolam sejuk di tepi timur/selatan */}
          <Path
            d="M 1120 0 Q 1190 210 1235 420 Q 1270 670 1040 850 Q 860 950 690 960 L 1320 960 L 1320 0 Z"
            fill="#69C3E8"
          />
          <Path
            d="M 1145 0 Q 1210 215 1255 425 Q 1285 675 1065 860"
            stroke="#9BE0FA"
            strokeWidth={10}
            fill="none"
            opacity={0.65}
          />
          {/* Daun teratai di kolam */}
          <Ellipse cx={1165} cy={760} rx={18} ry={9} fill="#5BB450" />
          <Ellipse cx={1205} cy={790} rx={14} ry={7} fill="#6BC75E" />

          {/* Jalan raya desa depan Kios Tepi Jalan */}
          <Path
            d="M 0 790 Q 420 875 940 960 L 0 960 Z"
            fill="#DFBE8B"
          />
          <Path
            d="M 0 790 Q 420 875 940 960"
            stroke="#C79F67"
            strokeWidth={6}
            fill="none"
          />

          {/* Jalan setapak tanah penghubung bangunan & ladang */}
          <Path
            d="M 255 290 Q 400 305 565 270 Q 740 250 885 305 Q 1005 360 1040 500 Q 980 650 890 715"
            stroke="#E5C693"
            strokeWidth={34}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M 380 300 Q 320 480 325 650 Q 375 745 460 795"
            stroke="#E5C693"
            strokeWidth={32}
            strokeLinecap="round"
            fill="none"
          />

          {/* Pagar kayu isometrik mengelilingi kebun */}
          {[
            [320, 380, 535, 265],
            [655, 265, 865, 380],
            [865, 530, 645, 655],
          ].map(([x1, y1, x2, y2], idx) => (
            <G key={`fence_${idx}`}>
              <Line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#8D5B32"
                strokeWidth={5}
                strokeLinecap="round"
              />
              <Line
                x1={x1}
                y1={y1 + 9}
                x2={x2}
                y2={y2 + 9}
                stroke="#A87042"
                strokeWidth={4}
                strokeLinecap="round"
              />
            </G>
          ))}

          {/* Pepohonan rindang dekoratif di tepian lembah */}
          {[
            [95, 130, 1.1],
            [135, 420, 1.0],
            [115, 660, 1.15],
            [355, 95, 0.95],
            [780, 95, 1.05],
            [1045, 145, 1.1],
            [755, 815, 1.0],
          ].map(([tx, ty, sc], idx) => (
            <G
              key={`tree_${idx}`}
              transform={`translate(${tx}, ${ty}) scale(${sc})`}
            >
              <Ellipse cx={0} cy={38} rx={28} ry={10} fill="rgba(45,74,27,0.22)" />
              <Rect x={-7} y={10} width={14} height={28} rx={4} fill="#8B5A2B" />
              <Circle cx={0} cy={-4} r={26} fill="#4FA343" />
              <Circle cx={-14} cy={4} r={19} fill="#5DB84E" />
              <Circle cx={14} cy={4} r={18} fill="#45933A" />
              <Circle cx={-5} cy={-14} r={16} fill="#72CC60" />
            </G>
          ))}
        </Svg>

        {/* === BANGUNAN KEBUN & MESIN PRODUKSI === */}
        {/* 1. Rumah Kayu Bersama */}
        <Pressable
          onPress={() => onOpenShopTab('house')}
          style={[styles.buildingNode, { left: 145, top: 120 }]}
        >
          <Image
            source={require('../../../assets/garden/house.png')}
            style={{ width: 146, height: 146 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>🏡 Rumah Kita</Text>
          </View>
        </Pressable>

        {/* 2. Red Barn */}
        <Pressable
          onPress={() => onOpenShopTab('silo_barn')}
          style={[styles.buildingNode, { left: 415, top: 88 }]}
        >
          <Image
            source={require('../../../assets/garden/barn.png')}
            style={{ width: 136, height: 136 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🏚️ Barn {barnUsed}/{state.barn_capacity ?? 50}
            </Text>
          </View>
        </Pressable>

        {/* 3. Wooden Silo */}
        <Pressable
          onPress={() => onOpenShopTab('silo_barn')}
          style={[styles.buildingNode, { left: 598, top: 76 }]}
        >
          <Image
            source={require('../../../assets/garden/silo.png')}
            style={{ width: 98, height: 146 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🌾 Silo {siloUsed}/{state.silo_capacity ?? 50}
            </Text>
          </View>
        </Pressable>

        {/* 4. Bakery */}
        <Pressable
          onPress={() => onOpenMachine('bakery')}
          style={[styles.buildingNode, { left: 825, top: 126 }]}
        >
          {(() => {
            const b = getMachineBadge('bakery');
            return b ? (
              <View style={[styles.statusFloatBadge, { backgroundColor: b.color }]}>
                <Text style={styles.statusFloatText}>{b.text}</Text>
              </View>
            ) : null;
          })()}
          <Image
            source={require('../../../assets/garden/bakery.png')}
            style={{ width: 134, height: 142 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>🥖 Bakery</Text>
          </View>
        </Pressable>

        {/* 5. Feed Mill */}
        <Pressable
          onPress={() => onOpenMachine('feed_mill')}
          style={[styles.buildingNode, { left: 995, top: 285 }]}
        >
          {(() => {
            const b = getMachineBadge('feed_mill');
            return b ? (
              <View style={[styles.statusFloatBadge, { backgroundColor: b.color }]}>
                <Text style={styles.statusFloatText}>{b.text}</Text>
              </View>
            ) : null;
          })()}
          <IsoMachineBuildingSvg machineId="feed_mill" />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>🌾 Feed Mill</Text>
          </View>
        </Pressable>

        {/* 6. Dairy */}
        <Pressable
          onPress={() => onOpenMachine('dairy')}
          style={[styles.buildingNode, { left: 1020, top: 465 }]}
        >
          {(() => {
            const b = getMachineBadge('dairy');
            return b ? (
              <View style={[styles.statusFloatBadge, { backgroundColor: b.color }]}>
                <Text style={styles.statusFloatText}>{b.text}</Text>
              </View>
            ) : null;
          })()}
          <IsoMachineBuildingSvg machineId="dairy" />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🥛 Dairy {state.garden_level < 2 ? '(Lv.2)' : ''}
            </Text>
          </View>
        </Pressable>

        {/* 7. Sugar Mill */}
        <Pressable
          onPress={() => onOpenMachine('sugar_mill')}
          style={[styles.buildingNode, { left: 875, top: 625 }]}
        >
          {(() => {
            const b = getMachineBadge('sugar_mill');
            return b ? (
              <View style={[styles.statusFloatBadge, { backgroundColor: b.color }]}>
                <Text style={styles.statusFloatText}>{b.text}</Text>
              </View>
            ) : null;
          })()}
          <IsoMachineBuildingSvg machineId="sugar_mill" />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🍯 Sugar Mill {state.garden_level < 3 ? '(Lv.3)' : ''}
            </Text>
          </View>
        </Pressable>

        {/* 8. Papan Pesanan (Order Board) */}
        <Pressable
          onPress={onOpenOrderBoard}
          style={[styles.buildingNode, { left: 220, top: 535 }]}
        >
          {deliverableOrderCount > 0 ? (
            <View style={[styles.statusFloatBadge, { backgroundColor: '#2E9E4F' }]}>
              <Text style={styles.statusFloatText}>
                🚚 {deliverableOrderCount} Siap!
              </Text>
            </View>
          ) : null}
          <Image
            source={require('../../../assets/garden/order_board.png')}
            style={{ width: 108, height: 128 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>📋 Pesanan</Text>
          </View>
        </Pressable>

        {/* 9. Kios Tepi Jalan (Roadside Shop) */}
        <Pressable
          onPress={() => onOpenShopTab('roadside')}
          style={[styles.buildingNode, { left: 390, top: 675 }]}
        >
          {(state.roadside_slots?.length ?? 0) > 0 ? (
            <View style={[styles.statusFloatBadge, { backgroundColor: '#E15B78' }]}>
              <Text style={styles.statusFloatText}>
                🪙 {state.roadside_slots.length} Dijual
              </Text>
            </View>
          ) : null}
          <Image
            source={require('../../../assets/garden/roadside_shop.png')}
            style={{ width: 132, height: 136 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>🏪 Kios Jalan</Text>
          </View>
        </Pressable>

        {/* === GRID PLOT TANAH ISOMETRIK 4x4 (16 PLOT) === */}
        {Array.from({ length: MAX_GARDEN_PLOTS }).map((_, plotIndex) => {
          const center = getPlotIsoCenter(plotIndex);
          const unlocked = plotIndex < unlockedPlotCount;
          const plot = plotMap.get(plotIndex) ?? null;
          const seed = getSeedById(plot?.seed_id);

          const readyMs = plot?.ready_at
            ? new Date(plot.ready_at).getTime()
            : 0;
          const plantedMs = plot?.planted_at
            ? new Date(plot.planted_at).getTime()
            : 0;
          const isReady = Boolean(seed && readyMs <= nowMs);
          const progressPct =
            seed && !isReady && readyMs > plantedMs
              ? Math.min(
                  99,
                  Math.max(
                    5,
                    Math.round(
                      ((nowMs - plantedMs) /
                        Math.max(1000, readyMs - plantedMs)) *
                        100
                    )
                  )
                )
              : 0;

          const isSelected = selectedPlotIndex === plotIndex;
          const isSwept = sweptPreview.includes(plotIndex);

          if (!unlocked) {
            return (
              <View
                key={`plot_${plotIndex}`}
                pointerEvents="none"
                style={[
                  styles.lockedPlotTile,
                  {
                    left: center.x - 42,
                    top: center.y - 22,
                    zIndex: 10 + Math.floor(center.y / 10),
                  },
                ]}
              >
                <Text style={styles.lockedPlotText}>🔒 #{plotIndex + 1}</Text>
              </View>
            );
          }

          const useNativeSprite =
            isReady &&
            (seed?.id === 'wheat' ||
              seed?.id === 'carrot' ||
              seed?.id === 'strawberry');

          const spriteSource =
            useNativeSprite && seed?.id === 'wheat'
              ? require('../../../assets/garden/plot_wheat.png')
              : useNativeSprite && seed?.id === 'carrot'
                ? require('../../../assets/garden/plot_carrot.png')
                : useNativeSprite && seed?.id === 'strawberry'
                  ? require('../../../assets/garden/plot_strawberry.png')
                  : require('../../../assets/garden/plot_empty.png');

          return (
            <Pressable
              key={`plot_${plotIndex}`}
              onPress={() => {
                if (!activeBrush) {
                  onTapPlot(plotIndex);
                }
              }}
              style={[
                styles.plotTileWrap,
                {
                  left: center.x - 58,
                  top: center.y - 44,
                  zIndex: 10 + Math.floor(center.y / 8),
                },
                (isSelected || isSwept) && styles.plotTileHighlighted,
              ]}
            >
              <Image
                source={spriteSource}
                style={[
                  styles.plotSprite,
                  useNativeSprite && styles.plotSpriteTall,
                ]}
                resizeMode="contain"
              />

              {seed && !useNativeSprite ? (
                <CustomIsoCropSvg seedId={seed.id} isMature={isReady} />
              ) : null}

              {isReady && seed ? (
                <View style={styles.readySparkleBadge}>
                  <Text style={styles.readySparkleText}>{seed.emoji} ✨</Text>
                </View>
              ) : seed ? (
                <View style={styles.growProgressBadge}>
                  <Text style={styles.growProgressText}>
                    {plot?.last_watered_at ? '💧 ' : ''}
                    {progressPct}%
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}

        {/* === KARAKTER BERUANG BOBA BERJALAN BEBAS === */}
        <BobaCharacter
          outfit={bobaOutfit}
          ownerLabel={bobaOwnerLabel}
          onPress={() => onOpenShopTab('boba')}
        />

        {/* === PARTIKEL POP ANIMASI (+XP / +PANEN -> SILO / SIRAM) === */}
        {particles.map((pt) => (
          <FloatingParticleItem key={pt.id} item={pt} />
        ))}
      </Animated.View>

      {/* Kontrol Zoom Cepat 1-Tangan */}
      <View style={styles.zoomControls}>
        <Pressable onPress={() => adjustZoom(0.16)} style={styles.zoomBtn}>
          <Ionicons name="add" size={18} color="#5B371D" />
        </Pressable>
        <Pressable onPress={() => adjustZoom(-0.16)} style={styles.zoomBtn}>
          <Ionicons name="remove" size={18} color="#5B371D" />
        </Pressable>
        <Pressable onPress={() => adjustZoom(0, true)} style={styles.zoomBtn}>
          <Ionicons name="locate-outline" size={17} color="#5B371D" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    backgroundColor: '#8BC558',
    overflow: 'hidden',
  },
  worldCanvas: {
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
  },
  buildingNode: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 25,
  },
  buildingLabel: {
    marginTop: -6,
    backgroundColor: 'rgba(67, 40, 22, 0.86)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#E8C38E',
  },
  buildingLabelText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFF9EC',
  },
  statusFloatBadge: {
    marginBottom: -4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    zIndex: 30,
  },
  statusFloatText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  plotTileWrap: {
    position: 'absolute',
    width: 116,
    height: 86,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  plotTileHighlighted: {
    transform: [{ scale: 1.07 }],
  },
  plotSprite: {
    width: 114,
    height: 74,
  },
  plotSpriteTall: {
    height: 86,
  },
  svgCropOverlay: {
    position: 'absolute',
    bottom: 12,
  },
  readySparkleBadge: {
    position: 'absolute',
    top: 2,
    backgroundColor: 'rgba(255, 248, 220, 0.92)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#E6A832',
  },
  readySparkleText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#7C4D12',
  },
  growProgressBadge: {
    position: 'absolute',
    bottom: 6,
    backgroundColor: 'rgba(54, 34, 18, 0.78)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 99,
  },
  growProgressText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFF7E5',
  },
  lockedPlotTile: {
    position: 'absolute',
    width: 84,
    height: 44,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(92, 62, 34, 0.42)',
    backgroundColor: 'rgba(122, 178, 72, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedPlotText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#4F3920',
  },
  particleWrap: {
    position: 'absolute',
    width: 120,
    alignItems: 'center',
    zIndex: 90,
  },
  particlePill: {
    backgroundColor: 'rgba(255, 252, 242, 0.95)',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 99,
    borderWidth: 1.5,
  },
  particleText: {
    fontSize: 11.5,
    fontWeight: '900',
  },
  zoomControls: {
    position: 'absolute',
    right: 12,
    top: 96,
    gap: 7,
    zIndex: 55,
  },
  zoomBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 249, 236, 0.92)',
    borderWidth: 1.5,
    borderColor: '#D6A77A',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
