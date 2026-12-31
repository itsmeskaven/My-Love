import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SEEDS_CATALOG,
  WATER_COOLDOWN_MS,
  getSeedById,
  type GardenPlotRow,
  type SeedConfig,
} from '@/services/gardenService';

export type ActiveFarmBrush =
  | { mode: 'PLANT'; seed: SeedConfig }
  | { mode: 'HARVEST' }
  | { mode: 'WATER' }
  | null;

interface PlantMenuBubbleProps {
  selectedPlotIndex: number | null;
  selectedPlot: GardenPlotRow | null;
  gardenLevel: number;
  coins: number;
  nowMs: number;
  activeBrush: ActiveFarmBrush;
  onPlantSingleAndActivateBrush: (plotIndex: number, seed: SeedConfig) => void;
  onWaterSingleAndActivateBrush: (plot: GardenPlotRow) => void;
  onHarvestSingleAndActivateBrush: (plot: GardenPlotRow) => void;
  onSelectBrush: (brush: ActiveFarmBrush) => void;
  onClosePlotBubble: () => void;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return 'Siap Panen!';
  const totalSec = Math.ceil(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}j ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}d`;
  return `${secs}d`;
}

export function PlantMenuBubble({
  selectedPlotIndex,
  selectedPlot,
  gardenLevel,
  coins,
  nowMs,
  activeBrush,
  onPlantSingleAndActivateBrush,
  onWaterSingleAndActivateBrush,
  onHarvestSingleAndActivateBrush,
  onSelectBrush,
  onClosePlotBubble,
}: PlantMenuBubbleProps) {
  if (activeBrush) {
    const label =
      activeBrush.mode === 'PLANT'
        ? `${activeBrush.seed.emoji} Mode Tanam Massal (${activeBrush.seed.name}) — Geser jari melewati plot kosong!`
        : activeBrush.mode === 'HARVEST'
          ? '镰 Mode Sabit Panen — Geser jari melewati tanaman matang!'
          : '💧 Mode Siram (-25% Waktu) — Geser jari melewati tanaman tumbuh!';

    return (
      <View style={styles.brushBanner}>
        <View style={styles.brushTextWrap}>
          <Text style={styles.brushTitle}>{label}</Text>
        </View>
        <Pressable
          onPress={() => onSelectBrush(null)}
          style={styles.brushDoneBtn}
        >
          <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
          <Text style={styles.brushDoneText}>Selesai</Text>
        </Pressable>
      </View>
    );
  }

  if (selectedPlotIndex === null) return null;

  const plantedSeed = getSeedById(selectedPlot?.seed_id);
  const readyMs = selectedPlot?.ready_at
    ? new Date(selectedPlot.ready_at).getTime()
    : 0;
  const remMs = readyMs - nowMs;
  const isReady = Boolean(plantedSeed && remMs <= 0);

  const waterWaitMin =
    selectedPlot?.last_watered_at &&
    nowMs - new Date(selectedPlot.last_watered_at).getTime() < WATER_COOLDOWN_MS
      ? Math.ceil(
          (WATER_COOLDOWN_MS -
            (nowMs - new Date(selectedPlot.last_watered_at).getTime())) /
            60_000
        )
      : 0;

  return (
    <View style={styles.floatingContainer}>
      <View style={styles.bubbleCard}>
        <View style={styles.bubbleHeader}>
          <Text style={styles.bubbleTitle}>
            {!plantedSeed
              ? `🌱 Plot #${selectedPlotIndex + 1} — Pilih Benih (Tap / Geser)`
              : `${plantedSeed.emoji} ${plantedSeed.name} (Plot #${selectedPlotIndex + 1})`}
          </Text>
          <Pressable onPress={onClosePlotBubble} hitSlop={10}>
            <Ionicons name="close-circle" size={22} color="#7C5841" />
          </Pressable>
        </View>

        {!plantedSeed ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.seedArcRow}
          >
            {SEEDS_CATALOG.map((seed) => {
              const locked = gardenLevel < seed.unlockLevel;
              const noCoins = coins < seed.seedCost;
              return (
                <Pressable
                  key={seed.id}
                  disabled={locked}
                  onPress={() =>
                    onPlantSingleAndActivateBrush(selectedPlotIndex, seed)
                  }
                  style={[
                    styles.seedOrb,
                    locked && styles.seedOrbLocked,
                    !locked && noCoins && styles.seedOrbDim,
                  ]}
                >
                  <View
                    style={[
                      styles.seedCircle,
                      { borderColor: locked ? '#C5B8AC' : seed.accentColor },
                    ]}
                  >
                    <Text style={styles.seedEmoji}>{seed.emoji}</Text>
                  </View>
                  <Text style={styles.seedName} numberOfLines={1}>
                    {seed.name}
                  </Text>
                  <Text style={styles.seedMeta}>
                    {locked
                      ? `🔒 Lv.${seed.unlockLevel}`
                      : `🪙${seed.seedCost} · ${seed.durationLabel}`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : isReady && selectedPlot ? (
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => onHarvestSingleAndActivateBrush(selectedPlot)}
              style={styles.harvestBtn}
            >
              <Text style={styles.sickleIcon}>🌾</Text>
              <View>
                <Text style={styles.harvestBtnTitle}>
                  Panen ke Silo (+{plantedSeed.harvestYield} {plantedSeed.name})
                </Text>
                <Text style={styles.harvestBtnSub}>
                  +{plantedSeed.xpReward} XP · Aktifkan Sabit Geser
                </Text>
              </View>
            </Pressable>
          </View>
        ) : selectedPlot ? (
          <View style={styles.actionRow}>
            <View style={styles.timerChip}>
              <Ionicons name="time-outline" size={18} color="#7A4D2B" />
              <Text style={styles.timerText}>{formatRemaining(remMs)}</Text>
            </View>

            <Pressable
              disabled={waterWaitMin > 0}
              onPress={() => onWaterSingleAndActivateBrush(selectedPlot)}
              style={[
                styles.waterBtn,
                waterWaitMin > 0 && styles.waterBtnDisabled,
              ]}
            >
              <Image
                source={require('../../../assets/garden/watering_can.png')}
                style={styles.wateringCanIcon}
                resizeMode="contain"
              />
              <Text style={styles.waterBtnText}>
                {waterWaitMin > 0
                  ? `Cooldown ${waterWaitMin}m`
                  : 'Siram (-25% Waktu)'}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    bottom: 92,
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 60,
  },
  bubbleCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#FFF9EC',
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 2.5,
    borderColor: '#D8A36C',
    shadowColor: '#2B1B10',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  bubbleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  bubbleTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#5B371D',
    flex: 1,
    marginRight: 8,
  },
  seedArcRow: {
    gap: 10,
    paddingHorizontal: 2,
    paddingBottom: 2,
  },
  seedOrb: {
    width: 76,
    alignItems: 'center',
    backgroundColor: '#FFFDF7',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#ECD3B3',
  },
  seedOrbLocked: {
    opacity: 0.5,
    backgroundColor: '#EFE9E1',
  },
  seedOrbDim: {
    opacity: 0.72,
  },
  seedCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    backgroundColor: '#FFF5DC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  seedEmoji: {
    fontSize: 22,
  },
  seedName: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4F311C',
  },
  seedMeta: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#8C623E',
    marginTop: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F6E7CE',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
  },
  timerText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#5B371D',
  },
  waterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2E8BC0',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  waterBtnDisabled: {
    backgroundColor: '#9BB8C9',
  },
  wateringCanIcon: {
    width: 24,
    height: 24,
  },
  waterBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  harvestBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#D9822B',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  sickleIcon: {
    fontSize: 24,
  },
  harvestBtnTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  harvestBtnSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFF4DE',
  },
  brushBanner: {
    position: 'absolute',
    bottom: 92,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(71, 43, 22, 0.94)',
    borderWidth: 2,
    borderColor: '#F3C677',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    zIndex: 65,
    gap: 10,
  },
  brushTextWrap: {
    flex: 1,
  },
  brushTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFF9EC',
    lineHeight: 16,
  },
  brushDoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#3B9B54',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  brushDoneText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
