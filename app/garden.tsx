import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  IsometricGrid,
  getPlotIsoCenter,
  type PopParticle,
} from '@/components/garden/IsometricGrid';
import { OrderBoardModal } from '@/components/garden/OrderBoardModal';
import {
  PlantMenuBubble,
  type ActiveFarmBrush,
} from '@/components/garden/PlantMenuBubble';
import { ProductionModal } from '@/components/garden/ProductionModal';
import {
  ShopModal,
  type ShopModalTab,
} from '@/components/garden/ShopModal';
import {
  ensureCoupleContext,
  type CoupleContextData,
} from '@/lib/coupleSession';
import { supabase } from '@/lib/supabase';
import {
  buyGardenShopItem,
  claimRoadsideSale,
  collectMachineProducts,
  computeUnlockedPlotCount,
  enqueueMachineRecipe,
  equipBobaOutfitItem,
  expandMachineQueueSlot,
  fulfillGardenOrder,
  getBarnUsedCount,
  getGardenRequiredXp,
  getInventoryQty,
  getSeedById,
  getSiloUsedCount,
  harvestPlotsBatch,
  listRoadsideItem,
  loadFullGardenBundle,
  normalizeMachineState,
  placeFurnitureInHouse,
  plantSeedsBatch,
  trashAndRefreshOrder,
  upgradeStorageCapacity,
  waterPlotsBatch,
  type FullGardenBundle,
  type GardenMachineRow,
  type GardenOrderRow,
  type GardenPlotRow,
  type MachineId,
  type OutfitSlot,
  type ProductRecipeConfig,
  type SeedConfig,
} from '@/services/gardenService';

export default function BobaGardenScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [ctx, setCtx] = useState<CoupleContextData | null>(null);
  const [bundle, setBundle] = useState<FullGardenBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [selectedPlotIndex, setSelectedPlotIndex] = useState<number | null>(
    null
  );
  const [activeBrush, setActiveBrush] = useState<ActiveFarmBrush>(null);
  const [particles, setParticles] = useState<PopParticle[]>([]);
  const [toastText, setToastText] = useState<string | null>(null);

  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showProductionModal, setShowProductionModal] = useState(false);
  const [selectedMachineId, setSelectedMachineId] =
    useState<MachineId>('bakery');
  const [showShopModal, setShowShopModal] = useState(false);
  const [shopTab, setShopTab] = useState<ShopModalTab>('silo_barn');
  const [viewingPartnerBoba, setViewingPartnerBoba] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastText(null);
    }, 3000);
  }, []);

  const spawnPlotParticles = useCallback(
    (plotIndices: number[], label: string, color: string) => {
      const created: PopParticle[] = plotIndices.map((idx) => {
        const c = getPlotIsoCenter(idx);
        return {
          id: `${idx}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x: c.x,
          y: c.y - 12,
          text: label,
          color,
        };
      });
      setParticles((prev) => [...prev, ...created]);
      setTimeout(() => {
        const ids = new Set(created.map((p) => p.id));
        setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 1150);
    },
    []
  );

  const refreshGarden = useCallback(async (coupleId: string) => {
    const fresh = await loadFullGardenBundle(coupleId);
    setBundle(fresh);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const c = await ensureCoupleContext();
        if (!mounted) return;
        setCtx(c);
        const initial = await loadFullGardenBundle(c.couple.id);
        if (!mounted) return;
        setBundle(initial);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Gagal memuat Kebun Boba.';
        Alert.alert('Kebun Boba', msg);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Tick timer 1 detik untuk pertumbuhan tanaman & antrean mesin
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Sinkronisasi Supabase Realtime untuk seluruh 6 tabel kebun
  useEffect(() => {
    const coupleId = ctx?.couple.id;
    if (!coupleId) return;

    const channel = supabase
      .channel(`hayday_garden_${coupleId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'garden_state',
          filter: `couple_id=eq.${coupleId}`,
        },
        () => void refreshGarden(coupleId)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'garden_plots',
          filter: `couple_id=eq.${coupleId}`,
        },
        () => void refreshGarden(coupleId)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'garden_inventory',
          filter: `couple_id=eq.${coupleId}`,
        },
        () => void refreshGarden(coupleId)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'garden_machines',
          filter: `couple_id=eq.${coupleId}`,
        },
        () => void refreshGarden(coupleId)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'garden_orders',
          filter: `couple_id=eq.${coupleId}`,
        },
        () => void refreshGarden(coupleId)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'garden_house_items',
          filter: `couple_id=eq.${coupleId}`,
        },
        () => void refreshGarden(coupleId)
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [ctx?.couple.id, refreshGarden]);

  const unlockedPlots = useMemo(() => {
    if (!bundle) return 6;
    return computeUnlockedPlotCount(
      bundle.state.harvest_counts,
      bundle.state.garden_level
    );
  }, [bundle]);

  const selectedPlot = useMemo(() => {
    if (selectedPlotIndex === null || !bundle) return null;
    return (
      bundle.plots.find((p) => p.plot_index === selectedPlotIndex) ?? null
    );
  }, [bundle, selectedPlotIndex]);

  const readyMachineTotal = useMemo(() => {
    if (!bundle) return 0;
    return bundle.machines.reduce(
      (acc, m) => acc + normalizeMachineState(m, nowMs).completed.length,
      0
    );
  }, [bundle, nowMs]);

  const readyOrderTotal = useMemo(() => {
    if (!bundle) return 0;
    return bundle.orders.filter(
      (o) =>
        (!o.cooldown_until ||
          new Date(o.cooldown_until).getTime() <= nowMs) &&
        o.items.length > 0 &&
        o.items.every(
          (req) =>
            getInventoryQty(bundle.inventory, req.itemType, req.itemId) >=
            req.quantity
        )
    ).length;
  }, [bundle, nowMs]);

  const handlePlantPlots = async (plotIndices: number[], seed: SeedConfig) => {
    if (!ctx || !bundle || busyAction) return;
    setBusyAction(true);
    try {
      const planted = await plantSeedsBatch({
        coupleId: ctx.couple.id,
        plotIndices,
        seed,
        currentState: bundle.state,
        existingPlots: bundle.plots,
        plantedBy: ctx.userId,
      });
      if (planted.length > 0) {
        spawnPlotParticles(
          planted,
          `${seed.emoji} -🪙${seed.seedCost}`,
          '#3B9B54'
        );
        showToast(
          `🌱 Menanam ${planted.length} petak ${seed.name} (${seed.durationLabel})`
        );
        await refreshGarden(ctx.couple.id);
      }
    } catch (err: unknown) {
      Alert.alert(
        'Tanam Benih',
        err instanceof Error ? err.message : 'Gagal menanam.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleHarvestPlots = async (targetPlots: GardenPlotRow[]) => {
    if (!ctx || !bundle || busyAction) return;
    setBusyAction(true);
    try {
      const res = await harvestPlotsBatch({
        plots: targetPlots,
        currentState: bundle.state,
        inventory: bundle.inventory,
        userId: ctx.userId,
      });
      if (res.harvestedPlotIndices.length > 0) {
        const firstPlot = targetPlots.find((p) =>
          res.harvestedPlotIndices.includes(p.plot_index)
        );
        const seed = getSeedById(firstPlot?.seed_id);
        spawnPlotParticles(
          res.harvestedPlotIndices,
          `+${seed?.harvestYield ?? 2} ${seed?.emoji ?? '🌾'} · +${seed?.xpReward ?? 7}XP`,
          '#D9822B'
        );
        const matNote = res.bonusMaterial
          ? ` · Bonus ${res.bonusMaterial.emoji} ${res.bonusMaterial.name}!`
          : '';
        showToast(
          `🌾 Panen ${res.harvestedPlotIndices.length} petak (+${res.totalXp} XP) masuk ke Silo!${matNote}`
        );
        await refreshGarden(ctx.couple.id);
      }
    } catch (err: unknown) {
      Alert.alert(
        'Panen Ladang',
        err instanceof Error ? err.message : 'Gagal memanen.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleWaterPlots = async (targetPlots: GardenPlotRow[]) => {
    if (!ctx || !bundle || busyAction) return;
    setBusyAction(true);
    try {
      const watered = await waterPlotsBatch(targetPlots);
      if (watered.length > 0) {
        spawnPlotParticles(watered, '💧 -25% Waktu!', '#2E8BC0');
        showToast(`💧 Menyiram ${watered.length} petak (-25% sisa waktu tumbuh)`);
        await refreshGarden(ctx.couple.id);
      }
    } catch (err: unknown) {
      Alert.alert(
        'Siram Tanaman',
        err instanceof Error ? err.message : 'Belum bisa disiram.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleBrushSweepPlots = (sweptIndices: number[]) => {
    if (!bundle || !activeBrush) return;
    if (activeBrush.mode === 'PLANT') {
      void handlePlantPlots(sweptIndices, activeBrush.seed);
      return;
    }
    const matchedRows = sweptIndices
      .map((idx) => bundle.plots.find((p) => p.plot_index === idx))
      .filter((p): p is GardenPlotRow => Boolean(p));

    if (activeBrush.mode === 'HARVEST') {
      void handleHarvestPlots(matchedRows);
    } else if (activeBrush.mode === 'WATER') {
      void handleWaterPlots(matchedRows);
    }
  };

  if (loading || !bundle || !ctx) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color="#D97745" />
        <Text style={styles.loadingText}>Membuka Kebun Boba...</Text>
      </View>
    );
  }

  const reqXp = getGardenRequiredXp(bundle.state.garden_level);
  const xpRatio = Math.min(
    100,
    Math.round((bundle.state.garden_xp / Math.max(1, reqXp)) * 100)
  );
  const siloUsed = getSiloUsedCount(bundle.inventory);
  const barnUsed = getBarnUsedCount(bundle.inventory);

  const myName = ctx.me.display_name || 'Aku';
  const partnerName = ctx.partner?.display_name || 'Pasangan';
  const activeBobaOwnerId =
    viewingPartnerBoba && ctx.partner ? ctx.partner.user_id : ctx.userId;
  const activeBobaOutfit =
    bundle.state.boba_outfits?.[activeBobaOwnerId] ?? {};

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      {/* === KANVAS PETA ISOMETRIK 2.5D PENUH === */}
      <IsometricGrid
        state={bundle.state}
        plots={bundle.plots}
        inventory={bundle.inventory}
        machines={bundle.machines}
        orders={bundle.orders}
        unlockedPlotCount={unlockedPlots}
        selectedPlotIndex={selectedPlotIndex}
        activeBrush={activeBrush}
        bobaOutfit={activeBobaOutfit}
        bobaOwnerLabel={viewingPartnerBoba ? partnerName : myName}
        nowMs={nowMs}
        particles={particles}
        onTapPlot={(idx) => setSelectedPlotIndex(idx)}
        onBrushSweepPlots={handleBrushSweepPlots}
        onOpenMachine={(mId) => {
          setSelectedMachineId(mId);
          setShowProductionModal(true);
        }}
        onOpenOrderBoard={() => setShowOrderModal(true)}
        onOpenShopTab={(tab) => {
          setShopTab(tab);
          setShowShopModal(true);
        }}
      />

      {/* === TOP HUD HAY DAY (BACK, LEVEL & XP BAR LAMBAT, KOIN, SILO/BARN) === */}
      <View
        pointerEvents="box-none"
        style={[styles.topHud, { paddingTop: Math.max(insets.top, 10) }]}
      >
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color="#5B371D" />
        </Pressable>

        {/* Level Star + Slow XP Bar */}
        <View style={styles.levelPill}>
          <View style={styles.starCircle}>
            <Text style={styles.starLevelNum}>{bundle.state.garden_level}</Text>
          </View>
          <View style={styles.xpCol}>
            <Text style={styles.xpText}>
              Lv.{bundle.state.garden_level} · {bundle.state.garden_xp}/{reqXp} XP
            </Text>
            <View style={styles.xpTrack}>
              <View style={[styles.xpFill, { width: `${xpRatio}%` }]} />
            </View>
          </View>
        </View>

        {/* Koin Bersama */}
        <Pressable
          onPress={() => {
            setShopTab('roadside');
            setShowShopModal(true);
          }}
          style={styles.coinPill}
        >
          <Text style={styles.coinEmoji}>🪙</Text>
          <Text style={styles.coinVal}>{bundle.state.coins}</Text>
        </Pressable>
      </View>

      {/* Sub-HUD Kapasitas Silo & Barn + Toggle Boba */}
      <View
        pointerEvents="box-none"
        style={[styles.subHudRow, { top: Math.max(insets.top, 10) + 50 }]}
      >
        <Pressable
          onPress={() => {
            setShopTab('silo_barn');
            setShowShopModal(true);
          }}
          style={styles.storageHudChip}
        >
          <Text style={styles.storageHudText}>
            🌾 Silo {siloUsed}/{bundle.state.silo_capacity ?? 50} · 🏚️ Barn{' '}
            {barnUsed}/{bundle.state.barn_capacity ?? 50}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setViewingPartnerBoba((v) => !v)}
          style={styles.bobaToggleChip}
        >
          <Text style={styles.bobaToggleText}>
            🐻 {viewingPartnerBoba ? partnerName : myName} ⇄
          </Text>
        </Pressable>
      </View>

      {/* Toast Feedback */}
      {toastText ? (
        <View
          pointerEvents="none"
          style={[styles.toastBanner, { top: Math.max(insets.top, 10) + 88 }]}
        >
          <Text style={styles.toastText}>{toastText}</Text>
        </View>
      ) : null}

      {/* === FLOATING RADIAL/ARC BUBBLE MENU TANAM / SABIT / SIRAM === */}
      <PlantMenuBubble
        selectedPlotIndex={selectedPlotIndex}
        selectedPlot={selectedPlot}
        gardenLevel={bundle.state.garden_level}
        coins={bundle.state.coins}
        nowMs={nowMs}
        activeBrush={activeBrush}
        onPlantSingleAndActivateBrush={(plotIndex, seed) => {
          setSelectedPlotIndex(null);
          setActiveBrush({ mode: 'PLANT', seed });
          void handlePlantPlots([plotIndex], seed);
        }}
        onWaterSingleAndActivateBrush={(plot) => {
          setSelectedPlotIndex(null);
          setActiveBrush({ mode: 'WATER' });
          void handleWaterPlots([plot]);
        }}
        onHarvestSingleAndActivateBrush={(plot) => {
          setSelectedPlotIndex(null);
          setActiveBrush({ mode: 'HARVEST' });
          void handleHarvestPlots([plot]);
        }}
        onSelectBrush={(brush) => setActiveBrush(brush)}
        onClosePlotBubble={() => setSelectedPlotIndex(null)}
      />

      {/* === DOCK TOOLBAR BAWAH (ALAT GESER & AKSES CEPAT BANGUNAN) === */}
      <View
        style={[
          styles.bottomDockWrap,
          { paddingBottom: Math.max(insets.bottom, 10) },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.bottomDock}
        >
          <Pressable
            onPress={() => {
              setSelectedPlotIndex(null);
              setActiveBrush((prev) =>
                prev?.mode === 'HARVEST' ? null : { mode: 'HARVEST' }
              );
            }}
            style={[
              styles.dockBtn,
              activeBrush?.mode === 'HARVEST' && styles.dockBtnActive,
            ]}
          >
            <Text style={styles.dockEmoji}>🌾</Text>
            <Text style={styles.dockLabel}>Sabit Geser</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setSelectedPlotIndex(null);
              setActiveBrush((prev) =>
                prev?.mode === 'WATER' ? null : { mode: 'WATER' }
              );
            }}
            style={[
              styles.dockBtn,
              activeBrush?.mode === 'WATER' && styles.dockBtnActive,
            ]}
          >
            <Text style={styles.dockEmoji}>💧</Text>
            <Text style={styles.dockLabel}>Siram -25%</Text>
          </Pressable>

          <Pressable
            onPress={() => setShowProductionModal(true)}
            style={styles.dockBtn}
          >
            {readyMachineTotal > 0 ? (
              <View style={styles.dockBadge}>
                <Text style={styles.dockBadgeText}>{readyMachineTotal}</Text>
              </View>
            ) : null}
            <Text style={styles.dockEmoji}>🥖</Text>
            <Text style={styles.dockLabel}>Mesin</Text>
          </Pressable>

          <Pressable
            onPress={() => setShowOrderModal(true)}
            style={styles.dockBtn}
          >
            {readyOrderTotal > 0 ? (
              <View style={[styles.dockBadge, { backgroundColor: '#2E9E4F' }]}>
                <Text style={styles.dockBadgeText}>{readyOrderTotal}</Text>
              </View>
            ) : null}
            <Text style={styles.dockEmoji}>🚚</Text>
            <Text style={styles.dockLabel}>Pesanan</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setShopTab('roadside');
              setShowShopModal(true);
            }}
            style={styles.dockBtn}
          >
            <Text style={styles.dockEmoji}>🏪</Text>
            <Text style={styles.dockLabel}>Kios</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setShopTab('boba');
              setShowShopModal(true);
            }}
            style={styles.dockBtn}
          >
            <Text style={styles.dockEmoji}>🐻</Text>
            <Text style={styles.dockLabel}>Baju Boba</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setShopTab('house');
              setShowShopModal(true);
            }}
            style={styles.dockBtn}
          >
            <Text style={styles.dockEmoji}>🏡</Text>
            <Text style={styles.dockLabel}>Rumah</Text>
          </Pressable>
        </ScrollView>
      </View>

      {/* === MODAL PAPAN PESANAN & TRUK === */}
      <OrderBoardModal
        visible={showOrderModal}
        orders={bundle.orders}
        inventory={bundle.inventory}
        busyOrderId={busyOrderId}
        nowMs={nowMs}
        onFulfill={async (order: GardenOrderRow) => {
          setBusyOrderId(order.id);
          try {
            const res = await fulfillGardenOrder({
              order,
              currentState: bundle.state,
              inventory: bundle.inventory,
            });
            showToast(
              `🚚 Pesanan terkirim! +🪙${res.rewardCoins} & +⭐${res.rewardXp} XP`
            );
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Papan Pesanan',
              err instanceof Error ? err.message : 'Gagal mengirim pesanan.'
            );
          } finally {
            setBusyOrderId(null);
          }
        }}
        onTrash={async (order: GardenOrderRow) => {
          setBusyOrderId(order.id);
          try {
            await trashAndRefreshOrder({
              order,
              gardenLevel: bundle.state.garden_level,
            });
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Ganti Pesanan',
              err instanceof Error ? err.message : 'Gagal mengganti pesanan.'
            );
          } finally {
            setBusyOrderId(null);
          }
        }}
        onClose={() => setShowOrderModal(false)}
      />

      {/* === MODAL BANGUNAN PRODUKSI === */}
      <ProductionModal
        visible={showProductionModal}
        selectedMachineId={selectedMachineId}
        machines={bundle.machines}
        inventory={bundle.inventory}
        gardenLevel={bundle.state.garden_level}
        coins={bundle.state.coins}
        nowMs={nowMs}
        busyAction={busyAction}
        onSelectMachine={(id) => setSelectedMachineId(id)}
        onEnqueueRecipe={async (
          machine: GardenMachineRow,
          recipe: ProductRecipeConfig
        ) => {
          setBusyAction(true);
          try {
            await enqueueMachineRecipe({
              coupleId: ctx.couple.id,
              machine,
              recipe,
              currentState: bundle.state,
              inventory: bundle.inventory,
            });
            showToast(`${recipe.emoji} ${recipe.name} masuk antrean produksi!`);
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Produksi',
              err instanceof Error ? err.message : 'Gagal memulai produksi.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onCollectCompleted={async (machine: GardenMachineRow) => {
          setBusyAction(true);
          try {
            const res = await collectMachineProducts({
              coupleId: ctx.couple.id,
              machine,
              currentState: bundle.state,
              inventory: bundle.inventory,
            });
            if (res.collectedCount > 0) {
              showToast(
                `✨ +${res.collectedCount} produk disimpan ke Barn (+${res.earnedXp} XP)`
              );
              await refreshGarden(ctx.couple.id);
            }
          } catch (err: unknown) {
            Alert.alert(
              'Ambil Produk',
              err instanceof Error ? err.message : 'Gagal menyimpan ke Barn.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onExpandSlot={async (machine: GardenMachineRow) => {
          setBusyAction(true);
          try {
            await expandMachineQueueSlot({
              coupleId: ctx.couple.id,
              machine,
              currentState: bundle.state,
            });
            showToast('⚙️ Slot antrean mesin berhasil ditambah!');
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Tambah Slot',
              err instanceof Error ? err.message : 'Gagal menambah slot.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onClose={() => setShowProductionModal(false)}
      />

      {/* === MODAL SILO/BARN, KIOS JALAN, BAJU BOBA, & RUMAH BERSAMA === */}
      <ShopModal
        visible={showShopModal}
        activeTab={shopTab}
        onChangeTab={setShopTab}
        state={bundle.state}
        inventory={bundle.inventory}
        houseItems={bundle.houseItems}
        myUserId={ctx.userId}
        myName={myName}
        partnerUserId={ctx.partner?.user_id ?? null}
        partnerName={partnerName}
        viewingPartnerBoba={viewingPartnerBoba}
        onToggleViewingPartnerBoba={setViewingPartnerBoba}
        busy={busyAction}
        onUpgradeStorage={async (target) => {
          setBusyAction(true);
          try {
            const nextCap = await upgradeStorageCapacity({
              currentState: bundle.state,
              inventory: bundle.inventory,
              target,
            });
            showToast(`🎉 Kapasitas ${target} naik menjadi ${nextCap}!`);
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              `Upgrade ${target}`,
              err instanceof Error ? err.message : 'Gagal upgrade kapasitas.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onListRoadside={async (itemType, itemId, qty, price) => {
          setBusyAction(true);
          try {
            await listRoadsideItem({
              currentState: bundle.state,
              inventory: bundle.inventory,
              itemType,
              itemId,
              quantity: qty,
              price,
              sellerId: ctx.userId,
              sellerName: myName,
            });
            showToast('🏪 Barang dipajang di Kios Tepi Jalan!');
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Kios Tepi Jalan',
              err instanceof Error ? err.message : 'Gagal memajang barang.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onClaimRoadside={async (slotIndex, isPartnerBoost) => {
          setBusyAction(true);
          try {
            const earned = await claimRoadsideSale({
              currentState: bundle.state,
              slotIndex,
              isPartnerBoost,
            });
            showToast(
              isPartnerBoost
                ? `💕 Dibantu pasangan! +🪙${earned} Koin Bersama`
                : `🪙 Terjual di Kios! +${earned} Koin Bersama`
            );
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Kios Tepi Jalan',
              err instanceof Error ? err.message : 'Gagal mengklaim koin.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onBuyOutfitOrFurniture={async (itemType, itemId, price) => {
          setBusyAction(true);
          try {
            await buyGardenShopItem({
              coupleId: ctx.couple.id,
              currentCoins: bundle.state.coins,
              itemType,
              itemId,
              price,
            });
            showToast('🛍️ Item baru berhasil dibeli!');
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Toko Kebun',
              err instanceof Error ? err.message : 'Gagal membeli item.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onEquipOutfit={async (slot: OutfitSlot, itemId: string | null) => {
          setBusyAction(true);
          try {
            await equipBobaOutfitItem({
              currentState: bundle.state,
              userId: ctx.userId,
              slot,
              itemId,
            });
            setViewingPartnerBoba(false);
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Pakaian Boba',
              err instanceof Error ? err.message : 'Gagal mengganti pakaian.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onPlaceFurniture={async (slotIndex, furnitureId) => {
          setBusyAction(true);
          try {
            await placeFurnitureInHouse({
              coupleId: ctx.couple.id,
              slotIndex,
              furnitureId,
              placedBy: ctx.userId,
            });
            showToast('🏡 Dekorasi rumah bersama diperbarui!');
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Rumah Bersama',
              err instanceof Error ? err.message : 'Gagal menata perabot.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onClose={() => setShowShopModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#8BC558',
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: '#FFF9EE',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#5B371D',
  },
  topHud: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 70,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 249, 236, 0.95)',
    borderWidth: 2,
    borderColor: '#D8A36C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 249, 236, 0.95)',
    borderRadius: 20,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderWidth: 2,
    borderColor: '#D8A36C',
    gap: 8,
  },
  starCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#2F80ED',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#91C4F8',
  },
  starLevelNum: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  xpCol: {
    flex: 1,
    gap: 3,
  },
  xpText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#5B371D',
  },
  xpTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: '#E8D5B7',
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    backgroundColor: '#3598DB',
    borderRadius: 99,
  },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 249, 236, 0.95)',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: '#E2A93B',
  },
  coinEmoji: {
    fontSize: 15,
  },
  coinVal: {
    fontSize: 13,
    fontWeight: '900',
    color: '#7A4A12',
  },
  subHudRow: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 68,
  },
  storageHudChip: {
    backgroundColor: 'rgba(67, 40, 22, 0.84)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#E5C089',
  },
  storageHudText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFF9EC',
  },
  bobaToggleChip: {
    backgroundColor: 'rgba(225, 91, 120, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#FFD6DF',
  },
  bobaToggleText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  toastBanner: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(49, 30, 15, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: '#F3C677',
    zIndex: 75,
  },
  toastText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFF9EC',
  },
  bottomDockWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 62,
  },
  bottomDock: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(255, 248, 234, 0.95)',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#D8A36C',
    marginHorizontal: 10,
  },
  dockBtn: {
    minWidth: 58,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 7,
    borderRadius: 14,
    backgroundColor: '#FFFDF7',
    borderWidth: 1,
    borderColor: '#EAD5B7',
  },
  dockBtnActive: {
    backgroundColor: '#FFE5B4',
    borderColor: '#D9822B',
    borderWidth: 2,
  },
  dockEmoji: {
    fontSize: 19,
  },
  dockLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#5B371D',
    marginTop: 2,
  },
  dockBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#D9534F',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    zIndex: 5,
  },
  dockBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
