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
import {
  getBarnSprite,
  getHouseSprite,
  getSiloSprite,
} from './gardenSprites';
import {
  BARN_LEVEL_TIERS,
  HOUSE_LEVEL_TIERS,
  SILO_LEVEL_TIERS,
  computeEffectiveBarnCapacity,
  computeEffectiveSiloCapacity,
  getBarnUsedCount,
  getItemDisplayMeta,
  getSiloUsedCount,
  type GardenInventoryRow,
  type GardenStateRow,
  type UpgradeableBuildingType,
} from '@/services/gardenService';

interface BuildingUpgradeModalProps {
  visible: boolean;
  building: UpgradeableBuildingType | null;
  state: GardenStateRow;
  inventory: GardenInventoryRow[];
  busy: boolean;
  onUpgrade: (building: UpgradeableBuildingType) => void;
  onClose: () => void;
}

export function BuildingUpgradeModal({
  visible,
  building,
  state,
  inventory,
  busy,
  onUpgrade,
  onClose,
}: BuildingUpgradeModalProps) {
  if (!building) return null;

  const isHouse = building === 'HOUSE';
  const isBarn = building === 'BARN';
  const tiers = isHouse
    ? HOUSE_LEVEL_TIERS
    : isBarn
      ? BARN_LEVEL_TIERS
      : SILO_LEVEL_TIERS;

  const currentLv = isHouse
    ? state.house_level ?? 1
    : isBarn
      ? state.barn_level ?? 1
      : state.silo_level ?? 1;

  const maxLv = tiers[tiers.length - 1].level;
  const currentTier = tiers.find((t) => t.level === currentLv) ?? tiers[0];
  const nextTier = tiers.find((t) => t.level === currentLv + 1) ?? null;

  const currentSprite = isHouse
    ? getHouseSprite(currentLv)
    : isBarn
      ? getBarnSprite(currentLv)
      : getSiloSprite(currentLv);

  const nextSprite = nextTier
    ? isHouse
      ? getHouseSprite(nextTier.level)
      : isBarn
        ? getBarnSprite(nextTier.level)
        : getSiloSprite(nextTier.level)
    : null;

  const barnCap = computeEffectiveBarnCapacity(state);
  const siloCap = computeEffectiveSiloCapacity(state);
  const used = isBarn
    ? getBarnUsedCount(inventory)
    : getSiloUsedCount(inventory);
  const totalCap = isBarn ? barnCap : siloCap;

  const storedItems = isHouse
    ? []
    : inventory.filter(
        (i) =>
          i.item_type === (isBarn ? 'PRODUCT' : 'CROP') && i.quantity > 0
      );

  const headerName = isHouse
    ? 'Rumah Utama Pasangan'
    : isBarn
      ? 'Barn (Lumbung Produk)'
      : 'Silo (Gudang Tanaman)';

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
            <View>
              <Text style={styles.title}>{headerName}</Text>
              <Text style={styles.subTitle}>
                Level {currentLv}/{maxLv} · {currentTier.title}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#5B371D" />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {/* Visual Saat Ini vs Preview Level Berikutnya */}
            <View style={styles.previewRow}>
              <View style={styles.previewBox}>
                <Text style={styles.previewTag}>SAAT INI (Lv.{currentLv})</Text>
                <Image
                  source={currentSprite}
                  style={styles.buildingSprite}
                  resizeMode="contain"
                />
                <Text style={styles.tierName}>{currentTier.title}</Text>
                {isHouse ? (
                  <Text style={styles.benefitText}>
                    +{currentTier.capacity} Slot Barn/Silo · +
                    {currentTier.orderBonusPct ?? 0}% Koin Truk
                  </Text>
                ) : (
                  <Text style={styles.benefitText}>
                    Kapasitas Total: {totalCap} Slot
                  </Text>
                )}
              </View>

              {nextTier && nextSprite ? (
                <>
                  <Ionicons
                    name="arrow-forward-circle"
                    size={26}
                    color="#D97745"
                  />
                  <View style={[styles.previewBox, styles.previewBoxNext]}>
                    <Text style={styles.previewTagNext}>
                      PREVIEW (Lv.{nextTier.level})
                    </Text>
                    <Image
                      source={nextSprite}
                      style={styles.buildingSprite}
                      resizeMode="contain"
                    />
                    <Text style={styles.tierName}>{nextTier.title}</Text>
                    {isHouse ? (
                      <Text style={styles.benefitTextNext}>
                        +{nextTier.capacity} Slot Barn/Silo · +
                        {nextTier.orderBonusPct ?? 0}% Koin Truk
                      </Text>
                    ) : (
                      <Text style={styles.benefitTextNext}>
                        +{nextTier.capacity - currentTier.capacity} Kapasitas Baru!
                      </Text>
                    )}
                  </View>
                </>
              ) : null}
            </View>

            {/* Tombol Upgrade Koin */}
            {nextTier ? (
              <Pressable
                disabled={busy || state.coins < nextTier.upgradeCost}
                onPress={() => onUpgrade(building)}
                style={[
                  styles.upgradeBtn,
                  (busy || state.coins < nextTier.upgradeCost) &&
                    styles.upgradeBtnDisabled,
                ]}
              >
                <Ionicons name="sparkles" size={18} color="#FFFFFF" />
                <Text style={styles.upgradeBtnText}>
                  {busy
                    ? 'Meng-upgrade...'
                    : `Upgrade ke Lv.${nextTier.level} (🪙 ${nextTier.upgradeCost} Koin)`}
                </Text>
              </Pressable>
            ) : (
              <View style={styles.maxBanner}>
                <Text style={styles.maxBannerText}>
                  👑 Bangunan ini sudah mencapai Level Maksimal!
                </Text>
              </View>
            )}

            {/* Isi Stok Barn / Silo */}
            {!isHouse ? (
              <View style={styles.storageSection}>
                <View style={styles.storageHeader}>
                  <Text style={styles.storageHeading}>
                    Isi Penyimpanan ({used}/{totalCap})
                  </Text>
                </View>
                <View style={styles.meterTrack}>
                  <View
                    style={[
                      styles.meterFill,
                      {
                        width: `${Math.min(
                          100,
                          Math.round((used / Math.max(1, totalCap)) * 100)
                        )}%`,
                      },
                    ]}
                  />
                </View>

                <View style={styles.stockGrid}>
                  {storedItems.length === 0 ? (
                    <Text style={styles.emptyText}>
                      Penyimpanan masih kosong.
                    </Text>
                  ) : (
                    storedItems.map((row) => {
                      const meta = getItemDisplayMeta(
                        row.item_type,
                        row.item_id
                      );
                      return (
                        <View key={row.id} style={styles.stockChip}>
                          <Text style={styles.stockEmoji}>{meta.emoji}</Text>
                          <Text style={styles.stockName} numberOfLines={1}>
                            {meta.name}
                          </Text>
                          <Text style={styles.stockQty}>x{row.quantity}</Text>
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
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
    marginBottom: 12,
  },
  title: {
    fontSize: 17.5,
    fontWeight: '900',
    color: '#4F311C',
  },
  subTitle: {
    fontSize: 12,
    fontWeight: '700',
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
  body: {
    gap: 14,
    paddingBottom: 20,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  previewBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E8D5BA',
    gap: 4,
  },
  previewBoxNext: {
    backgroundColor: '#FFF5E6',
    borderColor: '#E59A4B',
    borderWidth: 2,
  },
  previewTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#8C6747',
  },
  previewTagNext: {
    fontSize: 10,
    fontWeight: '900',
    color: '#C7611F',
  },
  buildingSprite: {
    width: 100,
    height: 100,
    marginVertical: 4,
  },
  tierName: {
    fontSize: 12,
    fontWeight: '900',
    color: '#4F311C',
    textAlign: 'center',
  },
  benefitText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#6E5036',
    textAlign: 'center',
  },
  benefitTextNext: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#2B8344',
    textAlign: 'center',
  },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#3B9B54',
    paddingVertical: 14,
    borderRadius: 16,
  },
  upgradeBtnDisabled: {
    backgroundColor: '#BDB09E',
  },
  upgradeBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  maxBanner: {
    backgroundColor: '#FFF1D6',
    padding: 12,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E8C07A',
  },
  maxBannerText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#8A5618',
  },
  storageSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#EAD7BD',
    gap: 10,
  },
  storageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  storageHeading: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#4F311C',
  },
  meterTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: '#EFE3D0',
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    backgroundColor: '#D97745',
    borderRadius: 99,
  },
  stockGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  stockChip: {
    width: '31%',
    backgroundColor: '#FFF9EF',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ECD9BE',
  },
  stockEmoji: {
    fontSize: 21,
  },
  stockName: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#4F311C',
    marginTop: 2,
  },
  stockQty: {
    fontSize: 12,
    fontWeight: '900',
    color: '#C2641E',
  },
  emptyText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#997A5C',
    fontStyle: 'italic',
  },
});
