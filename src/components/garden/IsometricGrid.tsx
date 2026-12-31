import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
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
import {
  ANIMAL_SPRITES,
  CROP_MATURE_SPRITES,
  MACHINE_SPRITES,
  PLOT_EMPTY_SPRITE,
  SPECIAL_BUILDING_SPRITES,
  getBarnSprite,
  getHouseSprite,
  getSiloSprite,
} from './gardenSprites';
import type { ActiveFarmBrush } from './PlantMenuBubble';
import type { ShopModalTab } from './ShopModal';
import {
  computeEffectiveBarnCapacity,
  computeEffectiveSiloCapacity,
  getAnimalLiveStatus,
  getBarnUsedCount,
  getInventoryQty,
  getSeedById,
  getSiloUsedCount,
  normalizeMachineState,
  type AnimalType,
  type GardenAnimalRow,
  type GardenInventoryRow,
  type GardenMachineRow,
  type GardenOrderRow,
  type GardenPlotRow,
  type GardenStateRow,
  type MachineId,
  type UpgradeableBuildingType,
} from '@/services/gardenService';

export const WORLD_WIDTH = 1360;
export const WORLD_HEIGHT = 960;

const PLOT_COLS = 4;
const PLOT_ORIGIN_X = 610;
const PLOT_ORIGIN_Y = 420;
const TILE_W = 114;
const TILE_H = 62;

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
  animals: GardenAnimalRow[];
  unlockedPlotCount: number;
  selectedPlotIndex: number | null;
  activeBrush: ActiveFarmBrush;
  nowMs: number;
  particles: PopParticle[];
  onTapPlot: (plotIndex: number) => void;
  onBrushSweepPlots: (plotIndices: number[]) => void;
  onOpenBuildingUpgrade: (building: UpgradeableBuildingType) => void;
  onOpenAnimalPen: (animalType: AnimalType) => void;
  onOpenMachine: (machineId: MachineId) => void;
  onOpenOrderBoard: () => void;
  onOpenShopTab: (tab: ShopModalTab) => void;
}

export function getPlotIsoCenter(plotIndex: number): { x: number; y: number } {
  const row = Math.floor(plotIndex / PLOT_COLS);
  const col = plotIndex % PLOT_COLS;
  const x = PLOT_ORIGIN_X + (col - row) * (TILE_W / 2);
  const y = PLOT_ORIGIN_Y + (col + row) * (TILE_H / 2);
  return { x, y };
}

function formatClockShort(remMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
    outputRange: [0, -56],
  });
  const opacity = anim.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [1, 1, 0],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particleWrap,
        {
          left: item.x - 62,
          top: item.y - 38,
          opacity,
          transform: [{ translateY }],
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
 * Tunas muda isometrik bersih di atas tanah saat tanaman sedang tumbuh.
 */
function GrowingSproutsSvg() {
  return (
    <Svg width={80} height={50} viewBox="0 0 80 50" style={styles.sproutSvg}>
      {[
        [27, 26],
        [40, 20],
        [53, 26],
        [40, 33],
      ].map(([cx, cy], idx) => (
        <G key={idx}>
          <Path
            d={`M${cx} ${cy + 6} Q${cx - 6} ${cy - 4} ${cx - 10} ${cy - 1}`}
            stroke="#3E8E32"
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d={`M${cx} ${cy + 6} Q${cx + 6} ${cy - 5} ${cx + 10} ${cy - 1}`}
            stroke="#65C750"
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
          />
        </G>
      ))}
    </Svg>
  );
}

/**
 * Radial Progress Ring + Badge Waktu (04:20) yang rapi di atas plot tumbuh.
 */
function PlotRadialTimer({
  progressRatio,
  timeText,
}: {
  progressRatio: number;
  timeText: string;
}) {
  const size = 20;
  const strokeWidth = 2.8;
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0.05, Math.min(1, progressRatio));
  const dashOffset = circ * (1 - clamped);

  return (
    <View pointerEvents="none" style={styles.radialTimerPill}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#6EE768"
          strokeWidth={strokeWidth}
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={styles.radialTimerText}>{timeText}</Text>
    </View>
  );
}

export function IsometricGrid({
  state,
  plots,
  inventory,
  machines,
  orders,
  animals,
  unlockedPlotCount,
  selectedPlotIndex,
  activeBrush,
  nowMs,
  particles,
  onTapPlot,
  onBrushSweepPlots,
  onOpenBuildingUpgrade,
  onOpenAnimalPen,
  onOpenMachine,
  onOpenOrderBoard,
  onOpenShopTab,
}: IsometricGridProps) {
  const win = Dimensions.get('window');
  const initialPanX = Math.round(win.width / 2 - PLOT_ORIGIN_X * 0.9);
  const initialPanY = Math.round(win.height / 2 - PLOT_ORIGIN_Y * 0.9 - 10);

  const panAnim = useRef(
    new Animated.ValueXY({ x: initialPanX, y: initialPanY })
  ).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const readyFloatAnim = useRef(new Animated.Value(0)).current;

  const camRef = useRef({
    x: initialPanX,
    y: initialPanY,
    scale: 0.9,
  });
  const gestureStartRef = useRef({
    x: initialPanX,
    y: initialPanY,
    scale: 0.9,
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

  // Animasi ikon melayang saat tanaman siap panen
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(readyFloatAnim, {
          toValue: -6,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(readyFloatAnim, {
          toValue: 0,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [readyFloatAnim]);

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

  /**
   * Diamond Hitbox presisi & responsif untuk Tap/Drag di grid isometrik.
   */
  const hitTestPlotAtPageCoord = useCallback(
    (pageX: number, pageY: number): number | null => {
      const localX = pageX - containerWinOffset.current.x;
      const localY = pageY - containerWinOffset.current.y;
      const wx = (localX - camRef.current.x) / camRef.current.scale;
      const wy = (localY - camRef.current.y) / camRef.current.scale;

      let bestIdx: number | null = null;
      let bestScore = 1.18;
      for (let i = 0; i < unlockedCountRef.current; i++) {
        const c = getPlotIsoCenter(i);
        const diamondScore =
          Math.abs(wx - c.x) / (TILE_W * 0.6) +
          Math.abs(wy - c.y) / (TILE_H * 0.72);
        if (diamondScore < bestScore) {
          bestScore = diamondScore;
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
          return Math.hypot(gs.dx, gs.dy) > 7;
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
                0.56,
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
      ? 0.9
      : Math.max(0.56, Math.min(1.42, camRef.current.scale + delta));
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
  const siloCap = computeEffectiveSiloCapacity(state);
  const barnCap = computeEffectiveBarnCapacity(state);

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
      return { text: `✨ ${norm.completed.length}`, color: '#2E9E4F' };
    }
    if (norm.activeQueue.length > 0) {
      return { text: `⚙️ ${norm.activeQueue.length}`, color: '#D9822B' };
    }
    return null;
  };

  const chickens = useMemo(
    () => animals.filter((a) => a.animal_type === 'CHICKEN'),
    [animals]
  );
  const cows = useMemo(
    () => animals.filter((a) => a.animal_type === 'COW'),
    [animals]
  );

  const chickenReadyCount = chickens.filter(
    (a) => getAnimalLiveStatus(a, nowMs) === 'PRODUCT_READY'
  ).length;
  const cowReadyCount = cows.filter(
    (a) => getAnimalLiveStatus(a, nowMs) === 'PRODUCT_READY'
  ).length;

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
        {/* === LATAR PADANG RUMPUT ISOMETRIK, JALUR TANAH MELINGKAR, SUNGAI & PEPOHONAN === */}
        <Svg
          width={WORLD_WIDTH}
          height={WORLD_HEIGHT}
          viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
          style={StyleSheet.absoluteFill}
        >
          <Rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill="#9FD36A" />

          {/* Hamparan rumput lembut ladang tengah */}
          <Polygon
            points="610,335 880,490 610,650 340,490"
            fill="#93C95E"
            opacity={0.72}
          />

          {/* Sungai timur yang jernih */}
          <Path
            d="M 1185 0 Q 1245 240 1275 470 Q 1300 710 1120 885 L 1360 960 L 1360 0 Z"
            fill="#69C3E8"
          />
          <Path
            d="M 1208 0 Q 1265 245 1292 475 Q 1312 700 1145 880"
            stroke="#A0E2FA"
            strokeWidth={9}
            fill="none"
            opacity={0.65}
          />

          {/* Jalan Desa Selatan */}
          <Path
            d="M 0 805 Q 460 885 1030 960 L 0 960 Z"
            fill="#DFBE8B"
          />

          {/* Cincin Jalur Tanah tempat Boba Berjalan (sesuai PATH_NODES) */}
          <Path
            d="M 345 305 Q 485 292 635 295 Q 785 298 882 345 Q 892 430 885 505 Q 845 605 765 655 Q 665 672 565 668 Q 440 658 350 618 Q 338 545 340 475 Z"
            stroke="#E5C693"
            strokeWidth={34}
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M 565 668 L 560 760"
            stroke="#E5C693"
            strokeWidth={28}
            strokeLinecap="round"
            fill="none"
          />

          {/* Pepohonan rindang tepi kebun */}
          {[
            [75, 110, 1.05],
            [68, 430, 1.0],
            [80, 710, 1.12],
            [355, 78, 0.92],
            [1135, 115, 1.05],
            [1140, 725, 1.0],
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

        {/* === 1. RUMAH UTAMA (Lv 1-10) === */}
        <Pressable
          onPress={() => onOpenBuildingUpgrade('HOUSE')}
          style={[styles.buildingNode, { left: 145, top: 96, zIndex: 245 }]}
        >
          <Image
            source={getHouseSprite(state.house_level)}
            style={{ width: 158, height: 152 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🏡 Rumah Lv.{state.house_level}
            </Text>
          </View>
        </Pressable>

        {/* === 2. BARN (Lv 1-5) === */}
        <Pressable
          onPress={() => onOpenBuildingUpgrade('BARN')}
          style={[styles.buildingNode, { left: 412, top: 82, zIndex: 220 }]}
        >
          <Image
            source={getBarnSprite(state.barn_level)}
            style={{ width: 142, height: 138 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🏚️ Barn Lv.{state.barn_level} ({barnUsed}/{barnCap})
            </Text>
          </View>
        </Pressable>

        {/* === 3. SILO (Lv 1-5) === */}
        <Pressable
          onPress={() => onOpenBuildingUpgrade('SILO')}
          style={[styles.buildingNode, { left: 592, top: 68, zIndex: 215 }]}
        >
          <Image
            source={getSiloSprite(state.silo_level)}
            style={{ width: 108, height: 148 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🌾 Silo Lv.{state.silo_level} ({siloUsed}/{siloCap})
            </Text>
          </View>
        </Pressable>

        {/* === 4. FEED MILL === */}
        <Pressable
          onPress={() => onOpenMachine('feed_mill')}
          style={[styles.buildingNode, { left: 772, top: 88, zIndex: 230 }]}
        >
          {(() => {
            const b = getMachineBadge('feed_mill');
            return b ? (
              <View style={[styles.floatPill, { backgroundColor: b.color }]}>
                <Text style={styles.floatPillText}>{b.text}</Text>
              </View>
            ) : null;
          })()}
          <Image
            source={MACHINE_SPRITES.feed_mill}
            style={{ width: 130, height: 144 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>Feed Mill</Text>
          </View>
        </Pressable>

        {/* === 5. BAKERY === */}
        <Pressable
          onPress={() => onOpenMachine('bakery')}
          style={[styles.buildingNode, { left: 952, top: 142, zIndex: 280 }]}
        >
          {(() => {
            const b = getMachineBadge('bakery');
            return b ? (
              <View style={[styles.floatPill, { backgroundColor: b.color }]}>
                <Text style={styles.floatPillText}>{b.text}</Text>
              </View>
            ) : null;
          })()}
          <Image
            source={MACHINE_SPRITES.bakery}
            style={{ width: 134, height: 140 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>Bakery</Text>
          </View>
        </Pressable>

        {/* === 6. KANDANG AYAM (CHICKEN COOP + SPRITE ANAK/DEWASA) === */}
        <Pressable
          onPress={() => onOpenAnimalPen('CHICKEN')}
          style={[styles.buildingNode, { left: 112, top: 325, zIndex: 460 }]}
        >
          {chickenReadyCount > 0 ? (
            <View style={[styles.floatPill, { backgroundColor: '#2E9E4F' }]}>
              <Text style={styles.floatPillText}>
                🥚 {chickenReadyCount} Siap!
              </Text>
            </View>
          ) : null}
          <View style={{ width: 162, height: 138 }}>
            <Image
              source={ANIMAL_SPRITES.chicken_coop}
              style={{ width: 162, height: 138 }}
              resizeMode="contain"
            />
            {chickens.slice(0, 4).map((ch, idx) => {
              const offsets = [
                { left: 32, top: 76 },
                { left: 94, top: 82 },
                { left: 62, top: 94 },
                { left: 112, top: 62 },
              ];
              const pos = offsets[idx] ?? offsets[0];
              const isAdult = ch.stage === 'ADULT';
              return (
                <Image
                  key={ch.id}
                  source={
                    isAdult
                      ? ANIMAL_SPRITES.chicken_adult
                      : ANIMAL_SPRITES.chick_baby
                  }
                  style={{
                    position: 'absolute',
                    left: pos.left,
                    top: pos.top,
                    width: isAdult ? 32 : 24,
                    height: isAdult ? 34 : 26,
                  }}
                  resizeMode="contain"
                />
              );
            })}
          </View>
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🐔 Kandang Ayam ({chickens.length}/4)
            </Text>
          </View>
        </Pressable>

        {/* === 7. KANDANG SAPI (COW PASTURE + SPRITE ANAK/DEWASA) === */}
        <Pressable
          onPress={() => onOpenAnimalPen('COW')}
          style={[styles.buildingNode, { left: 108, top: 512, zIndex: 635 }]}
        >
          {cowReadyCount > 0 ? (
            <View style={[styles.floatPill, { backgroundColor: '#2E9E4F' }]}>
              <Text style={styles.floatPillText}>
                🥛 {cowReadyCount} Siap!
              </Text>
            </View>
          ) : null}
          <View style={{ width: 170, height: 132 }}>
            <Image
              source={ANIMAL_SPRITES.cow_pasture}
              style={{ width: 170, height: 132 }}
              resizeMode="contain"
            />
            {cows.slice(0, 4).map((cw, idx) => {
              const offsets = [
                { left: 28, top: 56 },
                { left: 88, top: 64 },
                { left: 54, top: 76 },
                { left: 106, top: 46 },
              ];
              const pos = offsets[idx] ?? offsets[0];
              const isAdult = cw.stage === 'ADULT';
              return (
                <Image
                  key={cw.id}
                  source={
                    isAdult ? ANIMAL_SPRITES.cow_adult : ANIMAL_SPRITES.calf_baby
                  }
                  style={{
                    position: 'absolute',
                    left: pos.left,
                    top: pos.top,
                    width: isAdult ? 44 : 34,
                    height: isAdult ? 38 : 30,
                  }}
                  resizeMode="contain"
                />
              );
            })}
          </View>
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              🐄 Kandang Sapi ({cows.length}/4)
            </Text>
          </View>
        </Pressable>

        {/* === 8. DAIRY === */}
        <Pressable
          onPress={() => onOpenMachine('dairy')}
          style={[styles.buildingNode, { left: 960, top: 352, zIndex: 486 }]}
        >
          {(() => {
            const b = getMachineBadge('dairy');
            return b ? (
              <View style={[styles.floatPill, { backgroundColor: b.color }]}>
                <Text style={styles.floatPillText}>{b.text}</Text>
              </View>
            ) : null;
          })()}
          <Image
            source={MACHINE_SPRITES.dairy}
            style={{ width: 146, height: 138 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>Dairy</Text>
          </View>
        </Pressable>

        {/* === 9. SUGAR MILL === */}
        <Pressable
          onPress={() => onOpenMachine('sugar_mill')}
          style={[styles.buildingNode, { left: 932, top: 536, zIndex: 675 }]}
        >
          {(() => {
            const b = getMachineBadge('sugar_mill');
            return b ? (
              <View style={[styles.floatPill, { backgroundColor: b.color }]}>
                <Text style={styles.floatPillText}>{b.text}</Text>
              </View>
            ) : null;
          })()}
          <Image
            source={MACHINE_SPRITES.sugar_mill}
            style={{ width: 144, height: 144 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>
              Sugar Mill {state.garden_level < 2 ? '(Lv.2)' : ''}
            </Text>
          </View>
        </Pressable>

        {/* === 10. PAPAN PESANAN === */}
        <Pressable
          onPress={onOpenOrderBoard}
          style={[styles.buildingNode, { left: 308, top: 658, zIndex: 780 }]}
        >
          {deliverableOrderCount > 0 ? (
            <View style={[styles.floatPill, { backgroundColor: '#2E9E4F' }]}>
              <Text style={styles.floatPillText}>
                🚚 {deliverableOrderCount}
              </Text>
            </View>
          ) : null}
          <Image
            source={SPECIAL_BUILDING_SPRITES.order_board}
            style={{ width: 106, height: 124 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>Pesanan</Text>
          </View>
        </Pressable>

        {/* === 11. KIOS TEPI JALAN === */}
        <Pressable
          onPress={() => onOpenShopTab('roadside')}
          style={[styles.buildingNode, { left: 488, top: 704, zIndex: 835 }]}
        >
          {(state.roadside_slots?.length ?? 0) > 0 ? (
            <View style={[styles.floatPill, { backgroundColor: '#E15B78' }]}>
              <Text style={styles.floatPillText}>
                🪙 {state.roadside_slots.length}
              </Text>
            </View>
          ) : null}
          <Image
            source={SPECIAL_BUILDING_SPRITES.roadside_shop}
            style={{ width: 132, height: 134 }}
            resizeMode="contain"
          />
          <View style={styles.buildingLabel}>
            <Text style={styles.buildingLabelText}>Kios Jalan</Text>
          </View>
        </Pressable>

        {/* === GRID PLOT TANAH ISOMETRIK BERSIH (TANPA TEKS LABEL #1/#2) === */}
        {Array.from({ length: unlockedPlotCount }).map((_, plotIndex) => {
          const center = getPlotIsoCenter(plotIndex);
          const plot = plotMap.get(plotIndex) ?? null;
          const seed = getSeedById(plot?.seed_id);

          const readyMs = plot?.ready_at
            ? new Date(plot.ready_at).getTime()
            : 0;
          const plantedMs = plot?.planted_at
            ? new Date(plot.planted_at).getTime()
            : 0;
          const remMs = readyMs - nowMs;
          const isReady = Boolean(seed && remMs <= 0);
          const progressRatio =
            seed && !isReady && readyMs > plantedMs
              ? Math.max(
                  0.04,
                  Math.min(
                    0.99,
                    (nowMs - plantedMs) / Math.max(1000, readyMs - plantedMs)
                  )
                )
              : 0;

          const isSelected = selectedPlotIndex === plotIndex;
          const isSwept = sweptPreview.includes(plotIndex);

          const matureSprite =
            isReady && seed ? CROP_MATURE_SPRITES[seed.id] : null;

          return (
            <Pressable
              key={`plot_${plotIndex}`}
              hitSlop={14}
              onPress={() => {
                if (!activeBrush) {
                  onTapPlot(plotIndex);
                }
              }}
              style={[
                styles.plotTileWrap,
                {
                  left: center.x - 58,
                  top: center.y - 48,
                  zIndex: Math.round(center.y),
                },
                (isSelected || isSwept) && styles.plotTileHighlighted,
              ]}
            >
              <Image
                source={matureSprite ?? PLOT_EMPTY_SPRITE}
                style={[
                  styles.plotSprite,
                  matureSprite ? styles.plotSpriteMature : null,
                ]}
                resizeMode="contain"
              />

              {seed && !isReady ? <GrowingSproutsSvg /> : null}

              {/* Radial Timer & Badge Waktu (04:20) hanya saat sedang tumbuh */}
              {seed && !isReady ? (
                <PlotRadialTimer
                  progressRatio={progressRatio}
                  timeText={formatClockShort(remMs)}
                />
              ) : null}

              {/* Ikon Panen Melayang saat Siap Panen */}
              {isReady && seed ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.readyFloatIcon,
                    { transform: [{ translateY: readyFloatAnim }] },
                  ]}
                >
                  <Text style={styles.readyFloatEmoji}>{seed.emoji}</Text>
                </Animated.View>
              ) : null}
            </Pressable>
          );
        })}

        {/* === 1 KARAKTER BOBA BERSAMA (WALKABLE PATHFINDING + DYNAMIC DEPTH Z-INDEX) === */}
        <BobaCharacter
          outfitId={state.boba_outfit}
          onPress={() => onOpenShopTab('boba')}
        />

        {/* === PARTIKEL ANIMASI POP (+XP / +PANEN) === */}
        {particles.map((pt) => (
          <FloatingParticleItem key={pt.id} item={pt} />
        ))}
      </Animated.View>

      {/* Kontrol Zoom */}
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
  },
  buildingLabel: {
    marginTop: -6,
    backgroundColor: 'rgba(62, 37, 19, 0.86)',
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#E8C38E',
  },
  buildingLabelText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFF9EC',
  },
  floatPill: {
    marginBottom: -4,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  floatPillText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  plotTileWrap: {
    position: 'absolute',
    width: 116,
    height: 92,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  plotTileHighlighted: {
    transform: [{ scale: 1.08 }],
  },
  plotSprite: {
    width: 114,
    height: 74,
  },
  plotSpriteMature: {
    width: 116,
    height: 90,
  },
  sproutSvg: {
    position: 'absolute',
    bottom: 12,
  },
  radialTimerPill: {
    position: 'absolute',
    top: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(42, 27, 15, 0.84)',
    paddingLeft: 4,
    paddingRight: 7,
    paddingVertical: 2.5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(255, 238, 204, 0.45)',
  },
  radialTimerText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#FFF9EC',
  },
  readyFloatIcon: {
    position: 'absolute',
    top: -4,
    backgroundColor: 'rgba(255, 250, 232, 0.94)',
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: '#E5A93B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyFloatEmoji: {
    fontSize: 14,
  },
  particleWrap: {
    position: 'absolute',
    width: 124,
    alignItems: 'center',
    zIndex: 1500,
  },
  particlePill: {
    backgroundColor: 'rgba(255, 252, 242, 0.96)',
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
    zIndex: 1100,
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
