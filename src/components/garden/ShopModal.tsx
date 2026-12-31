import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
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
  BOBA_OUTFITS_CATALOG,
  FURNITURE_CATALOG,
  HOUSE_SLOTS_LABELS,
  ROADSIDE_MAX_SLOTS,
  UPGRADE_MATERIALS_CATALOG,
  getBarnUsedCount,
  getInventoryQty,
  getItemDisplayMeta,
  getSiloUsedCount,
  type BobaOutfit,
  type BobaOutfitItem,
  type FurnitureCatalogItem,
  type GardenHouseItemRow,
  type GardenInventoryRow,
  type GardenStateRow,
  type OutfitSlot,
} from '@/services/gardenService';

export type ShopModalTab = 'silo_barn' | 'roadside' | 'boba' | 'house';

interface ShopModalProps {
  visible: boolean;
  activeTab: ShopModalTab;
  onChangeTab: (tab: ShopModalTab) => void;
  state: GardenStateRow;
  inventory: GardenInventoryRow[];
  houseItems: GardenHouseItemRow[];
  myUserId: string;
  myName: string;
  partnerUserId: string | null;
  partnerName: string;
  viewingPartnerBoba: boolean;
  onToggleViewingPartnerBoba: (viewPartner: boolean) => void;
  busy: boolean;
  onUpgradeStorage: (target: 'SILO' | 'BARN') => void;
  onListRoadside: (
    itemType: 'CROP' | 'PRODUCT',
    itemId: string,
    qty: number,
    price: number
  ) => void;
  onClaimRoadside: (slotIndex: number, isPartnerBoost: boolean) => void;
  onBuyOutfitOrFurniture: (
    itemType: 'OUTFIT' | 'FURNITURE',
    itemId: string,
    price: number
  ) => void;
  onEquipOutfit: (slot: OutfitSlot, itemId: string | null) => void;
  onPlaceFurniture: (slotIndex: number, furnitureId: string | null) => void;
  onClose: () => void;
}

export function ShopModal({
  visible,
  activeTab,
  onChangeTab,
  state,
  inventory,
  houseItems,
  myUserId,
  myName,
  partnerUserId,
  partnerName,
  viewingPartnerBoba,
  onToggleViewingPartnerBoba,
  busy,
  onUpgradeStorage,
  onListRoadside,
  onClaimRoadside,
  onBuyOutfitOrFurniture,
  onEquipOutfit,
  onPlaceFurniture,
  onClose,
}: ShopModalProps) {
  const [selectedHouseSlot, setSelectedHouseSlot] = useState<number>(0);

  const siloUsed = getSiloUsedCount(inventory);
  const barnUsed = getBarnUsedCount(inventory);
  const siloCap = state.silo_capacity ?? 50;
  const barnCap = state.barn_capacity ?? 50;

  const cropsInSilo = inventory.filter(
    (i) => i.item_type === 'CROP' && i.quantity > 0
  );
  const goodsInBarn = inventory.filter(
    (i) =>
      (i.item_type === 'PRODUCT' || i.item_type === 'MATERIAL') &&
      i.quantity > 0
  );
  const sellableItems = inventory.filter(
    (i) =>
      (i.item_type === 'CROP' || i.item_type === 'PRODUCT') && i.quantity > 0
  );

  const ownedOutfits = new Set(
    inventory
      .filter((i) => i.item_type === 'OUTFIT' && i.quantity > 0)
      .map((i) => i.item_id)
  );
  const ownedFurniture = new Set(
    inventory
      .filter((i) => i.item_type === 'FURNITURE' && i.quantity > 0)
      .map((i) => i.item_id)
  );

  const activeBobaOwnerId =
    viewingPartnerBoba && partnerUserId ? partnerUserId : myUserId;
  const activeOutfit: BobaOutfit =
    state.boba_outfits?.[activeBobaOwnerId] ?? {};
  const myOutfit: BobaOutfit = state.boba_outfits?.[myUserId] ?? {};

  const roadsideSlots = Array.isArray(state.roadside_slots)
    ? state.roadside_slots
    : [];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Pusat Kebun & Rumah Kita</Text>
              <Text style={styles.coinBadge}>🪙 {state.coins} Koin Bersama</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#5B371D" />
            </Pressable>
          </View>

          {/* 4 Tab Utama */}
          <View style={styles.tabBar}>
            {(
              [
                { id: 'silo_barn', label: 'Silo & Barn', emoji: '🌾' },
                { id: 'roadside', label: 'Kios Jalan', emoji: '🏪' },
                { id: 'boba', label: 'Baju Boba', emoji: '🐻' },
                { id: 'house', label: 'Rumah Kita', emoji: '🏡' },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => onChangeTab(t.id)}
                  style={[styles.tabItem, active && styles.tabItemActive]}
                >
                  <Text style={styles.tabEmoji}>{t.emoji}</Text>
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {/* === TAB 1: SILO & BARN === */}
            {activeTab === 'silo_barn' ? (
              <>
                {/* Kartu SILO */}
                <View style={styles.storageCard}>
                  <View style={styles.storageTop}>
                    <Image
                      source={require('../../../assets/garden/silo.png')}
                      style={styles.buildingThumb}
                      resizeMode="contain"
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.storageTitle}>
                        Silo Tanaman ({siloUsed}/{siloCap})
                      </Text>
                      <View style={styles.meterTrack}>
                        <View
                          style={[
                            styles.meterFillSilo,
                            {
                              width: `${Math.min(
                                100,
                                Math.round((siloUsed / Math.max(1, siloCap)) * 100)
                              )}%`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.storageHint}>
                        Menyimpan hasil panen ladang.
                      </Text>
                    </View>
                    <Pressable
                      disabled={busy}
                      onPress={() => onUpgradeStorage('SILO')}
                      style={styles.upgradeBtn}
                    >
                      <Text style={styles.upgradeBtnText}>+25 Slot</Text>
                    </Pressable>
                  </View>

                  <View style={styles.itemGrid}>
                    {cropsInSilo.length === 0 ? (
                      <Text style={styles.emptyText}>
                        Silo masih kosong. Yuk tanam & panen di ladang!
                      </Text>
                    ) : (
                      cropsInSilo.map((item) => {
                        const meta = getItemDisplayMeta('CROP', item.item_id);
                        return (
                          <View key={item.id} style={styles.stockChip}>
                            <Text style={styles.stockEmoji}>{meta.emoji}</Text>
                            <Text style={styles.stockName} numberOfLines={1}>
                              {meta.name}
                            </Text>
                            <Text style={styles.stockQty}>x{item.quantity}</Text>
                          </View>
                        );
                      })
                    )}
                  </View>
                </View>

                {/* Kartu BARN */}
                <View style={styles.storageCard}>
                  <View style={styles.storageTop}>
                    <Image
                      source={require('../../../assets/garden/barn.png')}
                      style={styles.buildingThumb}
                      resizeMode="contain"
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.storageTitle}>
                        Lumbung Barn ({barnUsed}/{barnCap})
                      </Text>
                      <View style={styles.meterTrack}>
                        <View
                          style={[
                            styles.meterFillBarn,
                            {
                              width: `${Math.min(
                                100,
                                Math.round((barnUsed / Math.max(1, barnCap)) * 100)
                              )}%`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.storageHint}>
                        Menyimpan produk mesin & material upgrade.
                      </Text>
                    </View>
                    <Pressable
                      disabled={busy}
                      onPress={() => onUpgradeStorage('BARN')}
                      style={styles.upgradeBtn}
                    >
                      <Text style={styles.upgradeBtnText}>+25 Slot</Text>
                    </Pressable>
                  </View>

                  <View style={styles.matBar}>
                    {UPGRADE_MATERIALS_CATALOG.map((mat) => (
                      <View key={mat.id} style={styles.matPill}>
                        <Text style={styles.matText}>
                          {mat.emoji} {mat.name}:{' '}
                          {getInventoryQty(inventory, 'MATERIAL', mat.id)}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.itemGrid}>
                    {goodsInBarn.length === 0 ? (
                      <Text style={styles.emptyText}>
                        Belum ada roti/pakan/material di Barn.
                      </Text>
                    ) : (
                      goodsInBarn.map((item) => {
                        const meta = getItemDisplayMeta(
                          item.item_type,
                          item.item_id
                        );
                        return (
                          <View key={item.id} style={styles.stockChip}>
                            <Text style={styles.stockEmoji}>{meta.emoji}</Text>
                            <Text style={styles.stockName} numberOfLines={1}>
                              {meta.name}
                            </Text>
                            <Text style={styles.stockQty}>x{item.quantity}</Text>
                          </View>
                        );
                      })
                    )}
                  </View>
                </View>
              </>
            ) : null}

            {/* === TAB 2: ROADSIDE SHOP (KIOS TEPI JALAN) === */}
            {activeTab === 'roadside' ? (
              <>
                <View style={styles.roadsideBanner}>
                  <Image
                    source={require('../../../assets/garden/roadside_shop.png')}
                    style={styles.roadsideImg}
                    resizeMode="contain"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storageTitle}>
                      Kios Tepi Jalan ({roadsideSlots.length}/{ROADSIDE_MAX_SLOTS}{' '}
                      Kotak)
                    </Text>
                    <Text style={styles.storageHint}>
                      Pasang hasil panen/olahan untuk dijual jadi Koin Bersama.
                      Pasangan bisa bantu klaim dengan bonus +25%!
                    </Text>
                  </View>
                </View>

                <View style={styles.crateGrid}>
                  {Array.from({ length: ROADSIDE_MAX_SLOTS }).map((_, idx) => {
                    const slot = roadsideSlots.find((s) => s.slotIndex === idx);
                    if (!slot) {
                      return (
                        <View key={`crate_${idx}`} style={styles.crateEmpty}>
                          <Text style={styles.crateEmptyIcon}>📦</Text>
                          <Text style={styles.crateEmptyText}>
                            Kotak #{idx + 1} Kosong
                          </Text>
                        </View>
                      );
                    }
                    const meta = getItemDisplayMeta(slot.itemType, slot.itemId);
                    const isPartnersListing = slot.sellerId !== myUserId;

                    return (
                      <View key={`crate_${idx}`} style={styles.crateFilled}>
                        <Text style={styles.crateEmoji}>{meta.emoji}</Text>
                        <Text style={styles.crateTitle} numberOfLines={1}>
                          {slot.quantity}x {meta.name}
                        </Text>
                        <Text style={styles.crateSeller}>
                          Oleh {slot.sellerName}
                        </Text>
                        <Pressable
                          disabled={busy}
                          onPress={() =>
                            onClaimRoadside(slot.slotIndex, isPartnersListing)
                          }
                          style={[
                            styles.claimCrateBtn,
                            isPartnersListing && styles.claimPartnerBtn,
                          ]}
                        >
                          <Text style={styles.claimCrateText}>
                            {isPartnersListing
                              ? `💕 Bantu +🪙${Math.round(slot.price * 1.25)}`
                              : `Jual +🪙${slot.price}`}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                <Text style={styles.subHeading}>
                  Pilih Stok Silo/Barn untuk Dipajang di Kios
                </Text>
                {sellableItems.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Belum ada stok panen/olahan untuk dijual.
                  </Text>
                ) : (
                  <View style={styles.sellList}>
                    {sellableItems.map((row) => {
                      const itemType = row.item_type as 'CROP' | 'PRODUCT';
                      const meta = getItemDisplayMeta(itemType, row.item_id);
                      const bundleQty = Math.min(row.quantity, 3);
                      const bundlePrice = meta.basePrice * bundleQty;
                      return (
                        <View key={row.id} style={styles.sellRow}>
                          <Text style={styles.sellEmoji}>{meta.emoji}</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.sellName}>
                              {meta.name} (Stok: {row.quantity})
                            </Text>
                            <Text style={styles.sellSub}>
                              Paket {bundleQty}x · Harga 🪙{bundlePrice}
                            </Text>
                          </View>
                          <Pressable
                            disabled={
                              busy ||
                              roadsideSlots.length >= ROADSIDE_MAX_SLOTS
                            }
                            onPress={() =>
                              onListRoadside(
                                itemType,
                                row.item_id,
                                bundleQty,
                                bundlePrice
                              )
                            }
                            style={styles.putStallBtn}
                          >
                            <Text style={styles.putStallText}>
                              Pajang 🪙{bundlePrice}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                )}
              </>
            ) : null}

            {/* === TAB 3: LEMARI & TOKO PAKAIAN BOBA === */}
            {activeTab === 'boba' ? (
              <>
                <View style={styles.bobaPreviewCard}>
                  <View style={styles.bobaSwitchRow}>
                    <Pressable
                      onPress={() => onToggleViewingPartnerBoba(false)}
                      style={[
                        styles.ownerPill,
                        !viewingPartnerBoba && styles.ownerPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.ownerPillText,
                          !viewingPartnerBoba && styles.ownerPillTextActive,
                        ]}
                      >
                        🐻 Boba {myName}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => onToggleViewingPartnerBoba(true)}
                      style={[
                        styles.ownerPill,
                        viewingPartnerBoba && styles.ownerPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.ownerPillText,
                          viewingPartnerBoba && styles.ownerPillTextActive,
                        ]}
                      >
                        💕 Boba {partnerName}
                      </Text>
                    </Pressable>
                  </View>

                  <Text style={styles.storageHint}>
                    {viewingPartnerBoba
                      ? `Melihat penampilan Boba milik ${partnerName} di kebun.`
                      : 'Beli pakaian dengan Koin Bersama & pakaikan ke slot Boba milikmu!'}
                  </Text>

                  <View style={styles.equippedRow}>
                    {(['hat', 'glasses', 'scarf', 'shirt', 'accessory'] as OutfitSlot[]).map(
                      (slot) => {
                        const eqId = activeOutfit[slot];
                        const eqItem = BOBA_OUTFITS_CATALOG.find(
                          (o) => o.id === eqId
                        );
                        return (
                          <Pressable
                            key={slot}
                            disabled={viewingPartnerBoba || !eqItem}
                            onPress={() => onEquipOutfit(slot, null)}
                            style={styles.eqSlot}
                          >
                            <Text style={styles.eqEmoji}>
                              {eqItem?.emoji ?? '➕'}
                            </Text>
                            <Text style={styles.eqSlotLabel}>{slot}</Text>
                          </Pressable>
                        );
                      }
                    )}
                  </View>
                </View>

                <View style={styles.shopCatalogList}>
                  {BOBA_OUTFITS_CATALOG.map((item: BobaOutfitItem) => {
                    const owned = ownedOutfits.has(item.id);
                    const equippedByMe = myOutfit[item.slot] === item.id;
                    return (
                      <View key={item.id} style={styles.catalogRow}>
                        <Text style={styles.catalogEmoji}>{item.emoji}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.catalogName}>{item.name}</Text>
                          <Text style={styles.catalogMeta}>
                            Slot: {item.slot.toUpperCase()} ·{' '}
                            {owned ? 'Sudah dimiliki' : `🪙 ${item.price}`}
                          </Text>
                        </View>
                        {owned ? (
                          <Pressable
                            disabled={busy}
                            onPress={() =>
                              onEquipOutfit(
                                item.slot,
                                equippedByMe ? null : item.id
                              )
                            }
                            style={[
                              styles.equipBtn,
                              equippedByMe && styles.unequipBtn,
                            ]}
                          >
                            <Text style={styles.equipBtnText}>
                              {equippedByMe ? 'Lepas' : 'Pakai'}
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            disabled={busy || state.coins < item.price}
                            onPress={() =>
                              onBuyOutfitOrFurniture(
                                'OUTFIT',
                                item.id,
                                item.price
                              )
                            }
                            style={[
                              styles.buyBtn,
                              state.coins < item.price && styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.buyBtnText}>
                              Beli 🪙{item.price}
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </View>
              </>
            ) : null}

            {/* === TAB 4: DEKORASI RUMAH KAYU BERSAMA === */}
            {activeTab === 'house' ? (
              <>
                <View style={styles.houseRoomCard}>
                  <View style={styles.houseHeaderRow}>
                    <Image
                      source={require('../../../assets/garden/house.png')}
                      style={styles.houseThumb}
                      resizeMode="contain"
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.storageTitle}>
                        Interior Rumah Kayu Bersama
                      </Text>
                      <Text style={styles.storageHint}>
                        Pilih salah satu dari 6 sudut ruangan lalu pasang perabot
                        favorit kalian!
                      </Text>
                    </View>
                  </View>

                  <View style={styles.roomGrid}>
                    {HOUSE_SLOTS_LABELS.map((label, idx) => {
                      const placed = houseItems.find(
                        (h) => h.slot_index === idx
                      );
                      const fur = FURNITURE_CATALOG.find(
                        (f) => f.id === placed?.furniture_id
                      );
                      const selected = selectedHouseSlot === idx;
                      return (
                        <Pressable
                          key={`room_slot_${idx}`}
                          onPress={() => setSelectedHouseSlot(idx)}
                          style={[
                            styles.roomSlot,
                            selected && styles.roomSlotSelected,
                          ]}
                        >
                          <Text style={styles.roomSlotEmoji}>
                            {fur?.emoji ?? '🪑'}
                          </Text>
                          <Text style={styles.roomSlotName} numberOfLines={1}>
                            {fur?.name ?? 'Kosong'}
                          </Text>
                          <Text style={styles.roomSlotSub} numberOfLines={1}>
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <Text style={styles.subHeading}>
                  Toko Perabotan (Pasang ke: {HOUSE_SLOTS_LABELS[selectedHouseSlot]})
                </Text>

                <View style={styles.shopCatalogList}>
                  {FURNITURE_CATALOG.map((fur: FurnitureCatalogItem) => {
                    const owned = ownedFurniture.has(fur.id);
                    const placedHere =
                      houseItems.find((h) => h.slot_index === selectedHouseSlot)
                        ?.furniture_id === fur.id;

                    return (
                      <View key={fur.id} style={styles.catalogRow}>
                        <Text style={styles.catalogEmoji}>{fur.emoji}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.catalogName}>{fur.name}</Text>
                          <Text style={styles.catalogMeta}>
                            {fur.category} ·{' '}
                            {owned ? 'Sudah dimiliki' : `🪙 ${fur.price}`}
                          </Text>
                        </View>
                        {owned ? (
                          <Pressable
                            disabled={busy}
                            onPress={() =>
                              onPlaceFurniture(
                                selectedHouseSlot,
                                placedHere ? null : fur.id
                              )
                            }
                            style={[
                              styles.equipBtn,
                              placedHere && styles.unequipBtn,
                            ]}
                          >
                            <Text style={styles.equipBtnText}>
                              {placedHere ? 'Angkat' : 'Pasang'}
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            disabled={busy || state.coins < fur.price}
                            onPress={() =>
                              onBuyOutfitOrFurniture(
                                'FURNITURE',
                                fur.id,
                                fur.price
                              )
                            }
                            style={[
                              styles.buyBtn,
                              state.coins < fur.price && styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.buyBtnText}>
                              Beli 🪙{fur.price}
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </View>
              </>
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
    backgroundColor: 'rgba(28, 18, 10, 0.56)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '89%',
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
  coinBadge: {
    fontSize: 13,
    fontWeight: '800',
    color: '#B87214',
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
  tabBar: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: '#F3E5CE',
  },
  tabItemActive: {
    backgroundColor: '#D97745',
  },
  tabEmoji: {
    fontSize: 16,
  },
  tabText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#5B371D',
    marginTop: 2,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  body: {
    gap: 12,
    paddingBottom: 24,
  },
  storageCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#EAD7BD',
    gap: 12,
  },
  storageTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  buildingThumb: {
    width: 54,
    height: 54,
  },
  storageTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#4F311C',
  },
  storageHint: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#8C6747',
    marginTop: 3,
  },
  meterTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: '#EFE3D0',
    overflow: 'hidden',
    marginTop: 6,
  },
  meterFillSilo: {
    height: '100%',
    backgroundColor: '#E59F38',
    borderRadius: 99,
  },
  meterFillBarn: {
    height: '100%',
    backgroundColor: '#D9534F',
    borderRadius: 99,
  },
  upgradeBtn: {
    backgroundColor: '#3B9B54',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  upgradeBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  matBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  matPill: {
    backgroundColor: '#FFF3DF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  matText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6C472B',
  },
  itemGrid: {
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
    fontSize: 22,
  },
  stockName: {
    fontSize: 11,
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
  roadsideBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF2E5',
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E8C5A5',
  },
  roadsideImg: {
    width: 58,
    height: 58,
  },
  crateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  crateEmpty: {
    width: '31.5%',
    minHeight: 96,
    backgroundColor: '#F5E7D2',
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C9AB84',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  crateEmptyIcon: {
    fontSize: 22,
    opacity: 0.6,
  },
  crateEmptyText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#9A7856',
    textAlign: 'center',
    marginTop: 4,
  },
  crateFilled: {
    width: '31.5%',
    backgroundColor: '#FFFDF7',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#D99B52',
    alignItems: 'center',
    padding: 8,
    gap: 2,
  },
  crateEmoji: {
    fontSize: 24,
  },
  crateTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4F311C',
  },
  crateSeller: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#8C6747',
    marginBottom: 4,
  },
  claimCrateBtn: {
    width: '100%',
    backgroundColor: '#D9822B',
    paddingVertical: 5,
    borderRadius: 8,
    alignItems: 'center',
  },
  claimPartnerBtn: {
    backgroundColor: '#E15B78',
  },
  claimCrateText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  subHeading: {
    fontSize: 13,
    fontWeight: '900',
    color: '#5B371D',
    marginTop: 4,
  },
  sellList: {
    gap: 8,
  },
  sellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EAD7BD',
    gap: 10,
  },
  sellEmoji: {
    fontSize: 24,
  },
  sellName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#4F311C',
  },
  sellSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8C6747',
  },
  putStallBtn: {
    backgroundColor: '#3B9B54',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  putStallText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  bobaPreviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#EAD7BD',
    gap: 10,
  },
  bobaSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ownerPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F3E5CE',
    alignItems: 'center',
  },
  ownerPillActive: {
    backgroundColor: '#E15B78',
  },
  ownerPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#5B371D',
  },
  ownerPillTextActive: {
    color: '#FFFFFF',
  },
  equippedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  eqSlot: {
    flex: 1,
    backgroundColor: '#FFF7E8',
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E6CFAF',
  },
  eqEmoji: {
    fontSize: 20,
  },
  eqSlotLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#7A5434',
    marginTop: 2,
  },
  shopCatalogList: {
    gap: 8,
  },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EAD7BD',
    gap: 10,
  },
  catalogEmoji: {
    fontSize: 26,
  },
  catalogName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#4F311C',
  },
  catalogMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8C6747',
  },
  buyBtn: {
    backgroundColor: '#D9822B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  buyBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  equipBtn: {
    backgroundColor: '#3B9B54',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  unequipBtn: {
    backgroundColor: '#9E5A47',
  },
  equipBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  houseRoomCard: {
    backgroundColor: '#FFF6EA',
    borderRadius: 20,
    padding: 14,
    borderWidth: 2,
    borderColor: '#DFB689',
    gap: 12,
  },
  houseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  houseThumb: {
    width: 56,
    height: 56,
  },
  roomGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roomSlot: {
    width: '31.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E5CFAF',
  },
  roomSlotSelected: {
    borderColor: '#E15B78',
    borderWidth: 2.5,
    backgroundColor: '#FFF0F3',
  },
  roomSlotEmoji: {
    fontSize: 24,
  },
  roomSlotName: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4F311C',
    marginTop: 3,
  },
  roomSlotSub: {
    fontSize: 9,
    fontWeight: '600',
    color: '#8C6747',
    marginTop: 1,
  },
});
