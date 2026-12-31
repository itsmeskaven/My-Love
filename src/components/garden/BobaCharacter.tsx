import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  BOBA_OUTFITS_CATALOG,
  type BobaOutfit,
} from '@/services/gardenService';

interface BobaCharacterProps {
  outfit: BobaOutfit;
  ownerLabel: string;
  onPress: () => void;
}

const ROAM_WAYPOINTS: Array<{ x: number; y: number }> = [
  { x: 350, y: 315 }, // dekat teras Rumah Kayu
  { x: 475, y: 275 }, // halaman depan Barn
  { x: 650, y: 275 }, // dekat Silo
  { x: 800, y: 330 }, // depan Bakery
  { x: 830, y: 470 }, // jalur kanan kebun
  { x: 660, y: 615 }, // jalur bawah plot
  { x: 470, y: 645 }, // dekat Kios Tepi Jalan
  { x: 355, y: 530 }, // dekat Papan Pesanan
  { x: 420, y: 410 }, // sisi kiri ladang
];

const CUTE_QUOTES = [
  'Panen gandum yuk! 🌾',
  'Wangi roti hangat~ 🍞',
  'Kebun kita subur! 💕',
  'Cek truk pesanan! 🚚',
  'Jangan lupa siram~ 💧',
];

function findEmoji(itemId?: string | null): string | null {
  if (!itemId) return null;
  return BOBA_OUTFITS_CATALOG.find((o) => o.id === itemId)?.emoji ?? null;
}

export function BobaCharacter({
  outfit,
  ownerLabel,
  onPress,
}: BobaCharacterProps) {
  const pos = useRef(new Animated.ValueXY({ x: 420, y: 410 })).current;
  const bobAnim = useRef(new Animated.Value(0)).current;
  const currentPosRef = useRef({ x: 420, y: 410 });

  const [facingLeft, setFacingLeft] = useState(false);
  const [isWalking, setIsWalking] = useState(true);
  const [speechBubble, setSpeechBubble] = useState<string | null>(
    'Selamat datang di kebun! 🐻'
  );

  const outfitBadges = useMemo(() => {
    return {
      hat: findEmoji(outfit?.hat),
      glasses: findEmoji(outfit?.glasses),
      scarf: findEmoji(outfit?.scarf),
      shirt: findEmoji(outfit?.shirt),
      accessory: findEmoji(outfit?.accessory),
    };
  }, [outfit]);

  // Animasi memantul halus (idle/walk bobbing)
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bobAnim, {
          toValue: -7,
          duration: 360,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bobAnim, {
          toValue: 0,
          duration: 360,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bobAnim]);

  // AI Roaming bebas mengitari jalur kebun isometrik
  useEffect(() => {
    let cancelled = false;
    let pauseTimer: ReturnType<typeof setTimeout> | null = null;

    const walkNext = () => {
      if (cancelled) return;
      const target =
        ROAM_WAYPOINTS[Math.floor(Math.random() * ROAM_WAYPOINTS.length)];
      const dx = target.x - currentPosRef.current.x;
      const dy = target.y - currentPosRef.current.y;
      const dist = Math.hypot(dx, dy);
      const duration = Math.max(2200, Math.min(5600, Math.round(dist * 17)));

      if (Math.abs(dx) > 8) {
        setFacingLeft(dx < 0);
      }
      setIsWalking(true);

      Animated.timing(pos, {
        toValue: target,
        duration,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (cancelled || !finished) return;
        currentPosRef.current = target;
        setIsWalking(false);

        if (Math.random() < 0.42) {
          const quote =
            CUTE_QUOTES[Math.floor(Math.random() * CUTE_QUOTES.length)];
          setSpeechBubble(quote);
          setTimeout(() => {
            if (!cancelled) setSpeechBubble(null);
          }, 3200);
        }

        pauseTimer = setTimeout(walkNext, 1400 + Math.random() * 1800);
      });
    };

    const initialQuoteTimer = setTimeout(() => {
      if (!cancelled) setSpeechBubble(null);
    }, 3500);

    walkNext();

    return () => {
      cancelled = true;
      clearTimeout(initialQuoteTimer);
      if (pauseTimer) clearTimeout(pauseTimer);
      pos.stopAnimation();
    };
  }, [pos]);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          transform: [
            { translateX: pos.x },
            { translateY: pos.y },
          ],
        },
      ]}
    >
      <Pressable onPress={onPress} style={styles.touchArea}>
        {speechBubble ? (
          <View style={styles.speechBubble}>
            <Text style={styles.speechText}>{speechBubble}</Text>
          </View>
        ) : null}

        <View style={styles.shadowOval} />

        <Animated.View
          style={[
            styles.spriteBox,
            {
              transform: [
                { translateY: isWalking ? bobAnim : 0 },
                { scaleX: facingLeft ? -1 : 1 },
              ],
            },
          ]}
        >
          <Image
            source={require('../../../assets/garden/boba.png')}
            style={styles.bobaImg}
            resizeMode="contain"
          />

          {outfitBadges.hat ? (
            <Text style={styles.badgeHat}>{outfitBadges.hat}</Text>
          ) : null}
          {outfitBadges.glasses ? (
            <Text style={styles.badgeGlasses}>{outfitBadges.glasses}</Text>
          ) : null}
          {outfitBadges.scarf ? (
            <Text style={styles.badgeScarf}>{outfitBadges.scarf}</Text>
          ) : null}
          {outfitBadges.shirt ? (
            <Text style={styles.badgeShirt}>{outfitBadges.shirt}</Text>
          ) : null}
          {outfitBadges.accessory ? (
            <Text style={styles.badgeAcc}>{outfitBadges.accessory}</Text>
          ) : null}
        </Animated.View>

        <View style={styles.nameTag}>
          <Text style={styles.nameTagText}>🐻 Boba · {ownerLabel}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: -46,
    top: -78,
    width: 110,
    alignItems: 'center',
    zIndex: 45,
  },
  touchArea: {
    alignItems: 'center',
  },
  speechBubble: {
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#D6A77A',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 3,
    maxWidth: 138,
    shadowColor: '#3B2B2E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 3,
  },
  speechText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#5A3A28',
    textAlign: 'center',
  },
  shadowOval: {
    position: 'absolute',
    bottom: 18,
    width: 48,
    height: 15,
    borderRadius: 24,
    backgroundColor: 'rgba(46, 74, 31, 0.24)',
  },
  spriteBox: {
    width: 74,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bobaImg: {
    width: 72,
    height: 90,
  },
  badgeHat: {
    position: 'absolute',
    top: -8,
    fontSize: 18,
  },
  badgeGlasses: {
    position: 'absolute',
    top: 23,
    fontSize: 14,
  },
  badgeScarf: {
    position: 'absolute',
    top: 40,
    fontSize: 15,
  },
  badgeShirt: {
    position: 'absolute',
    bottom: 16,
    right: 6,
    fontSize: 14,
  },
  badgeAcc: {
    position: 'absolute',
    bottom: 22,
    left: 0,
    fontSize: 17,
  },
  nameTag: {
    marginTop: 1,
    backgroundColor: 'rgba(65, 42, 27, 0.82)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  nameTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FFF8EB',
  },
});
