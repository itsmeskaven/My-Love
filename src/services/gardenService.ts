import { supabase } from '@/lib/supabase';

export type OutfitSlot = 'hat' | 'scarf' | 'glasses' | 'shirt' | 'accessory';
export type GardenItemType = 'CROP' | 'OUTFIT' | 'FURNITURE';

export interface BobaOutfit {
  hat?: string | null;
  scarf?: string | null;
  glasses?: string | null;
  shirt?: string | null;
  accessory?: string | null;
}

export interface GardenStateRow {
  couple_id: string;
  garden_level: number;
  garden_xp: number;
  coins: number;
  harvest_counts: Record<string, number>;
  boba_outfits: Record<string, BobaOutfit>;
  updated_at: string;
}

export interface GardenPlotRow {
  id: string;
  couple_id: string;
  plot_index: number;
  seed_id: string | null;
  planted_at: string | null;
  ready_at: string | null;
  last_watered_at: string | null;
  planted_by: string | null;
  updated_at: string;
}

export interface GardenInventoryRow {
  id: string;
  couple_id: string;
  item_type: GardenItemType;
  item_id: string;
  quantity: number;
}

export interface GardenHouseItemRow {
  id: string;
  couple_id: string;
  furniture_id: string;
  slot_index: number;
  placed_by: string | null;
  updated_at: string;
}

export interface SeedConfig {
  id: string;
  name: string;
  emoji: string;
  sproutEmoji: string;
  unlockLevel: number;
  growSeconds: number;
  seedCost: number;
  sellPrice: number;
  xpReward: number;
  durationLabel: string;
}

export interface BobaOutfitItem {
  id: string;
  name: string;
  emoji: string;
  slot: OutfitSlot;
  price: number;
}

export interface FurnitureCatalogItem {
  id: string;
  name: string;
  emoji: string;
  category: string;
  price: number;
}

export const WATER_COOLDOWN_MS = 30 * 60 * 1000; // 30 menit
export const WATER_TIME_CUT_RATIO = 0.25; // potong 25% sisa waktu tumbuh
export const MAX_GARDEN_PLOTS = 12;
export const BASE_UNLOCKED_PLOTS = 4;
export const HARVESTS_PER_NEW_PLOT = 10;

export const SEEDS_CATALOG: SeedConfig[] = [
  {
    id: 'daisy',
    name: 'Bunga Daisy',
    emoji: '🌼',
    sproutEmoji: '🌱',
    unlockLevel: 1,
    growSeconds: 5 * 60,
    seedCost: 12,
    sellPrice: 28,
    xpReward: 18,
    durationLabel: '5 menit',
  },
  {
    id: 'strawberry',
    name: 'Stroberi',
    emoji: '🍓',
    sproutEmoji: '🌿',
    unlockLevel: 1,
    growSeconds: 15 * 60,
    seedCost: 30,
    sellPrice: 72,
    xpReward: 38,
    durationLabel: '15 menit',
  },
  {
    id: 'tulip',
    name: 'Tulip',
    emoji: '🌷',
    sproutEmoji: '🌱',
    unlockLevel: 2,
    growSeconds: 45 * 60,
    seedCost: 65,
    sellPrice: 170,
    xpReward: 80,
    durationLabel: '45 menit',
  },
  {
    id: 'carrot',
    name: 'Wortel',
    emoji: '🥕',
    sproutEmoji: '🌿',
    unlockLevel: 2,
    growSeconds: 90 * 60,
    seedCost: 120,
    sellPrice: 325,
    xpReward: 140,
    durationLabel: '90 menit',
  },
  {
    id: 'rose',
    name: 'Mawar',
    emoji: '🌹',
    sproutEmoji: '🌱',
    unlockLevel: 3,
    growSeconds: 3 * 3600,
    seedCost: 230,
    sellPrice: 640,
    xpReward: 260,
    durationLabel: '3 jam',
  },
  {
    id: 'watermelon',
    name: 'Semangka',
    emoji: '🍉',
    sproutEmoji: '🌿',
    unlockLevel: 3,
    growSeconds: 6 * 3600,
    seedCost: 420,
    sellPrice: 1220,
    xpReward: 460,
    durationLabel: '6 jam',
  },
  {
    id: 'gold_orchid',
    name: 'Anggrek Emas',
    emoji: '🏵️',
    sproutEmoji: '✨',
    unlockLevel: 4,
    growSeconds: 12 * 3600,
    seedCost: 820,
    sellPrice: 2500,
    xpReward: 850,
    durationLabel: '12 jam',
  },
  {
    id: 'sakura_tree',
    name: 'Pohon Sakura Mini',
    emoji: '🌸',
    sproutEmoji: '🌳',
    unlockLevel: 4,
    growSeconds: 24 * 3600,
    seedCost: 1500,
    sellPrice: 4850,
    xpReward: 1550,
    durationLabel: '24 jam',
  },
];

export const BOBA_OUTFITS_CATALOG: BobaOutfitItem[] = [
  { id: 'hat_straw', name: 'Topi Kebun Jerami', emoji: '👒', slot: 'hat', price: 85 },
  { id: 'hat_magic', name: 'Topi Pesulap', emoji: '🎩', slot: 'hat', price: 150 },
  { id: 'hat_crown', name: 'Mahkota Cinta', emoji: '👑', slot: 'hat', price: 380 },
  { id: 'scarf_red', name: 'Syal Rajut Hangat', emoji: '🧣', slot: 'scarf', price: 95 },
  { id: 'scarf_bow', name: 'Pita Satin Pink', emoji: '🎀', slot: 'scarf', price: 115 },
  { id: 'glass_cool', name: 'Kacamata Hitam', emoji: '🕶️', slot: 'glasses', price: 130 },
  { id: 'glass_round', name: 'Kacamata Baca', emoji: '👓', slot: 'glasses', price: 90 },
  { id: 'shirt_tee', name: 'Kaos Pastel', emoji: '👕', slot: 'shirt', price: 110 },
  { id: 'shirt_coat', name: 'Jaket Musim Semi', emoji: '🧥', slot: 'shirt', price: 220 },
  { id: 'shirt_kimono', name: 'Kimono Sakura', emoji: '👘', slot: 'shirt', price: 420 },
  { id: 'acc_boba', name: 'Cup Boba Susu', emoji: '🧋', slot: 'accessory', price: 140 },
  { id: 'acc_balloon', name: 'Balon Hati', emoji: '🎈', slot: 'accessory', price: 165 },
  { id: 'acc_guitar', name: 'Ukulele Kecil', emoji: '🎸', slot: 'accessory', price: 290 },
];

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  { id: 'sofa_rose', name: 'Sofa Beludru Rose', emoji: '🛋️', category: 'Sofa', price: 260 },
  { id: 'lamp_warm', name: 'Lampu Tidur Hangat', emoji: '🪔', category: 'Lampu', price: 140 },
  { id: 'lamp_sparkle', name: 'Lampu Hias Bintang', emoji: '✨', category: 'Lampu', price: 210 },
  { id: 'rug_heart', name: 'Karpet Rajut Hati', emoji: '🧶', category: 'Karpet', price: 170 },
  { id: 'pot_monstera', name: 'Pot Tanaman Hias', emoji: '🪴', category: 'Pot Tanaman', price: 125 },
  { id: 'pot_bonsai', name: 'Pot Bunga Matahari', emoji: '🌻', category: 'Pot Tanaman', price: 195 },
  { id: 'frame_couple', name: 'Bingkai Foto Kita', emoji: '🖼️', category: 'Bingkai Foto', price: 155 },
  { id: 'tea_table', name: 'Meja Teh & Kue', emoji: '🍵', category: 'Meja Teh', price: 205 },
  { id: 'cake_set', name: 'Meja Dessert Manis', emoji: '🍰', category: 'Meja Teh', price: 240 },
];

export const HOUSE_SLOTS_LABELS = [
  'Sudut Kiri Atas (Dinding/Lampu)',
  'Dinding Tengah (Bingkai)',
  'Sudut Kanan Atas (Tanaman)',
  'Area Sofa Utama',
  'Meja Tengah & Teh',
  'Area Karpet Lantai',
];

// Sistem Level Kebun Lambat: Math.floor(150 * Math.pow(level, 1.8))
export function getGardenRequiredXp(level: number): number {
  return Math.floor(150 * Math.pow(Math.max(1, level), 1.8));
}

export function applyGardenXp(
  currentLevel: number,
  currentXp: number,
  addedXp: number
): { garden_level: number; garden_xp: number } {
  let lvl = Math.max(1, currentLevel);
  let xp = Math.max(0, currentXp + addedXp);
  while (xp >= getGardenRequiredXp(lvl)) {
    xp -= getGardenRequiredXp(lvl);
    lvl += 1;
  }
  return { garden_level: lvl, garden_xp: xp };
}

export function computeUnlockedPlotCount(
  harvestCounts: Record<string, number> | null | undefined
): number {
  const counts = Object.values(harvestCounts ?? {});
  let bonusPlots = 0;
  for (const c of counts) {
    bonusPlots += Math.floor(Math.max(0, Number(c) || 0) / HARVESTS_PER_NEW_PLOT);
  }
  return Math.min(MAX_GARDEN_PLOTS, BASE_UNLOCKED_PLOTS + bonusPlots);
}

export function getSeedById(seedId: string | null | undefined): SeedConfig | null {
  if (!seedId) return null;
  return SEEDS_CATALOG.find((s) => s.id === seedId) ?? null;
}

export interface FullGardenBundle {
  state: GardenStateRow;
  plots: GardenPlotRow[];
  inventory: GardenInventoryRow[];
  houseItems: GardenHouseItemRow[];
}

export async function loadFullGardenBundle(
  coupleId: string
): Promise<FullGardenBundle> {
  // Pastikan baris garden_state tersedia
  const { data: existingState } = await supabase
    .from('garden_state')
    .select('*')
    .eq('couple_id', coupleId)
    .maybeSingle();

  let stateRow = existingState as GardenStateRow | null;
  if (!stateRow) {
    const { data: inserted, error: insErr } = await supabase
      .from('garden_state')
      .upsert(
        {
          couple_id: coupleId,
          garden_level: 1,
          garden_xp: 0,
          coins: 120,
          harvest_counts: {},
          boba_outfits: {},
        },
        { onConflict: 'couple_id' }
      )
      .select('*')
      .single();
    if (insErr) throw insErr;
    stateRow = inserted as GardenStateRow;
  }

  const [plotsRes, invRes, houseRes] = await Promise.all([
    supabase
      .from('garden_plots')
      .select('*')
      .eq('couple_id', coupleId)
      .order('plot_index', { ascending: true }),
    supabase
      .from('garden_inventory')
      .select('*')
      .eq('couple_id', coupleId),
    supabase
      .from('garden_house_items')
      .select('*')
      .eq('couple_id', coupleId)
      .order('slot_index', { ascending: true }),
  ]);

  return {
    state: stateRow,
    plots: (plotsRes.data as GardenPlotRow[]) ?? [],
    inventory: (invRes.data as GardenInventoryRow[]) ?? [],
    houseItems: (houseRes.data as GardenHouseItemRow[]) ?? [],
  };
}

export async function plantSeedOnPlot(params: {
  coupleId: string;
  plotIndex: number;
  seed: SeedConfig;
  currentState: GardenStateRow;
  plantedBy: string;
}): Promise<void> {
  if (params.currentState.garden_level < params.seed.unlockLevel) {
    throw new Error(`Benih ini terbuka di Level Kebun ${params.seed.unlockLevel}.`);
  }
  if (params.currentState.coins < params.seed.seedCost) {
    throw new Error('Koin bersama belum cukup untuk membeli benih ini.');
  }

  const now = Date.now();
  const readyAt = new Date(now + params.seed.growSeconds * 1000).toISOString();
  const nowIso = new Date(now).toISOString();

  const { error: coinErr } = await supabase
    .from('garden_state')
    .update({
      coins: params.currentState.coins - params.seed.seedCost,
      updated_at: nowIso,
    })
    .eq('couple_id', params.coupleId);
  if (coinErr) throw coinErr;

  const { error: plotErr } = await supabase.from('garden_plots').upsert(
    {
      couple_id: params.coupleId,
      plot_index: params.plotIndex,
      seed_id: params.seed.id,
      planted_at: nowIso,
      ready_at: readyAt,
      last_watered_at: null,
      planted_by: params.plantedBy,
      updated_at: nowIso,
    },
    { onConflict: 'couple_id,plot_index' }
  );
  if (plotErr) throw plotErr;
}

export async function waterGardenPlot(plot: GardenPlotRow): Promise<void> {
  if (!plot.seed_id || !plot.ready_at) return;
  const now = Date.now();
  const readyMs = new Date(plot.ready_at).getTime();
  const remainingMs = readyMs - now;

  if (remainingMs <= 0) {
    throw new Error('Tanaman sudah siap dipanen!');
  }

  if (plot.last_watered_at) {
    const elapsedSinceWater = now - new Date(plot.last_watered_at).getTime();
    if (elapsedSinceWater < WATER_COOLDOWN_MS) {
      const waitMin = Math.ceil((WATER_COOLDOWN_MS - elapsedSinceWater) / 60_000);
      throw new Error(`Baru saja disiram. Bisa disiram lagi dalam ${waitMin} menit.`);
    }
  }

  const shortenedRemaining = Math.max(
    1000,
    Math.floor(remainingMs * (1 - WATER_TIME_CUT_RATIO))
  );
  const nextReadyIso = new Date(now + shortenedRemaining).toISOString();
  const nowIso = new Date(now).toISOString();

  const { error } = await supabase
    .from('garden_plots')
    .update({
      ready_at: nextReadyIso,
      last_watered_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', plot.id);

  if (error) throw error;
}

export async function harvestGardenPlot(params: {
  plot: GardenPlotRow;
  currentState: GardenStateRow;
  userId: string;
  sellDirectly: boolean;
}): Promise<{ earnedCoins: number; earnedXp: number }> {
  const seed = getSeedById(params.plot.seed_id);
  if (!seed || !params.plot.ready_at) {
    throw new Error('Plot kosong.');
  }
  if (new Date(params.plot.ready_at).getTime() > Date.now()) {
    throw new Error('Tanaman belum matang.');
  }

  const nowIso = new Date().toISOString();

  // Kosongkan plot
  const { error: clearErr } = await supabase
    .from('garden_plots')
    .update({
      seed_id: null,
      planted_at: null,
      ready_at: null,
      last_watered_at: null,
      planted_by: null,
      updated_at: nowIso,
    })
    .eq('id', params.plot.id);
  if (clearErr) throw clearErr;

  // Hitung XP, Level Kebun, & counter panen user
  const prevCounts = params.currentState.harvest_counts ?? {};
  const nextCounts = {
    ...prevCounts,
    [params.userId]: (Number(prevCounts[params.userId]) || 0) + 1,
  };

  const { garden_level, garden_xp } = applyGardenXp(
    params.currentState.garden_level,
    params.currentState.garden_xp,
    seed.xpReward
  );

  const earnedCoins = params.sellDirectly ? seed.sellPrice : 0;

  const { error: stateErr } = await supabase
    .from('garden_state')
    .update({
      garden_level,
      garden_xp,
      coins: params.currentState.coins + earnedCoins,
      harvest_counts: nextCounts,
      updated_at: nowIso,
    })
    .eq('couple_id', params.currentState.couple_id);
  if (stateErr) throw stateErr;

  if (!params.sellDirectly) {
    const { data: existingInv } = await supabase
      .from('garden_inventory')
      .select('*')
      .eq('couple_id', params.currentState.couple_id)
      .eq('item_type', 'CROP')
      .eq('item_id', seed.id)
      .maybeSingle();

    const nextQty = ((existingInv as GardenInventoryRow | null)?.quantity ?? 0) + 1;
    await supabase.from('garden_inventory').upsert(
      {
        couple_id: params.currentState.couple_id,
        item_type: 'CROP',
        item_id: seed.id,
        quantity: nextQty,
      },
      { onConflict: 'couple_id,item_type,item_id' }
    );
  }

  return { earnedCoins, earnedXp: seed.xpReward };
}

export async function sellAllHarvestedCrops(params: {
  coupleId: string;
  currentCoins: number;
  inventory: GardenInventoryRow[];
}): Promise<number> {
  const crops = params.inventory.filter(
    (i) => i.item_type === 'CROP' && i.quantity > 0
  );
  if (crops.length === 0) return 0;

  let totalGain = 0;
  for (const row of crops) {
    const seed = getSeedById(row.item_id);
    if (seed) {
      totalGain += seed.sellPrice * row.quantity;
    }
  }

  await supabase
    .from('garden_inventory')
    .delete()
    .eq('couple_id', params.coupleId)
    .eq('item_type', 'CROP');

  await supabase
    .from('garden_state')
    .update({
      coins: params.currentCoins + totalGain,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', params.coupleId);

  return totalGain;
}

export async function buyGardenShopItem(params: {
  coupleId: string;
  currentCoins: number;
  itemType: 'OUTFIT' | 'FURNITURE';
  itemId: string;
  price: number;
}): Promise<void> {
  if (params.currentCoins < params.price) {
    throw new Error('Koin bersama belum cukup untuk membeli item ini.');
  }

  const { error: stateErr } = await supabase
    .from('garden_state')
    .update({
      coins: params.currentCoins - params.price,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', params.coupleId);
  if (stateErr) throw stateErr;

  const { error: invErr } = await supabase.from('garden_inventory').upsert(
    {
      couple_id: params.coupleId,
      item_type: params.itemType,
      item_id: params.itemId,
      quantity: 1,
    },
    { onConflict: 'couple_id,item_type,item_id' }
  );
  if (invErr) throw invErr;
}

export async function equipBobaOutfitItem(params: {
  currentState: GardenStateRow;
  userId: string;
  slot: OutfitSlot;
  itemId: string | null;
}): Promise<void> {
  const currentOutfits = params.currentState.boba_outfits ?? {};
  const myOutfit: BobaOutfit = {
    ...(currentOutfits[params.userId] ?? {}),
    [params.slot]: itemIdOrNull(params.itemId),
  };

  const { error } = await supabase
    .from('garden_state')
    .update({
      boba_outfits: {
        ...currentOutfits,
        [params.userId]: myOutfit,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', params.currentState.couple_id);

  if (error) throw error;
}

function itemIdOrNull(v: string | null): string | null {
  return v && v.trim() ? v : null;
}

export async function placeFurnitureInHouse(params: {
  coupleId: string;
  slotIndex: number;
  furnitureId: string | null;
  placedBy: string;
}): Promise<void> {
  if (!params.furnitureId) {
    await supabase
      .from('garden_house_items')
      .delete()
      .eq('couple_id', params.coupleId)
      .eq('slot_index', params.slotIndex);
    return;
  }

  const { error } = await supabase.from('garden_house_items').upsert(
    {
      couple_id: params.coupleId,
      slot_index: params.slotIndex,
      furniture_id: params.furnitureId,
      placed_by: params.placedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'couple_id,slot_index' }
  );
  if (error) throw error;
}
