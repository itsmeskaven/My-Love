import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ensureCoupleContext,
  fetchCoupleMembersPair,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  BOBA_OUTFITS_CATALOG,
  BobaOutfit,
  BobaOutfitItem,
  buyGardenShopItem,
  computeUnlockedPlotCount,
  equipBobaOutfitItem,
  FURNITURE_CATALOG,
  GardenHouseItemRow,
  GardenInventoryRow,
  GardenPlotRow,
  GardenStateRow,
  getGardenRequiredXp,
  getSeedById,
  HARVESTS_PER_NEW_PLOT,
  harvestGardenPlot,
  HOUSE_SLOTS_LABELS,
  loadFullGardenBundle,
  MAX_GARDEN_PLOTS,
  OutfitSlot,
  placeFurnitureInHouse,
  plantSeedOnPlot,
  SeedConfig,
  SEEDS_CATALOG,
  sellAllHarvestedCrops,
  WATER_COOLDOWN_MS,
  waterGardenPlot,
} from '@/services/gardenService';
import { Colors } from '@/theme/colors';
import { CoupleMemberProfile } from '@/types/models';

type ModalSheet = 'NONE' | 'SEED_PICKER' | 'PLOT_ACTION' | 'BOBA_WARDROBE' | 'HOUSE' | 'BARN';

const BOBA_QUOTES = [
  'Hari yang cerah untuk menanam bunga! 🌼',
  'Jangan lupa siram tanamanmu ya! 💧',
  'Boba senang menjaga kebun kalian berdua 🧋💕',
  'Rumah kecil kita makin nyaman! 🏡',
  'Panen yang rajin biar plot baru terbuka! 🌱',
];

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return 'Siap Panen!';
  const totalSec = Math.ceil(msRemaining / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}j ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}d`;
  }
  return `${secs}d`;
}

function findOutfitEmoji(itemId?: string | null): string | null {
  if (!itemId) return null;
  return BOBA_OUTFITS_CATALOG.find((o) => o.id === itemId)?.emoji ?? null;
}

export default function BobaGardenScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [coupleId, setCoupleId] = useState('');
  const [myUserId, setMyUserId] = useState('');
  const [me, setMe] = useState<CoupleMemberProfile | null>(null);
  const [partner, setPartner] = useState<CoupleMemberProfile | null>(null);

  const [gardenState, setGardenState] = useState<GardenStateRow | null>(null);
  const [plots, setPlots] = useState<GardenPlotRow[]>([]);
  const [inventory, setInventory] = useState<GardenInventoryRow[]>([]);
  const [houseItems, setHouseItems] = useState<GardenHouseItemRow[]>([]);

  // UI & Modal states
  const [activeSheet, setActiveSheet] = useState<ModalSheet>('NONE');
  const [selectedPlotIndex, setSelectedPlotIndex] = useState<number>(0);
  const [viewingPartnerBoba, setViewingPartnerBoba] = useState(false);
  const [wardrobeTab, setWardrobeTab] = useState<OutfitSlot>('hat');
  const [selectedHouseSlot, setSelectedHouseSlot] = useState<number>(0);
  const [bobaSpeech, setBobaSpeech] = useState(BOBA_QUOTES[0]);
  const [nowMs, setNowMs] = useState(Date.now());

  // Tick 1 detik untuk timer tanaman & cooldown siram
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const refreshBundle = useCallback(async (cId: string) => {
    const bundle = await loadFullGardenBundle(cId);
    setGardenState(bundle.state);
    setPlots(bundle.plots);
    setInventory(bundle.inventory);
    setHouseItems(bundle.houseItems);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      setLoading(true);
      try {
        const ctx = await ensureCoupleContext();
        if (!active) return;
        setCoupleId(ctx.couple.id);
        setMyUserId(ctx.userId);
        setMe(ctx.me);
        setPartner(ctx.partner);

        await refreshBundle(ctx.couple.id);

        channel = supabase
          .channel(`boba-garden-${ctx.couple.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'garden_state',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            (payload) => {
              if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                setGardenState(payload.new as GardenStateRow);
              }
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'garden_plots',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            () => {
              void refreshBundle(ctx.couple.id);
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'garden_inventory',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            () => {
              void refreshBundle(ctx.couple.id);
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'garden_house_items',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            () => {
              void refreshBundle(ctx.couple.id);
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'couple_members',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            async () => {
              const pair = await fetchCoupleMembersPair(ctx.couple.id, ctx.userId);
              if (pair.me) setMe(pair.me);
              setPartner(pair.partner);
            }
          )
          .subscribe();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat Kebun Boba.';
        Alert.alert('Kebun Boba', msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [refreshBundle]);

  const myName = me?.display_name || 'Saya';
  const partnerName = partner?.display_name || 'Pasangan';

  const gardenLevel = gardenState?.garden_level ?? 1;
  const gardenXp = gardenState?.garden_xp ?? 0;
  const reqXp = getGardenRequiredXp(gardenLevel);
  const xpPct = Math.min(100, Math.max(0, (gardenXp / reqXp) * 100));
  const coins = gardenState?.coins ?? 0;

  const harvestCounts = gardenState?.harvest_counts ?? {};
  const myHarvests = Number(harvestCounts[myUserId]) || 0;
  const partnerHarvests = partner?.user_id
    ? Number(harvestCounts[partner.user_id]) || 0
    : 0;
  const unlockedPlots = computeUnlockedPlotCount(harvestCounts);

  const plotsByIndex = useMemo(() => {
    const map: Record<number, GardenPlotRow> = {};
    for (const p of plots) map[p.plot_index] = p;
    return map;
  }, [plots]);

  const ownedOutfits = useMemo(() => {
    const set = new Set<string>();
    for (const row of inventory) {
      if (row.item_type === 'OUTFIT' && row.quantity > 0) set.add(row.item_id);
    }
    return set;
  }, [inventory]);

  const ownedFurniture = useMemo(() => {
    const set = new Set<string>();
    for (const row of inventory) {
      if (row.item_type === 'FURNITURE' && row.quantity > 0) set.add(row.item_id);
    }
    return set;
  }, [inventory]);

  const cropInventory = useMemo(
    () => inventory.filter((i) => i.item_type === 'CROP' && i.quantity > 0),
    [inventory]
  );

  const activeBobaOwnerId =
    viewingPartnerBoba && partner?.user_id ? partner.user_id : myUserId;
  const activeBobaOutfit: BobaOutfit =
    gardenState?.boba_outfits?.[activeBobaOwnerId] ?? {};
  const myBobaOutfit: BobaOutfit =
    gardenState?.boba_outfits?.[myUserId] ?? {};

  const activePlot = plotsByIndex[selectedPlotIndex] ?? null;

  // === Handlers ===
  const handleTapPlot = (idx: number) => {
    if (idx >= unlockedPlots) {
      const nextUnlockNeeded =
        HARVESTS_PER_NEW_PLOT - (myHarvests % HARVESTS_PER_NEW_PLOT);
      Alert.alert(
        'Plot Masih Terkunci 🔒',
        `Panen ${nextUnlockNeeded} kali lagi untuk membuka plot tanah berikutnya!`
      );
      return;
    }

    setSelectedPlotIndex(idx);
    const plot = plotsByIndex[idx];
    if (!plot || !plot.seed_id) {
      setActiveSheet('SEED_PICKER');
    } else {
      setActiveSheet('PLOT_ACTION');
    }
  };

  const handlePlantSeed = async (seed: SeedConfig) => {
    if (!gardenState || !coupleId || busy) return;
    setBusy(true);
    try {
      await plantSeedOnPlot({
        coupleId,
        plotIndex: selectedPlotIndex,
        seed,
        currentState: gardenState,
        plantedBy: myName,
      });
      setActiveSheet('NONE');
      await refreshBundle(coupleId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menanam benih.';
      Alert.alert('Kebun Boba', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleWaterPlot = async () => {
    if (!activePlot || !coupleId || busy) return;
    setBusy(true);
    try {
      await waterGardenPlot(activePlot);
      setActiveSheet('NONE');
      await refreshBundle(coupleId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Belum bisa menyiram.';
      Alert.alert('Siram Tanaman', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleHarvestPlot = async (sellDirectly: boolean) => {
    if (!activePlot || !gardenState || !coupleId || busy) return;
    setBusy(true);
    try {
      const res = await harvestGardenPlot({
        plot: activePlot,
        currentState: gardenState,
        userId: myUserId,
        sellDirectly,
      });
      setActiveSheet('NONE');
      await refreshBundle(coupleId);
      setBobaSpeech(
        sellDirectly
          ? `Asyik! Panen laku +${res.earnedCoins} koin & +${res.earnedXp} XP! 🪙`
          : `Hasil panen disimpan ke Lumbung (+${res.earnedXp} XP)! 🌾`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memanen.';
      Alert.alert('Panen', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSellAllBarn = async () => {
    if (!gardenState || !coupleId || busy) return;
    setBusy(true);
    try {
      const gained = await sellAllHarvestedCrops({
        coupleId,
        currentCoins: gardenState.coins,
        inventory,
      });
      await refreshBundle(coupleId);
      if (gained > 0) {
        Alert.alert('Terjual! 🪙', `Semua hasil panen terjual seharga +${gained} Koin!`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menjual hasil panen.';
      Alert.alert('Lumbung', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleBuyOrEquipOutfit = async (item: BobaOutfitItem) => {
    if (!gardenState || !coupleId || busy) return;
    const isOwned = ownedOutfits.has(item.id);
    const currentlyEquipped = myBobaOutfit[item.slot] === item.id;

    setBusy(true);
    try {
      if (!isOwned) {
        await buyGardenShopItem({
          coupleId,
          currentCoins: gardenState.coins,
          itemType: 'OUTFIT',
          itemId: item.id,
          price: item.price,
        });
      }
      await equipBobaOutfitItem({
        currentState: {
          ...gardenState,
          coins: isOwned ? gardenState.coins : gardenState.coins - item.price,
        },
        userId: myUserId,
        slot: item.slot,
        itemId: currentlyEquipped ? null : item.id,
      });
      setViewingPartnerBoba(false);
      await refreshBundle(coupleId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses pakaian Boba.';
      Alert.alert('Toko Pakaian Boba', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleBuyOrPlaceFurniture = async (furnitureId: string, price: number) => {
    if (!gardenState || !coupleId || busy) return;
    const isOwned = ownedFurniture.has(furnitureId);

    setBusy(true);
    try {
      if (!isOwned) {
        await buyGardenShopItem({
          coupleId,
          currentCoins: gardenState.coins,
          itemType: 'FURNITURE',
          itemId: furnitureId,
          price,
        });
      }
      await placeFurnitureInHouse({
        coupleId,
        slotIndex: selectedHouseSlot,
        furnitureId,
        placedBy: myName,
      });
      await refreshBundle(coupleId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memasang perabotan.';
      Alert.alert('Rumah Bersama', msg);
    } finally {
      setBusy(false);
    }
  };

  const houseBySlot = useMemo(() => {
    const map: Record<number, GardenHouseItemRow> = {};
    for (const h of houseItems) map[h.slot_index] = h;
    return map;
  }, [houseItems]);

  if (loading) {
    return (
      <View style={styles.loaderScreen}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loaderText}>Membuka Kebun Boba...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      {/* HUD Atas Full-Screen: Tombol Back Kecil, Level Kebun, & Koin Bersama */}
      <View style={[styles.topHud, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.smallBackBtn}
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={20} color={Colors.text} />
        </Pressable>

        <View style={styles.levelHudBox}>
          <View style={styles.levelHudTop}>
            <Text style={styles.levelHudText}>🌱 Kebun Lv.{gardenLevel}</Text>
            <Text style={styles.xpHudText}>
              {gardenXp}/{reqXp} XP
            </Text>
          </View>
          <View style={styles.xpTrack}>
            <View style={[styles.xpFill, { width: `${xpPct}%` }]} />
          </View>
        </View>

        <View style={styles.coinPill}>
          <Text style={styles.coinEmoji}>🪙</Text>
          <Text style={styles.coinText}>{coins}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.gardenScroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Padang Rumput Kebun + Rumah Kecil di Sudut + Beruang Boba Berjalan Acak */}
        <WanderingBobaMeadow
          outfit={activeBobaOutfit}
          bobaOwnerLabel={
            viewingPartnerBoba ? `Boba ${partnerName}` : `Boba ${myName}`
          }
          speech={bobaSpeech}
          hasPartner={Boolean(partner)}
          onToggleOwner={() => setViewingPartnerBoba((v) => !v)}
          onTapBoba={() => {
            setBobaSpeech(
              BOBA_QUOTES[Math.floor(Math.random() * BOBA_QUOTES.length)]
            );
            setActiveSheet('BOBA_WARDROBE');
          }}
          onOpenHouse={() => setActiveSheet('HOUSE')}
          furnitureCount={houseItems.length}
        />

        {/* Info Progress Pembukaan Plot Tanah */}
        <View style={styles.harvestBanner}>
          <Text style={styles.harvestBannerText}>
            🌾 Panen {myName}: {myHarvests} · {partnerName}: {partnerHarvests} (Plot{' '}
            {unlockedPlots}/{MAX_GARDEN_PLOTS} terbuka · tiap +10 panen buka 1 plot)
          </Text>
        </View>

        {/* Grid 12 Plot Tanah (3 Kolom x 4 Baris) */}
        <View style={styles.plotsGrid}>
          {Array.from({ length: MAX_GARDEN_PLOTS }, (_, idx) => {
            const unlocked = idx < unlockedPlots;
            const plot = plotsByIndex[idx];
            const seed = getSeedById(plot?.seed_id);
            const readyMs = plot?.ready_at
              ? new Date(plot.ready_at).getTime()
              : 0;
            const plantedMs = plot?.planted_at
              ? new Date(plot.planted_at).getTime()
              : 0;
            const remainingMs = readyMs - nowMs;
            const isReady = Boolean(seed && plot?.ready_at && remainingMs <= 0);
            const totalGrowMs = Math.max(1000, readyMs - plantedMs);
            const growPct = seed
              ? isReady
                ? 100
                : Math.min(99, Math.max(6, Math.round(((totalGrowMs - remainingMs) / totalGrowMs) * 100)))
              : 0;

            const canWater =
              seed &&
              !isReady &&
              (!plot?.last_watered_at ||
                nowMs - new Date(plot.last_watered_at).getTime() >=
                  WATER_COOLDOWN_MS);

            return (
              <Pressable
                key={idx}
                onPress={() => handleTapPlot(idx)}
                style={[
                  styles.plotTile,
                  !unlocked && styles.plotLocked,
                  isReady && styles.plotReady,
                ]}
              >
                {!unlocked ? (
                  <>
                    <Text style={styles.lockIcon}>🔒</Text>
                    <Text style={styles.lockSub}>Plot #{idx + 1}</Text>
                  </>
                ) : !seed ? (
                  <>
                    <Text style={styles.emptySoilPlus}>＋</Text>
                    <Text style={styles.emptySoilLabel}>Tanam</Text>
                  </>
                ) : (
                  <>
                    {canWater && <Text style={styles.waterDropHint}>💧</Text>}
                    <Text style={styles.cropEmoji}>
                      {isReady ? seed.emoji : seed.sproutEmoji}
                    </Text>
                    <Text style={styles.cropName} numberOfLines={1}>
                      {seed.name}
                    </Text>
                    <Text
                      style={[
                        styles.cropTimer,
                        isReady && styles.cropTimerReady,
                      ]}
                    >
                      {formatCountdown(remainingMs)}
                    </Text>
                    <View style={styles.plotProgressTrack}>
                      <View
                        style={[
                          styles.plotProgressFill,
                          { width: `${growPct}%` },
                          isReady && styles.plotProgressReady,
                        ]}
                      />
                    </View>
                  </>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Dock Menu Game Bawah */}
      <View style={[styles.bottomDock, { paddingBottom: Math.max(12, insets.bottom) }]}>
        <Pressable
          style={styles.dockBtn}
          onPress={() => setActiveSheet('BARN')}
        >
          <Text style={styles.dockEmoji}>🌾</Text>
          <Text style={styles.dockLabel}>
            Lumbung ({cropInventory.reduce((s, c) => s + c.quantity, 0)})
          </Text>
        </Pressable>

        <Pressable
          style={styles.dockBtn}
          onPress={() => setActiveSheet('BOBA_WARDROBE')}
        >
          <Text style={styles.dockEmoji}>🧸</Text>
          <Text style={styles.dockLabel}>Baju Boba</Text>
        </Pressable>

        <Pressable
          style={styles.dockBtn}
          onPress={() => setActiveSheet('HOUSE')}
        >
          <Text style={styles.dockEmoji}>🏡</Text>
          <Text style={styles.dockLabel}>Rumah Kita</Text>
        </Pressable>
      </View>

      {/* 1. MODAL PILIH BENIH TANAMAN */}
      <Modal
        visible={activeSheet === 'SEED_PICKER'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveSheet('NONE')}
      >
        <View style={styles.sheetOverlay}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                Pilih Benih · Plot #{selectedPlotIndex + 1}
              </Text>
              <Pressable onPress={() => setActiveSheet('NONE')}>
                <Ionicons name="close" size={22} color={Colors.text} />
              </Pressable>
            </View>

            <ScrollView style={styles.sheetScroll}>
              {SEEDS_CATALOG.map((seed) => {
                const locked = gardenLevel < seed.unlockLevel;
                const affordable = coins >= seed.seedCost;
                return (
                  <Pressable
                    key={seed.id}
                    disabled={locked || !affordable || busy}
                    onPress={() => void handlePlantSeed(seed)}
                    style={[
                      styles.catalogRow,
                      (locked || !affordable) && styles.catalogRowDim,
                    ]}
                  >
                    <Text style={styles.catalogEmoji}>{seed.emoji}</Text>
                    <View style={styles.catalogInfo}>
                      <Text style={styles.catalogName}>
                        {seed.name}{' '}
                        {locked ? `(Terbuka Lv.${seed.unlockLevel})` : ''}
                      </Text>
                      <Text style={styles.catalogSub}>
                        ⏱️ {seed.durationLabel} · Jual 🪙 {seed.sellPrice} · +
                        {seed.xpReward} XP
                      </Text>
                    </View>
                    <View style={styles.buyPill}>
                      <Text style={styles.buyPillText}>
                        {locked ? '🔒' : `🪙 ${seed.seedCost}`}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 2. MODAL AKSI PLOT (SIRAM -25% WAKTU / PANEN) */}
      <Modal
        visible={activeSheet === 'PLOT_ACTION' && Boolean(activePlot)}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveSheet('NONE')}
      >
        <View style={styles.sheetOverlay}>
          {activePlot && (
            <View style={styles.actionCard}>
              {(() => {
                const seed = getSeedById(activePlot.seed_id);
                const remMs = activePlot.ready_at
                  ? new Date(activePlot.ready_at).getTime() - nowMs
                  : 0;
                const ready = remMs <= 0;
                const waterWaitMs = activePlot.last_watered_at
                  ? WATER_COOLDOWN_MS -
                    (nowMs - new Date(activePlot.last_watered_at).getTime())
                  : 0;

                return (
                  <>
                    <Text style={styles.bigActionEmoji}>
                      {ready ? seed?.emoji : seed?.sproutEmoji}
                    </Text>
                    <Text style={styles.sheetTitle}>
                      {seed?.name} (Plot #{selectedPlotIndex + 1})
                    </Text>
                    <Text style={styles.actionMeta}>
                      Ditanam oleh {activePlot.planted_by || 'Pasangan'} ·{' '}
                      {formatCountdown(remMs)}
                    </Text>

                    {ready ? (
                      <View style={styles.actionBtnsCol}>
                        <Pressable
                          onPress={() => void handleHarvestPlot(true)}
                          disabled={busy}
                          style={styles.primaryGameBtn}
                        >
                          <Text style={styles.primaryGameBtnText}>
                            🪙 Panen & Jual Langsung (+{seed?.sellPrice} Koin)
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleHarvestPlot(false)}
                          disabled={busy}
                          style={styles.secondaryGameBtn}
                        >
                          <Text style={styles.secondaryGameBtnText}>
                            🌾 Panen & Simpan ke Lumbung
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <View style={styles.actionBtnsCol}>
                        <Pressable
                          onPress={() => void handleWaterPlot()}
                          disabled={busy || waterWaitMs > 0}
                          style={[
                            styles.waterBtn,
                            (busy || waterWaitMs > 0) && styles.btnDim,
                          ]}
                        >
                          <Text style={styles.primaryGameBtnText}>
                            {waterWaitMs > 0
                              ? `💧 Cooldown Siram (${Math.ceil(
                                  waterWaitMs / 60_000
                                )}m)`
                              : '💧 Siram Tanaman (-25% Waktu Tumbuh)'}
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    <Pressable
                      onPress={() => setActiveSheet('NONE')}
                      style={styles.closeTextBtn}
                    >
                      <Text style={styles.closeTextLabel}>Tutup</Text>
                    </Pressable>
                  </>
                );
              })()}
            </View>
          )}
        </View>
      </Modal>

      {/* 3. MODAL TOKO & LEMARI PAKAIAN BOBA */}
      <Modal
        visible={activeSheet === 'BOBA_WARDROBE'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveSheet('NONE')}
      >
        <View style={styles.sheetOverlay}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                🧸 Toko & Kostum Boba ({myName}) · 🪙 {coins}
              </Text>
              <Pressable onPress={() => setActiveSheet('NONE')}>
                <Ionicons name="close" size={22} color={Colors.text} />
              </Pressable>
            </View>

            <View style={styles.slotTabs}>
              {(
                [
                  ['hat', 'Topi'],
                  ['glasses', 'Kacamata'],
                  ['scarf', 'Syal'],
                  ['shirt', 'Baju'],
                  ['accessory', 'Aksesori'],
                ] as [OutfitSlot, string][]
              ).map(([slotKey, label]) => (
                <Pressable
                  key={slotKey}
                  onPress={() => setWardrobeTab(slotKey)}
                  style={[
                    styles.slotTabChip,
                    wardrobeTab === slotKey && styles.slotTabChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.slotTabText,
                      wardrobeTab === slotKey && styles.slotTabTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView style={styles.sheetScroll}>
              {BOBA_OUTFITS_CATALOG.filter((o) => o.slot === wardrobeTab).map(
                (item) => {
                  const owned = ownedOutfits.has(item.id);
                  const equipped = myBobaOutfit[item.slot] === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      disabled={busy}
                      onPress={() => void handleBuyOrEquipOutfit(item)}
                      style={styles.catalogRow}
                    >
                      <Text style={styles.catalogEmoji}>{item.emoji}</Text>
                      <View style={styles.catalogInfo}>
                        <Text style={styles.catalogName}>{item.name}</Text>
                        <Text style={styles.catalogSub}>
                          {equipped
                            ? 'Sedang dipakai oleh Boba kamu'
                            : owned
                              ? 'Sudah dimiliki · Ketuk untuk pakai'
                              : `Harga 🪙 ${item.price}`}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.buyPill,
                          equipped && styles.equippedPill,
                        ]}
                      >
                        <Text
                          style={[
                            styles.buyPillText,
                            equipped && styles.equippedPillText,
                          ]}
                        >
                          {equipped
                            ? 'Lepas'
                            : owned
                              ? 'Pakai'
                              : `🪙 ${item.price}`}
                        </Text>
                      </View>
                    </Pressable>
                  );
                }
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 4. MODAL RUMAH BERSAMA & TOKO PERABOTAN */}
      <Modal
        visible={activeSheet === 'HOUSE'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveSheet('NONE')}
      >
        <View style={styles.sheetOverlay}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                🏡 Rumah Kecil Kita · 🪙 {coins}
              </Text>
              <Pressable onPress={() => setActiveSheet('NONE')}>
                <Ionicons name="close" size={22} color={Colors.text} />
              </Pressable>
            </View>

            {/* Interior Ruangan 6 Slot */}
            <View style={styles.houseRoomBox}>
              <Text style={styles.houseRoomCaption}>
                Ketuk sudut ruangan di bawah lalu pilih perabotan untuk dipasang:
              </Text>
              <View style={styles.houseGrid}>
                {HOUSE_SLOTS_LABELS.map((slotLabel, sIdx) => {
                  const placed = houseBySlot[sIdx];
                  const furn = FURNITURE_CATALOG.find(
                    (f) => f.id === placed?.furniture_id
                  );
                  const selected = selectedHouseSlot === sIdx;
                  return (
                    <Pressable
                      key={sIdx}
                      onPress={() => setSelectedHouseSlot(sIdx)}
                      style={[
                        styles.houseSlotCell,
                        selected && styles.houseSlotSelected,
                      ]}
                    >
                      <Text style={styles.houseSlotEmoji}>
                        {furn ? furn.emoji : '➕'}
                      </Text>
                      <Text style={styles.houseSlotName} numberOfLines={1}>
                        {furn ? furn.name : `Slot #${sIdx + 1}`}
                      </Text>
                      <Text style={styles.houseSlotHint} numberOfLines={1}>
                        {slotLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <ScrollView style={styles.sheetScroll}>
              {houseBySlot[selectedHouseSlot] && (
                <Pressable
                  onPress={() =>
                    void placeFurnitureInHouse({
                      coupleId,
                      slotIndex: selectedHouseSlot,
                      furnitureId: null,
                      placedBy: myName,
                    }).then(() => refreshBundle(coupleId))
                  }
                  style={styles.removeFurnBtn}
                >
                  <Text style={styles.removeFurnText}>
                    Kosongkan Slot #{selectedHouseSlot + 1}
                  </Text>
                </Pressable>
              )}

              {FURNITURE_CATALOG.map((f) => {
                const owned = ownedFurniture.has(f.id);
                const placedHere =
                  houseBySlot[selectedHouseSlot]?.furniture_id === f.id;
                return (
                  <Pressable
                    key={f.id}
                    disabled={busy || placedHere}
                    onPress={() => void handleBuyOrPlaceFurniture(f.id, f.price)}
                    style={styles.catalogRow}
                  >
                    <Text style={styles.catalogEmoji}>{f.emoji}</Text>
                    <View style={styles.catalogInfo}>
                      <Text style={styles.catalogName}>{f.name}</Text>
                      <Text style={styles.catalogSub}>
                        {f.category} ·{' '}
                        {owned ? 'Sudah dibeli' : `Harga 🪙 ${f.price}`}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.buyPill,
                        placedHere && styles.equippedPill,
                      ]}
                    >
                      <Text
                        style={[
                          styles.buyPillText,
                          placedHere && styles.equippedPillText,
                        ]}
                      >
                        {placedHere
                          ? 'Terpasang'
                          : owned
                            ? `Pasang #${selectedHouseSlot + 1}`
                            : `🪙 ${f.price}`}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 5. MODAL LUMBUNG HASIL PANEN */}
      <Modal
        visible={activeSheet === 'BARN'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveSheet('NONE')}
      >
        <View style={styles.sheetOverlay}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>🌾 Lumbung Hasil Panen</Text>
              <Pressable onPress={() => setActiveSheet('NONE')}>
                <Ionicons name="close" size={22} color={Colors.text} />
              </Pressable>
            </View>

            {cropInventory.length === 0 ? (
              <Text style={styles.emptyBarnText}>
                Lumbung masih kosong. Panen tanaman dari kebun untuk menyimpan atau menjualnya jadi Koin Bersama!
              </Text>
            ) : (
              <>
                <ScrollView style={styles.sheetScroll}>
                  {cropInventory.map((row) => {
                    const seed = getSeedById(row.item_id);
                    return (
                      <View key={row.id} style={styles.catalogRow}>
                        <Text style={styles.catalogEmoji}>
                          {seed?.emoji ?? '🌾'}
                        </Text>
                        <View style={styles.catalogInfo}>
                          <Text style={styles.catalogName}>
                            {seed?.name ?? row.item_id} × {row.quantity}
                          </Text>
                          <Text style={styles.catalogSub}>
                            Nilai jual total: 🪙{' '}
                            {(seed?.sellPrice ?? 10) * row.quantity}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>

                <Pressable
                  onPress={() => void handleSellAllBarn()}
                  disabled={busy}
                  style={styles.primaryGameBtn}
                >
                  <Text style={styles.primaryGameBtnText}>
                    🪙 Jual Semua Hasil Panen Jadi Koin
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

/**
 * Padang Rumput dengan Rumah Kecil di sudut kanan & Beruang "Boba" berjalan-jalan acak
 */
function WanderingBobaMeadow({
  outfit,
  bobaOwnerLabel,
  speech,
  hasPartner,
  onToggleOwner,
  onTapBoba,
  onOpenHouse,
  furnitureCount,
}: {
  outfit: BobaOutfit;
  bobaOwnerLabel: string;
  speech: string;
  hasPartner: boolean;
  onToggleOwner: () => void;
  onTapBoba: () => void;
  onOpenHouse: () => void;
  furnitureCount: number;
}) {
  const [meadowWidth, setMeadowWidth] = useState(320);
  const [facingRight, setFacingRight] = useState(true);

  const posX = useRef(new Animated.Value(36)).current;
  const posY = useRef(new Animated.Value(62)).current;
  const bounceY = useRef(new Animated.Value(0)).current;
  const lastXRef = useRef(36);

  useEffect(() => {
    const loopBounce = Animated.loop(
      Animated.sequence([
        Animated.timing(bounceY, {
          toValue: -5,
          duration: 380,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bounceY, {
          toValue: 0,
          duration: 380,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loopBounce.start();
    return () => loopBounce.stop();
  }, [bounceY]);

  useEffect(() => {
    const maxX = Math.max(60, meadowWidth - 110);
    const interval = setInterval(() => {
      const nextX = Math.floor(14 + Math.random() * maxX);
      const nextY = Math.floor(46 + Math.random() * 68);
      setFacingRight(nextX >= lastXRef.current);
      lastXRef.current = nextX;

      Animated.parallel([
        Animated.timing(posX, {
          toValue: nextX,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(posY, {
          toValue: nextY,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]).start();
    }, 3100);

    return () => clearInterval(interval);
  }, [meadowWidth, posX, posY]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 120) setMeadowWidth(w);
  };

  const hatEmoji = findOutfitEmoji(outfit.hat);
  const glassesEmoji = findOutfitEmoji(outfit.glasses);
  const scarfEmoji = findOutfitEmoji(outfit.scarf);
  const shirtEmoji = findOutfitEmoji(outfit.shirt);
  const accEmoji = findOutfitEmoji(outfit.accessory);

  return (
    <View style={styles.meadowCard} onLayout={onLayout}>
      {/* Balon Ucapan Boba & Toggle Lihat Boba Pasangan */}
      <View style={styles.meadowTopRow}>
        <View style={styles.speechBubble}>
          <Text style={styles.speechText} numberOfLines={2}>
            {speech}
          </Text>
        </View>

        {/* Rumah Kecil di Sudut Kebun */}
        <Pressable onPress={onOpenHouse} style={styles.cottageCorner}>
          <Text style={styles.cottageIcon}>🏡</Text>
          <Text style={styles.cottageLabel}>Rumah ({furnitureCount}/6)</Text>
        </Pressable>
      </View>

      {/* Sprite Beruang Boba Berjalan */}
      <Animated.View
        style={[
          styles.bobaActor,
          {
            transform: [
              { translateX: posX },
              { translateY: posY },
              { translateY: bounceY },
            ],
          },
        ]}
      >
        <Pressable onPress={onTapBoba} style={styles.bobaTapArea}>
          <View
            style={[
              styles.bearSprite,
              !facingRight && { transform: [{ scaleX: -1 }] },
            ]}
          >
            {hatEmoji && <Text style={styles.layerHat}>{hatEmoji}</Text>}

            {/* Telinga & Kepala Beruang Cokelat Susu "Boba" */}
            <View style={styles.bearEarsRow}>
              <View style={styles.bearEar} />
              <View style={styles.bearEar} />
            </View>

            <View style={styles.bearHead}>
              <View style={styles.bearEyesRow}>
                <View style={styles.bearEye} />
                <View style={styles.bearEye} />
              </View>
              {glassesEmoji && (
                <Text style={styles.layerGlasses}>{glassesEmoji}</Text>
              )}
              <View style={styles.bearCheeksRow}>
                <View style={styles.bearBlush} />
                <View style={styles.bearSnout}>
                  <View style={styles.bearNose} />
                </View>
                <View style={styles.bearBlush} />
              </View>
            </View>

            <View style={styles.bearBody}>
              {shirtEmoji && <Text style={styles.layerShirt}>{shirtEmoji}</Text>}
              {scarfEmoji && <Text style={styles.layerScarf}>{scarfEmoji}</Text>}
            </View>

            {accEmoji && <Text style={styles.layerAcc}>{accEmoji}</Text>}
          </View>

          <View style={styles.bobaNameTag}>
            <Text style={styles.bobaNameText}>{bobaOwnerLabel}</Text>
          </View>
        </Pressable>
      </Animated.View>

      {hasPartner && (
        <Pressable onPress={onToggleOwner} style={styles.switchBobaPill}>
          <Ionicons name="swap-horizontal" size={14} color={Colors.primaryDark} />
          <Text style={styles.switchBobaText}>Ganti Tampilan Boba</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECF7E8' },
  loaderScreen: {
    flex: 1,
    backgroundColor: '#ECF7E8',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loaderText: { fontSize: 14, fontWeight: '700', color: '#2F5233' },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 10,
    backgroundColor: 'rgba(255,248,246,0.92)',
    borderBottomWidth: 1,
    borderBottomColor: '#DCEAD6',
  },
  smallBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelHudBox: { flex: 1 },
  levelHudTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  levelHudText: { fontSize: 13, fontWeight: '800', color: '#2F5233' },
  xpHudText: { fontSize: 11, fontWeight: '700', color: Colors.textMuted },
  xpTrack: {
    height: 7,
    borderRadius: 99,
    backgroundColor: '#DCEAD6',
    overflow: 'hidden',
  },
  xpFill: { height: '100%', backgroundColor: '#4D9F56', borderRadius: 99 },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
  },
  coinEmoji: { fontSize: 14 },
  coinText: { fontSize: 13, fontWeight: '800', color: '#92400E' },
  gardenScroll: { padding: 14, gap: 12, paddingBottom: 24 },
  meadowCard: {
    height: 196,
    borderRadius: 24,
    backgroundColor: '#C9E9BE',
    borderWidth: 2,
    borderColor: '#A9D69B',
    padding: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  meadowTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    zIndex: 5,
  },
  speechBubble: {
    flex: 1,
    marginRight: 10,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  speechText: { fontSize: 11.5, fontWeight: '600', color: Colors.text },
  cottageCorner: {
    backgroundColor: '#FFF8F6',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 7,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.secondary,
    elevation: 3,
  },
  cottageIcon: { fontSize: 28 },
  cottageLabel: { fontSize: 10, fontWeight: '800', color: Colors.primaryDark },
  bobaActor: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 8,
  },
  bobaTapArea: { alignItems: 'center' },
  bearSprite: { width: 64, height: 74, alignItems: 'center', justifyContent: 'flex-end' },
  layerHat: { position: 'absolute', top: -12, fontSize: 22, zIndex: 15 },
  bearEarsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 46,
    marginBottom: -7,
  },
  bearEar: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: '#A47148',
    borderWidth: 2,
    borderColor: '#7F5539',
  },
  bearHead: {
    width: 46,
    height: 38,
    borderRadius: 20,
    backgroundColor: '#B07D56',
    borderWidth: 2,
    borderColor: '#7F5539',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bearEyesRow: { flexDirection: 'row', gap: 12, marginTop: 3 },
  bearEye: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#2B1B17' },
  layerGlasses: { position: 'absolute', top: 6, fontSize: 18, zIndex: 14 },
  bearCheeksRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  bearBlush: {
    width: 7,
    height: 4,
    borderRadius: 3,
    backgroundColor: '#F48FB1',
  },
  bearSnout: {
    width: 14,
    height: 10,
    borderRadius: 6,
    backgroundColor: '#F3D5B5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bearNose: { width: 5, height: 3.5, borderRadius: 2, backgroundColor: '#4A2C2A' },
  bearBody: {
    width: 36,
    height: 24,
    borderRadius: 13,
    backgroundColor: '#B07D56',
    borderWidth: 2,
    borderColor: '#7F5539',
    marginTop: -3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  layerShirt: { fontSize: 17 },
  layerScarf: { position: 'absolute', top: -7, fontSize: 16, zIndex: 14 },
  layerAcc: { position: 'absolute', right: -10, bottom: 2, fontSize: 19, zIndex: 16 },
  bobaNameTag: {
    marginTop: 2,
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  bobaNameText: { fontSize: 9.5, fontWeight: '800', color: Colors.text },
  switchBobaPill: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,248,246,0.92)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Colors.secondary,
    zIndex: 10,
  },
  switchBobaText: { fontSize: 10.5, fontWeight: '700', color: Colors.primaryDark },
  harvestBanner: {
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#DCEAD6',
  },
  harvestBannerText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2F5233',
    textAlign: 'center',
  },
  plotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  plotTile: {
    width: '31.5%',
    height: 106,
    borderRadius: 18,
    backgroundColor: '#8D6E63',
    borderWidth: 2.5,
    borderColor: '#6D4C41',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  plotLocked: {
    backgroundColor: '#CBD5E1',
    borderColor: '#94A3B8',
    opacity: 0.78,
  },
  plotReady: {
    backgroundColor: '#7CB342',
    borderColor: '#FACC15',
    borderWidth: 3,
  },
  lockIcon: { fontSize: 22 },
  lockSub: { fontSize: 10.5, fontWeight: '700', color: '#475569', marginTop: 3 },
  emptySoilPlus: { fontSize: 22, fontWeight: '800', color: '#EFEBE9' },
  emptySoilLabel: { fontSize: 11, fontWeight: '700', color: '#EFEBE9' },
  waterDropHint: { position: 'absolute', top: 5, right: 6, fontSize: 12 },
  cropEmoji: { fontSize: 28 },
  cropName: { fontSize: 10.5, fontWeight: '700', color: '#FFF8F6', marginTop: 2 },
  cropTimer: { fontSize: 10, fontWeight: '700', color: '#FDE68A', marginTop: 1 },
  cropTimerReady: { color: '#FEF9C3', fontWeight: '900' },
  plotProgressTrack: {
    width: '88%',
    height: 5,
    borderRadius: 99,
    backgroundColor: 'rgba(0,0,0,0.28)',
    marginTop: 5,
    overflow: 'hidden',
  },
  plotProgressFill: { height: '100%', backgroundColor: '#A7F3D0', borderRadius: 99 },
  plotProgressReady: { backgroundColor: '#FEF08A' },
  bottomDock: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    paddingTop: 10,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 10,
  },
  dockBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingVertical: 10,
    borderRadius: 14,
  },
  dockEmoji: { fontSize: 17 },
  dockLabel: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(35,25,27,0.52)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 18,
    maxHeight: '80%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: Colors.text },
  sheetScroll: { marginBottom: 8 },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 12,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  catalogRowDim: { opacity: 0.48 },
  catalogEmoji: { fontSize: 28 },
  catalogInfo: { flex: 1 },
  catalogName: { fontSize: 14, fontWeight: '700', color: Colors.text },
  catalogSub: { fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  buyPill: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  buyPillText: { fontSize: 12, fontWeight: '800', color: Colors.white },
  equippedPill: { backgroundColor: Colors.primaryLight },
  equippedPillText: { color: Colors.primaryDark },
  actionCard: {
    margin: 20,
    backgroundColor: Colors.surface,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
  },
  bigActionEmoji: { fontSize: 48, marginBottom: 6 },
  actionMeta: { fontSize: 12.5, color: Colors.textMuted, marginTop: 4, marginBottom: 16 },
  actionBtnsCol: { width: '100%', gap: 10 },
  primaryGameBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryGameBtnText: { color: Colors.white, fontWeight: '700', fontSize: 13.5 },
  secondaryGameBtn: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
  secondaryGameBtnText: { color: Colors.primaryDark, fontWeight: '700', fontSize: 13.5 },
  waterBtn: {
    backgroundColor: '#0284C7',
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  btnDim: { opacity: 0.48 },
  closeTextBtn: { marginTop: 14, paddingVertical: 6 },
  closeTextLabel: { color: Colors.textMuted, fontWeight: '700' },
  slotTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  slotTabChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  slotTabChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  slotTabText: { fontSize: 12, fontWeight: '700', color: Colors.textMuted },
  slotTabTextActive: { color: Colors.white },
  houseRoomBox: {
    backgroundColor: '#FDF2E9',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#F5CBA7',
    marginBottom: 12,
  },
  houseRoomCaption: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.textMuted,
    marginBottom: 8,
  },
  houseGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  houseSlotCell: {
    width: '31.5%',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  houseSlotSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  houseSlotEmoji: { fontSize: 24 },
  houseSlotName: { fontSize: 10.5, fontWeight: '700', color: Colors.text, marginTop: 2 },
  houseSlotHint: { fontSize: 9, color: Colors.textMuted },
  removeFurnBtn: {
    alignSelf: 'flex-end',
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  removeFurnText: { fontSize: 12, fontWeight: '700', color: Colors.error },
  emptyBarnText: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingVertical: 28,
    lineHeight: 19,
  },
});
