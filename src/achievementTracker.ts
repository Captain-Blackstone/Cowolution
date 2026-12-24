import {
  BOUGHT_ANIMALS,
  CALVES_OF_ONE_BULL,
  earn,
  EVENTS_NEEDED,
  FAST_WIN_YEARS,
  FINAL_TRIES,
  MEAT_IN_STORAGE,
  MILK_IN_STORAGE,
  noteTips,
  POOR_MEAT,
  PREGNANT_COWS,
  RICH_COINS,
  SAME_COAT,
  SEQUENCED_ANIMALS,
  SKIM_FAT,
  SLOW_MILK_DAYS,
  SMALL_SIZE_PCT,
  STAFF_QUITTING,
  STARVED_ANIMALS,
  STILLBORN_CALVES,
  WRONG_PAPERS,
  type AchievementId,
} from './achievements';
import { DAY_MS } from './config';
import type { Difficulty } from './difficulty';
import type { EventKind, FarmEvent } from './farmEvents';
import type { GeneticArchitecture } from './genetics/architecture';
import type { Genotype } from './genetics/genome';
import type { LocusGuess } from './guesses';
import type { Sex } from './objects/Animal';
import { milkFat, type MeatProduct, type MilkProduct, type Product } from './products';
import { guessIsCorrect, type Publication } from './publishing';

/** What a game keeps for its achievements that it doesn't keep anyway (in the save). */
export interface GameTally {
  /** Animals that died of hunger. */
  readonly starved: number;
  /** Staff who left because there was nothing to pay them with. */
  readonly quit: number;
  /** Animals bought at the market. */
  readonly bought: number;
  /** Pregnant cows slaughtered (missing in saves from before it was counted). */
  readonly pregnant?: number;
}

/** An animal as the checks need it. */
interface Beast {
  readonly sex: Sex;
  readonly genotype: Genotype;
  readonly phenotype: { readonly coatColor: string };
}

/** Events with something to win (the rest, the year-long market ones, don't count for all-events and no-events). */
const WINNABLE: readonly EventKind[] = ['pageant', 'speed', 'chonk', 'shaman', 'menagerie', 'science', 'cleanbull'];
const WIN = { bsc: 'win-bsc', msc: 'win-msc', phd: 'win-phd' } as const;
/** The four additive traits. */
type Trait = 'milkInterval' | 'milkQuality' | 'bodySize' | 'meatQuality';
const TRAITS: readonly Trait[] = ['milkInterval', 'milkQuality', 'bodySize', 'meatQuality'];

/**
 * Watches one game for the achievements earned in it (achievements.ts keeps them). The game calls it where things
 * happen, with the totals it keeps anyway; the few counts it doesn't keep are kept here and saved with the game
 * (GameTally). Nothing is earned on a tutorial farm (except finishing the tutorial, noted by the game itself).
 */
export class AchievementTracker {
  private starvedCount = 0;
  private quitCount = 0;
  private boughtCount = 0;
  private pregnantCount = 0;
  /** Earned already (some checks run every frame: the record isn't read again for these). */
  private readonly done = new Set<AchievementId>();
  /** The best possible genetic score of each additive trait on this farm. */
  private readonly best: Readonly<Record<Trait, number>>;

  constructor(
    private readonly enabled: boolean,
    private readonly genetics: GeneticArchitecture,
  ) {
    const best = {} as Record<Trait, number>;
    for (const t of TRAITS) {
      best[t] = 0;
      for (const l of genetics.loci) if (l.role === 'additive' && l.trait === t) best[t] += 2 * Math.max(...Object.values(l.effects));
    }
    this.best = best;
  }

  get tally(): GameTally {
    return { starved: this.starvedCount, quit: this.quitCount, bought: this.boughtCount, pregnant: this.pregnantCount };
  }

  /** A saved game's counts (an older save has none: then only whether animals were bought is known). */
  restore(tally: GameTally | undefined, boughtAny: boolean): void {
    this.starvedCount = tally?.starved ?? 0;
    this.quitCount = tally?.quit ?? 0;
    this.boughtCount = tally?.bought ?? (boughtAny ? 1 : 0);
    this.pregnantCount = tally?.pregnant ?? 0;
    if (this.starvedCount >= STARVED_ANIMALS) this.earn('starved');
    if (this.pregnantCount >= PREGNANT_COWS) this.earn('butcher');
    if (this.quitCount >= STAFF_QUITTING) this.earn('staff-quit');
    if (this.boughtCount >= BOUGHT_ANIMALS) this.earn('shopaholic');
  }

  private earn(id: AchievementId): void {
    if (!this.enabled || this.done.has(id)) return;
    this.done.add(id);
    earn(id);
  }

  animalStarved(): void {
    if (++this.starvedCount >= STARVED_ANIMALS) this.earn('starved');
  }

  staffQuit(): void {
    if (++this.quitCount >= STAFF_QUITTING) this.earn('staff-quit');
  }

  animalBought(): void {
    if (++this.boughtCount >= BOUGHT_ANIMALS) this.earn('shopaholic');
  }

  /** An animal was slaughtered: what it was, and the meat it gave. */
  slaughtered(a: { readonly sex: Sex; readonly pregnancy: unknown }, meat: MeatProduct): void {
    if (a.sex === 'female' && a.pregnancy && ++this.pregnantCount >= PREGNANT_COWS) this.earn('butcher');
    if (meat.quality <= POOR_MEAT) this.earn('worst-meat');
  }

  /** A calf grew up (its body size is in its phenotype: 1 = the average for its sex). */
  grownUp(a: { readonly phenotype: { readonly bodySize: number } }): void {
    if (Math.round(a.phenotype.bodySize * 100) <= SMALL_SIZE_PCT) this.earn('worst-size');
  }

  /** A carton of milk was collected (by the player or a milk collector). */
  milkCollected(milk: MilkProduct): void {
    if (milkFat(milk.quality) <= SKIM_FAT) this.earn('worst-fat');
    // how long the cow took to make it (the first carton of a cow, part of an interval, doesn't say)
    if (milk.gapMs !== undefined && milk.gapMs >= SLOW_MILK_DAYS * DAY_MS) this.earn('worst-milk');
  }

  /** How many animals the DNA lab has read (at one position or more) in this game. */
  sequenced(total: number): void {
    if (total >= SEQUENCED_ANIMALS) this.earn('sequenced');
  }

  papers(all: readonly Publication[]): void {
    if (all.filter((p) => !p.correct).length >= WRONG_PAPERS) this.earn('wrong-papers');
  }

  /** How many calves have been stillborn in this game. */
  stillborn(total: number): void {
    if (total >= STILLBORN_CALVES) this.earn('stillborns');
  }

  /** The most live calves one bull has had in this game. */
  sireCalves(most: number): void {
    if (most >= CALVES_OF_ONE_BULL) this.earn('sire');
  }

  /** A heifer born on the farm with the best possible genes. */
  bredAnimal(a: Beast): void {
    const best = TRAITS.every((t) => Math.abs(this.genetics.score(t, a.genotype) - this.best[t]) < 1e-9);
    const clean = this.genetics.lethalLoci.every((i) => this.genetics.lethalCopies(a.genotype, i) === 0);
    if (a.sex === 'female' && best && clean) this.earn('spherical-cow');
  }

  /** What is in storage now. */
  storage(products: readonly Product[]): void {
    if (products.filter((p) => p.kind === 'milk').length >= MILK_IN_STORAGE) this.earn('milk');
    if (products.filter((p) => p.kind === 'meat').length >= MEAT_IN_STORAGE) this.earn('meat');
  }

  coins(coins: number): void {
    if (coins >= RICH_COINS) this.earn('coins');
  }

  /** The herd as it is (checked once a day). */
  herd(animals: readonly Beast[]): void {
    const coats = new Map<string, number>();
    for (const a of animals) coats.set(a.phenotype.coatColor, (coats.get(a.phenotype.coatColor) ?? 0) + 1);
    if ([...coats.values()].some((n) => n >= SAME_COAT)) this.earn('clones');
  }

  evicted(): void {
    this.earn('evicted');
  }

  /** The gene guesses as they are now (M.Sc. and Ph.D. only: on B.Sc. what each position affects is given). */
  guesses(level: Difficulty, guesses: readonly Readonly<LocusGuess>[]): void {
    if (level === 'bsc') return;
    if (guesses.every((g, i) => guessIsCorrect(this.genetics, g, i))) this.earn('all-genes');
  }

  /** The rooster told these tips of his shuffled list (the one-time tips he gives when something happens don't count). */
  tips(ids: readonly string[]): void {
    if (this.enabled) noteTips(ids);
  }

  /**
   * A cow went on stage in the Super-Cow Championship. `tries`: how many times in this game, this one included; `year`:
   * the farm year now (1 = the first); `events`: every event so far.
   */
  final(won: boolean, tries: number, year: number, level: Difficulty, events: readonly FarmEvent[]): void {
    if (tries >= FINAL_TRIES) this.earn('ten-tries');
    if (!won) return;
    this.earn(WIN[level]);
    if (tries === 1) this.earn('first-try');
    if (year <= FAST_WIN_YEARS) this.earn('speed');
    if (this.boughtCount === 0) this.earn('no-market');
    const winnable = events.filter((e) => WINNABLE.includes(e.kind));
    const ended = winnable.filter((e) => e.status !== 'running');
    // every event that ended was won, or its kind was won when it came back (or is won already while it runs again)
    const wonKinds = new Set(winnable.filter((e) => e.status === 'won').map((e) => e.kind));
    if (wonKinds.size >= EVENTS_NEEDED && ended.every((e) => wonKinds.has(e.kind))) this.earn('all-events');
    // nothing sent, delivered or won (an event's notes are what the player did in it)
    if (ended.length >= EVENTS_NEEDED && winnable.every((e) => e.status !== 'won' && e.notes.length === 0)) this.earn('no-events');
  }

  /** A loaded game's championship so far: as much as can still be told (when it was won, and how, can't). */
  finalSoFar(champion: boolean, tries: number, level: Difficulty): void {
    if (tries >= FINAL_TRIES) this.earn('ten-tries');
    if (!champion) return;
    this.earn(WIN[level]);
    if (tries === 1) this.earn('first-try');
  }
}
