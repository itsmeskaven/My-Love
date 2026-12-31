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
import { SPECIAL_BUILDING_SPRITES, getBobaSprite } from './gardenSprites';
import {
  BOBA_OUTFITS_CATALOG,
  ROADSIDE_MAX_SLOTS,
  getItemDisplayMeta,
  type BobaOutfitCatalogItem,
  type GardenInventoryRow,
  type GardenStateRow,
} from '@/services/gardenService';

export type ShopModalTab = 'roadside' | 'boba';

interface ShopModalProps {
  visible: boolean;
  activeTab: ShopModalTab;
  onChangeTab: (tab: ShopModalTab) => void;
  state: GardenStateRow;
  inventory: GardenInventoryRow[];
  myUserId: string;
  busy: boolean;
  onListRoadside: (
    itemType: 'CROP' | 'PRODUCT',
    itemId: string,
    qty: number,
    price: number
  ) => void;
  onClaimRoadside: (slotIndex: number, isPartnerBoost: boolean) => void;
  onBuyBobaOutfit: (outfit: BobaOutfitCatalogItem) => void;
  onEquipBobaOutfit: (outfitId: string) => void;
  onClose: () => void;
}

export function ShopModal({
  visible,
  activeTab,
  onChangeTab,
  state,
  inventory,
  myUserId,
  busy,
  onListRoadside,
  onClaimRoadside,
  onBuyBobaOutfit,
  onEquipBobaOutfit,
  onClose,
}: ShopModalProps) {
  const sellableItems = inventory.filter(
    (i) =>
      (i.item_type === 'CROP' || i.item_type === 'PRODUCT') &&
      i.quantity > 0 &&
      i.item_id !== 'chicken_feed' &&
      i.item_id !== 'cow_feed'
  );

  const ownedOutfits = new Set<string>([
    'farmer',
    ...inventory
      .filter((i) => i.item_type === 'OUTFIT' && i.quantity > 0)
      .map((i) => i.item_id),
  ]);

  const currentOutfitId = state.boba_outfit || 'farmer';
  const currentOutfitMeta =
    BOBA_OUTFITS_CATALOG.find((o) => o.id === currentOutfitId) ??
    BOBA_OUTFITS_CATALOG[0];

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
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>
                {activeTab === 'roadside'
                  ? 'Kios Tepi Jalan'
                  : 'Lemari Pakaian Boba Bersama'}
              </Text>
              <Text style={styles.coinBadge}>🪙 {state.coins} Koin Bersama</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#5B371D" />
            </Pressable>
          </View>

          <View style={styles.tabBar}>
            {(
              [
                { id: 'roadside', label: 'Kios Tepi Jalan', emoji: '🏪' },
                { id: 'boba', label: 'Kostum Boba Kita', emoji: '🐻' },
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
            {/* === TAB 1: KIOS TEPI JALAN (ROADSIDE SHOP) === */}
            {activeTab === 'roadside' ? (
              <>
                <View style={styles.roadsideBanner}>
                  <Image
                    source={SPECIAL_BUILDING_SPRITES.roadside_shop}
                    style={styles.roadsideImg}
                    resizeMode="contain"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storageTitle}>
                      Kotak Pajangan ({roadsideSlots.length}/{ROADSIDE_MAX_SLOTS})
                    </Text>
                    <Text style={styles.storageHint}>
                      Jual hasil panen, telur, susu, & olahan jadi Koin Bersama.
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
                          <Text style={styles.crateEmptyText}>Kosong</Text>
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
                          {slot.sellerName}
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
                              ? `💕 +🪙${Math.round(slot.price * 1.25)}`
                              : `Jual +🪙${slot.price}`}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                <Text style={styles.subHeading}>
                  Pilih Stok Silo/Barn untuk Dijual
                </Text>
                {sellableItems.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Belum ada stok hasil panen/olahan untuk dijual.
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

            {/* === TAB 2: 1 KARAKTER BOBA BERSAMA (SPRITE KOSTUM PENUH) === */}
            {activeTab === 'boba' ? (
              <>
                <View style={styles.bobaHeroCard}>
                  <Image
                    source={getBobaSprite(currentOutfitId)}
                    style={styles.bobaHeroImg}
                    resizeMode="contain"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bobaHeroTag}>
                      BOBA PENJAGA KEBUN KITA
                    </Text>
                    <Text style={styles.storageTitle}>
                      {currentOutfitMeta.name}
                    </Text>
                    <Text style={styles.storageHint}>
                      Satu Boba milik berdua — setiap pergantian pakaian
                      langsung terlihat real-time di HP pasanganmu!
                    </Text>
                  </View>
                </View>

                <View style={styles.outfitGrid}>
                  {BOBA_OUTFITS_CATALOG.map((outfit) => {
                    const owned = ownedOutfits.has(outfit.id);
                    const equipped = currentOutfitId === outfit.id;

                    return (
                      <View
                        key={outfit.id}
                        style={[
                          styles.outfitCard,
                          equipped && styles.outfitCardEquipped,
                        ]}
                      >
                        <Image
                          source={getBobaSprite(outfit.id)}
                          style={styles.outfitThumb}
                          resizeMode="contain"
                        />
                        <Text style={styles.outfitName} numberOfLines={1}>
                          {outfit.name}
                        </Text>
                        <Text style={styles.outfitSub} numberOfLines={2}>
                          {outfit.subtitle}
                        </Text>

                        {equipped ? (
                          <View style={styles.equippedPill}>
                            <Text style={styles.equippedPillText}>
                              ✓ Dipakai
                            </Text>
                          </View>
                        ) : owned ? (
                          <Pressable
                            disabled={busy}
                            onPress={() => onEquipBobaOutfit(outfit.id)}
                            style={styles.wearBtn}
                          >
                            <Text style={styles.wearBtnText}>Pakai</Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            disabled={busy || state.coins < outfit.price}
                            onPress={() => onBuyBobaOutfit(outfit)}
                            style={[
                              styles.buyBtn,
                              state.coins < outfit.price && styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.buyBtnText}>
                              Beli 🪙{outfit.price}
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
    gap: 8,
    marginBottom: 12,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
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
    fontSize: 12,
    fontWeight: '800',
    color: '#5B371D',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  body: {
    gap: 12,
    paddingBottom: 24,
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
    minHeight: 88,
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
    fontSize: 20,
    opacity: 0.55,
  },
  crateEmptyText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#9A7856',
    marginTop: 3,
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
    fontSize: 23,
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
  emptyText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#997A5C',
    fontStyle: 'italic',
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
  bobaHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    borderWidth: 2,
    borderColor: '#E8C5A5',
    gap: 12,
  },
  bobaHeroImg: {
    width: 72,
    height: 92,
  },
  bobaHeroTag: {
    fontSize: 10,
    fontWeight: '900',
    color: '#D97745',
  },
  outfitGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  outfitCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#EAD7BD',
    gap: 4,
  },
  outfitCardEquipped: {
    borderColor: '#3B9B54',
    borderWidth: 2.5,
    backgroundColor: '#F6FFF8',
  },
  outfitThumb: {
    width: 68,
    height: 86,
  },
  outfitName: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#4F311C',
    marginTop: 2,
  },
  outfitSub: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#8C6747',
    textAlign: 'center',
    minHeight: 28,
  },
  equippedPill: {
    marginTop: 4,
    width: '100%',
    backgroundColor: '#DCFCE7',
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
  },
  equippedPillText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#166534',
  },
  wearBtn: {
    marginTop: 4,
    width: '100%',
    backgroundColor: '#3B9B54',
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  wearBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  buyBtn: {
    marginTop: 4,
    width: '100%',
    backgroundColor: '#D9822B',
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  buyBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.48,
  },
});
