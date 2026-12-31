import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Polygon,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

export type UnoBaseColor = 'R' | 'G' | 'B' | 'Y';
export type UnoCardColor = UnoBaseColor | 'W';
export type UnoCardValue =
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
  | 'PLUS2'
  | 'WILD'
  | 'PLUS3'
  | 'PLUS4';

export interface UnoCardItem {
  id: string;
  color: UnoCardColor;
  value: UnoCardValue;
}

export const UNO_COLOR_PALETTE: Record<
  UnoCardColor,
  { main: string; dark: string; label: string }
> = {
  R: { main: '#E52521', dark: '#B31512', label: 'Merah' },
  B: { main: '#0C76DC', dark: '#07529E', label: 'Biru' },
  G: { main: '#25A63A', dark: '#177827', label: 'Hijau' },
  Y: { main: '#EEA800', dark: '#C28200', label: 'Kuning' },
  W: { main: '#1B1F29', dark: '#0E1117', label: 'Hitam' },
};

export type UnoCardSize = 'sm' | 'md' | 'lg';

const SIZE_DIMS: Record<UnoCardSize, { w: number; h: number }> = {
  sm: { w: 48, h: 72 },
  md: { w: 72, h: 108 },
  lg: { w: 84, h: 126 },
};

interface UnoCardProps {
  card?: UnoCardItem;
  variant?: 'face' | 'back';
  size?: UnoCardSize;
  playable?: boolean;
  dimmed?: boolean;
}

function getCornerLabel(val: UnoCardValue): string {
  if (val === 'SKIP') return '⊘';
  if (val === 'REVERSE') return '⇄';
  if (val === 'PLUS2') return '+2';
  if (val === 'PLUS3') return '+3';
  if (val === 'PLUS4') return '+4';
  if (val === 'WILD') return 'W';
  return val;
}

export function UnoCard({
  card,
  variant = 'face',
  size = 'md',
  playable = false,
  dimmed = false,
}: UnoCardProps) {
  const { w, h } = SIZE_DIMS[size];

  // === PUNGGUNG KARTU HITAM KARBON + EMBLEM BELAH KETUPAT 4 WARNA ===
  if (variant === 'back' || !card) {
    return (
      <View style={[styles.shadowBox, { width: w, height: h }]}>
        <Svg width={w} height={h} viewBox="0 0 100 150">
          {/* Border putih tebal */}
          <Rect
            x={2}
            y={2}
            width={96}
            height={146}
            rx={16}
            fill="#FFFFFF"
          />
          {/* Bodi hitam karbon */}
          <Rect
            x={8}
            y={8}
            width={84}
            height={134}
            rx={11}
            fill="#171A22"
          />
          {/* Kilau tekstur karbon diagonal halus */}
          <Polygon points="8,36 44,8 64,8 8,54" fill="#222733" />
          <Polygon points="92,114 56,142 36,142 92,96" fill="#222733" />

          {/* Bingkai putih belah ketupat tengah */}
          <Polygon
            points="50,34 83,75 50,116 17,75"
            fill="#FFFFFF"
          />
          {/* 4 Sub-belah ketupat warna (Merah, Biru, Kuning, Hijau) */}
          {/* Atas: Merah */}
          <Polygon points="50,39 64,57 50,74 36,57" fill="#E52521" />
          {/* Kanan: Biru */}
          <Polygon points="65,58 78,75 65,92 51,75" fill="#0C76DC" />
          {/* Bawah: Hijau */}
          <Polygon points="50,76 64,93 50,111 36,93" fill="#25A63A" />
          {/* Kiri: Kuning */}
          <Polygon points="35,58 49,75 35,92 22,75" fill="#F2B400" />
        </Svg>
      </View>
    );
  }

  const palette = UNO_COLOR_PALETTE[card.color] ?? UNO_COLOR_PALETTE.W;
  const corner = getCornerLabel(card.value);
  const isWildFamily =
    card.color === 'W' ||
    card.value === 'WILD' ||
    card.value === 'PLUS3' ||
    card.value === 'PLUS4';

  return (
    <View
      style={[
        styles.shadowBox,
        { width: w, height: h },
        playable && styles.playableGlow,
        dimmed && styles.dimmedCard,
      ]}
    >
      <Svg width={w} height={h} viewBox="0 0 100 150">
        {/* Border putih tebal */}
        <Rect x={2} y={2} width={96} height={146} rx={16} fill="#FFFFFF" />

        {/* Warna dasar kartu */}
        <Rect x={8} y={8} width={84} height={134} rx={11} fill={palette.main} />

        {/* Aksen kedalaman sudut halus */}
        <Path
          d="M 8 20 Q 50 32 92 20 L 92 131 Q 92 142 81 142 L 19 142 Q 8 142 8 131 Z"
          fill={palette.dark}
          opacity={0.18}
        />

        {/* Belah ketupat putih besar di tengah (ciri khas 4 Colors / unoonline.co) */}
        <Polygon
          points="50,30 85,75 50,120 15,75"
          fill="#FFFFFF"
        />

        {/* Indeks sudut kiri atas */}
        <SvgText
          x={15}
          y={28}
          fill="#FFFFFF"
          fontSize={corner.length > 1 ? 16 : 19}
          fontWeight="900"
        >
          {corner}
        </SvgText>

        {/* Indeks sudut kanan bawah (terbalik 180 derajat) */}
        <G transform="translate(85, 122) rotate(180)">
          <SvgText
            x={0}
            y={0}
            fill="#FFFFFF"
            fontSize={corner.length > 1 ? 16 : 19}
            fontWeight="900"
          >
            {corner}
          </SvgText>
        </G>

        {/* === SIMBOL TENGAH DI DALAM BELAH KETUPAT PUTIH === */}
        {card.value === 'SKIP' ? (
          <G>
            <Circle
              cx={50}
              cy={75}
              r={18}
              stroke={palette.main}
              strokeWidth={6}
              fill="none"
            />
            <Line
              x1={37}
              y1={62}
              x2={63}
              y2={88}
              stroke={palette.main}
              strokeWidth={6}
              strokeLinecap="round"
            />
          </G>
        ) : card.value === 'REVERSE' ? (
          <G>
            <Path
              d="M 38 71 L 56 57 L 56 65 L 65 65 L 65 73 L 48 73"
              fill={palette.main}
            />
            <Path
              d="M 62 79 L 44 93 L 44 85 L 35 85 L 35 77 L 52 77"
              fill={palette.main}
            />
          </G>
        ) : card.value === 'PLUS2' ? (
          <G>
            {/* Dua kartu mini bertumpuk di tengah */}
            <Rect
              x={34}
              y={59}
              width={18}
              height={26}
              rx={3}
              fill={palette.main}
              stroke="#FFFFFF"
              strokeWidth={2}
            />
            <Rect
              x={47}
              y={53}
              width={18}
              height={26}
              rx={3}
              fill={palette.main}
              stroke="#FFFFFF"
              strokeWidth={2}
            />
            <SvgText
              x={50}
              y={101}
              fill={palette.main}
              fontSize={18}
              fontWeight="900"
              textAnchor="middle"
            >
              +2
            </SvgText>
          </G>
        ) : isWildFamily ? (
          <G>
            {card.value === 'WILD' ? (
              <>
                <Polygon points="50,43 63,59 50,74 37,59" fill="#E52521" />
                <Polygon points="64,60 76,75 64,90 51,75" fill="#0C76DC" />
                <Polygon points="50,76 63,91 50,107 37,91" fill="#25A63A" />
                <Polygon points="36,60 49,75 36,90 24,75" fill="#F2B400" />
              </>
            ) : (
              <>
                {/* Kipas 4 kartu warna + angka +3/+4 */}
                <Rect
                  x={29}
                  y={58}
                  width={15}
                  height={22}
                  rx={2.5}
                  fill="#E52521"
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
                <Rect
                  x={38}
                  y={53}
                  width={15}
                  height={22}
                  rx={2.5}
                  fill="#0C76DC"
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
                <Rect
                  x={47}
                  y={56}
                  width={15}
                  height={22}
                  rx={2.5}
                  fill="#25A63A"
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
                <Rect
                  x={55}
                  y={61}
                  width={15}
                  height={22}
                  rx={2.5}
                  fill="#F2B400"
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
                <SvgText
                  x={50}
                  y={102}
                  fill="#1B1F29"
                  fontSize={19}
                  fontWeight="900"
                  textAnchor="middle"
                >
                  {card.value === 'PLUS3' ? '+3' : '+4'}
                </SvgText>
              </>
            )}
          </G>
        ) : (
          <G>
            {/* Bayangan angka halus */}
            <SvgText
              x={51.5}
              y={89.5}
              fill="rgba(0,0,0,0.16)"
              fontSize={40}
              fontWeight="900"
              textAnchor="middle"
            >
              {card.value}
            </SvgText>
            <SvgText
              x={50}
              y={88}
              fill={palette.main}
              fontSize={40}
              fontWeight="900"
              textAnchor="middle"
            >
              {card.value}
            </SvgText>
            {(card.value === '6' || card.value === '9') && (
              <Line
                x1={40}
                y1={94}
                x2={60}
                y2={94}
                stroke={palette.main}
                strokeWidth={3.5}
                strokeLinecap="round"
              />
            )}
          </G>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  shadowBox: {
    shadowColor: '#020B16',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.38,
    shadowRadius: 6,
    elevation: 5,
  },
  playableGlow: {
    shadowColor: '#7CE2FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 8,
    elevation: 8,
  },
  dimmedCard: {
    opacity: 0.6,
  },
});
