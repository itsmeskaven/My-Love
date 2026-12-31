import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getBobaSprite } from './gardenSprites';

interface BobaCharacterProps {
  outfitId: string;
  onPress: () => void;
}

interface ObstacleRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

// Zona terlarang (Bangunan, Kandang, & Sungai) dengan margin aman kaki Boba
const BUILDING_OBSTACLES: ObstacleRect[] = [
  { minX: 115, maxX: 330, minY: 75, maxY: 270 }, // Rumah Utama
  { minX: 390, maxX: 575, minY: 60, maxY: 245 }, // Barn
  { minX: 575, maxX: 720, minY: 55, maxY: 242 }, // Silo
  { minX: 755, maxX: 925, minY: 75, maxY: 255 }, // Feed Mill
  { minX: 935, maxX: 1110, minY: 125, maxY: 298 }, // Bakery
  { minX: 85, maxX: 298, minY: 315, maxY: 482 }, // Kandang Ayam
  { minX: 85, maxX: 298, minY: 498, maxY: 658 }, // Kandang Sapi
  { minX: 940, maxX: 1135, minY: 335, maxY: 508 }, // Dairy
  { minX: 915, maxX: 1115, minY: 520, maxY: 695 }, // Sugar Mill
  { minX: 290, maxX: 432, minY: 655, maxY: 798 }, // Papan Pesanan
  { minX: 470, maxX: 645, minY: 695, maxY: 855 }, // Kios Tepi Jalan
];

/**
 * Validasi titik jalan Boba: hanya boleh di jalur tanah & rumput kosong.
 * Menghindari belah ketupat plot tanaman 4x4, seluruh bangunan/kandang, & sungai.
 */
export function isPointWalkable(x: number, y: number): boolean {
  // Batas tepi peta & sungai timur
  if (x < 285 || x > 915 || y < 270 || y > 688) {
    return false;
  }

  // Belah ketupat area Plot Tanaman 4x4 (pusat 610, 513 dengan buffer aman)
  const plotDiamondNorm =
    Math.abs(x - 610) / 252 + Math.abs(y - 513) / 148;
  if (plotDiamondNorm < 1.0) {
    return false;
  }

  // Cek tabrakan terhadap setiap kotak bangunan & kandang
  for (const obs of BUILDING_OBSTACLES) {
    if (
      x >= obs.minX &&
      x <= obs.maxX &&
      y >= obs.minY &&
      y <= obs.maxY
    ) {
      return false;
    }
  }

  return true;
}

function isSegmentWalkable(
  from: { x: number; y: number },
  to: { x: number; y: number }
): boolean {
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = from.x + (to.x - from.x) * t;
    const py = from.y + (to.y - from.y) * t;
    if (!isPointWalkable(px, py)) return false;
  }
  return true;
}

// Jaringan titik jalur tanah melingkari kebun (terhubung berurutan tanpa memotong plot)
const PATH_NODES: Array<{ x: number; y: number; neighbors: number[] }> = [
  { x: 345, y: 305, neighbors: [1, 7] }, // 0: Sudut Barat-Utara (dekat Rumah & Kandang Ayam)
  { x: 485, y: 295, neighbors: [0, 2] }, // 1: Jalur depan Barn
  { x: 635, y: 295, neighbors: [1, 3] }, // 2: Jalur depan Silo
  { x: 785, y: 302, neighbors: [2, 4] }, // 3: Jalur depan Feed Mill
  { x: 882, y: 345, neighbors: [3, 5] }, // 4: Sudut Timur-Utara (antara Bakery & Dairy)
  { x: 885, y: 505, neighbors: [4, 6] }, // 5: Jalur Timur (samping Dairy & Sugar Mill)
  { x: 765, y: 655, neighbors: [5, 8] }, // 6: Jalur Tenggara
  { x: 340, y: 475, neighbors: [0, 9] }, // 7: Jalur Barat (antara Kandang Ayam & Sapi)
  { x: 565, y: 668, neighbors: [6, 9] }, // 8: Jalur Selatan (antara Ladang & Kios)
  { x: 350, y: 618, neighbors: [7, 8] }, // 9: Sudut Barat-Selatan (dekat Kandang Sapi & Pesanan)
];

const BOBA_CHATS = [
  'Gandumnya segar! 🌾',
  'Cek ayam & sapi yuk~ 🐣',
  'Susu segarnya siap! 🥛',
  'Kebun kita rapi! 💕',
];

export function BobaCharacter({ outfitId, onPress }: BobaCharacterProps) {
  const startNode = PATH_NODES[0];
  const pos = useRef(
    new Animated.ValueXY({ x: startNode.x, y: startNode.y })
  ).current;
  const bobAnim = useRef(new Animated.Value(0)).current;

  const currentNodeIdxRef = useRef<number>(0);
  const currentPosRef = useRef({ x: startNode.x, y: startNode.y });

  const [facingLeft, setFacingLeft] = useState(false);
  const [isWalking, setIsWalking] = useState(true);
  const [depthZ, setDepthZ] = useState<number>(() => Math.round(startNode.y));
  const [bubble, setBubble] = useState<string | null>(null);

  // Sinkronisasi zIndex dinamis sesuai posisi Y kaki Boba
  useEffect(() => {
    const subId = pos.y.addListener(({ value }) => {
      const nextZ = Math.max(10, Math.round(value));
      setDepthZ((prev) => (Math.abs(prev - nextZ) >= 4 ? nextZ : prev));
    });
    return () => {
      pos.y.removeListener(subId);
    };
  }, [pos.y]);

  // Animasi langkah kaki halus
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bobAnim, {
          toValue: -5,
          duration: 320,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bobAnim, {
          toValue: 0,
          duration: 320,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bobAnim]);

  // AI Pathfinding hanya melewati graf segmen walkable
  useEffect(() => {
    let cancelled = false;
    let pauseTimer: ReturnType<typeof setTimeout> | null = null;

    const stepToNextNode = () => {
      if (cancelled) return;
      const curNode = PATH_NODES[currentNodeIdxRef.current] ?? PATH_NODES[0];
      const validNeighbors = curNode.neighbors.filter((nIdx) => {
        const candidate = PATH_NODES[nIdx];
        return (
          candidate &&
          isPointWalkable(candidate.x, candidate.y) &&
          isSegmentWalkable(currentPosRef.current, candidate)
        );
      });

      const chosenIdx =
        validNeighbors.length > 0
          ? validNeighbors[Math.floor(Math.random() * validNeighbors.length)]
          : curNode.neighbors[0] ?? 0;
      const targetNode = PATH_NODES[chosenIdx];

      const dx = targetNode.x - currentPosRef.current.x;
      const dy = targetNode.y - currentPosRef.current.y;
      const dist = Math.hypot(dx, dy);
      const duration = Math.max(2000, Math.min(5200, Math.round(dist * 18)));

      if (Math.abs(dx) > 6) {
        setFacingLeft(dx < 0);
      }
      setIsWalking(true);

      Animated.timing(pos, {
        toValue: { x: targetNode.x, y: targetNode.y },
        duration,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (cancelled || !finished) return;
        currentNodeIdxRef.current = chosenIdx;
        currentPosRef.current = { x: targetNode.x, y: targetNode.y };
        setDepthZ(Math.round(targetNode.y));
        setIsWalking(false);

        if (Math.random() < 0.35) {
          setBubble(
            BOBA_CHATS[Math.floor(Math.random() * BOBA_CHATS.length)]
          );
          setTimeout(() => {
            if (!cancelled) setBubble(null);
          }, 2600);
        }

        pauseTimer = setTimeout(
          stepToNextNode,
          1200 + Math.random() * 1600
        );
      });
    };

    stepToNextNode();

    return () => {
      cancelled = true;
      if (pauseTimer) clearTimeout(pauseTimer);
      pos.stopAnimation();
    };
  }, [pos]);

  const spriteSource = getBobaSprite(outfitId);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          zIndex: depthZ,
          transform: [{ translateX: pos.x }, { translateY: pos.y }],
        },
      ]}
    >
      <Pressable onPress={onPress} hitSlop={10} style={styles.touchBox}>
        {bubble ? (
          <View style={styles.speechBubble}>
            <Text style={styles.speechText}>{bubble}</Text>
          </View>
        ) : null}

        {/* Layer 0: Bayangan Pijakan Tanah */}
        <View style={styles.groundShadow} />

        {/* Layer 1: Sprite Karakter Boba Terintegrasi Kostum Asli */}
        <Animated.View
          style={[
            styles.characterLayerStack,
            {
              transform: [
                { translateY: isWalking ? bobAnim : 0 },
                { scaleX: facingLeft ? -1 : 1 },
              ],
            },
          ]}
        >
          <Image
            source={spriteSource}
            style={styles.bobaSprite}
            resizeMode="contain"
          />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: -42,
    top: -80,
    width: 84,
    alignItems: 'center',
  },
  touchBox: {
    alignItems: 'center',
  },
  speechBubble: {
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#D6A77A',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 2,
    minWidth: 96,
  },
  speechText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#5A3A28',
    textAlign: 'center',
  },
  groundShadow: {
    position: 'absolute',
    bottom: 3,
    width: 44,
    height: 13,
    borderRadius: 22,
    backgroundColor: 'rgba(40, 68, 24, 0.26)',
  },
  characterLayerStack: {
    width: 66,
    height: 84,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bobaSprite: {
    width: 64,
    height: 82,
  },
});
