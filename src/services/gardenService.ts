import { supabase } from '@/lib/supabase';

export type OutfitSlot = 'hat' | 'scarf' | 'glasses' | 'shirt' | 'accessory';
export type GardenItemType = 'CROP' | 'PRODUCT' | 'MATERIAL' | 'OUTFIT' | 'FURNITURE';
export type MachineId = 'bakery' | 'feed_mill' | 'dairy' | 'sugar_mill';

export interface BobaOutfit {
  hat?: string | null;
  scarf?: string | null;
  glasses?: string | null;
  shirt?: string | null;
  accessory?: string | null;
}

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
  silo_capacity: number;
  barn_capacity: number;
  harvest_counts: Record<string, number>;
  boba_outfits: Record<string, BobaOutfit>;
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
  updated_at?: string;
}

export interface GardenHouseItemRow {
  id: string;
  couple_id: string;
  furniture_id: string;
  slot_index: number;
  placed_by: string | null;
  updated_at: string;
}

export interface MachineQueueJob {
  jobId: string;
  recipeId: string;
  startedAt: string;
  readyAt: string;
}

export interface MachineCompletedItem {
  jobId: string;
  recipeId: string;
  productId: string;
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
  sproutEmoji: string;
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

export interface ProductRecipeConfig {
  id: string;
  machineId: MachineId;
  name: string;
  emoji: string;
  unlockLevel: number;
  craftSeconds: number;
  durationLabel: string;
  sellPrice: number;
  xpReward: number;
  ingredients: RecipeIngredient[];
}

export interface UpgradeMaterialConfig {
  id: string;
  name: string;
  emoji: string;
  target: 'SILO' | 'BARN' | 'BOTH';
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

export const WATER_COOLDOWN_MS = 15 * 60 * 1000; // 15 menit cooldown siram per plot
export const WATER_TIME_CUT_RATIO = 0.25; // potong 25% sisa waktu tumbuh
export const MAX_GARDEN_PLOTS = 16; // Grid isometrik 4x4
export const BASE_UNLOCKED_PLOTS = 6;
export const HARVESTS_PER_NEW_PLOT = 12;
export const ORDER_SLOT_COUNT = 4;
export const ORDER_TRASH_COOLDOWN_MS = 3 * 60 * 1000; // 3 menit refresh pesanan baru
export const ROADSIDE_MAX_SLOTS = 6;

export const SEEDS_CATALOG: SeedConfig[] = [
  {
    id: 'wheat',
    name: 'Gandum',
    emoji: '🌾',
    sproutEmoji: '🌱',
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
    sproutEmoji: '🌱',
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
    sproutEmoji: '🌿',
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
    sproutEmoji: '🌿',
    unlockLevel: 2,
    growSeconds: 20 * 60,
    seedCost: 12,
    harvestYield: 2,
    sellPrice: 42,
    xpReward: 38,
    durationLabel: '20m',
    accentColor: '#8FB349',
  },
  {
    id: 'strawberry',
    name: 'Stroberi',
    emoji: '🍓',
    sproutEmoji: '🌿',
    unlockLevel: 2,
    growSeconds: 45 * 60,
    seedCost: 24,
    harvestYield: 2,
    sellPrice: 86,
    xpReward: 74,
    durationLabel: '45m',
    accentColor: '#E34B5F',
  },
  {
    id: 'sugarcane',
    name: 'Tebu',
    emoji: '🎋',
    sproutEmoji: '🌱',
    unlockLevel: 3,
    growSeconds: 60 * 60,
    seedCost: 34,
    harvestYield: 2,
    sellPrice: 120,
    xpReward: 105,
    durationLabel: '1j',
    accentColor: '#6EB86B',
  },
  {
    id: 'rose',
    name: 'Mawar Kebun',
    emoji: '🌹',
    sproutEmoji: '🌱',
    unlockLevel: 4,
    growSeconds: 2 * 3600,
    seedCost: 65,
    harvestYield: 2,
    sellPrice: 230,
    xpReward: 190,
    durationLabel: '2j',
    accentColor: '#E15B78',
  },
  {
    id: 'cacao',
    name: 'Kakao Manis',
    emoji: '🍫',
    sproutEmoji: '🌳',
    unlockLevel: 5,
    growSeconds: 4 * 3600,
    seedCost: 115,
    harvestYield: 2,
    sellPrice: 410,
    xpReward: 340,
    durationLabel: '4j',
    accentColor: '#8A563C',
  },
];

const LEGACY_SEED_ALIASES: Record<string, string> = {
  daisy: 'wheat',
  tulip: 'corn',
  watermelon: 'sugarcane',
  gold_orchid: 'rose',
  sakura_tree: 'cacao',
};

export const MACHINES_CATALOG: MachineConfig[] = [
  {
    id: 'bakery',
    name: 'Bakery (Toko Roti)',
    emoji: '🥖',
    unlockLevel: 1,
    description: 'Panggang roti gandum, roti jagung, & muffin stroberi hangat.',
    accentColor: '#D97745',
  },
  {
    id: 'feed_mill',
    name: 'Feed Mill (Pabrik Pakan)',
    emoji: '🌾',
    unlockLevel: 1,
    description: 'Olah hasil panen menjadi pakan ternak berkualitas.',
    accentColor: '#C59B38',
  },
  {
    id: 'dairy',
    name: 'Dairy (Olahan Susu)',
    emoji: '🥛',
    unlockLevel: 2,
    description: 'Hasilkan krim segar & mentega lembut untuk pesanan spesial.',
    accentColor: '#4F95C9',
  },
  {
    id: 'sugar_mill',
    name: 'Sugar Mill (Pabrik Gula)',
    emoji: '🍯',
    unlockLevel: 3,
    description: 'Peras tebu manis menjadi gula merah & sirup kental.',
    accentColor: '#B8723E',
  },
];

export const RECIPES_CATALOG: ProductRecipeConfig[] = [
  {
    id: 'bread',
    machineId: 'bakery',
    name: 'Roti Gandum',
    emoji: '🍞',
    unlockLevel: 1,
    craftSeconds: 3 * 60,
    durationLabel: '3m',
    sellPrice: 36,
    xpReward: 24,
    ingredients: [{ itemType: 'CROP', itemId: 'wheat', quantity: 2 }],
  },
  {
    id: 'cornbread',
    machineId: 'bakery',
    name: 'Roti Jagung',
    emoji: '🥐',
    unlockLevel: 1,
    craftSeconds: 7 * 60,
    durationLabel: '7m',
    sellPrice: 68,
    xpReward: 42,
    ingredients: [
      { itemType: 'CROP', itemId: 'corn', quantity: 2 },
      { itemType: 'CROP', itemId: 'wheat', quantity: 1 },
    ],
  },
  {
    id: 'berry_muffin',
    machineId: 'bakery',
    name: 'Muffin Stroberi',
    emoji: '🧁',
    unlockLevel: 2,
    craftSeconds: 20 * 60,
    durationLabel: '20m',
    sellPrice: 175,
    xpReward: 105,
    ingredients: [
      { itemType: 'CROP', itemId: 'wheat', quantity: 2 },
      { itemType: 'CROP', itemId: 'strawberry', quantity: 1 },
    ],
  },
  {
    id: 'chicken_feed',
    machineId: 'feed_mill',
    name: 'Pakan Ayam',
    emoji: '🥣',
    unlockLevel: 1,
    craftSeconds: 4 * 60,
    durationLabel: '4m',
    sellPrice: 44,
    xpReward: 28,
    ingredients: [
      { itemType: 'CROP', itemId: 'wheat', quantity: 2 },
      { itemType: 'CROP', itemId: 'corn', quantity: 1 },
    ],
  },
  {
    id: 'cow_feed',
    machineId: 'feed_mill',
    name: 'Pakan Sapi',
    emoji: '🧺',
    unlockLevel: 2,
    craftSeconds: 10 * 60,
    durationLabel: '10m',
    sellPrice: 118,
    xpReward: 68,
    ingredients: [
      { itemType: 'CROP', itemId: 'corn', quantity: 1 },
      { itemType: 'CROP', itemId: 'soybean', quantity: 2 },
    ],
  },
  {
    id: 'cream',
    machineId: 'dairy',
    name: 'Krim Segar',
    emoji: '🥛',
    unlockLevel: 2,
    craftSeconds: 12 * 60,
    durationLabel: '12m',
    sellPrice: 185,
    xpReward: 96,
    ingredients: [
      { itemType: 'PRODUCT', itemId: 'cow_feed', quantity: 1 },
      { itemType: 'CROP', itemId: 'carrot', quantity: 1 },
    ],
  },
  {
    id: 'butter',
    machineId: 'dairy',
    name: 'Mentega Harum',
    emoji: '🧈',
    unlockLevel: 3,
    craftSeconds: 25 * 60,
    durationLabel: '25m',
    sellPrice: 295,
    xpReward: 155,
    ingredients: [{ itemType: 'PRODUCT', itemId: 'cow_feed', quantity: 2 }],
  },
  {
    id: 'brown_sugar',
    machineId: 'sugar_mill',
    name: 'Gula Merah',
    emoji: '🟫',
    unlockLevel: 3,
    craftSeconds: 18 * 60,
    durationLabel: '18m',
    sellPrice: 310,
    xpReward: 170,
    ingredients: [{ itemType: 'CROP', itemId: 'sugarcane', quantity: 2 }],
  },
  {
    id: 'syrup',
    machineId: 'sugar_mill',
    name: 'Sirup Manis',
    emoji: '🍯',
    unlockLevel: 4,
    craftSeconds: 35 * 60,
    durationLabel: '35m',
    sellPrice: 480,
    xpReward: 265,
    ingredients: [{ itemType: 'CROP', itemId: 'sugarcane', quantity: 3 }],
  },
];

export const UPGRADE_MATERIALS_CATALOG: UpgradeMaterialConfig[] = [
  { id: 'nail', name: 'Paku Baja', emoji: '🔩', target: 'SILO' },
  { id: 'panel', name: 'Panel Kayu', emoji: '🪵', target: 'SILO' },
  { id: 'bolt', name: 'Baut Besi', emoji: '⚙️', target: 'BARN' },
  { id: 'plank', name: 'Papan Jati', emoji: '🧱', target: 'BARN' },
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
  'Sudut Kiri Atas (Lampu)',
  'Dinding Tengah (Bingkai)',
  'Sudut Kanan Atas (Tanaman)',
  'Area Sofa Utama',
  'Meja Tengah & Teh',
  'Area Karpet Lantai',
];

const ORDER_CUSTOMERS = [
  { name: 'Kafe Bunga Desa', titles: ['Sarapan Pagi Hangat', 'Pesanan Roti Segar'] },
  { name: 'Pasar Minggu', titles: ['Keranjang Panen Segar', 'Stok Sayur & Buah'] },
  { name: 'Sekolah Kecil', titles: ['Bekal Anak-anak', 'Camilan Manis Sore'] },
  { name: 'Peternakan Tetangga', titles: ['Pasokan Pakan Harian', 'Bantuan Lumbung'] },
  { name: 'Toko Kue Cinta', titles: ['Bahan Kue Spesial', 'Pesanan Romantis'] },
];

// Kurva XP lambat Hay Day: Math.floor(150 * Math.pow(level, 1.85))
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

export function getMachineConfig(machineId: MachineId): MachineConfig {
  return MACHINES_CATALOG.find((m) => m.id === machineId) ?? MACHINES_CATALOG[0];
}

export function getItemDisplayMeta(
  itemType: GardenItemType,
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
    const rec = getRecipeById(itemId);
    return {
      name: rec?.name ?? itemId,
      emoji: rec?.emoji ?? '🍞',
      basePrice: rec?.sellPrice ?? 30,
    };
  }
  if (itemType === 'MATERIAL') {
    const mat = UPGRADE_MATERIALS_CATALOG.find((m) => m.id === itemId);
    return {
      name: mat?.name ?? itemId,
      emoji: mat?.emoji ?? '🔩',
      basePrice: 65,
    };
  }
  if (itemType === 'OUTFIT') {
    const out = BOBA_OUTFITS_CATALOG.find((o) => o.id === itemId);
    return {
      name: out?.name ?? itemId,
      emoji: out?.emoji ?? '👒',
      basePrice: out?.price ?? 100,
    };
  }
  const fur = FURNITURE_CATALOG.find((f) => f.id === itemId);
  return {
    name: fur?.name ?? itemId,
    emoji: fur?.emoji ?? '🛋️',
    basePrice: fur?.price ?? 150,
  };
}

export function getSiloUsedCount(inventory: GardenInventoryRow[]): number {
  return inventory
    .filter((i) => i.item_type === 'CROP' && i.quantity > 0)
    .reduce((sum, i) => sum + i.quantity, 0);
}

export function getBarnUsedCount(inventory: GardenInventoryRow[]): number {
  return inventory
    .filter(
      (i) =>
        (i.item_type === 'PRODUCT' || i.item_type === 'MATERIAL') &&
        i.quantity > 0
    )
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
        finishedAt: job.readyAt,
      });
      changed = true;
    } else {
      stillQueued.push(job);
    }
  }

  return { activeQueue: stillQueued, completed: rawCompleted, changed };
}

export interface FullGardenBundle {
  state: GardenStateRow;
  plots: GardenPlotRow[];
  inventory: GardenInventoryRow[];
  houseItems: GardenHouseItemRow[];
  machines: GardenMachineRow[];
  orders: GardenOrderRow[];
}

function generateRandomOrderPayload(
  coupleId: string,
  slotIndex: number,
  gardenLevel: number
): Omit<GardenOrderRow, 'id'> {
  const unlockedSeeds = SEEDS_CATALOG.filter((s) => s.unlockLevel <= gardenLevel);
  const unlockedRecipes = RECIPES_CATALOG.filter(
    (r) => r.unlockLevel <= gardenLevel
  );
  const customer =
    ORDER_CUSTOMERS[(slotIndex + Math.floor(Math.random() * ORDER_CUSTOMERS.length)) % ORDER_CUSTOMERS.length];
  const title =
    customer.titles[Math.floor(Math.random() * customer.titles.length)];

  const reqs: OrderRequirement[] = [];

  // Pilih 1 tanaman + 1 olahan (atau 2 tanaman di level awal)
  const cropChoice =
    unlockedSeeds[Math.floor(Math.random() * unlockedSeeds.length)] ??
    SEEDS_CATALOG[0];
  const cropQty = cropChoice.growSeconds <= 600 ? 2 + (slotIndex % 3) : 1 + (slotIndex % 2);
  reqs.push({ itemType: 'CROP', itemId: cropChoice.id, quantity: cropQty });

  if (unlockedRecipes.length > 0 && (slotIndex % 2 === 0 || Math.random() > 0.3)) {
    const prodChoice =
      unlockedRecipes[Math.floor(Math.random() * unlockedRecipes.length)];
    reqs.push({
      itemType: 'PRODUCT',
      itemId: prodChoice.id,
      quantity: prodChoice.craftSeconds <= 600 ? 1 + (slotIndex % 2) : 1,
    });
  } else {
    const secondCrop =
      unlockedSeeds.find((s) => s.id !== cropChoice.id) ?? cropChoice;
    if (secondCrop.id !== cropChoice.id) {
      reqs.push({ itemType: 'CROP', itemId: secondCrop.id, quantity: 2 });
    }
  }

  let baseCoins = 0;
  let baseXp = 0;
  for (const r of reqs) {
    if (r.itemType === 'CROP') {
      const s = getSeedById(r.itemId);
      baseCoins += (s?.sellPrice ?? 10) * r.quantity;
      baseXp += (s?.xpReward ?? 8) * r.quantity;
    } else {
      const p = getRecipeById(r.itemId);
      baseCoins += (p?.sellPrice ?? 36) * r.quantity;
      baseXp += (p?.xpReward ?? 24) * r.quantity;
    }
  }

  // Hadiah papan pesanan +45% Koin & +65% XP dibanding jual biasa
  const rewardCoins = Math.max(25, Math.round(baseCoins * 1.45));
  const rewardXp = Math.max(18, Math.round(baseXp * 1.65));

  return {
    couple_id: coupleId,
    slot_index: slotIndex,
    customer_name: customer.name,
    title,
    items: reqs,
    reward_coins: rewardCoins,
    reward_xp: rewardXp,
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
          coins: 150,
          silo_capacity: 50,
          barn_capacity: 50,
          harvest_counts: {},
          boba_outfits: {},
          roadside_slots: [],
        },
        { onConflict: 'couple_id' }
      )
      .select('*')
      .single();
    if (insErr) throw insErr;
    stateRow = inserted as GardenStateRow;
  }

  stateRow = {
    ...stateRow,
    silo_capacity: stateRow.silo_capacity ?? 50,
    barn_capacity: stateRow.barn_capacity ?? 50,
    roadside_slots: Array.isArray(stateRow.roadside_slots)
      ? stateRow.roadside_slots
      : [],
  };

  const [plotsRes, invRes, houseRes, machinesRes, ordersRes] = await Promise.all([
    supabase
      .from('garden_plots')
      .select('*')
      .eq('couple_id', coupleId)
      .order('plot_index', { ascending: true }),
    supabase.from('garden_inventory').select('*').eq('couple_id', coupleId),
    supabase
      .from('garden_house_items')
      .select('*')
      .eq('couple_id', coupleId)
      .order('slot_index', { ascending: true }),
    supabase.from('garden_machines').select('*').eq('couple_id', coupleId),
    supabase
      .from('garden_orders')
      .select('*')
      .eq('couple_id', coupleId)
      .order('slot_index', { ascending: true }),
  ]);

  let machines = ((machinesRes.data as GardenMachineRow[]) ?? []).map((m) => ({
    ...m,
    queue: Array.isArray(m.queue) ? m.queue : [],
    completed: Array.isArray(m.completed) ? m.completed : [],
  }));

  // Pastikan 4 mesin terdaftar di DB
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
      const mergedMap = new Map<string, GardenMachineRow>();
      for (const m of [...machines, ...(createdMachines as GardenMachineRow[])]) {
        mergedMap.set(m.machine_id, m);
      }
      machines = Array.from(mergedMap.values());
    }
  }

  // Pastikan 4 slot Order Board terisi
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
      generateRandomOrderPayload(coupleId, slot, stateRow!.garden_level)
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

  return {
    state: stateRow,
    plots: (plotsRes.data as GardenPlotRow[]) ?? [],
    inventory: (invRes.data as GardenInventoryRow[]) ?? [],
    houseItems: (houseRes.data as GardenHouseItemRow[]) ?? [],
    machines,
    orders,
  };
}

/**
 * Tanam 1 atau beberapa plot sekaligus (Tap / Drag-to-Plant).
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
    throw new Error(`Benih ${params.seed.name} terbuka di Level ${params.seed.unlockLevel}.`);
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
    throw new Error('Koin bersama tidak cukup untuk membeli benih.');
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

/**
 * Siram 1 atau beberapa plot sekaligus (-25% sisa waktu tumbuh).
 */
export async function waterPlotsBatch(plots: GardenPlotRow[]): Promise<number[]> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const eligible = plots.filter((plot) => {
    if (!plot.seed_id || !plot.ready_at) return false;
    const rem = new Date(plot.ready_at).getTime() - now;
    if (rem <= 0) return false;
    if (plot.last_watered_at) {
      const elapsed = now - new Date(plot.last_watered_at).getTime();
      if (elapsed < WATER_COOLDOWN_MS) return false;
    }
    return true;
  });

  if (eligible.length === 0) {
    if (plots.length === 1 && plots[0]?.last_watered_at) {
      const waitMin = Math.max(
        1,
        Math.ceil(
          (WATER_COOLDOWN_MS -
            (now - new Date(plots[0].last_watered_at).getTime())) /
            60_000
        )
      );
      throw new Error(`Plot baru disiram. Tunggu ${waitMin} menit lagi.`);
    }
    return [];
  }

  const updates = eligible.map((plot) => {
    const rem = Math.max(1000, new Date(plot.ready_at!).getTime() - now);
    const nextRem = Math.max(1000, Math.floor(rem * (1 - WATER_TIME_CUT_RATIO)));
    return {
      couple_id: plot.couple_id,
      plot_index: plot.plot_index,
      seed_id: plot.seed_id,
      planted_at: plot.planted_at,
      ready_at: new Date(now + nextRem).toISOString(),
      last_watered_at: nowIso,
      planted_by: plot.planted_by,
      updated_at: nowIso,
    };
  });

  const { error } = await supabase
    .from('garden_plots')
    .upsert(updates, { onConflict: 'couple_id,plot_index' });
  if (error) throw error;

  return eligible.map((p) => p.plot_index);
}

export interface BatchHarvestSummary {
  harvestedPlotIndices: number[];
  totalXp: number;
  cropsStored: Record<string, number>;
  bonusMaterial: UpgradeMaterialConfig | null;
}

/**
 * Panen 1 atau banyak plot sekaligus dengan sabit (Tap / Drag-to-Harvest) -> masuk ke Silo!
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
    return {
      harvestedPlotIndices: [],
      totalXp: 0,
      cropsStored: {},
      bonusMaterial: null,
    };
  }

  let availableSiloSpace =
    (params.currentState.silo_capacity ?? 50) - getSiloUsedCount(params.inventory);

  if (availableSiloSpace <= 0) {
    throw new Error(
      'Silo penuh! Jual hasil panen di Kios Tepi Jalan, penuhi Papan Pesanan, atau upgrade kapasitas Silo.'
    );
  }

  const plotsToHarvest: GardenPlotRow[] = [];
  const cropsAdded: Record<string, number> = {};
  let totalXp = 0;

  for (const plot of readyPlots) {
    const seed = getSeedById(plot.seed_id);
    if (!seed) continue;
    const yieldAmt = Math.min(seed.harvestYield, Math.max(1, availableSiloSpace));
    if (availableSiloSpace < 1) break;
    plotsToHarvest.push(plot);
    cropsAdded[seed.id] = (cropsAdded[seed.id] ?? 0) + yieldAmt;
    availableSiloSpace -= yieldAmt;
    totalXp += seed.xpReward;
  }

  if (plotsToHarvest.length === 0) {
    throw new Error('Silo penuh!');
  }

  const nowIso = new Date(now).toISOString();

  // Kosongkan plot yang dipanen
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

  // Simpan tanaman ke Silo (garden_inventory item_type = CROP)
  const invUpserts = Object.entries(cropsAdded).map(([cropId, added]) => {
    const currentQty = getInventoryQty(params.inventory, 'CROP', cropId);
    return {
      couple_id: params.currentState.couple_id,
      item_type: 'CROP' as GardenItemType,
      item_id: cropId,
      quantity: currentQty + added,
      updated_at: nowIso,
    };
  });

  // Drop material upgrade langka (20% peluang per batch panen jika Barn belum penuh)
  let bonusMaterial: UpgradeMaterialConfig | null = null;
  const barnSpace =
    (params.currentState.barn_capacity ?? 50) - getBarnUsedCount(params.inventory);
  if (barnSpace > 0 && Math.random() < Math.min(0.45, 0.16 * plotsToHarvest.length)) {
    bonusMaterial =
      UPGRADE_MATERIALS_CATALOG[
        Math.floor(Math.random() * UPGRADE_MATERIALS_CATALOG.length)
      ];
    const currMatQty = getInventoryQty(
      params.inventory,
      'MATERIAL',
      bonusMaterial.id
    );
    invUpserts.push({
      couple_id: params.currentState.couple_id,
      item_type: 'MATERIAL',
      item_id: bonusMaterial.id,
      quantity: currMatQty + 1,
      updated_at: nowIso,
    });
  }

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
    bonusMaterial,
  };
}

/**
 * Masukkan resep ke antrean Mesin Produksi (Bakery / Feed Mill / Dairy / Sugar Mill).
 */
export async function enqueueMachineRecipe(params: {
  coupleId: string;
  machine: GardenMachineRow;
  recipe: ProductRecipeConfig;
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
}): Promise<void> {
  if (params.currentState.garden_level < params.recipe.unlockLevel) {
    throw new Error(`Resep ini terbuka di Level ${params.recipe.unlockLevel}.`);
  }

  const now = Date.now();
  const norm = normalizeMachineState(params.machine, now);
  if (norm.activeQueue.length >= params.machine.queue_slots) {
    throw new Error('Slot antrean mesin penuh! Ambil produk selesai atau tambah slot.');
  }
  if (norm.completed.length >= 6) {
    throw new Error('Nampan hasil produksi penuh! Ambil dulu produk yang sudah matang.');
  }

  // Validasi bahan di Silo/Barn
  for (const ing of params.recipe.ingredients) {
    const owned = getInventoryQty(params.inventory, ing.itemType, ing.itemId);
    if (owned < ing.quantity) {
      const meta = getItemDisplayMeta(ing.itemType, ing.itemId);
      throw new Error(
        `Bahan kurang: butuh ${ing.quantity} ${meta.emoji} ${meta.name} (tersedia ${owned}).`
      );
    }
  }

  const nowIso = new Date(now).toISOString();

  // Kurangi bahan dari Silo/Barn
  const invUpdates = params.recipe.ingredients.map((ing) => {
    const canonicalId =
      ing.itemType === 'CROP'
        ? getSeedById(ing.itemId)?.id ?? ing.itemId
        : ing.itemId;
    const owned = getInventoryQty(params.inventory, ing.itemType, canonicalId);
    return {
      couple_id: params.coupleId,
      item_type: ing.itemType as GardenItemType,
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

/**
 * Ambil produk matang dari Mesin Produksi -> masuk ke Barn + dapat XP!
 */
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

  const barnFree =
    (params.currentState.barn_capacity ?? 50) - getBarnUsedCount(params.inventory);
  if (barnFree <= 0) {
    throw new Error('Barn penuh! Penuhi Papan Pesanan, jual di Kios, atau upgrade Barn.');
  }

  const toTake = norm.completed.slice(0, barnFree);
  const remainingCompleted = norm.completed.slice(toTake.length);
  const nowIso = new Date(now).toISOString();

  const tally: Record<string, number> = {};
  let earnedXp = 0;
  for (const item of toTake) {
    tally[item.productId] = (tally[item.productId] ?? 0) + 1;
    earnedXp += getRecipeById(item.recipeId)?.xpReward ?? 24;
  }

  const invUpserts = Object.entries(tally).map(([prodId, cnt]) => ({
    couple_id: params.coupleId,
    item_type: 'PRODUCT' as GardenItemType,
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

  return { collectedCount: toTake.length, earnedXp };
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

/**
 * Penuhi Pesanan Truk (Order Board) -> hadiah Koin + XP tinggi & generate pesanan baru.
 */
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
        `Stok ${meta.emoji} ${meta.name} belum cukup (${owned}/${req.quantity}).`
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
      item_type: req.itemType as GardenItemType,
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
    garden_level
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
}): Promise<void> {
  const nextOrder = generateRandomOrderPayload(
    params.order.couple_id,
    params.order.slot_index,
    params.gardenLevel
  );
  nextOrder.cooldown_until = new Date(
    Date.now() + ORDER_TRASH_COOLDOWN_MS
  ).toISOString();
  const { error } = await supabase
    .from('garden_orders')
    .upsert(nextOrder, { onConflict: 'couple_id,slot_index' });
  if (error) throw error;
}

/**
 * Kios Tepi Jalan (Roadside Shop): pasang stok ke kios & klaim/bantu pasangan.
 */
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

/**
 * Upgrade kapasitas Silo atau Barn (+25 kapasitas).
 */
export async function upgradeStorageCapacity(params: {
  currentState: GardenStateRow;
  inventory: GardenInventoryRow[];
  target: 'SILO' | 'BARN';
}): Promise<number> {
  const currentCap =
    params.target === 'SILO'
      ? params.currentState.silo_capacity ?? 50
      : params.currentState.barn_capacity ?? 50;
  const tier = Math.max(1, Math.floor((currentCap - 25) / 25));
  const reqMatIds =
    params.target === 'SILO' ? ['nail', 'panel'] : ['bolt', 'plank'];

  let missingMatCount = 0;
  for (const matId of reqMatIds) {
    const have = getInventoryQty(params.inventory, 'MATERIAL', matId);
    if (have < tier) {
      missingMatCount += tier - have;
    }
  }

  // Biaya dasar koin + tebus otomatis material yang kurang (90 koin/material)
  const coinCost = 160 * tier + missingMatCount * 90;
  if (params.currentState.coins < coinCost) {
    throw new Error(`Butuh ${coinCost} Koin untuk upgrade kapasitas ${params.target}.`);
  }

  const nowIso = new Date().toISOString();
  const matUpdates = reqMatIds.map((matId) => {
    const have = getInventoryQty(params.inventory, 'MATERIAL', matId);
    return {
      couple_id: params.currentState.couple_id,
      item_type: 'MATERIAL' as GardenItemType,
      item_id: matId,
      quantity: Math.max(0, have - Math.min(have, tier)),
      updated_at: nowIso,
    };
  });

  await supabase
    .from('garden_inventory')
    .upsert(matUpdates, { onConflict: 'couple_id,item_type,item_id' });

  const nextCap = currentCap + 25;
  const patch =
    params.target === 'SILO'
      ? { silo_capacity: nextCap }
      : { barn_capacity: nextCap };

  const { error } = await supabase
    .from('garden_state')
    .update({
      ...patch,
      coins: params.currentState.coins - coinCost,
      updated_at: nowIso,
    })
    .eq('couple_id', params.currentState.couple_id);
  if (error) throw error;

  return nextCap;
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

  const nowIso = new Date().toISOString();
  const { error: stateErr } = await supabase
    .from('garden_state')
    .update({
      coins: params.currentCoins - params.price,
      updated_at: nowIso,
    })
    .eq('couple_id', params.coupleId);
  if (stateErr) throw stateErr;

  const { error: invErr } = await supabase.from('garden_inventory').upsert(
    {
      couple_id: params.coupleId,
      item_type: params.itemType,
      item_id: params.itemId,
      quantity: 1,
      updated_at: nowIso,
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
    [params.slot]: params.itemId && params.itemId.trim() ? params.itemId : null,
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
