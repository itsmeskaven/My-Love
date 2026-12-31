import type { ImageSourcePropType } from 'react-native';

export const HOUSE_SPRITES: Record<number, ImageSourcePropType> = {
  1: require('../../../assets/garden/house_lv1.png'),
  2: require('../../../assets/garden/house_lv2.png'),
  3: require('../../../assets/garden/house_lv3.png'),
  4: require('../../../assets/garden/house_lv4.png'),
  5: require('../../../assets/garden/house_lv5.png'),
  6: require('../../../assets/garden/house_lv6.png'),
  7: require('../../../assets/garden/house_lv7.png'),
  8: require('../../../assets/garden/house_lv8.png'),
  9: require('../../../assets/garden/house_lv9.png'),
  10: require('../../../assets/garden/house_lv10.png'),
};

export const BARN_SPRITES: Record<number, ImageSourcePropType> = {
  1: require('../../../assets/garden/barn_lv1.png'),
  2: require('../../../assets/garden/barn_lv2.png'),
  3: require('../../../assets/garden/barn_lv3.png'),
  4: require('../../../assets/garden/barn_lv4.png'),
  5: require('../../../assets/garden/barn_lv5.png'),
};

export const SILO_SPRITES: Record<number, ImageSourcePropType> = {
  1: require('../../../assets/garden/silo_lv1.png'),
  2: require('../../../assets/garden/silo_lv2.png'),
  3: require('../../../assets/garden/silo_lv3.png'),
  4: require('../../../assets/garden/silo_lv4.png'),
  5: require('../../../assets/garden/silo_lv5.png'),
};

export const BOBA_OUTFIT_SPRITES: Record<string, ImageSourcePropType> = {
  farmer: require('../../../assets/garden/boba_farmer.png'),
  winter: require('../../../assets/garden/boba_winter.png'),
  royal: require('../../../assets/garden/boba_royal.png'),
  raincoat: require('../../../assets/garden/boba_raincoat.png'),
  floral: require('../../../assets/garden/boba_floral.png'),
  gentleman: require('../../../assets/garden/boba_gentleman.png'),
  chef: require('../../../assets/garden/boba_chef.png'),
  bunny: require('../../../assets/garden/boba_bunny.png'),
};

export const PLOT_EMPTY_SPRITE: ImageSourcePropType = require('../../../assets/garden/plot_empty.png');

export const CROP_MATURE_SPRITES: Record<string, ImageSourcePropType> = {
  wheat: require('../../../assets/garden/plot_wheat.png'),
  corn: require('../../../assets/garden/plot_corn.png'),
  carrot: require('../../../assets/garden/plot_carrot.png'),
  soybean: require('../../../assets/garden/plot_soybean.png'),
  sugarcane: require('../../../assets/garden/plot_sugarcane.png'),
  strawberry: require('../../../assets/garden/plot_strawberry.png'),
};

export const MACHINE_SPRITES: Record<string, ImageSourcePropType> = {
  feed_mill: require('../../../assets/garden/feed_mill.png'),
  dairy: require('../../../assets/garden/dairy.png'),
  sugar_mill: require('../../../assets/garden/sugar_mill.png'),
  bakery: require('../../../assets/garden/bakery.png'),
};

export const ANIMAL_SPRITES = {
  chicken_coop: require('../../../assets/garden/chicken_coop.png') as ImageSourcePropType,
  cow_pasture: require('../../../assets/garden/cow_pasture.png') as ImageSourcePropType,
  chick_baby: require('../../../assets/garden/chick_baby.png') as ImageSourcePropType,
  chicken_adult: require('../../../assets/garden/chicken_adult.png') as ImageSourcePropType,
  calf_baby: require('../../../assets/garden/calf_baby.png') as ImageSourcePropType,
  cow_adult: require('../../../assets/garden/cow_adult.png') as ImageSourcePropType,
};

export const SPECIAL_BUILDING_SPRITES = {
  order_board: require('../../../assets/garden/order_board.png') as ImageSourcePropType,
  roadside_shop: require('../../../assets/garden/roadside_shop.png') as ImageSourcePropType,
};

export function getHouseSprite(level: number): ImageSourcePropType {
  const clamped = Math.max(1, Math.min(10, Math.round(level || 1)));
  return HOUSE_SPRITES[clamped] ?? HOUSE_SPRITES[1];
}

export function getBarnSprite(level: number): ImageSourcePropType {
  const clamped = Math.max(1, Math.min(5, Math.round(level || 1)));
  return BARN_SPRITES[clamped] ?? BARN_SPRITES[1];
}

export function getSiloSprite(level: number): ImageSourcePropType {
  const clamped = Math.max(1, Math.min(5, Math.round(level || 1)));
  return SILO_SPRITES[clamped] ?? SILO_SPRITES[1];
}

export function getBobaSprite(outfitId?: string | null): ImageSourcePropType {
  if (outfitId && BOBA_OUTFIT_SPRITES[outfitId]) {
    return BOBA_OUTFIT_SPRITES[outfitId];
  }
  return BOBA_OUTFIT_SPRITES.farmer;
}
