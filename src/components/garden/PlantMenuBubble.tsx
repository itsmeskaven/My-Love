import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SEEDS_CATALOG,
  getSeedById,
  type GardenPlotRow,
  type SeedConfig,
} from '@/services/gardenService';

export type ActiveFarmBrush =
  | { mode: 'PLANT'; seed: SeedConfig }
  | { mode: 'HARVEST' }
  | null;

interface PlantMenuBubbleProps {
  selectedPlotIndex: number | null;
  selectedPlot: GardenPlotRow | null;
  gardenLevel: number;
  coins: number;
  nowMs: number;
  activeBrush: ActiveFarmBrush;
  onPlantSingleAndActivateBrush: (plotIndex: number, seed: SeedConfig) => void;
  onHarvestSingleAndActivateBrush: (plot: GardenPlotRow) => void;
  onSelectBrush: (brush: ActiveFarmBrush) => void;
  onClosePlotBubble: () => void;
}

function formatClock(ms: number): string {
  if (ms <= 0) return '00:00';
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PlantMenuBubble({
  selectedPlotIndex,
  selectedPlot,
  gardenLevel,
  coins,
  nowMs,
  activeBrush,
  onPlantSingleAndActivateBrush,
  onHarvestSingleAndActivateBrush,
  onSelectBrush,
  onClosePlotBubble,
}: PlantMenuBubbleProps) {
  if (activeBrush) {
    const label =
      activeBrush.mode === 'PLANT'
        ? `${activeBrush.seed.emoji} Tanam ${activeBrush.seed.name} — Geser jari melewati petak tanah!`
        : '🌾 Sabit Panen Aktif — Geser jari melewati tanaman matang!';

    return (
      <View style={styles.brushBanner}>
        <Text style={styles.brushTitle}>{label}</Text>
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

  return (
    <View style={styles.floatingContainer}>
      <View style={styles.bubbleCard}>
        <View style={styles.bubbleHeader}>
          <Text style={styles.bubbleTitle}>
            {!plantedSeed
              ? '🌱 Pilih Benih (Tap / Geser ke Petak)'
              : `${plantedSeed.emoji} ${plantedSeed.name}`}
          </Text>
          <Pressable onPress={onClosePlotBubble} hitSlop={12}>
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
                +{plantedSeed.xpReward} XP · Geser Sabit ke Petak Lain
              </Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.growingInfoRow}>
            <Ionicons name="time-outline" size={20} color="#7A4D2B" />
            <Text style={styles.growingTimerText}>
              Matang dalam {formatClock(remMs)}
            </Text>
            <Text style={styles.growingYieldTag}>
              Hasil: +{plantedSeed.harvestYield} {plantedSeed.emoji}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    bottom: 88,
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 1200,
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
    fontWeight: '900',
    color: '#5B371D',
    flex: 1,
    marginRight: 8,
  },
  seedArcRow: {
    gap: 9,
    paddingHorizontal: 2,
  },
  seedOrb: {
    width: 74,
    alignItems: 'center',
    backgroundColor: '#FFFDF7',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#ECD3B3',
  },
  seedOrbLocked: {
    opacity: 0.48,
    backgroundColor: '#EFE9E1',
  },
  seedOrbDim: {
    opacity: 0.72,
  },
  seedCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    backgroundColor: '#FFF5DC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  seedEmoji: {
    fontSize: 21,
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
  growingInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F6E8D0',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    gap: 8,
  },
  growingTimerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: '#5B371D',
  },
  growingYieldTag: {
    fontSize: 12,
    fontWeight: '800',
    color: '#2E7D32',
  },
  harvestBtn: {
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
    fontWeight: '900',
    color: '#FFFFFF',
  },
  harvestBtnSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFF4DE',
  },
  brushBanner: {
    position: 'absolute',
    bottom: 88,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(65, 39, 20, 0.94)',
    borderWidth: 2,
    borderColor: '#F3C677',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    zIndex: 1200,
    gap: 10,
  },
  brushTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#FFF9EC',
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
