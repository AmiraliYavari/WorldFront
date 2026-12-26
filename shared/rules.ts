import type { TaxRate, Terrain, Upgrade } from './types';

export const DEFENSE: Record<Terrain, number> = { plains: 1.1, forest: 1.3, desert: 1.2, mountain: 1.6 };
export const FERTILITY: Record<Terrain, number> = { plains: 1.2, forest: 1, desert: 0.6, mountain: 0.7 };
export const TAX: Record<TaxRate, { gold: number; growth: number }> = {
  low: { gold: 0.6, growth: 1.8 }, normal: { gold: 1, growth: 1 }, high: { gold: 1.5, growth: 0.25 },
};
/** Cost of one battalion. */
export const RECRUIT = { gold: 2, supplies: 1, population: 1 };
export const UPGRADES: Record<Upgrade, { gold: number; max: number; label: string; effect: string }> = {
  farm: { gold: 80, max: 5, label: 'Farms', effect: '+35% food here' },
  factory: { gold: 140, max: 5, label: 'Industry', effect: 'more gold and supplies' },
  fort: { gold: 110, max: 4, label: 'Fortify', effect: '+30% defense' },
};
export const FORT_BONUS = 0.3;
export const SEA_ATTACK = 0.7;
export const LAND_TICKS = 4;
export const SEA_TICKS = 9;
/** Ticks during which rivals will not attack the human player. */
export const GRACE_TICKS = 90;
export const VICTORY_SHARE = 0.55;
export const upgradeCost = (u: Upgrade, level: number) => Math.round(UPGRADES[u].gold * (1 + level * 0.6));
