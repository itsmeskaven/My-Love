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
import { AnimalPenModal } from '@/components/garden/AnimalPenModal';
import { BuildingUpgradeModal } from '@/components/garden/BuildingUpgradeModal';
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
  buyFarmAnimal,
  buySharedBobaOutfit,
  claimRoadsideSale,
  collectAnimalProduct,
  collectMachineProducts,
  computeEffectiveBarnCapacity,
  computeEffectiveSiloCapacity,
  computeUnlockedPlotCount,
  enqueueMachineRecipe,
  equipSharedBobaOutfit,
  expandMachineQueueSlot,
  feedFarmAnimal,
  fulfillGardenOrder,
  getAnimalLiveStatus,
  getBarnUsedCount,
  getGardenRequiredXp,
  getInventoryQty,
  getSeedById,
  getSiloUsedCount,
  harvestPlotsBatch,
  listRoadsideItem,
  loadFullGardenBundle,
  normalizeMachineState,
  plantSeedsBatch,
  trashAndRefreshOrder,
  upgradeFarmBuilding,
  type AnimalType,
  type BobaOutfitCatalogItem,
  type FullGardenBundle,
  type GardenAnimalRow,
  type GardenMachineRow,
  type GardenOrderRow,
  type GardenPlotRow,
  type MachineId,
  type ProductRecipeConfig,
  type SeedConfig,
  type UpgradeableBuildingType,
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

  const [upgradeModalBuilding, setUpgradeModalBuilding] =
    useState<UpgradeableBuildingType | null>(null);
  const [animalModalType, setAnimalModalType] = useState<AnimalType | null>(
    null
  );
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showProductionModal, setShowProductionModal] = useState(false);
  const [selectedMachineId, setSelectedMachineId] =
    useState<MachineId>('feed_mill');
  const [showShopModal, setShowShopModal] = useState(false);
  const [shopTab, setShopTab] = useState<ShopModalTab>('roadside');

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

  // Tick timer 1 detik untuk timer plot, ternak, & mesin produksi
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Sinkronisasi Supabase Realtime untuk seluruh tabel kebun
  useEffect(() => {
    const coupleId = ctx?.couple.id;
    if (!coupleId) return;

    const channel = supabase
      .channel(`hayday_garden_v3_${coupleId}`)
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
          table: 'garden_animals',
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

  const readyAnimalTotal = useMemo(() => {
    if (!bundle) return 0;
    return bundle.animals.filter(
      (a) => getAnimalLiveStatus(a, nowMs) === 'PRODUCT_READY'
    ).length;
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
        showToast(`🌱 Menanam ${planted.length}x ${seed.name} (${seed.durationLabel})`);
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
        showToast(
          `🌾 Panen ${res.harvestedPlotIndices.length} petak (+${res.totalXp} XP) masuk ke Silo!`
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
  const siloCap = computeEffectiveSiloCapacity(bundle.state);
  const barnCap = computeEffectiveBarnCapacity(bundle.state);
  const myName = ctx.me.display_name || 'Aku';

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      {/* === KANVAS PETA ISOMETRIK HAY DAY === */}
      <IsometricGrid
        state={bundle.state}
        plots={bundle.plots}
        inventory={bundle.inventory}
        machines={bundle.machines}
        orders={bundle.orders}
        animals={bundle.animals}
        unlockedPlotCount={unlockedPlots}
        selectedPlotIndex={selectedPlotIndex}
        activeBrush={activeBrush}
        nowMs={nowMs}
        particles={particles}
        onTapPlot={(idx) => setSelectedPlotIndex(idx)}
        onBrushSweepPlots={handleBrushSweepPlots}
        onOpenBuildingUpgrade={(b) => setUpgradeModalBuilding(b)}
        onOpenAnimalPen={(t) => setAnimalModalType(t)}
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

      {/* === TOP HUD HAY DAY === */}
      <View
        pointerEvents="box-none"
        style={[styles.topHud, { paddingTop: Math.max(insets.top, 10) }]}
      >
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color="#5B371D" />
        </Pressable>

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

      {/* Sub-HUD Kapasitas Silo & Barn + Rumah Level */}
      <View
        pointerEvents="box-none"
        style={[styles.subHudRow, { top: Math.max(insets.top, 10) + 50 }]}
      >
        <View style={styles.storageRowChips}>
          <Pressable
            onPress={() => setUpgradeModalBuilding('SILO')}
            style={styles.storageHudChip}
          >
            <Text style={styles.storageHudText}>
              🌾 Silo {siloUsed}/{siloCap}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setUpgradeModalBuilding('BARN')}
            style={styles.storageHudChip}
          >
            <Text style={styles.storageHudText}>
              🏚️ Barn {barnUsed}/{barnCap}
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => setUpgradeModalBuilding('HOUSE')}
          style={styles.houseHudChip}
        >
          <Text style={styles.houseHudText}>
            🏡 Rumah Lv.{bundle.state.house_level}
          </Text>
        </Pressable>
      </View>

      {/* Toast Feedback */}
      {toastText ? (
        <View
          pointerEvents="none"
          style={[styles.toastBanner, { top: Math.max(insets.top, 10) + 86 }]}
        >
          <Text style={styles.toastText}>{toastText}</Text>
        </View>
      ) : null}

      {/* === BUBBLE MENU BENIH & SABIT === */}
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
        onHarvestSingleAndActivateBrush={(plot) => {
          setSelectedPlotIndex(null);
          setActiveBrush({ mode: 'HARVEST' });
          void handleHarvestPlots([plot]);
        }}
        onSelectBrush={(brush) => setActiveBrush(brush)}
        onClosePlotBubble={() => setSelectedPlotIndex(null)}
      />

      {/* === DOCK TOOLBAR BAWAH MURNI HAY DAY === */}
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
            <Text style={styles.dockLabel}>Sabit</Text>
          </Pressable>

          <Pressable
            onPress={() => setAnimalModalType('CHICKEN')}
            style={styles.dockBtn}
          >
            {readyAnimalTotal > 0 ? (
              <View style={[styles.dockBadge, { backgroundColor: '#2E9E4F' }]}>
                <Text style={styles.dockBadgeText}>{readyAnimalTotal}</Text>
              </View>
            ) : null}
            <Text style={styles.dockEmoji}>🐔</Text>
            <Text style={styles.dockLabel}>Ayam</Text>
          </Pressable>

          <Pressable
            onPress={() => setAnimalModalType('COW')}
            style={styles.dockBtn}
          >
            <Text style={styles.dockEmoji}>🐄</Text>
            <Text style={styles.dockLabel}>Sapi</Text>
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
            <Text style={styles.dockEmoji}>⚙️</Text>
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
            <Text style={styles.dockLabel}>Boba</Text>
          </Pressable>
        </ScrollView>
      </View>

      {/* === MODAL UPGRADE BANGUNAN (RUMAH Lv 1-10, BARN Lv 1-5, SILO Lv 1-5) === */}
      <BuildingUpgradeModal
        visible={upgradeModalBuilding !== null}
        building={upgradeModalBuilding}
        state={bundle.state}
        inventory={bundle.inventory}
        busy={busyAction}
        onUpgrade={async (b) => {
          setBusyAction(true);
          try {
            const res = await upgradeFarmBuilding({
              currentState: bundle.state,
              building: b,
            });
            showToast(`🎉 Upgrade berhasil ke Lv.${res.newLevel}: ${res.newTitle}!`);
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Upgrade Bangunan',
              err instanceof Error ? err.message : 'Gagal upgrade bangunan.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onClose={() => setUpgradeModalBuilding(null)}
      />

      {/* === MODAL KANDANG AYAM & SAPI === */}
      <AnimalPenModal
        visible={animalModalType !== null}
        animalType={animalModalType}
        animals={bundle.animals}
        state={bundle.state}
        inventory={bundle.inventory}
        nowMs={nowMs}
        busy={busyAction}
        onBuyAnimal={async (type) => {
          setBusyAction(true);
          try {
            await buyFarmAnimal({
              currentState: bundle.state,
              existingAnimals: bundle.animals,
              animalType: type,
            });
            showToast(
              type === 'CHICKEN'
                ? '🐣 Anak Ayam baru masuk kandang!'
                : '🐮 Anak Sapi baru masuk kandang!'
            );
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Beli Ternak',
              err instanceof Error ? err.message : 'Gagal membeli ternak.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onFeedAnimal={async (animal: GardenAnimalRow) => {
          setBusyAction(true);
          try {
            const res = await feedFarmAnimal({
              animal,
              currentState: bundle.state,
              inventory: bundle.inventory,
            });
            showToast(
              res.grewToAdult
                ? '🎉 Sudah 3x diberi pakan — tumbuh jadi Dewasa & mulai berproduksi!'
                : animal.stage === 'BABY'
                  ? `🥣 Pakan diberikan (${res.nextFeedCount}/3 menuju Dewasa)`
                  : '🥣 Pakan diberikan! Sedang menghasilkan produk ternak...'
            );
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Beri Pakan',
              err instanceof Error ? err.message : 'Gagal memberi pakan.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onCollectAnimal={async (animal: GardenAnimalRow) => {
          setBusyAction(true);
          try {
            const res = await collectAnimalProduct({
              animal,
              currentState: bundle.state,
              inventory: bundle.inventory,
            });
            showToast(
              `✨ +${res.qty} ${res.productName} disimpan ke Barn (+${res.earnedXp} XP)`
            );
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Hasil Ternak',
              err instanceof Error ? err.message : 'Gagal mengambil hasil ternak.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onJumpToFeedMill={() => {
          setAnimalModalType(null);
          setSelectedMachineId('feed_mill');
          setShowProductionModal(true);
        }}
        onClose={() => setAnimalModalType(null)}
      />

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
              houseLevel: bundle.state.house_level,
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

      {/* === MODAL MESIN PRODUKSI (FEED MILL, DAIRY, SUGAR MILL, BAKERY) === */}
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

      {/* === MODAL KIOS TEPI JALAN & KOSTUM BOBA BERSAMA === */}
      <ShopModal
        visible={showShopModal}
        activeTab={shopTab}
        onChangeTab={setShopTab}
        state={bundle.state}
        inventory={bundle.inventory}
        myUserId={ctx.userId}
        busy={busyAction}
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
        onBuyBobaOutfit={async (outfit: BobaOutfitCatalogItem) => {
          setBusyAction(true);
          try {
            await buySharedBobaOutfit({
              currentState: bundle.state,
              outfit,
            });
            showToast(`🐻 Boba sekarang memakai ${outfit.name}!`);
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Kostum Boba',
              err instanceof Error ? err.message : 'Gagal membeli kostum.'
            );
          } finally {
            setBusyAction(false);
          }
        }}
        onEquipBobaOutfit={async (outfitId: string) => {
          setBusyAction(true);
          try {
            await equipSharedBobaOutfit({
              coupleId: ctx.couple.id,
              outfitId,
            });
            showToast('🐻 Pakaian Boba bersama diperbarui!');
            await refreshGarden(ctx.couple.id);
          } catch (err: unknown) {
            Alert.alert(
              'Kostum Boba',
              err instanceof Error ? err.message : 'Gagal mengganti pakaian.'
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
    zIndex: 1300,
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
    zIndex: 1280,
  },
  storageRowChips: {
    flexDirection: 'row',
    gap: 6,
  },
  storageHudChip: {
    backgroundColor: 'rgba(62, 37, 19, 0.86)',
    paddingHorizontal: 10,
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
  houseHudChip: {
    backgroundColor: 'rgba(217, 119, 69, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#FFE0C2',
  },
  houseHudText: {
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
    zIndex: 1400,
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
    zIndex: 1150,
  },
  bottomDock: {
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(255, 248, 234, 0.95)',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#D8A36C',
    marginHorizontal: 10,
  },
  dockBtn: {
    minWidth: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 6,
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
    fontSize: 18,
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
