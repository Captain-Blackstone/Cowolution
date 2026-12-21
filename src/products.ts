import Phaser from 'phaser';
import { L } from './lang';
import {
  CALENDAR_SPEEDUP,
  MEAT_BASE_PRICE_PER_KG,
  MILK_BASE_PRICE,
  MILK_QUALITY_JITTER,
} from './config';
import type { GameDate } from './calendar';
import type { Animal } from './objects/Animal';
import { priceFactor } from './difficulty';

/**
 * Things the farm produces and sells (milk, meat) and the food it buys.
 */

interface ProductBase {
  readonly id: number;
  /** Animal id of the producer (its current or last name is looked up by id). */
  readonly producerId: number;
  /** 0–100. */
  readonly quality: number;
}

export interface MilkProduct extends ProductBase {
  readonly kind: 'milk';
  /** Game time (ms) when the cow produced it. */
  readonly producedAt: number;
  /** How long the cow took to make it (ms; the interval her milk timer counted), if known (missing in older saves). */
  readonly gapMs?: number;
}

export interface MeatProduct extends ProductBase {
  readonly kind: 'meat';
  readonly kg: number;
  /** From an animal slaughtered while dying of old age (hourglass): sells for half. */
  readonly old?: boolean;
}

export type Product = MilkProduct | MeatProduct;

let nextProductId = 1;

/** The id counter for new products (saved games carry on from where they were). */
export const productIds = {
  get next(): number {
    return nextProductId;
  },
  set next(n: number) {
    nextProductId = n;
  },
};

/** A fresh bottle from this cow: her genetic quality plus a little day-to-day variation. */
export function produceBottle(cow: Animal, gameTime: number): MilkProduct {
  const quality = Phaser.Math.Clamp(
    Math.round(cow.phenotype.milkQuality + Phaser.Math.FloatBetween(-MILK_QUALITY_JITTER, MILK_QUALITY_JITTER)),
    1,
    100,
  );
  // Every carton holds 1 L, so only its quality matters (the amount isn't shown).
  return { kind: 'milk', id: nextProductId++, producerId: cow.id, quality, producedAt: gameTime, ...(cow.lastMilkGap !== null ? { gapMs: cow.lastMilkGap } : {}) };
}

/** The meat from a slaughtered animal. */
export function butcher(animal: Animal): MeatProduct {
  return {
    kind: 'meat',
    id: nextProductId++,
    producerId: animal.id,
    quality: Math.round(animal.phenotype.meatQuality),
    kg: animal.meatKg,
    ...(animal.dyingProgress !== null ? { old: true } : {}),
  };
}

/**
 * Temporary market rules set by yearly events (milk standards, a gourmet
 * restaurant…). The defaults change nothing.
 */
/** What milk below the milk standards (an event) still sells for. */
export const THIN_MILK_PRICE = 1;

export const marketRules = {
  /** Milk below this quality sells for a single coin. */
  minMilkQuality: 0,
  /** Milk at or above this quality sells for `milkBonus` times the price. */
  milkBonusQuality: 101,
  milkBonus: 1,
  /** Meat at or above this quality sells for `meatBonus` times the price. */
  meatBonusQuality: 101,
  meatBonus: 1,
  reset(): void {
    this.minMilkQuality = 0;
    this.milkBonusQuality = 101;
    this.milkBonus = 1;
    this.meatBonusQuality = 101;
    this.meatBonus = 1;
  },
};

/** Meat from an animal dying of old age sells for this share of the price. */
export const OLD_MEAT_FACTOR = 0.5;

/** Quality 50 sells at the base price; 0 → ×0.4, 100 → ×1.6 (then any event rules apply). */
export function productPrice(p: Product): number {
  const qualityFactor = 0.4 + 1.2 * (p.quality / 100);
  // milk and meat sell for more only in games saved on an older version's easy or normal level (difficulty.ts)
  const base = (p.kind === 'milk' ? MILK_BASE_PRICE : p.kg * MEAT_BASE_PRICE_PER_KG) * priceFactor();
  let bonus = 1;
  if (p.kind === 'milk') {
    if (p.quality < marketRules.minMilkQuality) return THIN_MILK_PRICE;
    if (p.quality >= marketRules.milkBonusQuality) bonus = marketRules.milkBonus;
  } else {
    if (p.quality >= marketRules.meatBonusQuality) bonus = marketRules.meatBonus;
    if (p.old) bonus *= OLD_MEAT_FACTOR;
  }
  return Math.max(1, Math.round(base * qualityFactor * bonus));
}

/** The meat's weight (milk cartons are all the same 1 L, so they show nothing). */
export function productAmount(p: Product): string {
  return p.kind === 'milk' ? '' : L(`${p.kg} kg`, `${p.kg} кг`);
}

/**
 * Milk is shown to the player as its fat content: 1–5%, one decimal. Internally milk keeps its 0–100 quality
 * score (genetics, prices, events); fat = 0.5 + quality / 20, kept within 1–5%. Rounded down, so the shown percent
 * never crosses into the next color band (see qualityColor).
 */
export function milkFat(quality: number): number {
  const fat = Math.floor((0.5 + quality / 20) * 10 + 1e-9) / 10;
  return Math.min(5, Math.max(1, fat));
}

/** "3.2% fat"-style text for a milk quality score. */
export function fatText(quality: number): string {
  return `${milkFat(quality).toFixed(1)}%`;
}

/** Text color for a quality score: green for good, orange for middling, grey for poor (milk: from 3.5%, 1.5%). */
export function qualityColor(quality: number): string {
  if (quality >= 80) return '#9cb373';
  if (quality >= 60) return '#a1bb75';
  if (quality >= 40) return '#c5855b';
  if (quality >= 20) return '#c6865c';
  return '#c2bbad';
}

// --- Food -------------------------------------------------------------------

export interface FoodType {
  readonly id: string;
  readonly name: string;
  /** Texture key of its icon. */
  readonly icon: string;
  readonly price: number;
  /** Satiety points restored (an empty stomach is 0, full is 100). */
  readonly satiety: number;
  readonly description: string;
}

/** Hay costs this at the start of the game … */
export const HAY_START_PRICE = 15;
/** … and 1 coin more every this many months (on the 1st of the month). */
export const HAY_PRICE_STEP_MONTHS = 4 * CALENDAR_SPEEDUP; // months go by faster now: still the same real time

/** Price of one portion of hay on a date (counted in calendar months since the start). */
export function hayPriceOn(date: GameDate): number {
  return HAY_START_PRICE + Math.floor(date.monthsSinceStart / HAY_PRICE_STEP_MONTHS);
}

export const FOODS = [
  // The only feed: hay with grain mixed in — one portion fills a cow right up.
  { id: 'hay', name: L('Hay', 'Сено'), icon: 'food-hay', price: HAY_START_PRICE, satiety: 100, description: L('Sweet hay with grain mixed in. Fills a cow right up.', 'Душистое сено с зерном. Корова наедается досыта.') },
] as const satisfies readonly FoodType[];

