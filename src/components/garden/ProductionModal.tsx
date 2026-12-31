import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MACHINE_SPRITES } from './gardenSprites';
import {
  MACHINES_CATALOG,
  RECIPES_CATALOG,
  getInventoryQty,
  getItemDisplayMeta,
  getRecipeById,
  normalizeMachineState,
  type GardenInventoryRow,
  type GardenMachineRow,
  type MachineId,
  type ProductRecipeConfig,
} from '@/services/gardenService';

interface ProductionModalProps {
  visible: boolean;
  selectedMachineId: MachineId;
  machines: GardenMachineRow[];
  inventory: GardenInventoryRow[];
  gardenLevel: number;
  coins: number;
  nowMs: number;
  busyAction: boolean;
  onSelectMachine: (id: MachineId) => void;
  onEnqueueRecipe: (
    machine: GardenMachineRow,
    recipe: ProductRecipeConfig
  ) => void;
  onCollectCompleted: (machine: GardenMachineRow) => void;
  onExpandSlot: (machine: GardenMachineRow) => void;
  onClose: () => void;
}

function formatClock(sec: number): string {
  if (sec <= 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ProductionModal({
  visible,
  selectedMachineId,
  machines,
  inventory,
  gardenLevel,
  coins,
  nowMs,
  busyAction,
  onSelectMachine,
  onEnqueueRecipe,
  onCollectCompleted,
  onExpandSlot,
  onClose,
}: ProductionModalProps) {
  const machineCfg =
    MACHINES_CATALOG.find((m) => m.id === selectedMachineId) ??
    MACHINES_CATALOG[0];
  const machineRow = machines.find((m) => m.machine_id === machineCfg.id);
  const machineLocked = gardenLevel < machineCfg.unlockLevel;
  const recipes = RECIPES_CATALOG.filter((r) => r.machineId === machineCfg.id);

  const norm = machineRow
    ? normalizeMachineState(machineRow, nowMs)
    : { activeQueue: [], completed: [], changed: false };

  const expandCost = (machineRow?.queue_slots ?? 3) * 120;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Image
                source={MACHINE_SPRITES[machineCfg.id]}
                style={styles.machineImg}
                resizeMode="contain"
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{machineCfg.name}</Text>
                <Text style={styles.subtitle}>{machineCfg.description}</Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#5B371D" />
            </Pressable>
          </View>

          {/* Tab Pilihan 4 Mesin Produksi */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.machineTabs}
          >
            {MACHINES_CATALOG.map((m) => {
              const active = m.id === machineCfg.id;
              const mRow = machines.find((r) => r.machine_id === m.id);
              const mNorm = mRow
                ? normalizeMachineState(mRow, nowMs)
                : { completed: [], activeQueue: [] };
              const locked = gardenLevel < m.unlockLevel;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => onSelectMachine(m.id)}
                  style={[
                    styles.tabChip,
                    active && styles.tabChipActive,
                    locked && styles.tabChipLocked,
                  ]}
                >
                  <Text style={styles.tabEmoji}>{m.emoji}</Text>
                  <Text
                    style={[
                      styles.tabLabel,
                      active && styles.tabLabelActive,
                    ]}
                  >
                    {m.shortName}
                    {locked ? ` (Lv.${m.unlockLevel})` : ''}
                  </Text>
                  {mNorm.completed.length > 0 ? (
                    <View style={styles.readyDot}>
                      <Text style={styles.readyDotText}>
                        {mNorm.completed.length}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          {machineLocked ? (
            <View style={styles.lockedCard}>
              <Text style={styles.lockedEmoji}>🔒</Text>
              <Text style={styles.lockedTitle}>
                Terbuka di Level Kebun {machineCfg.unlockLevel}
              </Text>
              <Text style={styles.lockedDesc}>
                Panen tanaman, urus ternak, & kirim pesanan truk untuk menaikkan
                level kebun!
              </Text>
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.bodyScroll}
            >
              {/* Nampan Hasil Selesai */}
              {norm.completed.length > 0 && machineRow ? (
                <View style={styles.completedTray}>
                  <View style={styles.completedInfo}>
                    <Text style={styles.completedTitle}>
                      ✨ Produk Matang Siap Disimpan ke Barn!
                    </Text>
                    <View style={styles.completedIcons}>
                      {norm.completed.map((item) => {
                        const rec = getRecipeById(item.recipeId);
                        return (
                          <View key={item.jobId} style={styles.doneItemPill}>
                            <Text style={styles.completedEmoji}>
                              {rec?.emoji ?? '🍞'}
                            </Text>
                            {(item.outputQty ?? 1) > 1 ? (
                              <Text style={styles.doneQtyText}>
                                x{item.outputQty}
                              </Text>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                  <Pressable
                    disabled={busyAction}
                    onPress={() => onCollectCompleted(machineRow)}
                    style={styles.collectBtn}
                  >
                    <Text style={styles.collectBtnText}>Ambil Semua</Text>
                  </Pressable>
                </View>
              ) : null}

              {/* Antrean Produksi (Queue Slots) */}
              <View style={styles.queueSection}>
                <View style={styles.queueHeader}>
                  <Text style={styles.sectionLabel}>
                    Antrean Produksi ({norm.activeQueue.length}/
                    {machineRow?.queue_slots ?? 3} Slot)
                  </Text>
                  {machineRow && machineRow.queue_slots < 6 ? (
                    <Pressable
                      disabled={busyAction || coins < expandCost}
                      onPress={() => onExpandSlot(machineRow)}
                      style={[
                        styles.expandBtn,
                        coins < expandCost && styles.btnDim,
                      ]}
                    >
                      <Text style={styles.expandBtnText}>
                        +1 Slot (🪙{expandCost})
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.slotsRow}
                >
                  {Array.from({ length: machineRow?.queue_slots ?? 3 }).map(
                    (_, idx) => {
                      const job = norm.activeQueue[idx];
                      const rec = job ? getRecipeById(job.recipeId) : null;
                      const remSec = job
                        ? Math.max(
                            0,
                            Math.ceil(
                              (new Date(job.readyAt).getTime() - nowMs) / 1000
                            )
                          )
                        : 0;

                      return (
                        <View
                          key={`slot_${idx}`}
                          style={[
                            styles.queueSlotBox,
                            job && styles.queueSlotActive,
                          ]}
                        >
                          {job && rec ? (
                            <>
                              <Text style={styles.slotEmoji}>{rec.emoji}</Text>
                              <Text style={styles.slotName} numberOfLines={1}>
                                {rec.outputQty > 1
                                  ? `${rec.outputQty}x `
                                  : ''}
                                {rec.name}
                              </Text>
                              <Text style={styles.slotTimer}>
                                {idx === 0
                                  ? `⏳ ${formatClock(remSec)}`
                                  : `Antre #${idx + 1}`}
                              </Text>
                            </>
                          ) : (
                            <>
                              <Ionicons
                                name="add-circle-outline"
                                size={22}
                                color="#C4A482"
                              />
                              <Text style={styles.slotEmptyText}>Kosong</Text>
                            </>
                          )}
                        </View>
                      );
                    }
                  )}
                </ScrollView>
              </View>

              {/* Daftar Resep */}
              <Text style={styles.sectionLabel}>Pilih Resep Produksi</Text>
              <View style={styles.recipeList}>
                {recipes.map((recipe) => {
                  const recLocked = gardenLevel < recipe.unlockLevel;
                  const hasAllIngredients = recipe.ingredients.every(
                    (ing) =>
                      getInventoryQty(inventory, ing.itemType, ing.itemId) >=
                      ing.quantity
                  );

                  return (
                    <View
                      key={recipe.id}
                      style={[
                        styles.recipeCard,
                        recLocked && styles.recipeCardLocked,
                      ]}
                    >
                      <View style={styles.recipeIconBox}>
                        <Text style={styles.recipeEmoji}>{recipe.emoji}</Text>
                        {recipe.outputQty > 1 ? (
                          <Text style={styles.outputQtyBadge}>
                            x{recipe.outputQty}
                          </Text>
                        ) : null}
                      </View>

                      <View style={styles.recipeCenter}>
                        <View style={styles.recipeTitleRow}>
                          <Text style={styles.recipeName}>
                            {recipe.name}
                            {recipe.outputQty > 1
                              ? ` (${recipe.outputQty}x)`
                              : ''}
                          </Text>
                          <Text style={styles.recipeMeta}>
                            ⏱️ {recipe.durationLabel} · 🪙{recipe.sellPrice} · ⭐+
                            {recipe.xpReward}
                          </Text>
                        </View>

                        <View style={styles.ingRow}>
                          {recipe.ingredients.map((ing) => {
                            const meta = getItemDisplayMeta(
                              ing.itemType,
                              ing.itemId
                            );
                            const owned = getInventoryQty(
                              inventory,
                              ing.itemType,
                              ing.itemId
                            );
                            const ok = owned >= ing.quantity;
                            return (
                              <View
                                key={ing.itemId}
                                style={[
                                  styles.ingPill,
                                  ok ? styles.ingPillOk : styles.ingPillLack,
                                ]}
                              >
                                <Text style={styles.ingText}>
                                  {meta.emoji} {meta.name} {owned}/
                                  {ing.quantity}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>

                      <Pressable
                        disabled={
                          recLocked ||
                          !hasAllIngredients ||
                          busyAction ||
                          !machineRow
                        }
                        onPress={() =>
                          machineRow && onEnqueueRecipe(machineRow, recipe)
                        }
                        style={[
                          styles.craftBtn,
                          (recLocked || !hasAllIngredients || busyAction) &&
                            styles.craftBtnDisabled,
                        ]}
                      >
                        <Text style={styles.craftBtnText}>
                          {recLocked
                            ? `Lv.${recipe.unlockLevel}`
                            : hasAllIngredients
                              ? 'Olah +'
                              : 'Kurang'}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 18, 10, 0.56)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    backgroundColor: '#FFF9EE',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 16,
    borderTopWidth: 3,
    borderColor: '#DDA86E',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  machineImg: {
    width: 54,
    height: 54,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '900',
    color: '#4F311C',
  },
  subtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#8C6747',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3E3CA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  machineTabs: {
    gap: 8,
    paddingBottom: 12,
  },
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F4E7D1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5CFAF',
  },
  tabChipActive: {
    backgroundColor: '#D97745',
    borderColor: '#B85A2B',
  },
  tabChipLocked: {
    opacity: 0.6,
  },
  tabEmoji: {
    fontSize: 15,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#5B371D',
  },
  tabLabelActive: {
    color: '#FFFFFF',
  },
  readyDot: {
    backgroundColor: '#2E9E4F',
    borderRadius: 99,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  readyDotText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  lockedCard: {
    alignItems: 'center',
    padding: 28,
    backgroundColor: '#F7EDE0',
    borderRadius: 20,
    marginVertical: 12,
  },
  lockedEmoji: {
    fontSize: 36,
    marginBottom: 8,
  },
  lockedTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#5B371D',
    marginBottom: 4,
  },
  lockedDesc: {
    fontSize: 12.5,
    color: '#8C6747',
    textAlign: 'center',
  },
  bodyScroll: {
    paddingBottom: 20,
    gap: 12,
  },
  completedTray: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#E8F8EC',
    borderWidth: 2,
    borderColor: '#52B765',
    borderRadius: 18,
    padding: 12,
    gap: 10,
  },
  completedInfo: {
    flex: 1,
  },
  completedTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E6B31',
    marginBottom: 6,
  },
  completedIcons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  doneItemPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 2,
  },
  completedEmoji: {
    fontSize: 20,
  },
  doneQtyText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#1E6B31',
  },
  collectBtn: {
    backgroundColor: '#2E9E4F',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  collectBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  queueSection: {
    backgroundColor: '#F6EBD8',
    borderRadius: 18,
    padding: 12,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '900',
    color: '#5B371D',
  },
  expandBtn: {
    backgroundColor: '#D9822B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  btnDim: {
    opacity: 0.5,
  },
  expandBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  slotsRow: {
    gap: 10,
  },
  queueSlotBox: {
    width: 94,
    height: 82,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C9AD88',
    backgroundColor: '#FFFDF8',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  queueSlotActive: {
    borderStyle: 'solid',
    borderColor: '#D9822B',
    backgroundColor: '#FFF4DF',
  },
  slotEmoji: {
    fontSize: 22,
  },
  slotName: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#4F311C',
    marginTop: 2,
  },
  slotTimer: {
    fontSize: 10,
    fontWeight: '900',
    color: '#C2641E',
    marginTop: 2,
  },
  slotEmptyText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B59876',
    marginTop: 2,
  },
  recipeList: {
    gap: 10,
  },
  recipeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 11,
    borderWidth: 1.5,
    borderColor: '#EAD7BD',
    gap: 10,
  },
  recipeCardLocked: {
    opacity: 0.55,
  },
  recipeIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FFF4E0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipeEmoji: {
    fontSize: 25,
  },
  outputQtyBadge: {
    position: 'absolute',
    bottom: 2,
    right: 3,
    fontSize: 9.5,
    fontWeight: '900',
    color: '#B85A1E',
  },
  recipeCenter: {
    flex: 1,
    gap: 5,
  },
  recipeTitleRow: {
    gap: 1,
  },
  recipeName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#4B2F1B',
  },
  recipeMeta: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8C6747',
  },
  ingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  ingPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  ingPillOk: {
    backgroundColor: '#E7F7EC',
  },
  ingPillLack: {
    backgroundColor: '#FCEEE9',
  },
  ingText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#4B2F1B',
  },
  craftBtn: {
    backgroundColor: '#D97745',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  craftBtnDisabled: {
    backgroundColor: '#C8B8A4',
  },
  craftBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
