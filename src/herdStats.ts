import type { Sex } from './objects/Animal';

/** What the farm looked like in one month: the herd at its end, and what happened during it. */
export interface MonthStats {
  /** Bookkeeping month: 1 = the first month of the game (GameDate.monthsSinceStart + 1). */
  readonly month: number;
  /** Adult cows, adult bulls and calves at the end of the month. */
  readonly cows: number;
  readonly bulls: number;
  readonly calves: number;
  /** The adult cows' average milk fat (the fat value products show; null without cows). */
  readonly fat: number | null;
  /** The adult cows' average time between cartons (game ms; null without cows). */
  readonly milkInterval: number | null;
  /** Average body size of adult cows and of adult bulls (1 = average for its kind; null without any). */
  readonly sizeCows: number | null;
  readonly sizeBulls: number | null;
  /** During the month: calves born alive, calves stillborn, milk cartons gathered, animals slaughtered. */
  readonly born: number;
  readonly stillborn: number;
  readonly cartons: number;
  readonly slaughtered: number;
  /** Average meat quality of the animals slaughtered this month (null if none). */
  readonly meatQuality: number | null;
  /** Coins at the end of the month. */
  readonly coins: number;
}

/** An animal as these statistics need it. */
export interface HerdMember {
  readonly sex: Sex;
  readonly isAdult: boolean;
  readonly phenotype: { readonly milkQuality: number; readonly milkInterval: number; readonly bodySize: number };
}

interface Flow {
  born: number;
  stillborn: number;
  cartons: number;
  slaughtered: number;
  meatSum: number;
}

export interface SavedHerdStats {
  readonly month: number;
  readonly months: MonthStats[];
  readonly flow: Flow;
}

const emptyFlow = (): Flow => ({ born: 0, stillborn: 0, cartons: 0, slaughtered: 0, meatSum: 0 });
const average = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/**
 * Monthly statistics of the farm: on the first day of every month the month just ended is written down
 * (the herd as it is, and the births, milk and slaughters counted during the month). Shown in the
 * notebook's Farm stats tab and when the game is over.
 */
export class HerdStats {
  private readonly months: MonthStats[] = [];
  private flow: Flow = emptyFlow();

  /** `month`: the bookkeeping month being counted now. */
  constructor(private month: number) {}

  countBirth(alive: boolean): void {
    if (alive) this.flow.born++;
    else this.flow.stillborn++;
  }

  countCarton(): void {
    this.flow.cartons++;
  }

  countSlaughter(meatQuality: number): void {
    this.flow.slaughtered++;
    this.flow.meatSum += meatQuality;
  }

  /** The month being counted, as it stands now. */
  current(herd: readonly HerdMember[], coins: number): MonthStats {
    const cows = herd.filter((a) => a.isAdult && a.sex === 'female');
    const bulls = herd.filter((a) => a.isAdult && a.sex === 'male');
    const f = this.flow;
    return {
      month: this.month,
      cows: cows.length,
      bulls: bulls.length,
      calves: herd.length - cows.length - bulls.length,
      fat: average(cows.map((a) => a.phenotype.milkQuality)),
      milkInterval: average(cows.map((a) => a.phenotype.milkInterval)),
      sizeCows: average(cows.map((a) => a.phenotype.bodySize)),
      sizeBulls: average(bulls.map((a) => a.phenotype.bodySize)),
      born: f.born,
      stillborn: f.stillborn,
      cartons: f.cartons,
      slaughtered: f.slaughtered,
      meatQuality: f.slaughtered ? f.meatSum / f.slaughtered : null,
      coins,
    };
  }

  /** A new day in `month`: if the month changed, writes down the one just ended and starts counting afresh. */
  onDay(month: number, herd: readonly HerdMember[], coins: number): void {
    if (month === this.month) return;
    this.months.push(this.current(herd, coins));
    this.month = month;
    this.flow = emptyFlow();
  }

  /** Every month written down, oldest first. */
  get history(): readonly MonthStats[] {
    return this.months;
  }

  /** Starts counting from this month, with nothing written down (a game saved before statistics were kept). */
  startAt(month: number): void {
    this.months.length = 0;
    this.month = month;
    this.flow = emptyFlow();
  }

  save(): SavedHerdStats {
    return { month: this.month, months: [...this.months], flow: { ...this.flow } };
  }

  restore(s: SavedHerdStats): void {
    this.months.splice(0, this.months.length, ...s.months);
    this.month = s.month;
    this.flow = { ...emptyFlow(), ...s.flow };
  }
}
