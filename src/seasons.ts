import Phaser from 'phaser';
import { daysInMonth } from './calendar';
import { PALETTE } from './palette';

/** How the field looks at one moment of the year. */
export interface SeasonLook {
  readonly grass: number;
  readonly grassTuft: number;
  /** Colors of the wildflowers; item i uses flowers[i % length]. */
  readonly flowers: readonly number[];
  /** Colors of fallen leaves on the ground. */
  readonly fallenLeaves: readonly number[];
  /** Share of the ground items that are fallen leaves (the rest are flowers): 0 in spring and summer, 1 in autumn. */
  readonly leafShare: number;
  /** Share of the ground items shown at all: 1 normally, 0 in winter (nothing on the snow). */
  readonly itemShare: number;
  readonly birchLeaf: number;
  readonly birchLeafLight: number;
  /** How much of the birch crowns is left: 1 = full, 0 = bare branches. */
  readonly leaves: number;
  /** Snow lying on branches and the corral floor: 0 = none, 1 = full winter. */
  readonly snow: number;
  /** Snow color on the ground, and its soft shadows (used where snow lies). */
  readonly snowGround: number;
  readonly snowTuft: number;
  /** True while the snow is coming (autumn → winter: it settles like a fine spray); false while it melts (in patches). */
  readonly snowFalling: boolean;
}

const SNOW = { snowGround: 0xdfe6ea, snowTuft: 0xcbd6de, snowFalling: false };
const FALLEN = [0xc87a48, 0xe3a23a, 0xa5603a, 0xd4b05a, 0x8f5a2c, 0xe8c06a];

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

export const SEASONS: Record<SeasonName, SeasonLook> = {
  spring: {
    grass: PALETTE.grass,
    grassTuft: PALETTE.grassTuft,
    flowers: PALETTE.flowers,
    fallenLeaves: FALLEN,
    leafShare: 0,
    itemShare: 1,
    birchLeaf: PALETTE.birchLeaf,
    birchLeafLight: PALETTE.birchLeafLight,
    leaves: 1,
    snow: 0,
    ...SNOW,
  },
  summer: {
    grass: 0x7f9b3a,
    grassTuft: 0x708c30,
    flowers: [0xfbf7f0, 0xfbf7f0, 0xf2c037, 0xfbdd73, 0x78a6dc, 0x5f86c8, 0xe8534a, 0xeb8aa4, 0xfbf7f0, 0xf2c037],
    fallenLeaves: FALLEN,
    leafShare: 0,
    itemShare: 1,
    birchLeaf: 0x5f8a2c,
    birchLeafLight: 0x78a03a,
    leaves: 1,
    snow: 0,
    ...SNOW,
  },
  autumn: {
    grass: 0xa59c55,
    grassTuft: 0x948a47,
    // no flowers: only fallen leaves
    flowers: [0xfbf7f0],
    fallenLeaves: FALLEN,
    leafShare: 1,
    itemShare: 1,
    birchLeaf: 0xe0a832,
    birchLeafLight: 0xf0c650,
    leaves: 1,
    snow: 0,
    ...SNOW,
  },
  winter: {
    // slightly blue-grey snow, so white animals still show
    grass: 0xdfe6ea,
    grassTuft: 0xcbd6de,
    // nothing on the snow
    flowers: [0xfbf7f0],
    fallenLeaves: FALLEN,
    leafShare: 1,
    itemShare: 0,
    birchLeaf: 0xc9a040,
    birchLeafLight: 0xdcb85a,
    leaves: 0,
    snow: 1,
    ...SNOW,
  },
};

/** First day of each season (0 = 1 January) and the order they come in. */
const STARTS: [SeasonName, number][] = [
  ['spring', 59], // 1 March
  ['summer', 151], // 1 June
  ['autumn', 243], // 1 September
  ['winter', 334], // 1 December
];
/** Days before a season starts during which the field slowly turns into it. */
export const SEASON_TRANSITION_DAYS = 21;

/** Day of the year, 0 = 1 January (no leap years). */
function dayOfYear(month: number, dayOfMonth: number): number {
  let d = dayOfMonth - 1;
  for (let m = 0; m < month; m++) d += daysInMonth(m);
  return d;
}

/** The season a date falls in. */
export function seasonOf(month: number): SeasonName {
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}

const lerpColor = (a: number, b: number, t: number): number => {
  const c = Phaser.Display.Color.Interpolate.ColorWithColor(
    Phaser.Display.Color.IntegerToColor(a),
    Phaser.Display.Color.IntegerToColor(b),
    100,
    Math.round(t * 100),
  );
  return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
};

function blend(a: SeasonLook, b: SeasonLook, t: number): SeasonLook {
  const n = Math.max(a.flowers.length, b.flowers.length);
  // Snow doesn't tint the grass: it comes (or melts) in patches over the snow-free season's grass.
  const ground = a.snow > 0 && b.snow === 0 ? b : b.snow > 0 && a.snow === 0 ? a : null;
  return {
    grass: ground ? ground.grass : lerpColor(a.grass, b.grass, t),
    grassTuft: ground ? ground.grassTuft : lerpColor(a.grassTuft, b.grassTuft, t),
    // flower colors come from whichever side has flowers (autumn and winter have none)
    flowers:
      a.leafShare >= 1 ? b.flowers : b.leafShare >= 1 ? a.flowers : Array.from({ length: n }, (_, i) => lerpColor(a.flowers[i % a.flowers.length], b.flowers[i % b.flowers.length], t)),
    fallenLeaves: FALLEN,
    // late summer: flowers give way to fallen leaves one by one
    leafShare: a.leafShare + (b.leafShare - a.leafShare) * t,
    // the first snow covers the leaves; spring flowers come back only once the snow is nearly gone
    itemShare: a.snow > 0 && b.snow === 0 ? t * t * t : a.itemShare + (b.itemShare - a.itemShare) * t,
    snowGround: SNOW.snowGround,
    snowTuft: SNOW.snowTuft,
    snowFalling: b.snow > a.snow,
    // leaves keep their color while they fall, and grow back fresh
    birchLeaf: b.leaves === 0 ? a.birchLeaf : a.leaves === 0 ? b.birchLeaf : lerpColor(a.birchLeaf, b.birchLeaf, t),
    birchLeafLight: b.leaves === 0 ? a.birchLeafLight : a.leaves === 0 ? b.birchLeafLight : lerpColor(a.birchLeafLight, b.birchLeafLight, t),
    leaves: a.leaves + (b.leaves - a.leaves) * t,
    snow: a.snow + (b.snow - a.snow) * t,
    // the corral floor gets the same spray / patches as the field (see Corral.setSeason)
  };
}

/**
 * How the field looks on a date: the season's own look, or — in the last
 * SEASON_TRANSITION_DAYS before the next season — a gradual blend into it.
 */
export function seasonLook(month: number, dayOfMonth: number): SeasonLook {
  const day = dayOfYear(month, dayOfMonth);
  for (let i = 0; i < STARTS.length; i++) {
    const [next, start] = STARTS[i];
    const prev = STARTS[(i + STARTS.length - 1) % STARTS.length][0];
    const from = start - SEASON_TRANSITION_DAYS;
    // handle the year wrap for the winter → spring blend window too
    const d = from < 0 && day > 300 ? day - 365 : day;
    if (d >= from && d < start) return blend(SEASONS[prev], SEASONS[next], (d - from + 1) / (SEASON_TRANSITION_DAYS + 1));
  }
  return SEASONS[seasonOf(month)];
}

/**
 * How much of each season a date has (the shares add up to 1): one season at full weight, or — in the
 * SEASON_TRANSITION_DAYS before the next season — a blend of the two, like seasonLook. The painted art
 * cross-fades its season pictures by these weights.
 */
export function seasonWeights(month: number, dayOfMonth: number): Record<SeasonName, number> {
  const w: Record<SeasonName, number> = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  const day = dayOfYear(month, dayOfMonth);
  for (let i = 0; i < STARTS.length; i++) {
    const [next, start] = STARTS[i];
    const prev = STARTS[(i + STARTS.length - 1) % STARTS.length][0];
    const from = start - SEASON_TRANSITION_DAYS;
    const d = from < 0 && day > 300 ? day - 365 : day;
    if (d >= from && d < start) {
      const t = (d - from + 1) / (SEASON_TRANSITION_DAYS + 1);
      w[prev] = 1 - t;
      w[next] = t;
      return w;
    }
  }
  w[seasonOf(month)] = 1;
  return w;
}
