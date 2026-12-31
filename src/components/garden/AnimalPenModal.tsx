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
import { ANIMAL_SPRITES } from './gardenSprites';
import {
  ANIMAL_CONFIG,
  FEEDS_TO_GROW_ADULT,
  getAnimalLiveStatus,
  getInventoryQty,
  type AnimalType,
  type GardenAnimalRow,
  type GardenInventoryRow,
  type GardenStateRow,
} from '@/services/gardenService';

interface AnimalPenModalProps {
  visible: boolean;
  animalType: AnimalType | null;
  animals: GardenAnimalRow[];
  state: GardenStateRow;
  inventory: GardenInventoryRow[];
  nowMs: number;
  busy: boolean;
  onBuyAnimal: (type: AnimalType) => void;
  onFeedAnimal: (animal: GardenAnimalRow) => void;
  onCollectAnimal: (animal: GardenAnimalRow) => void;
  onJumpToFeedMill: () => void;
  onClose: () => void;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00';
  const sec = Math.ceil(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AnimalPenModal({
  visible,
  animalType,
  animals,
  state,
  inventory,
  nowMs,
  busy,
  onBuyAnimal,
  onFeedAnimal,
  onCollectAnimal,
  onJumpToFeedMill,
  onClose,
}: AnimalPenModalProps) {
  if (!animalType) return null;

  const cfg = ANIMAL_CONFIG[animalType];
  const penAnimals = animals
    .filter((a) => a.animal_type === animalType)
    .sort((a, b) => a.slot_index - b.slot_index);

  const feedStock = getInventoryQty(inventory, 'PRODUCT', cfg.feedProductId);
  const canBuyMore = penAnimals.length < cfg.maxSlots;
  const nextBuyPrice =
    cfg.buyPrices[penAnimals.length] ??
    cfg.buyPrices[cfg.buyPrices.length - 1];

  const penSprite =
    animalType === 'CHICKEN'
      ? ANIMAL_SPRITES.chicken_coop
      : ANIMAL_SPRITES.cow_pasture;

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
                source={penSprite}
                style={styles.penIcon}
                resizeMode="contain"
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{cfg.penTitle}</Text>
                <Text style={styles.subTitle}>
                  Beri pakan 3x saat Anak → Tumbuh Dewasa → Hasilkan{' '}
                  {cfg.outputEmoji} {cfg.outputName}!
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#5B371D" />
            </Pressable>
          </View>

          {/* Bar Stok Pakan + Pintasan Feed Mill */}
          <View style={styles.feedBar}>
            <Text style={styles.feedBarText}>
              🥣 Stok {cfg.feedName}: <Text style={styles.feedCountNum}>{feedStock}</Text>
            </Text>
            <Pressable onPress={onJumpToFeedMill} style={styles.feedMillLink}>
              <Text style={styles.feedMillLinkText}>Buat Pakan →</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.grid}
          >
            {penAnimals.map((animal, idx) => {
              const isAdult = animal.stage === 'ADULT';
              const sprite =
                animalType === 'CHICKEN'
                  ? isAdult
                    ? ANIMAL_SPRITES.chicken_adult
                    : ANIMAL_SPRITES.chick_baby
                  : isAdult
                    ? ANIMAL_SPRITES.cow_adult
                    : ANIMAL_SPRITES.calf_baby;

              const status = getAnimalLiveStatus(animal, nowMs);
              const remMs = animal.ready_at
                ? Math.max(0, new Date(animal.ready_at).getTime() - nowMs)
                : 0;

              return (
                <View key={animal.id} style={styles.animalCard}>
                  <Image
                    source={sprite}
                    style={styles.animalSprite}
                    resizeMode="contain"
                  />

                  <View style={styles.animalInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.animalName}>
                        {isAdult ? cfg.adultName : cfg.babyName} #{idx + 1}
                      </Text>
                      <View
                        style={[
                          styles.stageBadge,
                          isAdult ? styles.stageAdult : styles.stageBaby,
                        ]}
                      >
                        <Text style={styles.stageText}>
                          {isAdult
                            ? 'DEWASA'
                            : `ANAK (${Math.min(
                                FEEDS_TO_GROW_ADULT,
                                animal.feed_count
                              )}/${FEEDS_TO_GROW_ADULT})`}
                        </Text>
                      </View>
                    </View>

                    {!isAdult ? (
                      <View style={styles.growthTrack}>
                        <View
                          style={[
                            styles.growthFill,
                            {
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (animal.feed_count / FEEDS_TO_GROW_ADULT) * 100
                                )
                              )}%`,
                            },
                          ]}
                        />
                      </View>
                    ) : null}

                    <Text style={styles.statusHint}>
                      {status === 'PRODUCT_READY'
                        ? `${cfg.outputEmoji} ${cfg.outputQty}x ${cfg.outputName} siap diambil!`
                        : status === 'EATING'
                          ? isAdult
                            ? `⏳ Menghasilkan ${cfg.outputName} (${formatCountdown(remMs)})`
                            : `⏳ Sedang tumbuh... (${formatCountdown(remMs)})`
                          : isAdult
                            ? `Lapar — beri 1 ${cfg.feedName}`
                            : `Butuh ${
                                FEEDS_TO_GROW_ADULT - animal.feed_count
                              }x pakan lagi untuk jadi Dewasa`}
                    </Text>
                  </View>

                  {status === 'PRODUCT_READY' ? (
                    <Pressable
                      disabled={busy}
                      onPress={() => onCollectAnimal(animal)}
                      style={styles.collectBtn}
                    >
                      <Text style={styles.collectBtnText}>
                        Ambil {cfg.outputEmoji}
                      </Text>
                    </Pressable>
                  ) : status === 'HUNGRY' ? (
                    <Pressable
                      disabled={busy || feedStock < 1}
                      onPress={() => onFeedAnimal(animal)}
                      style={[
                        styles.feedBtn,
                        (busy || feedStock < 1) && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.feedBtnText}>Beri Pakan</Text>
                    </Pressable>
                  ) : (
                    <View style={styles.timerBadge}>
                      <Text style={styles.timerBadgeText}>
                        {formatCountdown(remMs)}
                      </Text>
                    </View>
                  )}
                </View>
              );
            })}

            {/* Slot Beli Hewan Baru */}
            {canBuyMore ? (
              <Pressable
                disabled={busy || state.coins < nextBuyPrice}
                onPress={() => onBuyAnimal(animalType)}
                style={[
                  styles.buyAnimalCard,
                  state.coins < nextBuyPrice && styles.btnDisabled,
                ]}
              >
                <Image
                  source={
                    animalType === 'CHICKEN'
                      ? ANIMAL_SPRITES.chick_baby
                      : ANIMAL_SPRITES.calf_baby
                  }
                  style={styles.buyBabyIcon}
                  resizeMode="contain"
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.buyTitle}>
                    + Tambah {cfg.babyName} Baru ({penAnimals.length}/
                    {cfg.maxSlots})
                  </Text>
                  <Text style={styles.buySub}>
                    Dimulai dari fase Anak (0/3 pakan)
                  </Text>
                </View>
                <View style={styles.buyPriceChip}>
                  <Text style={styles.buyPriceText}>🪙 {nextBuyPrice}</Text>
                </View>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 18, 10, 0.58)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '86%',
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
    marginBottom: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  penIcon: {
    width: 54,
    height: 50,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '900',
    color: '#4F311C',
  },
  subTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8C6747',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3E3CA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF2DC',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5C79B',
  },
  feedBarText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#5B371D',
  },
  feedCountNum: {
    fontWeight: '900',
    color: '#C2641E',
  },
  feedMillLink: {
    backgroundColor: '#D97745',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  feedMillLinkText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  grid: {
    gap: 10,
    paddingBottom: 20,
  },
  animalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#EAD7BD',
    gap: 10,
  },
  animalSprite: {
    width: 56,
    height: 56,
  },
  animalInfo: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  animalName: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#4F311C',
  },
  stageBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  stageBaby: {
    backgroundColor: '#FEF3C7',
  },
  stageAdult: {
    backgroundColor: '#DCFCE7',
  },
  stageText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#4F311C',
  },
  growthTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: '#EFE3D0',
    overflow: 'hidden',
  },
  growthFill: {
    height: '100%',
    backgroundColor: '#F59E0B',
    borderRadius: 99,
  },
  statusHint: {
    fontSize: 11,
    fontWeight: '600',
    color: '#7C5A3E',
  },
  feedBtn: {
    backgroundColor: '#D9822B',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  feedBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  collectBtn: {
    backgroundColor: '#2E9E4F',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  collectBtnText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  timerBadge: {
    backgroundColor: '#F4E6CD',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  timerBadgeText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#7A5434',
  },
  buyAnimalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF5E5',
    borderRadius: 18,
    padding: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#D99B52',
    gap: 10,
  },
  buyBabyIcon: {
    width: 46,
    height: 46,
  },
  buyTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: '#4F311C',
  },
  buySub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8C6747',
  },
  buyPriceChip: {
    backgroundColor: '#3B9B54',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  buyPriceText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.48,
  },
});
