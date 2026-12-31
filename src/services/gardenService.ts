import { supabase } from '@/lib/supabase';

export type GardenItemType = 'CROP' | 'PRODUCT' | 'OUTFIT';
export type MachineId = 'feed_mill' | 'dairy' | 'sugar_mill' | 'bakery';
export type AnimalType = 'CHICKEN' | 'COW';
export type AnimalStage = 'BABY' | 'ADULT';
export type UpgradeableBuildingType = 'HOUSE' | 'BARN' | 'SILO';

export interface RoadsideSlotItem {
  slotIndex: number;
  itemType: 'CROP' | 'PRODUCT';
  itemId: string;
  quantity: number;
  price: number;
  sellerId: string;
  sellerName: string;
  listedAt: string;
}

export interface GardenStateRow {
  couple_id: string;
  garden_level: number;
  garden_xp: number;
  coins: number;
  house_level: number;
  barn_level: number;
  silo_level: number;
  silo_capacity: number;
  barn_capacity: number;
  boba_outfit: string;
  harvest_counts: Record<string, number>;
  roadside_slots: RoadsideSlotItem[];
  updated_at: string;
}

export interface GardenPlotRow {
  id: string;
  couple_id: string;
  plot_index: number;
  seed_id: string | null;
  planted_at: string | null;
  ready_at: string | null;
  last_watered_at?: string | null;
  planted_by: string | null;
  updated_at: string;
}

export interface GardenInventoryRow {
  id: string;
  couple_id: string;
  item_type: GardenItemType | 'MATERIAL' | 'FURNITURE';
  item_id: string;
  quantity: number;
  updated_at?: string;
}

export interface MachineQueueJob {
  jobId: string;
  recipeId: string;
  outputQty: number;
  startedAt: string;
  readyAt: string;
}

export interface MachineCompletedItem {
  jobId: string;
  recipeId: string;
  productId: string;
  outputQty: number;
  finishedAt: string;
}

export interface GardenMachineRow {
  id: string;
  couple_id: string;
  machine_id: MachineId;
  queue_slots: number;
  queue: MachineQueueJob[];
  completed: MachineCompletedItem[];
  updated_at: string;
}

export interface GardenAnimalRow {
  id: string;
  couple_id: string;
  animal_type: AnimalType;
  slot_index: number;
  stage: AnimalStage;
  feed_count: number;
  ready_at: string | null;
  updated_at: string;
}

export interface OrderRequirement {
  itemType: 'CROP' | 'PRODUCT';
  itemId: string;
  quantity: number;
}

export interface GardenOrderRow {
  id: string;
  couple_id: string;
  slot_index: number;
  customer_name: string;
  title: string;
  items: OrderRequirement[];
  reward_coins: number;
  reward_xp: number;
  cooldown_until: string | null;
  updated_at: string;
}

export interface SeedConfig {
  id: string;
  name: string;
  emoji: string;
  unlockLevel: number;
  growSeconds: number;
  seedCost: number;
  harvestYield: number;
  sellPrice: number;
  xpReward: number;
  durationLabel: string;
  accentColor: string;
}

export interface MachineConfig {
  id: MachineId;
  name: string;
  shortName: string;
  emoji: string;
  unlockLevel: number;
  description: string;
  accentColor: string;
}

export interface RecipeIngredient {
  itemType: 'CROP' | 'PRODUCT';
  itemId: string;
  quantity: number;
}

export interface ProductItemMeta {
  id: string;
  name: string;
  emoji: string;
  sellPrice: number;
  xpReward: number;
}

export interface ProductRecipeConfig {
  id: string;
  machineId: MachineId;
  name: string;
  emoji: string;
  unlockLevel: number;
  craftSeconds: number;
  outputQty: number;
  durationLabel: string;
  sellPrice: number;
  xpReward: number;
  ingredients: RecipeIngredient[];
}

export interface BobaOutfitCatalogItem {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  badgeEmoji: string;
  handAccessoryEmoji?: string;
}

export interface BuildingLevelTier {
  level: number;
  title: string;
  upgradeCost: number;
  capacity: number; // untuk Barn/Silo: kapasitas dasar; untuk House: bonus kapasitas ke Barn & Silo
  orderBonusPct?: number;
}

export const MAX_GARDEN_PLOTS = 16; // Grid isometrik 4x4
export const BASE_UNLOCKED_PLOTS = 6;
export const HARVESTS_PER_NEW_PLOT = 10;
export const ORDER_SLOT_COUNT = 4;
export const ORDER_TRASH_COOLDOWN_MS = 2 * 60 * 1000;
export const ROADSIDE_MAX_SLOTS = 6;

export const MAX_CHICKENS = 4;
export const MAX_COWS = 4;
export const FEEDS_TO_GROW_ADULT = 3;

export const ANIMAL_CONFIG: Record<
  AnimalType,
  {
    type: AnimalType;
    penTitle: string;
    babyName: string;
    adultName: string;
    feedProductId: string;
    feedName: string;
    outputProductId: 'egg' | 'milk';
    outputName: string;
    outputEmoji: string;
    outputQty: number;
    buyPrices: number[];
    babyDigestSeconds: number;
    adultProduceSeconds: number;
    collectXp: number;
    maxSlots: number;
  }
> = {
  CHICKEN: {
    type: 'CHICKEN',
    penTitle: 'Kandang Ayam (Chicken Coop)',
    babyName: 'Anak Ayam',
    adultName: 'Ayam Petelur',
    feedProductId: 'chicken_feed',
    feedName: 'Chicken Feed',
    outputProductId: 'egg',
    outputName: 'Telur Segar',
    outputEmoji: '🥚',
    outputQty: 2,
    buyPrices: [45, 75, 115, 165],
    babyDigestSeconds: 25,
    adultProduceSeconds: 3 * 60,
    collectXp: 18,
    maxSlots: MAX_CHICKENS,
  },
  COW: {
    type: 'COW',
    penTitle: 'Kandang Sapi (Cow Pasture)',
    babyName: 'Anak Sapi',
    adultName: 'Sapi Perah',
    feedProductId: 'cow_feed',
    feedName: 'Cow Feed',
    outputProductId: 'milk',
    outputName: 'Susu Segar',
    outputEmoji: '🥛',
    outputQty: 2,
    buyPrices: [95, 150, 220, 310],
    babyDigestSeconds: 35,
    adultProduceSeconds: 5 * 60,
    collectXp: 30,
    maxSlots: MAX_COWS,
  },
};

// === 6 TANAMAN FUNGSIONAL HAY DAY ===
export const SEEDS_CATALOG: SeedConfig[] = [
  {
    id: 'wheat',
    name: 'Gandum',
    emoji: '🌾',
    unlockLevel: 1,
    growSeconds: 2 * 60,
    seedCost: 2,
    harvestYield: 2,
    sellPrice: 8,
    xpReward: 7,
    durationLabel: '2m',
    accentColor: '#E8B647',
  },
  {
    id: 'corn',
    name: 'Jagung',
    emoji: '🌽',
    unlockLevel: 1,
    growSeconds: 5 * 60,
    seedCost: 4,
    harvestYield: 2,
    sellPrice: 15,
    xpReward: 13,
    durationLabel: '5m',
    accentColor: '#F4C430',
  },
  {
    id: 'carrot',
    name: 'Wortel',
    emoji: '🥕',
    unlockLevel: 1,
    growSeconds: 10 * 60,
    seedCost: 7,
    harvestYield: 2,
    sellPrice: 24,
    xpReward: 22,
    durationLabel: '10m',
    accentColor: '#F27D3B',
  },
  {
    id: 'soybean',
    name: 'Kedelai',
    emoji: '🫘',
    unlockLevel: 1,
    growSeconds: 15 * 60,
    seedCost: 10,
    harvestYield: 2,
    sellPrice: 36,
    xpReward: 32,
    durationLabel: '15m',
    accentColor: '#76B041',
  },
  {
    id: 'sugarcane',
    name: 'Tebu',
    emoji: '🎋',
    unlockLevel: 2,
    growSeconds: 30 * 60,
    seedCost: 18,
    harvestYield: 2,
    sellPrice: 64,
    xpReward: 56,
    durationLabel: '30m',
    accentColor: '#5EB35B',
  },
  {
    id: 'strawberry',
    name: 'Stroberi',
    emoji: '🍓',
    unlockLevel: 3,
    growSeconds: 45 * 60,
    seedCost: 26,
    harvestYield: 2,
    sellPrice: 92,
    xpReward: 80,
    durationLabel: '45m',
    accentColor: '#E34B5F',
  },
];

const LEGACY_SEED_ALIASES: Record<string, string> = {
  daisy: 'wheat',
  tulip: 'corn',
  watermelon: 'sugarcane',
  gold_orchid: 'strawberry',
  rose: 'strawberry',
  sakura_tree: 'strawberry',
  cacao: 'strawberry',
};

// === PRODUK TERNAK (DISIMPAN DI BARN) ===
export const ANIMAL_PRODUCTS_META: Record<'egg' | 'milk', ProductItemMeta> = {
  egg: {
    id: 'egg',
    name: 'Telur Segar',
    emoji: '🥚',
    sellPrice: 28,
    xpReward: 18,
  },
  milk: {
    id: 'milk',
    name: 'Susu Segar',
    emoji: '🥛',
    sellPrice: 46,
    xpReward: 30,
  },
};

// === MESIN PRODUKSI LENGKAP ===
export const MACHINES_CATALOG: MachineConfig[] = [
  {
    id: 'feed_mill',
    name: 'Feed Mill (Pabrik Pakan)',
    shortName: 'Feed Mill',
    emoji: '🌾',
    unlockLevel: 1,
    description: 'Giling Gandum, Jagung, & Kedelai menjadi pakan Ayam dan Sapi.',
    accentColor: '#C59238',
  },
  {
    id: 'dairy',
    name: 'Dairy (Olahan Susu)',
    shortName: 'Dairy',
    emoji: '🧀',
    unlockLevel: 1,
    description: 'Olah Susu Segar dari Kandang Sapi menjadi Krim, Mentega, & Keju.',
    accentColor: '#4F95C9',
  },
  {
    id: 'sugar_mill',
    name: 'Sugar Mill (Pabrik Gula)',
    shortName: 'Sugar Mill',
    emoji: '🍯',
    unlockLevel: 2,
    description: 'Peras Tebu manis menjadi Gula Merah, Gula Putih, & Sirup.',
    accentColor: '#B8723E',
  },
  {
    id: 'bakery',
    name: 'Bakery (Toko Roti)',
    shortName: 'Bakery',
    emoji: '🥖',
    unlockLevel: 1,
    description: 'Panggang Roti Gandum, Roti Jagung Telur, & Kue Stroberi.',
    accentColor: '#D97745',
  },
];

export const RECIPES_CATALOG: ProductRecipeConfig[] = [
  // 1. FEED MILL
  {
    id: 'chicken_feed',
    machineId: 'feed_mill',
    name: 'Chicken Feed',
    emoji: '🥣',
    unlockLevel: 1,
    craftSeconds: 90,
    outputQty: 2,
    durationLabel: '1m 30d',
    sellPrice: 22,
    xpReward: 16,
    ingredients: [
      { itemType: 'CROP', itemId: 'wheat', quantity: 2 },
      { itemType: 'CROP', itemId: 'corn', quantity: 1 },
    ],
  },
  {
    id: 'cow_feed',
    machineId: 'feed_mill',
    name: 'Cow Feed',
    emoji: '🧺',
    unlockLevel: 1,
    craftSeconds: 150,
    outputQty: 2,
    durationLabel: '2m 30d',
    sellPrice: 38,
    xpReward: 26,
    ingredients: [
      { itemType: 'CROP', itemId: 'corn', quantity: 1 },
      { itemType: 'CROP', itemId: 'soybean', quantity: 2 },
    ],
  },

  // 2. DAIRY (Susu -> Krim, Mentega, Keju)
  {
    id: 'cream',
    machineId: 'dairy',
    name: 'Krim',
    emoji: '🍦',
    unlockLevel: 1,
    craftSeconds: 4 * 60,
    outputQty: 1,
    durationLabel: '4m',
    sellPrice: 95,
    xpReward: 52,
    ingredients: [{ itemType: 'PRODUCT', itemId: 'milk', quantity: 1 }],
  },
  {
    id: 'butter',
    machineId: 'dairy',
    name: 'Mentega',
    emoji: '🧈',
    unlockLevel: 2,
    craftSeconds: 8 * 60,
    outputQty: 1,
    durationLabel: '8m',
    sellPrice: 175,
    xpReward: 92,
    ingredients: [{ itemType: 'PRODUCT', itemId: 'milk', quantity: 2 }],
  },
  {
    id: 'cheese',
    machineId: 'dairy',
    name: 'Keju',
    emoji: '🧀',
    unlockLevel: 3,
    craftSeconds: 15 * 60,
    outputQty: 1,
    durationLabel: '15m',
    sellPrice: 270,
    xpReward: 145,
    ingredients: [{ itemType: 'PRODUCT', itemId: 'milk', quantity: 3 }],
  },

  // 3. SUGAR MILL (Tebu -> Gula Merah, Gula Putih, Sirup)
  {
    id: 'brown_sugar',
    machineId: 'sugar_mill',
    name: 'Gula Merah',
    emoji: '🟫',
    unlockLevel: 2,
    craftSeconds: 4 * 60,
    outputQty: 1,
    durationLabel: '4m',
    sellPrice: 110,
    xpReward: 62,
    ingredients: [{ itemType: 'CROP', itemId: 'sugarcane', quantity: 1 }],
  },
  {
    id: 'white_sugar',
    machineId: 'sugar_mill',
    name: 'Gula Putih',
    emoji: '🍚',
    unlockLevel: 2,
    craftSeconds: 8 * 60,
    outputQty: 1,
    durationLabel: '8m',
    sellPrice: 195,
    xpReward: 108,
    ingredients: [{ itemType: 'CROP', itemId: 'sugarcane', quantity: 2 }],
  },
  {
    id: 'syrup',
    machineId: 'sugar_mill',
    name: 'Sirup',
    emoji: '🍯',
    unlockLevel: 3,
    craftSeconds: 14 * 60,
    outputQty: 1,
    durationLabel: '14m',
    sellPrice: 310,
    xpReward: 170,
    ingredients: [{ itemType: 'CROP', itemId: 'sugarcane', quantity: 3 }],
  },

  // 4. BAKERY
  {
    id: 'bread',
    machineId: 'bakery',
    name: 'Roti Gandum',
    emoji: '🍞',
    unlockLevel: 1,
    craftSeconds: 3 * 60,
    outputQty: 1,
    durationLabel: '3m',
    sellPrice: 42,
    xpReward: 26,
    ingredients: [{ itemType: 'CROP', itemId: 'wheat', quantity: 3 }],
  },
  {
    id: 'cornbread',
    machineId: 'bakery',
    name: 'Roti Jagung',
    emoji: '🥐',
    unlockLevel: 1,
    craftSeconds: 6 * 60,
    outputQty: 1,
    durationLabel: '6m',
    sellPrice: 115,
    xpReward: 64,
    ingredients: [
      { itemType: 'CROP', itemId: 'corn', quantity: 2 },
      { itemType: 'PRODUCT', itemId: 'egg', quantity: 2 },
    ],
  },
  {
    id: 'berry_muffin',
    machineId: 'bakery',
    name: 'Kue Stroberi',
    emoji: '🍰',
    unlockLevel: 3,
    craftSeconds: 18 * 60,
    outputQty: 1,
    durationLabel: '18m',
    sellPrice: 420,
    xpReward: 230,
    ingredients: [
      { itemType: 'CROP', itemId: 'strawberry', quantity: 2 },
      { itemType: 'PRODUCT', itemId: 'cream', quantity: 1 },
      { itemType: 'PRODUCT', itemId: 'white_sugar', quantity: 1 },
    ],
  },
];

// === 8 KOSTUM PENUH BOBA BERSAMA (ILUSTRASI ASLI TERINTEGRASI) ===
export const BOBA_OUTFITS_CATALOG: BobaOutfitCatalogItem[] = [
  {
    id: 'farmer',
    name: 'Petani Kebun Klasik',
    subtitle: 'Topi jerami & overall denim (Default)',
    price: 0,
    badgeEmoji: '👒',
  },
  {
    id: 'winter',
    name: 'Rajut Musim Dingin',
    subtitle: 'Kupluk wol pink, syal hangat & sweater',
    price: 160,
    badgeEmoji: '🧣',
  },
  {
    id: 'raincoat',
    name: 'Jas Hujan Ceria',
    subtitle: 'Topi hujan kuning & sepatu bot kebun',
    price: 210,
    badgeEmoji: '🌧️',
  },
  {
    id: 'chef',
    name: 'Chef Bakery',
    subtitle: 'Topi koki putih & apron garis merah',
    price: 260,
    badgeEmoji: '👨‍🍳',
  },
  {
    id: 'floral',
    name: 'Mahkota Bunga Desa',
    subtitle: 'Flower crown mekar & gaun musim semi',
    price: 320,
    badgeEmoji: '🌸',
  },
  {
    id: 'gentleman',
    name: 'Detektif Klasik',
    subtitle: 'Topi baret tweed, kacamata bulat & rompi',
    price: 380,
    badgeEmoji: '👓',
  },
  {
    id: 'bunny',
    name: 'Hoodie Kelinci Pastel',
    subtitle: 'Telinga kelinci lembut & hoodie lilac',
    price: 450,
    badgeEmoji: '🐰',
  },
  {
    id: 'royal',
    name: 'Raja & Ratu Kebun',
    subtitle: 'Mahkota emas permata & jubah beludru',
    price: 620,
    badgeEmoji: '👑',
  },
];

// === SISTEM UPGRADE BANGUNAN (RUMAH LV 1-10, BARN LV 1-5, SILO LV 1-5) ===
export const HOUSE_LEVEL_TIERS: BuildingLevelTier[] = [
  { level: 1, title: 'Gubuk Kayu Kecil', upgradeCost: 0, capacity: 0, orderBonusPct: 0 },
  { level: 2, title: 'Kabin Kayu Hangat', upgradeCost: 180, capacity: 10, orderBonusPct: 4 },
  { level: 3, title: 'Rumah Bata Desa', upgradeCost: 320, capacity: 20, orderBonusPct: 8 },
  { level: 4, title: 'Cottage Bunga Pink', upgradeCost: 520, capacity: 35, orderBonusPct: 12 },
  { level: 5, title: 'Rumah Beranda Merah', upgradeCost: 780, capacity: 50, orderBonusPct: 16 },
  { level: 6, title: 'Rumah Kayu 2 Lantai', upgradeCost: 1100, capacity: 70, orderBonusPct: 20 },
  { level: 7, title: 'Villa Pastel Taman', upgradeCost: 1550, capacity: 95, orderBonusPct: 25 },
  { level: 8, title: 'Manor Beranda Luas', upgradeCost: 2100, capacity: 120, orderBonusPct: 30 },
  { level: 9, title: 'Chateau Menara Klasik', upgradeCost: 2850, capacity: 150, orderBonusPct: 36 },
  { level: 10, title: 'Istana Air Mancur Cinta', upgradeCost: 3900, capacity: 200, orderBonusPct: 45 },
];

export const BARN_LEVEL_TIERS: BuildingLevelTier[] = [
  { level: 1, title: 'Gudang Kayu Awal', upgradeCost: 0, capacity: 50 },
  { level: 2, title: 'Lumbung Merah Kecil', upgradeCost: 200, capacity: 90 },
  { level: 3, title: 'Lumbung Merah Sedang', upgradeCost: 450, capacity: 145 },
  { level: 4, title: 'Lumbung Kanopi Jerami', upgradeCost: 850, capacity: 220 },
  { level: 5, title: 'Grand Barn Baling Ayam', upgradeCost: 1450, capacity: 320 },
];

export const SILO_LEVEL_TIERS: BuildingLevelTier[] = [
  { level: 1, title: 'Silo Barel Kayu', upgradeCost: 0, capacity: 50 },
  { level: 2, title: 'Silo Atap Kerucut', upgradeCost: 180, capacity: 90 },
  { level: 3, title: 'Silo Kubah Tinggi', upgradeCost: 420, capacity: 145 },
  { level: 4, title: 'Silo Pipa Baja', upgradeCost: 800, capacity: 220 },
  { level: 5, title: 'Menara Silo Kerajaan', upgradeCost: 1380, capacity: 320 },
];

export function computeEffectiveBarnCapacity(state: GardenStateRow): number {
  const barnTier =
    BARN_LEVEL_TIERS.find((t) => t.level === (state.barn_level ?? 1)) ??
    BARN_LEVEL_TIERS[0];
  const houseTier =
    HOUSE_LEVEL_TIERS.find((t) => t.level === (state.house_level ?? 1)) ??
    HOUSE_LEVEL_TIERS[0];
  return Math.max(state.barn_capacity ?? 50, barnTier.capacity + houseTier.capacity);
}

export function computeEffectiveSiloCapacity(state: GardenStateRow): number {
  const siloTier =
    SILO_LEVEL_TIERS.find((t) => t.level === (state.silo_level ?? 1)) ??
    SILO_LEVEL_TIERS[0];
  const houseTier =
    HOUSE_LEVEL_TIERS.find((t) => t.level === (state.house_level ?? 1)) ??
    HOUSE_LEVEL_TIERS[0];
  return Math.max(state.silo_capacity ?? 50, siloTier.capacity + houseTier.capacity);
}

const ORDER_CUSTOMERS = [
  { name: 'Kafe Bunga Desa', titles: ['Pesanan Sarapan Pagi', 'Stok Susu & Roti'] },
  { name: 'Pasar Minggu', titles: ['Keranjang Panen Segar', 'Bahan Dapur Harian'] },
  { name: 'Sekolah Kecil', titles: ['Bekal Anak Desa', 'Camilan Manis Siang'] },
  { name: 'Toko Kue Cinta', titles: ['Pesanan Gula & Krim', 'Paket Spesial Pasangan'] },
];

// Kurva XP Lambat: Math.floor(150 * Math.pow(level, 1.85))
export function getGardenRequiredXp(level: number): number {
  return Math.floor(150 * Math.pow(Math.max(1, level), 1.85));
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
  harvestCounts: Record<string, number> | null | undefined,
  gardenLevel = 1
): number {
  const counts = Object.values(harvestCounts ?? {});
  const totalHarvests = counts.reduce(
    (acc, val) => acc + Math.max(0, Number(val) || 0),
    0
  );
  const fromHarvests = Math.floor(totalHarvests / HARVESTS_PER_NEW_PLOT);
  const fromLevel = Math.max(0, gardenLevel - 1) * 2;
  return Math.min(
    MAX_GARDEN_PLOTS,
    BASE_UNLOCKED_PLOTS + fromHarvests + fromLevel
  );
}

export function getSeedById(seedId: string | null | undefined): SeedConfig | null {
  if (!seedId) return null;
  const resolved = LEGACY_SEED_ALIASES[seedId] ?? seedId;
  return SEEDS_CATALOG.find((s) => s.id === resolved) ?? null;
}

export function getRecipeById(recipeId: string | null | undefined): ProductRecipeConfig | null {
  if (!recipeId) return null;
  return RECIPES_CATALOG.find((r) => r.id === recipeId) ?? null;
}

export function getItemDisplayMeta(
  itemType: GardenItemType | 'MATERIAL' | 'FURNITURE',
  itemId: string
): { name: string; emoji: string; basePrice: number } {
  if (itemType === 'CROP') {
    const seed = getSeedById(itemId);
    return {
      name: seed?.name ?? itemId,
      emoji: seed?.emoji ?? '🌾',
      basePrice: seed?.sellPrice ?? 10,
    };
  }
  if (itemType === 'PRODUCT') {
    if (itemId === 'egg' || itemId === 'milk') {
      const ap = ANIMAL_PRODUCTS_META[itemId];
      return { name: ap.name, emoji: ap.emoji, basePrice: ap.sellPrice };
    }
    const rec = getRecipeById(itemId);
    return {
      name: rec?.name ?? itemId,
      emoji: rec?.emoji ?? '🍞',
      basePrice: rec?.sellPrice ?? 35,
    };
  }
  const out = BOBA_OUTFITS_CATALOG.find((o) => o.id === itemId);
  return {
    name: out?.name ?? itemId,
    emoji: out?.badgeEmoji ?? '👒',
    basePrice: out?.price ?? 150,
  };
}

export function getSiloUsedCount(inventory: GardenInventoryRow[]): number {
  return inventory
    .filter((i) => i.item_type === 'CROP' && i.quantity > 0)
    .reduce((sum, i) => sum + i.quantity, 0);
}

export function getBarnUsedCount(inventory: GardenInventoryRow[]): number {
  return inventory
    .filter((i) => i.item_type === 'PRODUCT' && i.quantity > 0)
    .reduce((sum, i) => sum + i.quantity, 0);
}

export function getInventoryQty(
  inventory: GardenInventoryRow[],
  itemType: GardenItemType,
  itemId: string
): number {
  if (itemType === 'CROP') {
    const canonical = getSeedById(itemId)?.id ?? itemId;
    return inventory
      .filter(
        (i) =>
          i.item_type === 'CROP' &&
          (getSeedById(i.item_id)?.id ?? i.item_id) === canonical
      )
      .reduce((s, r) => s + r.quantity, 0);
  }
  return (
    inventory.find((i) => i.item_type === itemType && i.item_id === itemId)
      ?.quantity ?? 0
  );
}

export function normalizeMachineState(
  row: GardenMachineRow,
  nowMs = Date.now()
): {
  activeQueue: MachineQueueJob[];
  completed: MachineCompletedItem[];
  changed: boolean;
} {
  const rawQueue = Array.isArray(row.queue) ? row.queue : [];
  const rawCompleted = Array.isArray(row.completed) ? [...row.completed] : [];
  const stillQueued: MachineQueueJob[] = [];
  let changed = false;

  for (const job of rawQueue) {
    if (new Date(job.readyAt).getTime() <= nowMs) {
      rawCompleted.push({
        jobId: job.jobId,
        recipeId: job.recipeId,
        productId: job.recipeId,
        outputQty: job.outputQty ?? (getRecipeById(job.recipeId)?.outputQty ?? 1),
        finishedAt: job.readyAt,
      });
      changed = true;
    } else {
      stillQueued.push(job);
    }
  }

  return { activeQueue: stillQueued, completed: rawCompleted, changed };
}

/**
 * Status real-time seekor hewan di Kandang Ayam / Sapi.
 * - BABY: butuh 3x pakan untuk jadi ADULT. Selama ready_at > nowMs sedang mengunyah pakan.
 * - ADULT: jika ready_at !== null && ready_at <= nowMs -> hasil Telur/Susu siap dipanen!
 *          jika ready_at > nowMs -> sedang makan/produksi.
 *          jika ready_at === null -> lapar, siap diberi pakan.
 */
export function getAnimalLiveStatus(
  animal: GardenAnimalRow,
  nowMs = Date.now()
): 'HUNGRY' | 'EATING' | 'PRODUCT_READY' {
  if (!animal.ready_at) return 'HUNGRY';
  const remMs = new Date(animal.ready_at).getTime() - nowMs;
  if (remMs > 0) return 'EATING';
  return animal.stage === 'ADULT' ? 'PRODUCT_READY' : 'HUNGRY';
}

export interface FullGardenBundle {
  state: GardenStateRow;
  plots: GardenPlotRow[];
  inventory: GardenInventoryRow[];
  machines: GardenMachineRow[];
  orders: GardenOrderRow[];
  animals: GardenAnimalRow[];
}

function generateRandomOrderPayload(
  coupleId: string,
  slotIndex: number,
  gardenLevel: number,
  houseLevel = 1
): Omit<GardenOrderRow, 'id'> {
  const unlockedSeeds = SEEDS_CATALOG.filter((s) => s.unlockLevel <= gardenLevel);
  const unlockedRecipes = RECIPES_CATALOG.filter(
    (r) =>
      r.unlockLevel <= gardenLevel &&
      r.id !== 'chicken_feed' &&
      r.id !== 'cow_feed'
  );
  const customer =
    ORDER_CUSTOMERS[
      (slotIndex + Math.floor(Math.random() * ORDER_CUSTOMERS.length)) %
        ORDER_CUSTOMERS.length
    ];
  const title =
    customer.titles[Math.floor(Math.random() * customer.titles.length)];

  const reqs: OrderRequirement[] = [];
  const cropChoice =
    unlockedSeeds[Math.floor(Math.random() * unlockedSeeds.length)] ??
    SEEDS_CATALOG[0];
  reqs.push({
    itemType: 'CROP',
    itemId: cropChoice.id,
    quantity: cropChoice.growSeconds <= 600 ? 2 + (slotIndex % 2) : 2,
  });

  if (slotIndex % 3 === 1) {
    reqs.push({
      itemType: 'PRODUCT',
      itemId: Math.random() > 0.45 ? 'egg' : 'milk',
      quantity: 2,
    });
  } else if (unlockedRecipes.length > 0) {
    const prod =
      unlockedRecipes[Math.floor(Math.random() * unlockedRecipes.length)];
    reqs.push({ itemType: 'PRODUCT', itemId: prod.id, quantity: 1 });
  }

  let baseCoins = 0;
  let baseXp = 0;
  for (const r of reqs) {
    const meta = getItemDisplayMeta(r.itemType, r.itemId);
    baseCoins += meta.basePrice * r.quantity;
    if (r.itemType === 'CROP') {
      baseXp += (getSeedById(r.itemId)?.xpReward ?? 10) * r.quantity;
    } else if (r.itemId === 'egg' || r.itemId === 'milk') {
      baseXp += ANIMAL_PRODUCTS_META[r.itemId].xpReward * r.quantity;
    } else {
      baseXp += (getRecipeById(r.itemId)?.xpReward ?? 28) * r.quantity;
    }
  }

  const houseBonusPct =
    HOUSE_LEVEL_TIERS.find((t) => t.level === houseLevel)?.orderBonusPct ?? 0;
  const coinMultiplier = 1.45 * (1 + houseBonusPct / 100);

  return {
    couple_id: coupleId,
    slot_index: slotIndex,
    customer_name: customer.name,
    title,
    items: reqs,
    reward_coins: Math.max(28, Math.round(baseCoins * coinMultiplier)),
    reward_xp: Math.max(20, Math.round(baseXp * 1.6)),
    cooldown_until: null,
    updated_at: new Date().toISOString(),
  };
}

export async function loadFullGardenBundle(
  coupleId: string
): Promise<FullGardenBundle> {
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
          coins: 200,
          silo_capacity: 50,
          barn_capacity: 50,
          harvest_counts: {},
        },
        { onConflict: 'couple_id' }
      )
      .select('*')
      .single();
    if (insErr) throw insErr;
    stateRow = inserted as GardenStateRow;
  }

  const normalizedHouseLv = Math.max(1, Math.min(10, stateRow.house_level ?? 1));
  const normalizedBarnLv = Math.max(1, Math.min(5, stateRow.barn_level ?? 1));
  const normalizedSiloLv = Math.max(1, Math.min(5, stateRow.silo_level ?? 1));

  stateRow = {
    ...stateRow,
    house_level: normalizedHouseLv,
    barn_level: normalizedBarnLv,
    silo_level: normalizedSiloLv,
    boba_outfit:
      typeof stateRow.boba_outfit === 'string' && stateRow.boba_outfit.trim()
        ? stateRow.boba_outfit
        : 'farmer',
    roadside_slots: Array.isArray(stateRow.roadside_slots)
      ? stateRow.roadside_slots
      : [],
  };
  stateRow.barn_capacity = computeEffectiveBarnCapacity(stateRow);
  stateRow.silo_capacity = computeEffectiveSiloCapacity(stateRow);

  const [plotsRes, invRes, machinesRes, ordersRes, animalsRes] =
    await Promise.all([
      supabase
        .from('garden_plots')
        .select('*')
        .eq('couple_id', coupleId)
        .order('plot_index', { ascending: true }),
      supabase.from('garden_inventory').select('*').eq('couple_id', coupleId),
      supabase.from('garden_machines').select('*').eq('couple_id', coupleId),
      supabase
        .from('garden_orders')
        .select('*')
        .eq('couple_id', coupleId)
        .order('slot_index', { ascending: true }),
      supabase
        .from('garden_animals')
        .select('*')
        .eq('couple_id', coupleId)
        .order('slot_index', { ascending: true }),
    ]);

  let machines = ((machinesRes.data as GardenMachineRow[]) ?? []).map((m) => ({
    ...m,
    queue: Array.isArray(m.queue) ? m.queue : [],
    completed: Array.isArray(m.completed) ? m.completed : [],
  }));

  const missingMachines = MACHINES_CATALOG.filter(
    (cfg) => !machines.some((m) => m.machine_id === cfg.id)
  );
  if (missingMachines.length > 0) {
    const nowIso = new Date().toISOString();
    const { data: createdMachines } = await supabase
      .from('garden_machines')
      .upsert(
        missingMachines.map((cfg) => ({
          couple_id: coupleId,
          machine_id: cfg.id,
          queue_slots: 3,
          queue: [],
          completed: [],
          updated_at: nowIso,
        })),
        { onConflict: 'couple_id,machine_id' }
      )
      .select('*');
    if (createdMachines) {
      const map = new Map<string, GardenMachineRow>();
      for (const m of [...machines, ...(createdMachines as GardenMachineRow[])]) {
        map.set(m.machine_id, m);
      }
      machines = Array.from(map.values());
    }
  }

  let orders = ((ordersRes.data as GardenOrderRow[]) ?? []).map((o) => ({
    ...o,
    items: Array.isArray(o.items) ? o.items : [],
  }));

  const missingOrderSlots: number[] = [];
  for (let s = 0; s < ORDER_SLOT_COUNT; s++) {
    const existing = orders.find((o) => o.slot_index === s);
    if (
      !existing ||
      (existing.cooldown_until &&
        new Date(existing.cooldown_until).getTime() <= Date.now() &&
        existing.items.length === 0)
    ) {
      missingOrderSlots.push(s);
    }
  }

  if (missingOrderSlots.length > 0) {
    const payloads = missingOrderSlots.map((slot) =>
      generateRandomOrderPayload(
        coupleId,
        slot,
        stateRow!.garden_level,
        stateRow!.house_level
      )
    );
    const { data: upsertedOrders } = await supabase
      .from('garden_orders')
      .upsert(payloads, { onConflict: 'couple_id,slot_index' })
      .select('*');
    if (upsertedOrders) {
      const ordMap = new Map<number, GardenOrderRow>();
      for (const o of [...orders, ...(upsertedOrders as GardenOrderRow[])]) {
        ordMap.set(o.slot_index, o);
      }
      orders = Array.from(ordMap.values()).sort(
        (a, b) => a.slot_index - b.slot_index
      );
    }
  }

  // Jika tabel garden_animals sudah tersedia & pasangan belum punya hewan awal, beri 1 Anak Ayam gratis!
  let animals = animalsRes.error
    ? []
    : ((animalsRes.data as GardenAnimalRow[]) ?? []);
  if (!animalsRes.error && animals.length === 0) {
    const { data: starterChick } = await supabase
      .from('garden_animals')
      .upsert(
        {
          couple_id: coupleId,
          animal_type: 'CHICKEN',
          slot_index: 0,
          stage: 'BABY',
          feed_count: 0,
          ready_at: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'couple_id,animal_type,slot_index' }
      )
      .select('*');
    if (starterChick) {
      animals = starterChick as GardenAnimalRow[];
    }
  }

  return {
    state: stateRow,
    plots: (plotsRes.data as GardenPlotRow[]) ?? [],
    inventory: (invRes.data as GardenInventoryRow[]) ?? [],
    machines,
    orders,
    animals,
  };
}

/**
 * Tanam 1 atau banyak plot sekaligus (Tap / Drag-to-Plant).
 */
export async function plantSeedsBatch(params: {
  coupleId: string;
  plotIndices: number[];
  seed: SeedConfig;
  currentState: GardenStateRow;
  existingPlots: GardenPlotRow[];
  plantedBy: string;
}): Promise<number[]> {
  if (params.currentState.garden_level < params.seed.unlockLevel) {
    throw new Error(
      `${params.seed.name} terbuka di Level Kebun ${params.seed.unlockLevel}.`
    );
  }

  const unlockedCount = computeUnlockedPlotCount(
    params.currentState.harvest_counts,
    params.currentState.garden_level
  );

  const emptyIndices = Array.from(new Set(params.plotIndices)).filter((idx) => {
    if (idx < 0 || idx >= unlockedCount) return false;
    const row = params.existingPlots.find((p) => p.plot_index === idx);
    return !row || !row.seed_id;
  });

  if (emptyIndices.length === 0) return [];

  const maxAffordable = Math.floor(
    params.currentState.coins / Math.max(1, params.seed.seedCost)
  );
  if (maxAffordable <= 0) {
    throw new Error('Koin bersama tidak cukup untuk menanam benih ini.');
  }

  const targetIndices = emptyIndices.slice(0, maxAffordable);
  const totalCost = targetIndices.length * params.seed.seedCost;
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const readyIso = new Date(now + params.seed.growSeconds * 1000).toISOString();

  const { error: stateErr } = await supabase
    .from('garden_state')
    .update({
      coins: Math.max(0, params.currentState.coins - totalCost),
      updated_at: nowIso,
    })
    .eq('couple_id', params.coupleId);
  if (stateErr) throw stateErr;

  const upsertRows = targetIndices.map((plotIndex) => ({
    couple_id: params.coupleId,
    plot_index: plotIndex,
    seed_id: params.seed.id,
    planted_at: nowIso,
    ready_at: readyIso,
    last_watered_at: null,
    planted_by: params.plantedBy,
    updated_at: nowIso,
  }));

  const { error: plotErr } = await supabase
    .from('garden_plots')
    .upsert(upsertRows, { onConflict: 'couple_id,plot_index' });
  if (plotErr) throw plotErr;

  return targetIndices;
}

export interface BatchHarvestSummary {
  harvestedPlotIndices: number[];
  totalXp: number;
  cropsStored: Record<string, number>;
}

/**
 * Panen 1 atau banyak plot sekaligus dengan Sabit (Tap / Drag-to-Harvest) -> masuk ke Silo!
 */
export async function harvestPlotsBatch(params: {
  plots: GardenPlotRow[];
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
  userId: string;
}): Promise<BatchHarvestSummary> {
  const now = Date.now();
  const readyPlots = params.plots.filter(
    (p) => p.seed_id && p.ready_at && new Date(p.ready_at).getTime() <= now
  );
  if (readyPlots.length === 0) {
    return { harvestedPlotIndices: [], totalXp: 0, cropsStored: {} };
  }

  const siloCap = computeEffectiveSiloCapacity(params.currentState);
  let availableSiloSpace = siloCap - getSiloUsedCount(params.inventory);

  if (availableSiloSpace <= 0) {
    throw new Error(
      'Silo penuh! Olah di Pabrik Pakan / Sugar Mill, jual di Kios, atau Upgrade Silo.'
    );
  }

  const plotsToHarvest: GardenPlotRow[] = [];
  const cropsAdded: Record<string, number> = {};
  let totalXp = 0;

  for (const plot of readyPlots) {
    const seed = getSeedById(plot.seed_id);
    if (!seed || availableSiloSpace < 1) break;
    const yieldAmt = Math.min(seed.harvestYield, availableSiloSpace);
    plotsToHarvest.push(plot);
    cropsAdded[seed.id] = (cropsAdded[seed.id] ?? 0) + yieldAmt;
    availableSiloSpace -= yieldAmt;
    totalXp += seed.xpReward;
  }

  if (plotsToHarvest.length === 0) {
    throw new Error('Silo penuh!');
  }

  const nowIso = new Date(now).toISOString();

  const clearedRows = plotsToHarvest.map((p) => ({
    couple_id: p.couple_id,
    plot_index: p.plot_index,
    seed_id: null,
    planted_at: null,
    ready_at: null,
    last_watered_at: null,
    planted_by: null,
    updated_at: nowIso,
  }));

  const { error: clearErr } = await supabase
    .from('garden_plots')
    .upsert(clearedRows, { onConflict: 'couple_id,plot_index' });
  if (clearErr) throw clearErr;

  const invUpserts = Object.entries(cropsAdded).map(([cropId, added]) => ({
    couple_id: params.currentState.couple_id,
    item_type: 'CROP' as const,
    item_id: cropId,
    quantity: getInventoryQty(params.inventory, 'CROP', cropId) + added,
    updated_at: nowIso,
  }));

  const { error: invErr } = await supabase
    .from('garden_inventory')
    .upsert(invUpserts, { onConflict: 'couple_id,item_type,item_id' });
  if (invErr) throw invErr;

  const prevCounts = params.currentState.harvest_counts ?? {};
  const nextCounts = {
    ...prevCounts,
    [params.userId]:
      (Number(prevCounts[params.userId]) || 0) + plotsToHarvest.length,
  };
  const { garden_level, garden_xp } = applyGardenXp(
    params.currentState.garden_level,
    params.currentState.garden_xp,
    totalXp
  );

  const { error: stateErr } = await supabase
    .from('garden_state')
    .update({
      garden_level,
      garden_xp,
      harvest_counts: nextCounts,
      updated_at: nowIso,
    })
    .eq('couple_id', params.currentState.couple_id);
  if (stateErr) throw stateErr;

  return {
    harvestedPlotIndices: plotsToHarvest.map((p) => p.plot_index),
    totalXp,
    cropsStored: cropsAdded,
  };
}

// === KANDANG AYAM & SAPI (ANAK -> 3x PAKAN -> DEWASA -> TELUR / SUSU) ===

export async function buyFarmAnimal(params: {
  currentState: GardenStateRow;
  existingAnimals: GardenAnimalRow[];
  animalType: AnimalType;
}): Promise<void> {
  const cfg = ANIMAL_CONFIG[params.animalType];
  const ofType = params.existingAnimals.filter(
    (a) => a.animal_type === params.animalType
  );
  if (ofType.length >= cfg.maxSlots) {
    throw new Error(`Kandang penuh (maksimal ${cfg.maxSlots} ekor).`);
  }

  const price = cfg.buyPrices[ofType.length] ?? cfg.buyPrices[cfg.buyPrices.length - 1];
  if (params.currentState.coins < price) {
    throw new Error(`Butuh ${price} Koin untuk membeli ${cfg.babyName}.`);
  }

  const usedSlots = new Set(ofType.map((a) => a.slot_index));
  let slotIdx = 0;
  while (usedSlots.has(slotIdx) && slotIdx < cfg.maxSlots) slotIdx++;

  const nowIso = new Date().toISOString();

  const { error: insErr } = await supabase.from('garden_animals').insert({
    couple_id: params.currentState.couple_id,
    animal_type: params.animalType,
    slot_index: slotIdx,
    stage: 'BABY',
    feed_count: 0,
    ready_at: null,
    updated_at: nowIso,
  });
  if (insErr) {
    throw new Error(
      `Gagal membeli ternak: pastikan SQL tabel garden_animals sudah dijalankan (${insErr.message}).`
    );
  }

  const { error: coinErr } = await supabase
    .from('garden_state')
    .update({
      coins: params.currentState.coins - price,
      updated_at: nowIso,
    })
    .eq('couple_id', params.currentState.couple_id);
  if (coinErr) throw coinErr;
}

export async function feedFarmAnimal(params: {
  animal: GardenAnimalRow;
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
}): Promise<{ grewToAdult: boolean; nextFeedCount: number }> {
  const now = Date.now();
  const status = getAnimalLiveStatus(params.animal, now);
  if (status === 'EATING') {
    throw new Error('Hewan sedang makan, tunggu timernya selesai.');
  }
  if (status === 'PRODUCT_READY') {
    throw new Error('Ambil dulu hasil ternak sebelum memberi pakan lagi!');
  }

  const cfg = ANIMAL_CONFIG[params.animal.animal_type];
  const feedOwned = getInventoryQty(
    params.inventory,
    'PRODUCT',
    cfg.feedProductId
  );
  if (feedOwned < 1) {
    throw new Error(
      `Stok ${cfg.feedName} habis! Buat dulu di Feed Mill (Pabrik Pakan).`
    );
  }

  const nowIso = new Date(now).toISOString();

  // Kurangi 1 pakan dari Barn
  const { error: invErr } = await supabase.from('garden_inventory').upsert(
    {
      couple_id: params.currentState.couple_id,
      item_type: 'PRODUCT',
      item_id: cfg.feedProductId,
      quantity: Math.max(0, feedOwned - 1),
      updated_at: nowIso,
    },
    { onConflict: 'couple_id,item_type,item_id' }
  );
  if (invErr) throw invErr;

  const nextFeedCount = (params.animal.feed_count ?? 0) + 1;
  const wasBaby = params.animal.stage === 'BABY';
  const nextStage: AnimalStage =
    nextFeedCount >= FEEDS_TO_GROW_ADULT ? 'ADULT' : 'BABY';
  const grewToAdult = wasBaby && nextStage === 'ADULT';

  const durationSec =
    nextStage === 'ADULT' ? cfg.adultProduceSeconds : cfg.babyDigestSeconds;
  const readyIso = new Date(now + durationSec * 1000).toISOString();

  const { error: animErr } = await supabase
    .from('garden_animals')
    .update({
      stage: nextStage,
      feed_count: nextFeedCount,
      ready_at: readyIso,
      updated_at: nowIso,
    })
    .eq('id', params.animal.id);
  if (animErr) throw animErr;

  return { grewToAdult, nextFeedCount };
}

export async function collectAnimalProduct(params: {
  animal: GardenAnimalRow;
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
}): Promise<{ productName: string; qty: number; earnedXp: number }> {
  const now = Date.now();
  if (getAnimalLiveStatus(params.animal, now) !== 'PRODUCT_READY') {
    throw new Error('Hasil ternak belum siap diambil.');
  }

  const cfg = ANIMAL_CONFIG[params.animal.animal_type];
  const barnCap = computeEffectiveBarnCapacity(params.currentState);
  const barnFree = barnCap - getBarnUsedCount(params.inventory);
  if (barnFree < 1) {
    throw new Error('Barn penuh! Olah produk, jual di Kios, atau Upgrade Barn.');
  }

  const qty = Math.min(cfg.outputQty, barnFree);
  const nowIso = new Date(now).toISOString();

  const currentProdQty = getInventoryQty(
    params.inventory,
    'PRODUCT',
    cfg.outputProductId
  );

  const { error: invErr } = await supabase.from('garden_inventory').upsert(
    {
      couple_id: params.currentState.couple_id,
      item_type: 'PRODUCT',
      item_id: cfg.outputProductId,
      quantity: currentProdQty + qty,
      updated_at: nowIso,
    },
    { onConflict: 'couple_id,item_type,item_id' }
  );
  if (invErr) throw invErr;

  const { error: animErr } = await supabase
    .from('garden_animals')
    .update({
      ready_at: null,
      updated_at: nowIso,
    })
    .eq('id', params.animal.id);
  if (animErr) throw animErr;

  const { garden_level, garden_xp } = applyGardenXp(
    params.currentState.garden_level,
    params.currentState.garden_xp,
    cfg.collectXp
  );
  await supabase
    .from('garden_state')
    .update({ garden_level, garden_xp, updated_at: nowIso })
    .eq('couple_id', params.currentState.couple_id);

  return {
    productName: cfg.outputName,
    qty,
    earnedXp: cfg.collectXp,
  };
}

// === UPGRADE LEVEL BANGUNAN (RUMAH LV 1-10, BARN LV 1-5, SILO LV 1-5) ===

export async function upgradeFarmBuilding(params: {
  currentState: GardenStateRow;
  building: UpgradeableBuildingType;
}): Promise<{ newLevel: number; newTitle: string }> {
  const tiers =
    params.building === 'HOUSE'
      ? HOUSE_LEVEL_TIERS
      : params.building === 'BARN'
        ? BARN_LEVEL_TIERS
        : SILO_LEVEL_TIERS;

  const currentLv =
    params.building === 'HOUSE'
      ? params.currentState.house_level ?? 1
      : params.building === 'BARN'
        ? params.currentState.barn_level ?? 1
        : params.currentState.silo_level ?? 1;

  const nextTier = tiers.find((t) => t.level === currentLv + 1);
  if (!nextTier) {
    throw new Error('Bangunan sudah mencapai Level Maksimal!');
  }

  if (params.currentState.coins < nextTier.upgradeCost) {
    throw new Error(
      `Koin belum cukup! Butuh ${nextTier.upgradeCost} Koin untuk upgrade ke Lv.${nextTier.level}.`
    );
  }

  const nextHouseLv =
    params.building === 'HOUSE'
      ? nextTier.level
      : params.currentState.house_level ?? 1;
  const nextBarnLv =
    params.building === 'BARN'
      ? nextTier.level
      : params.currentState.barn_level ?? 1;
  const nextSiloLv =
    params.building === 'SILO'
      ? nextTier.level
      : params.currentState.silo_level ?? 1;

  const previewState: GardenStateRow = {
    ...params.currentState,
    house_level: nextHouseLv,
    barn_level: nextBarnLv,
    silo_level: nextSiloLv,
    barn_capacity: 0,
    silo_capacity: 0,
  };
  const nextBarnCap = computeEffectiveBarnCapacity(previewState);
  const nextSiloCap = computeEffectiveSiloCapacity(previewState);

  // Bonus XP saat upgrade bangunan!
  const upgradeXp = Math.round(nextTier.upgradeCost * 0.25);
  const { garden_level, garden_xp } = applyGardenXp(
    params.currentState.garden_level,
    params.currentState.garden_xp,
    upgradeXp
  );

  const { error } = await supabase
    .from('garden_state')
    .update({
      coins: params.currentState.coins - nextTier.upgradeCost,
      house_level: nextHouseLv,
      barn_level: nextBarnLv,
      silo_level: nextSiloLv,
      barn_capacity: nextBarnCap,
      silo_capacity: nextSiloCap,
      garden_level,
      garden_xp,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', params.currentState.couple_id);

  if (error) {
    throw new Error(
      `Gagal upgrade bangunan: pastikan SQL kolom house_level/barn_level/silo_level sudah dijalankan (${error.message}).`
    );
  }

  return { newLevel: nextTier.level, newTitle: nextTier.title };
}

// === MESIN PRODUKSI ===

export async function enqueueMachineRecipe(params: {
  coupleId: string;
  machine: GardenMachineRow;
  recipe: ProductRecipeConfig;
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
}): Promise<void> {
  if (params.currentState.garden_level < params.recipe.unlockLevel) {
    throw new Error(`Resep terbuka di Level ${params.recipe.unlockLevel}.`);
  }

  const now = Date.now();
  const norm = normalizeMachineState(params.machine, now);
  if (norm.activeQueue.length >= params.machine.queue_slots) {
    throw new Error('Slot antrean mesin penuh! Ambil produk selesai atau tambah slot.');
  }
  if (norm.completed.length >= 6) {
    throw new Error('Nampan hasil penuh! Ambil dulu produk yang sudah matang.');
  }

  for (const ing of params.recipe.ingredients) {
    const owned = getInventoryQty(params.inventory, ing.itemType, ing.itemId);
    if (owned < ing.quantity) {
      const meta = getItemDisplayMeta(ing.itemType, ing.itemId);
      throw new Error(
        `Bahan kurang: butuh ${ing.quantity} ${meta.emoji} ${meta.name} (ada ${owned}).`
      );
    }
  }

  const nowIso = new Date(now).toISOString();

  const invUpdates = params.recipe.ingredients.map((ing) => {
    const canonicalId =
      ing.itemType === 'CROP'
        ? getSeedById(ing.itemId)?.id ?? ing.itemId
        : ing.itemId;
    const owned = getInventoryQty(params.inventory, ing.itemType, canonicalId);
    return {
      couple_id: params.coupleId,
      item_type: ing.itemType,
      item_id: canonicalId,
      quantity: Math.max(0, owned - ing.quantity),
      updated_at: nowIso,
    };
  });

  const { error: invErr } = await supabase
    .from('garden_inventory')
    .upsert(invUpdates, { onConflict: 'couple_id,item_type,item_id' });
  if (invErr) throw invErr;

  const lastJob = norm.activeQueue[norm.activeQueue.length - 1];
  const startMs = lastJob
    ? Math.max(now, new Date(lastJob.readyAt).getTime())
    : now;
  const readyMs = startMs + params.recipe.craftSeconds * 1000;

  const newJob: MachineQueueJob = {
    jobId: `${params.recipe.id}_${now}_${Math.random().toString(36).slice(2, 6)}`,
    recipeId: params.recipe.id,
    outputQty: params.recipe.outputQty,
    startedAt: new Date(startMs).toISOString(),
    readyAt: new Date(readyMs).toISOString(),
  };

  const { error: machErr } = await supabase
    .from('garden_machines')
    .update({
      queue: [...norm.activeQueue, newJob],
      completed: norm.completed,
      updated_at: nowIso,
    })
    .eq('id', params.machine.id);
  if (machErr) throw machErr;
}

export async function collectMachineProducts(params: {
  coupleId: string;
  machine: GardenMachineRow;
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
}): Promise<{ collectedCount: number; earnedXp: number }> {
  const now = Date.now();
  const norm = normalizeMachineState(params.machine, now);
  if (norm.completed.length === 0) {
    return { collectedCount: 0, earnedXp: 0 };
  }

  const barnCap = computeEffectiveBarnCapacity(params.currentState);
  let barnFree = barnCap - getBarnUsedCount(params.inventory);
  if (barnFree <= 0) {
    throw new Error('Barn penuh! Upgrade Barn atau jual/gunakan stok dulu.');
  }

  const takenItems: MachineCompletedItem[] = [];
  const remainingCompleted: MachineCompletedItem[] = [];
  let totalCollectedUnits = 0;

  for (const item of norm.completed) {
    const qty = item.outputQty ?? 1;
    if (barnFree >= qty) {
      takenItems.push(item);
      barnFree -= qty;
      totalCollectedUnits += qty;
    } else {
      remainingCompleted.push(item);
    }
  }

  if (takenItems.length === 0) {
    throw new Error('Kapasitas sisa Barn tidak cukup untuk mengambil produk ini.');
  }

  const nowIso = new Date(now).toISOString();
  const tally: Record<string, number> = {};
  let earnedXp = 0;
  for (const item of takenItems) {
    const qty = item.outputQty ?? 1;
    tally[item.productId] = (tally[item.productId] ?? 0) + qty;
    earnedXp += getRecipeById(item.recipeId)?.xpReward ?? 20;
  }

  const invUpserts = Object.entries(tally).map(([prodId, cnt]) => ({
    couple_id: params.coupleId,
    item_type: 'PRODUCT' as const,
    item_id: prodId,
    quantity: getInventoryQty(params.inventory, 'PRODUCT', prodId) + cnt,
    updated_at: nowIso,
  }));

  const { error: invErr } = await supabase
    .from('garden_inventory')
    .upsert(invUpserts, { onConflict: 'couple_id,item_type,item_id' });
  if (invErr) throw invErr;

  const { error: machErr } = await supabase
    .from('garden_machines')
    .update({
      queue: norm.activeQueue,
      completed: remainingCompleted,
      updated_at: nowIso,
    })
    .eq('id', params.machine.id);
  if (machErr) throw machErr;

  const { garden_level, garden_xp } = applyGardenXp(
    params.currentState.garden_level,
    params.currentState.garden_xp,
    earnedXp
  );
  await supabase
    .from('garden_state')
    .update({ garden_level, garden_xp, updated_at: nowIso })
    .eq('couple_id', params.coupleId);

  return { collectedCount: totalCollectedUnits, earnedXp };
}

export async function expandMachineQueueSlot(params: {
  coupleId: string;
  machine: GardenMachineRow;
  currentState: GardenStateRow;
}): Promise<void> {
  if (params.machine.queue_slots >= 6) {
    throw new Error('Slot antrean mesin sudah maksimal (6 slot).');
  }
  const cost = params.machine.queue_slots * 120;
  if (params.currentState.coins < cost) {
    throw new Error(`Butuh ${cost} Koin untuk menambah slot antrean.`);
  }
  const nowIso = new Date().toISOString();
  await supabase
    .from('garden_state')
    .update({
      coins: params.currentState.coins - cost,
      updated_at: nowIso,
    })
    .eq('couple_id', params.coupleId);

  await supabase
    .from('garden_machines')
    .update({
      queue_slots: params.machine.queue_slots + 1,
      updated_at: nowIso,
    })
    .eq('id', params.machine.id);
}

// === PAPAN PESANAN & KIOS TEPI JALAN ===

export async function fulfillGardenOrder(params: {
  order: GardenOrderRow;
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
}): Promise<{ rewardCoins: number; rewardXp: number }> {
  for (const req of params.order.items) {
    const owned = getInventoryQty(params.inventory, req.itemType, req.itemId);
    if (owned < req.quantity) {
      const meta = getItemDisplayMeta(req.itemType, req.itemId);
      throw new Error(
        `Stok ${meta.emoji} ${meta.name} kurang (${owned}/${req.quantity}).`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const invUpdates = params.order.items.map((req) => {
    const canonical =
      req.itemType === 'CROP'
        ? getSeedById(req.itemId)?.id ?? req.itemId
        : req.itemId;
    const owned = getInventoryQty(params.inventory, req.itemType, canonical);
    return {
      couple_id: params.currentState.couple_id,
      item_type: req.itemType,
      item_id: canonical,
      quantity: Math.max(0, owned - req.quantity),
      updated_at: nowIso,
    };
  });

  const { error: invErr } = await supabase
    .from('garden_inventory')
    .upsert(invUpdates, { onConflict: 'couple_id,item_type,item_id' });
  if (invErr) throw invErr;

  const { garden_level, garden_xp } = applyGardenXp(
    params.currentState.garden_level,
    params.currentState.garden_xp,
    params.order.reward_xp
  );

  const { error: stateErr } = await supabase
    .from('garden_state')
    .update({
      coins: params.currentState.coins + params.order.reward_coins,
      garden_level,
      garden_xp,
      updated_at: nowIso,
    })
    .eq('couple_id', params.currentState.couple_id);
  if (stateErr) throw stateErr;

  const nextOrder = generateRandomOrderPayload(
    params.currentState.couple_id,
    params.order.slot_index,
    garden_level,
    params.currentState.house_level ?? 1
  );
  await supabase
    .from('garden_orders')
    .upsert(nextOrder, { onConflict: 'couple_id,slot_index' });

  return {
    rewardCoins: params.order.reward_coins,
    rewardXp: params.order.reward_xp,
  };
}

export async function trashAndRefreshOrder(params: {
  order: GardenOrderRow;
  gardenLevel: number;
  houseLevel?: number;
}): Promise<void> {
  const nextOrder = generateRandomOrderPayload(
    params.order.couple_id,
    params.order.slot_index,
    params.gardenLevel,
    params.houseLevel ?? 1
  );
  nextOrder.cooldown_until = new Date(
    Date.now() + ORDER_TRASH_COOLDOWN_MS
  ).toISOString();
  const { error } = await supabase
    .from('garden_orders')
    .upsert(nextOrder, { onConflict: 'couple_id,slot_index' });
  if (error) throw error;
}

export async function listRoadsideItem(params: {
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
  itemType: 'CROP' | 'PRODUCT';
  itemId: string;
  quantity: number;
  price: number;
  sellerId: string;
  sellerName: string;
}): Promise<void> {
  const slots = Array.isArray(params.currentState.roadside_slots)
    ? [...params.currentState.roadside_slots]
    : [];
  if (slots.length >= ROADSIDE_MAX_SLOTS) {
    throw new Error('Semua 6 kotak Kios Tepi Jalan sedang terisi.');
  }

  const owned = getInventoryQty(params.inventory, params.itemType, params.itemId);
  if (owned < params.quantity || params.quantity <= 0) {
    throw new Error('Stok di Silo/Barn tidak mencukupi.');
  }

  const usedIndices = new Set(slots.map((s) => s.slotIndex));
  let freeIdx = 0;
  while (usedIndices.has(freeIdx) && freeIdx < ROADSIDE_MAX_SLOTS) freeIdx++;

  const nowIso = new Date().toISOString();
  const canonical =
    params.itemType === 'CROP'
      ? getSeedById(params.itemId)?.id ?? params.itemId
      : params.itemId;

  const { error: invErr } = await supabase.from('garden_inventory').upsert(
    {
      couple_id: params.currentState.couple_id,
      item_type: params.itemType,
      item_id: canonical,
      quantity: Math.max(0, owned - params.quantity),
      updated_at: nowIso,
    },
    { onConflict: 'couple_id,item_type,item_id' }
  );
  if (invErr) throw invErr;

  const nextSlots: RoadsideSlotItem[] = [
    ...slots,
    {
      slotIndex: freeIdx,
      itemType: params.itemType,
      itemId: canonical,
      quantity: params.quantity,
      price: params.price,
      sellerId: params.sellerId,
      sellerName: params.sellerName,
      listedAt: nowIso,
    },
  ];

  const { error: stateErr } = await supabase
    .from('garden_state')
    .update({ roadside_slots: nextSlots, updated_at: nowIso })
    .eq('couple_id', params.currentState.couple_id);
  if (stateErr) throw stateErr;
}

export async function claimRoadsideSale(params: {
  currentState: GardenStateRow;
  slotIndex: number;
  isPartnerBoost: boolean;
}): Promise<number> {
  const slots = Array.isArray(params.currentState.roadside_slots)
    ? [...params.currentState.roadside_slots]
    : [];
  const target = slots.find((s) => s.slotIndex === params.slotIndex);
  if (!target) return 0;

  const earned = params.isPartnerBoost
    ? Math.round(target.price * 1.25)
    : target.price;

  const nextSlots = slots.filter((s) => s.slotIndex !== params.slotIndex);
  const { error } = await supabase
    .from('garden_state')
    .update({
      coins: params.currentState.coins + earned,
      roadside_slots: nextSlots,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', params.currentState.couple_id);
  if (error) throw error;
  return earned;
}

// === KOSTUM 1 BOBA BERSAMA ===

export async function buySharedBobaOutfit(params: {
  currentState: GardenStateRow;
  outfit: BobaOutfitCatalogItem;
}): Promise<void> {
  if (params.currentState.coins < params.outfit.price) {
    throw new Error(`Butuh ${params.outfit.price} Koin untuk membeli kostum ini.`);
  }
  const nowIso = new Date().toISOString();

  if (params.outfit.price > 0) {
    const { error: invErr } = await supabase.from('garden_inventory').upsert(
      {
        couple_id: params.currentState.couple_id,
        item_type: 'OUTFIT',
        item_id: params.outfit.id,
        quantity: 1,
        updated_at: nowIso,
      },
      { onConflict: 'couple_id,item_type,item_id' }
    );
    if (invErr) throw invErr;
  }

  const { error: stateErr } = await supabase
    .from('garden_state')
    .update({
      coins: params.currentState.coins - params.outfit.price,
      boba_outfit: params.outfit.id,
      updated_at: nowIso,
    })
    .eq('couple_id', params.currentState.couple_id);
  if (stateErr) throw stateErr;
}

export async function equipSharedBobaOutfit(params: {
  coupleId: string;
  outfitId: string;
}): Promise<void> {
  const { error } = await supabase
    .from('garden_state')
    .update({
      boba_outfit: params.outfitId,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', params.coupleId);
  if (error) throw error;
}
