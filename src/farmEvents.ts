import { CLASS_FROM, meatGrade } from './meatGrade';
import { DAY_MS, DAYS_PER_YEAR, MILK_BASE_PRICE } from './config';
import { coatLabel } from './genetics/coat';
import type { GeneticArchitecture } from './genetics/architecture';
import { breed } from './genetics/inheritance';
import { Rng } from './genetics/rng';
import type { CoatColor } from './genetics/traits';
import type { Animal, Sex } from './objects/Animal';
import { contenderOf, FINAL_FEE, FINAL_FEE_RISE, goldStandard, judge, type Contender, type FinalResult } from './finale';
import { affectsLabel } from './guesses';
import { fatText, marketRules, THIN_MILK_PRICE } from './products';
import { L, RU, plural } from './lang';

/**
 * Town events: every so often something happens in town that rewards
 * (or punishes) one trait — a beauty pageant for a coat color, a speed-milking
 * cup, a heavyweight show, stricter milk standards, a fancy restaurant buying
 * top meat, a bonus for every live calf, a shaman who needs milk from cows of one coat, a travelling
 * menagerie collecting coats, a science fair for a correct paper, or a buyer for a bull free of lethal genes. Targets are set from the player's
 * own herd, so each event asks for a bit better than what they have. Each event
 * runs for up to a whole farm year (EVENT_DAYS) from the day it is announced; a contest ends early when won.
 * The next event is announced EVENT_GAP_DAYS (three months) after the last one ended (or was won), so
 * winning a contest quickly brings the next event sooner. A kind of event that was won never comes back; one
 * that wasn't won can come back once (each kind is played at most MAX_PLAYS times). The year-long market events
 * that can't be won (ONCE_ONLY: stricter milk standards, the restaurant, the calf bonus) come only once.
 *
 * The endgame, the Super-Cow Championship (finale.ts), can be entered at any time. Once no kind of event is
 * left, it is held anyway — and it decides the game: FINAL_FORCED_DAYS after the last event (or championship)
 * ended, announced FINAL_NOTICE_DAYS ahead, free of charge, with the player's chosen cow (or their best one).
 * Win it and the game is won; lose it and the farm is lost.
 */
/** How long an event runs at most: a whole farm year. */
export const EVENT_DAYS = DAYS_PER_YEAR;
/** Days from the end of one event (won or over) to the next announcement: three months … */
export const EVENT_GAP_DAYS = Math.round(DAYS_PER_YEAR / 4);
/** … plus up to this many more, at random (none: always three months). */
export const EVENT_GAP_EXTRA_DAYS = 0;
/** How many times a kind of event can be played (if it's never won). */
export const MAX_PLAYS = 2;
/** Year-long events with nothing to win: each comes only once. */
export const ONCE_ONLY: readonly EventKind[] = ['standards', 'gourmet', 'babyboom'];
/** With no events left, the championship is held this long after the last event or championship … */
export const FINAL_FORCED_DAYS = 2 * DAYS_PER_YEAR;
/** … and announced this long before. */
export const FINAL_NOTICE_DAYS = DAYS_PER_YEAR;

const ALL_KINDS: readonly EventKind[] = ['pageant', 'speed', 'chonk', 'standards', 'gourmet', 'babyboom', 'shaman', 'menagerie', 'science', 'cleanbull'];
/** The first event comes this many days into the game (plus up to as many again), to give the player time to settle in. */
export const FIRST_EVENT_DAY = 120;
export type EventKind =
  | 'pageant'
  | 'speed'
  | 'chonk'
  | 'standards'
  | 'gourmet'
  | 'babyboom'
  | 'shaman'
  | 'menagerie'
  | 'science'
  | 'cleanbull';

/** What a contest asks the player to send, and how the judges decide. */
export interface ContestEntry {
  /** How many animals to send at once. */
  readonly pick: number;
  /** Entry fee per animal. */
  readonly fee: number;
  /** "cows", "a cow", "an animal"… */
  readonly what: string;
  eligible(a: Animal): boolean;
  /** The judges' verdict on the animals sent. */
  judge(animals: readonly Animal[]): { won: boolean; lines: string[] };
  /** After a win: e.g. the animals sent leave the farm. */
  onWin?(animals: readonly Animal[]): void;
  /** The animals are only shown to the judges (they stay on the farm): "show" instead of "send". */
  readonly showOnly?: boolean;
}

/** An event that wants something handed over from storage, a bit at a time (the shaman's milk). */
export interface DeliveryGoal {
  /** "cartons of milk from black cows with white patches". */
  readonly what: string;
  /** How many in all. */
  readonly target: number;
  /** How many in storage could be handed over now. */
  available(): number;
  /** Hands over up to `n` of them (used up); returns how many went. */
  take(n: number): number;
  /** Is this product one of them (marked in storage)? */
  wants(product: unknown): boolean;
}

export interface FarmEvent {
  readonly kind: EventKind;
  /** Farm year it belongs to (1 = the first year). */
  readonly year: number;
  readonly title: string;
  /** Newspaper headline and story (simple HTML). */
  readonly headline: string;
  readonly story: string;
  /** What to do, and what you get. */
  readonly goal: string;
  readonly reward: string;
  /** The trait it is about, for the news panel. */
  readonly trait: string;
  readonly startDay: number;
  readonly endDay: number;
  readonly contest?: ContestEntry;
  /** The numbers it was set up from (a saved game rebuilds the event from them). */
  readonly params: EventParams;
  /** The coat a pageant asks for (the market sells none of it while the pageant runs). */
  readonly coat?: CoatColor;
  /** Contest prize, paid once on a win. */
  readonly prize?: number;
  readonly delivery?: DeliveryGoal;
  /** How much has been delivered so far (delivery events). */
  progress: number;
  status: 'running' | 'won' | 'over';
  /** Coins earned (or lost, if negative) through this event so far. */
  earned: number;
  /** Progress notes ("Calf born: +50 coins"). */
  readonly notes: string[];
  apply?(): void;
  revert?(): void;
  onBirth?(alive: boolean): void;
  /** A paper was published (the science fair). */
  onPublish?(locus: number, affects: string, correct: boolean): void;
}

/** What an event was set up from: its target, coat, judges… (plain values, for saving). */
export type EventParams = Record<string, string | number>;

/** The events as plain data, for a saved game. */
export interface SavedFarmEvents {
  readonly rngState: number;
  /** Old saves: the planned announcement day per farm year (events used to come in Years 1, 3, 5…). */
  readonly announceDays: [number, number][];
  /** Day the next event will be announced; null while one runs (it is set when that one ends). */
  readonly nextDay?: number | null;
  /** The championship (missing in older saves): tries so far, the day it is forced (null if not set), whether that was announced, won, and the cow nominated. */
  readonly final?: { tries: number; day: number | null; announced: boolean; champion: boolean; nominee: number | null };
  readonly events: {
    kind: EventKind;
    year: number;
    startDay: number;
    params: EventParams;
    status: FarmEvent['status'];
    earned: number;
    notes: string[];
    /** Delivered so far (missing in older saves: 0). */
    progress?: number;
  }[];
  /** Index (in `events`) of the event still running, or null. */
  readonly current: number | null;
}

export interface FarmEventsHost {
  herd(): readonly Animal[];
  readonly genetics: GeneticArchitecture;
  /** Pays (or, if negative, charges) coins for the event. */
  pay(amount: number): void;
  coins(): number;
  /** A new event started: announce it. */
  announce(event: FarmEvent): void;
  /** Something happened worth a line in the news (and a short message on screen). */
  report(text: string): void;
  /** Animals leave the farm (sent to a buyer). */
  sendAway(animals: readonly Animal[]): void;
  /** New random cows join the farm with these names (a prize). */
  giveCows(names: readonly string[]): void;
  /** Milk cartons in storage from animals with this coat (living or gone). */
  milkFrom(coat: CoatColor): readonly unknown[];
  /** The championship is due and held now (no events left): run it with the nominated or best cow. */
  forceFinal(): void;
  /** Uses up these cartons from storage. */
  useUp(cartons: readonly unknown[]): void;
  /** The rent for one month, as it is now. */
  monthlyRent(): number;
  /** "3 April, Year 2" for a day number. */
  dateOf(day: number): string;
}

/** “black cows with white patches”, “red cows”: a coat as a kind of cow. */
function coatCows(coat: CoatColor): string {
  if (RU) return `коров ${COAT_RU[coat].gen}`;
  const [body, patches] = coat.split('-');
  return patches ? `${body} cows with ${patches} patches` : `${body} cows`;
}

/**
 * Russian coat names: «чёрная с белыми пятнами» (nom., of a cow), «чёрной масти с белыми пятнами» (“of … coat”) and
 * «чёрный с белыми пятнами» (the colour itself: «рыжий — это новый чёрный»).
 */
const COAT_RU: Record<CoatColor, { nom: string; gen: string; colour: string }> = {
  white: { nom: 'белая', gen: 'белой масти', colour: 'белый' },
  'white-black': { nom: 'белая с чёрными пятнами', gen: 'белой масти с чёрными пятнами', colour: 'белый с чёрными пятнами' },
  black: { nom: 'чёрная', gen: 'чёрной масти', colour: 'чёрный' },
  'black-white': { nom: 'чёрная с белыми пятнами', gen: 'чёрной масти с белыми пятнами', colour: 'чёрный с белыми пятнами' },
  brown: { nom: 'бурая', gen: 'бурой масти', colour: 'бурый' },
  'brown-white': { nom: 'бурая с белыми пятнами', gen: 'бурой масти с белыми пятнами', colour: 'бурый с белыми пятнами' },
  red: { nom: 'рыжая', gen: 'рыжей масти', colour: 'рыжий' },
  'red-white': { nom: 'рыжая с белыми пятнами', gen: 'рыжей масти с белыми пятнами', colour: 'рыжий с белыми пятнами' },
};

/** “15 монет” (Russian only). */
const coinsRu = (n: number) => `${n} ${plural(n, 'монета', 'монеты', 'монет')}`;

/** The science fair's topics in Russian, as “влияет на …” wants them. */
const SCIENCE_TOPIC_RU: Record<string, string> = {
  coatColor: 'цвет масти (чёрная/бурая/рыжая)',
  coatSpotting: 'пятнистость',
  coatWhite: 'полностью белую масть',
  milkInterval: 'удойность',
  milkQuality: 'жирность молока',
  bodySize: 'вес тела',
  meatQuality: 'качество мяса',
  calfSurvival: 'выживаемость телят',
};

/** What the best possible carton sells for (quality 100, no event rules): the shaman pays from it. */
const BEST_CARTON_PRICE = MILK_BASE_PRICE * 1.6;
/** All eight coats. */
const ALL_COATS: readonly CoatColor[] = ['black', 'brown', 'red', 'white', 'black-white', 'brown-white', 'red-white', 'white-black'];
/**
 * The heavy-animal contest comes in one of four guises, picked when it is announced: two for cows ("Здорова Корова",
 * "Сто Пудов") and two for bulls ("Здоров как Бык", "Сто Пудов"). The last one is the contest as it was before (any
 * animal), kept for events saved then.
 */
const CHONK: readonly { readonly sex: Sex | null; readonly title: string; readonly name: string; readonly quip: string }[] = [
  {
    sex: 'female',
    title: L('The Hefty Heifer Show', 'Конкурс «Здорова Корова»'),
    name: L('the <b>Hefty Heifer Show</b>', 'конкурс <b>«Здорова Корова»</b>'),
    quip: L('"Lovely," says the judge, "but not hefty enough."', '«Хороша, — говорит судья, — но не *здорова*».'),
  },
  {
    sex: 'male',
    title: L('The Strong as an Ox Contest', 'Конкурс «Здоров как Бык»'),
    name: L('the <b>Strong as an Ox Contest</b>', 'конкурс <b>«Здоров как Бык»</b>'),
    quip: L('"Sturdy," says the judge, "but not quite strong as an ox."', '«Крепок, — говорит судья, — но пока не здоров как бык».'),
  },
  {
    sex: 'female',
    title: L('The Grand Chonk Championship', 'Конкурс «Сто Пудов»'),
    name: L('the <b>Grand Chonk Championship</b>', 'конкурс <b>«Сто Пудов»</b>'),
    quip: L('"Respectable," says the judge, "but not chonky."', '«Солидно, — говорит судья, — но не сто пудов».'),
  },
  {
    sex: 'male',
    title: L('The Grand Chonk Championship', 'Конкурс «Сто Пудов»'),
    name: L('the <b>Grand Chonk Championship</b>', 'конкурс <b>«Сто Пудов»</b>'),
    quip: L('"Respectable," says the judge, "but not chonky."', '«Солидно, — говорит судья, — но не сто пудов».'),
  },
  {
    sex: null,
    title: L('The Grand Chonk Championship', 'Большой чемпионат упитанности'),
    name: L('the <b>Grand Chonk Championship</b>', 'чемпионат <b>«Сто Пудов»</b>'),
    quip: L('"Respectable," says the judge, "but not chonky."', '«Солидно, — говорит судья, — но не сто пудов».'),
  },
];
/** The old, any-animal heavy contest (events saved before there were four). */
const CHONK_ANY = CHONK.length - 1;

/** What the science fair can ask about: every kind of position (see guesses.AFFECTS_OPTIONS). */
const SCIENCE_TOPICS = ['coatColor', 'coatSpotting', 'coatWhite', 'milkInterval', 'milkQuality', 'bodySize', 'meatQuality', 'calfSurvival'];

/** A milking interval in calendar time: "20 hours", or "6.5 days" for longer ones. */
const INTERVAL = (ms: number) => {
  const h = (ms / DAY_MS) * 24;
  if (RU) {
    const n = Math.round(h);
    return h < 48 ? `${n} ${plural(n, 'час', 'часа', 'часов')}` : `${(h / 24).toFixed(1).replace('.', ',')} дня`;
  }
  return h < 48 ? `${Math.round(h)} hours` : `${(h / 24).toFixed(1)} days`;
};
/** The pageant's jury. */
const JUDGES = L('Granny Smith, Earl Grey and Wild Goose', 'Котофей Иваныч, Левон Иваныч и Кузьма');
/** How many cows the pageant gives as its prize (named Prize-1, Prize-2…). */
const PAGEANT_PRIZE_COWS = 5;

export class FarmEvents {
  current: FarmEvent | null = null;
  /** Every event so far, newest last. */
  readonly history: FarmEvent[] = [];
  private readonly rng: Rng;
  /** Day the next event will be announced (Infinity while one runs: set when it ends). */
  private nextDay: number;
  /** The last day seen (an event won in a contest ends on it). */
  private today = 1;
  /** Championship tries so far (the fee rises with each). */
  finalTries = 0;
  /** Day the championship is held anyway (no events left), or null. */
  finalDay: number | null = null;
  private finalAnnounced = false;
  /** The player won the championship: the game is won. */
  champion = false;
  /** The cow the player picked for the championship (sent if it is forced), or null. */
  nominee: number | null = null;
  /** This game's queen: one champion for the whole game, the same at every try (made from the seed, so a
   *  loaded game meets the same one). */
  readonly gold: Contender;

  constructor(
    private readonly host: FarmEventsHost,
    seed: number,
  ) {
    // Own random stream, so events don't change the genetics of a seeded game.
    this.rng = new Rng((seed ^ 0x5eed5) >>> 0);
    // its own stream too, so the champion doesn't change the events (or older saves' events)
    const goldRng = new Rng((seed ^ 0x601d5) >>> 0);
    this.gold = goldStandard(() => goldRng.next());
    this.nextDay = 1 + FIRST_EVENT_DAY + Math.floor(this.rng.next() * FIRST_EVENT_DAY);
  }

  /** Farm year of a day (day 1 = the first day of Year 1). */
  static yearOf(day: number): number {
    return Math.floor((day - 1) / DAYS_PER_YEAR) + 1;
  }

  /** Day the next event will be announced, or Infinity while one is running. */
  get nextEventDay(): number {
    return this.nextDay;
  }

  /** Call once per new day. */
  onNewDay(day: number): void {
    this.today = day;
    const ev = this.current;
    if (ev && day > ev.endDay) this.finish(ev);
    // Reminders before a running event ends: a month ahead, a week ahead and on its last day.
    else if (ev && ev.status === 'running') {
      const left = ev.endDay - day;
      const when = RU
        ? left === 0
          ? 'заканчивается сегодня'
          : `заканчивается через ${left === 7 ? 'неделю' : 'месяц'} (${this.host.dateOf(ev.endDay)})`
        : left === 0
          ? 'ends today'
          : `ends in ${left === 7 ? 'a week' : 'a month'} (${this.host.dateOf(ev.endDay)})`;
      if (left === 30 || left === 7 || left === 0) this.host.report(L(`${ev.title} ${when}.`, `${ev.title}: ${when}.`));
    }
    if (!this.current && day >= this.nextDay) {
      // Nothing fits the herd right now: try again after another gap (or, if nothing is left at all, the finale).
      if (!this.start(FarmEvents.yearOf(day), day)) this.afterEvent();
    }
    if (this.finalDay !== null && !this.champion) {
      if (!this.finalAnnounced && day >= this.finalDay - FINAL_NOTICE_DAYS) {
        this.finalAnnounced = true;
        this.host.report(
          L(
            `The town has seen every show it can think of: the final Super-Cow Championship will be held on ${this.host.dateOf(this.finalDay)}. Free entry — but lose it and the farm is lost.`,
            `Финал престижного международного конкурса «Пластилиновая Корова» пройдёт ${this.host.dateOf(this.finalDay)}. Участие бесплатное — но проиграете, и ферма потеряна.`,
          ),
        );
      }
      if (day >= this.finalDay) this.host.forceFinal();
    }
  }

  /** Kinds of event that can still come: never won, and played fewer than MAX_PLAYS times (once for ONCE_ONLY kinds). */
  get playableKinds(): EventKind[] {
    return ALL_KINDS.filter((k) => {
      const plays = this.history.filter((e) => e.kind === k);
      return !plays.some((e) => e.status === 'won') && plays.length < (ONCE_ONLY.includes(k) ? 1 : MAX_PLAYS);
    });
  }

  /** What the next championship try costs. */
  get finalFee(): number {
    return FINAL_FEE + FINAL_FEE_RISE * this.finalTries;
  }

  /**
   * The Super-Cow Championship: the cow against this game's queen (the same at every try). Charges the fee (none when forced);
   * winning every category makes the player champion. With no events left, the next forced one is set
   * FINAL_FORCED_DAYS on. Returns null if the player can't pay.
   */
  playFinal(cow: Animal, forced: boolean): FinalResult | null {
    const fee = forced ? 0 : this.finalFee;
    if (fee > this.host.coins()) return null;
    if (fee) this.host.pay(-fee);
    this.finalTries++;
    const random = () => this.rng.next();
    const result = judge(contenderOf(cow, this.host.genetics), this.gold, random, fee, forced);
    // The forced championship is the end either way (a loss ends the game: see GameScene.runFinal).
    if (result.won || forced) this.finalDay = null;
    if (result.won) this.champion = true;
    else if (this.finalDay !== null) {
      // A try of the player's own while the forced one is planned: it moves the forced one on.
      this.finalDay = this.today + FINAL_FORCED_DAYS;
      this.finalAnnounced = false;
    }
    return result;
  }

  /** The forced championship can't be held (no cow): put it off as if one had just been held. */
  postponeFinal(): void {
    this.finalDay = this.today + FINAL_FORCED_DAYS;
    this.finalAnnounced = false;
  }

  /** After an event ends (or none could start): plan the next one, or — with none left — the championship. */
  private afterEvent(): void {
    if (this.playableKinds.length) {
      this.nextDay = this.today + EVENT_GAP_DAYS + Math.floor(this.rng.next() * EVENT_GAP_EXTRA_DAYS);
      return;
    }
    this.nextDay = Infinity;
    if (this.finalDay === null && !this.champion) {
      this.finalDay = this.today + FINAL_FORCED_DAYS;
      this.finalAnnounced = false;
    }
  }

  onBirth(alive: boolean): void {
    if (this.current?.status === 'running') this.current.onBirth?.(alive);
  }

  /** Starts an event now (also used by the debug key). */
  start(year: number, day: number, kind?: EventKind): FarmEvent | null {
    if (this.current) this.finish(this.current);
    // First event: the coat pageant (coat genes are the easiest to work out first; a calf bonus
    // early on would punish trying out matings before the player knows the lethal genes), with
    // a size or milk contest if the herd can't make a new coat. Later: any kind still playable (never
    // won, played less than MAX_PLAYS times, or never for ONCE_ONLY kinds), not the same as the last one unless nothing else is left.
    const shuffled = (ks: EventKind[]) => [...ks].sort(() => this.rng.next() - 0.5);
    const last = this.history[this.history.length - 1]?.kind;
    const playable = this.playableKinds;
    const fresh = playable.filter((k) => k !== last);
    const order: EventKind[] = kind
      ? [kind]
      : this.history.length === 0
        ? ['pageant', ...shuffled(['chonk', 'speed'])]
        : shuffled(fresh.length ? fresh : playable);
    let ev: FarmEvent | null = null;
    for (const k of order) {
      ev = this.make(k, year, day, this.history.length);
      if (ev) break;
    }
    if (!ev) return null;
    this.current = ev;
    this.history.push(ev);
    this.nextDay = Infinity; // set when this one ends
    ev.apply?.();
    this.host.announce(ev);
    return ev;
  }

  /** Plain data for a saved game. */
  save(): SavedFarmEvents {
    return {
      rngState: this.rng.getState(),
      announceDays: [],
      nextDay: Number.isFinite(this.nextDay) ? this.nextDay : null,
      events: this.history.map((e) => ({
        kind: e.kind,
        year: e.year,
        startDay: e.startDay,
        params: e.params,
        status: e.status,
        earned: e.earned,
        notes: [...e.notes],
        progress: e.progress,
      })),
      current: this.current ? this.history.indexOf(this.current) : null,
      final: { tries: this.finalTries, day: this.finalDay, announced: this.finalAnnounced, champion: this.champion, nominee: this.nominee },
    };
  }

  /** Rebuilds the events of a saved game (and puts the running one's market rules back). */
  restore(saved: SavedFarmEvents): void {
    this.rng.setState(saved.rngState);
    this.history.length = 0;
    this.current = null;
    saved.events.forEach((e, i) => {
      const ev = this.make(e.kind, e.year, e.startDay, i, e.params);
      if (!ev) return;
      ev.status = e.status;
      ev.earned = e.earned;
      ev.progress = e.progress ?? 0;
      ev.notes.push(...e.notes);
      this.history.push(ev);
      if (i === saved.current) {
        this.current = ev;
        ev.apply?.();
      }
    });
    this.nextDay = this.savedNextDay(saved);
    const f = saved.final;
    this.finalTries = f?.tries ?? 0;
    this.finalDay = f?.day ?? null;
    this.finalAnnounced = f?.announced ?? false;
    this.champion = f?.champion ?? false;
    this.nominee = f?.nominee ?? null;
  }

  /**
   * When the next event comes in a saved game. Saves from before the next event was counted from the last one
   * kept a planned day per farm year (Years 1, 3, 5…): the first such day after the last event, if any.
   */
  private savedNextDay(saved: SavedFarmEvents): number {
    if (this.current) return Infinity;
    if (saved.nextDay !== undefined) return saved.nextDay ?? Infinity;
    const last = this.history[this.history.length - 1];
    const planned = saved.announceDays.map(([, d]) => d).filter((d) => !last || d > last.startDay);
    if (planned.length) return Math.min(...planned);
    return last ? last.endDay + 1 + EVENT_GAP_DAYS : 1 + FIRST_EVENT_DAY;
  }

  /** Sends animals to the current contest; returns the judges' verdict, or a reason it can't be done. */
  enter(animals: readonly Animal[]): { ok: boolean; lines: string[] } {
    const ev = this.current;
    const c = ev?.contest;
    if (!ev || !c || ev.status !== 'running') return { ok: false, lines: [L('There is no contest to enter right now.', 'Сейчас нет конкурса, в котором можно участвовать.')] };
    if (animals.length !== c.pick) return { ok: false, lines: [L(`Choose exactly ${c.pick}.`, `Выберите ровно ${c.pick}.`)] };
    const fee = c.fee * animals.length;
    if (fee > this.host.coins()) return { ok: false, lines: [L(`The entry fee is ${fee} coins — you don't have enough.`, `Взнос — ${coinsRu(fee)}, а у вас столько нет.`)] };
    if (fee) {
      this.host.pay(-fee);
      ev.earned -= fee;
    }
    const verdict = c.judge(animals);
    ev.notes.push(...verdict.lines);
    if (verdict.won) {
      c.onWin?.(animals);
      ev.status = 'won';
      if (ev.prize) {
        ev.earned += ev.prize;
        this.host.pay(ev.prize);
        this.host.report(L(`${ev.title}: you won ${ev.prize} coins!`, `${ev.title}: вы выиграли ${coinsRu(ev.prize ?? 0)}!`));
      }
      this.finish(ev, true);
    }
    return { ok: true, lines: verdict.lines };
  }

  /** Hands over what the current delivery event wants from storage; returns what happened. */
  deliver(): { ok: boolean; lines: string[] } {
    const ev = this.current;
    const d = ev?.delivery;
    if (!ev || !d || ev.status !== 'running') return { ok: false, lines: [L('Nobody is waiting for a delivery right now.', 'Сейчас никто не ждёт поставки.')] };
    // everything at once: nothing goes until storage holds all that is still wanted
    const need = d.target - ev.progress;
    const have = d.available();
    if (have < need) return { ok: false, lines: [L(`You need ${need} ${d.what} all at once — storage has ${have}.`, `Нужны ${d.what}: ${need} шт. сразу — а на складе ${have}.`)] };
    const n = d.take(need);
    ev.progress += n;
    const line = L(`Delivered ${n} — ${ev.progress} of ${d.target} so far.`, `Сдано ${n} — всего ${ev.progress} из ${d.target}.`);
    ev.notes.push(line);
    if (ev.progress >= d.target) {
      ev.status = 'won';
      ev.earned += ev.prize ?? 0;
      this.host.pay(ev.prize ?? 0);
      this.host.report(L(`${ev.title}: done! +${ev.prize} coins.`, `${ev.title}: готово! +${coinsRu(ev.prize ?? 0)}.`));
      this.finish(ev, true);
    }
    return { ok: true, lines: [line] };
  }

  /** A paper was published: the science fair may be waiting for it. */
  onPublish(locus: number, affects: string, correct: boolean): void {
    if (this.current?.status === 'running') this.current.onPublish?.(locus, affects, correct);
  }

  /** Wins the current event outright (the science fair): pays its prize and ends it. */
  private win(ev: FarmEvent, line: string): void {
    ev.notes.push(line);
    ev.status = 'won';
    ev.earned += ev.prize ?? 0;
    this.host.pay(ev.prize ?? 0);
    this.host.report(L(`${ev.title}: you won ${ev.prize} coins!`, `${ev.title}: вы выиграли ${coinsRu(ev.prize ?? 0)}!`));
    this.finish(ev, true);
  }

  private finish(ev: FarmEvent, won = false): void {
    ev.revert?.();
    // The next event comes a while after this one ends — sooner when a contest is won early.
    if (this.current === ev) this.afterEvent();
    if (!won && ev.status === 'running') {
      ev.status = 'over';
      if (ev.contest) this.host.report(L(`${ev.title} is over. The judges went home disappointed.`, `${ev.title}: всё закончилось. Судьи разошлись по домам разочарованными.`));
      else if (RU) this.host.report(`${ev.title}: всё закончилось.${ev.earned ? ` Итого: ${ev.earned > 0 ? '+' : '−'}${coinsRu(Math.abs(ev.earned))}.` : ''}`);
      else this.host.report(`${ev.title} is over.${ev.earned ? ` Total: ${ev.earned > 0 ? '+' : ''}${ev.earned} coins.` : ''}`);
    }
    if (this.current === ev) this.current = null;
  }

  // --- The events ----------------------------------------------------------

  /**
   * Sets up an event from the herd as it is now — or, from `saved`, exactly as
   * it was set up before (loading a saved game). Returns null if it makes no
   * sense for this herd.
   */
  private make(kind: EventKind, year: number, day: number, index: number, saved?: EventParams): FarmEvent | null {
    const adults = this.host.herd().filter((a) => a.isAdult);
    const cows = adults.filter((a) => a.sex === 'female');
    const params: EventParams = {};
    /** A setup value: the saved one, or worked out now; remembered in `params`. */
    const v = <T extends string | number>(key: string, work: () => T | null): T | null => {
      const value = saved && key in saved ? (saved[key] as T) : work();
      if (value !== null) params[key] = value;
      return value;
    };
    const base = { year, startDay: day, status: 'running' as const, earned: 0, progress: 0, notes: [] as string[], params };
    const until = (days: number) => day + days;
    // Prizes rise with every event: `index` is how many came before this one.
    const scale = (amount: number, rise: number) => amount + rise * index;

    switch (kind) {
      case 'pageant': {
        const count = 3; // cows, all of the coat, sent together
        const coat = v<CoatColor>('coat', () => this.pageantCoat(adults, count));
        if (!coat) return null;
        const name = coatLabel(coat);
        const ru = COAT_RU[coat];
        return {
          ...base,
          kind,
          title: L('Miss Moo-niverse Pageant', 'Конкурс красоты «Рожки да Ножки»'),
          coat,
          trait: L('Coat color', 'Масть'),
          headline: L(`“${name.toUpperCase()}” IS THE NEW BLACK, SAY PAGEANT JUDGES`, `«${ru.colour.toUpperCase()}» — ЭТО НОВЫЙ ЧЁРНЫЙ, ЗАЯВЛЯЕТ ЖЮРИ КОНКУРСА`),
          story: L(
            `This year's <b>Miss Moo-niverse</b> is judged by ${JUDGES}. After a heated debate, the jury ` +
              `decided that cows with a <b>${name}</b> coat are fashionable this year. Farms are invited to show a matching group.`,
            `В этом году конкурс красоты <b>«Рожки да Ножки»</b> судят ${JUDGES}. После жарких споров жюри ` +
              `постановило: в этом сезоне в моде коровы <b>${ru.gen}</b>.`,
          ),
          goal: L(
            `Show <b>${count}</b> cows with a <b>${name}</b> coat, all at once. They stay on your farm.`,
            `Покажите сразу <b>${count}</b> ${plural(count, 'корову', 'коровы', 'коров')} <b>${ru.gen}</b>.`,
          ),
          reward: L(`${PAGEANT_PRIZE_COWS} prize cows`, `${PAGEANT_PRIZE_COWS} ${plural(PAGEANT_PRIZE_COWS, 'призовая корова', 'призовые коровы', 'призовых коров')}`),
          endDay: until(EVENT_DAYS),
          contest: {
            pick: count,
            fee: 0,
            showOnly: true,
            what: L(`${count} cows with a ${name} coat`, `${count} ${plural(count, 'корову', 'коровы', 'коров')} ${ru.gen}`),
            // only the cows that meet the requirement are listed to send
            eligible: (a) => a.isAdult && a.sex === 'female' && a.phenotype.coatColor === coat,
            judge: (sent) => {
              const wrong = sent.filter((a) => a.phenotype.coatColor !== coat);
              if (!wrong.length)
                return {
                  won: true,
                  lines: [L(`The judges nod. ${sent.map((a) => a.label).join(', ')} take the crown!`, `Судьи одобрительно кивают. Корона достаётся: ${sent.map((a) => a.label).join(', ')}!`)],
                };
              return {
                won: false,
                lines: [
                  L(
                    `The judges are not amused: ${wrong.map((a) => a.label).join(', ')} ${wrong.length === 1 ? 'is' : 'are'} not ${name}. Try again.`,
                    `Судьям не до смеха: ${wrong.map((a) => a.label).join(', ')} — не ${ru.gen}. Попробуйте ещё раз.`,
                  ),
                ],
              };
            },
            // the prize: new cows, numbered on from any earlier prize cows
            onWin: () => {
              const taken = new Set(this.host.herd().map((a) => a.label));
              const names: string[] = [];
              const prefix = L('Prize-', 'Дарёнка-');
              for (let i = 1; names.length < PAGEANT_PRIZE_COWS; i++) if (!taken.has(`${prefix}${i}`)) names.push(`${prefix}${i}`);
              this.host.giveCows(names);
              this.host.report(
                L(
                  `Miss Moo-niverse Pageant: you won ${PAGEANT_PRIZE_COWS} cows! ${names.join(', ')} have joined your herd.`,
                  `Конкурс красоты «Рожки да Ножки»: вы выиграли ${PAGEANT_PRIZE_COWS} ${plural(PAGEANT_PRIZE_COWS, 'корову', 'коровы', 'коров')}! В ваше стадо вливаются: ${names.join(', ')}.`,
                ),
              );
            },
          },
        };
      }

      case 'speed': {
        const best = v('best', () => (cows.length ? Math.min(...cows.map((c) => c.phenotype.milkInterval)) : null));
        if (best === null) return null;
        // A good bit faster than your fastest cow, but within what genes allow.
        const target = Math.max(11_000, Math.round(best * 0.8));
        const prize = scale(500, 100);
        return {
          ...base,
          kind,
          title: L('The Udderly Fast Cup', 'Кубок «Скоростное вымя»'),
          trait: L('Milk rate', 'Удойность'),
          headline: L('SPEED-MILKING CRAZE SWEEPS THE COUNTY', 'УЕЗД ОХВАТИЛА ЛИХОРАДКА СКОРОСТНОГО ДОЕНИЯ'),
          story: L(
            'Ever since a cow in the next village filled a bathtub before breakfast, everyone wants a <b>speed milker</b>. ' +
              'The <b>Udderly Fast Cup</b> is open to any cow fast enough to make the stopwatch nervous.',
            'С тех пор как корова из соседней деревни наполнила ванну ещё до завтрака, все мечтают о <b>скоростной бурёнке</b>. ' +
              'В городе проходит конкурс <b>«Молокомёт Года»</b>.',
          ),
          goal: L(
            `Show a cow that gives a carton at least every <b>${INTERVAL(target)}</b>.`,
            `Покажите корову, которая даёт упаковку с молоком хотя бы раз в <b>${INTERVAL(target)}</b>.`,
          ),
          reward: L(`${prize} coins · entry fee 15 coins per try`, `${coinsRu(prize)} · взнос 15 монет за попытку`),
          endDay: until(EVENT_DAYS),
          prize,
          contest: {
            pick: 1,
            fee: 15,
            what: L('a cow', 'корову'),
            eligible: (a) => a.isAdult && a.sex === 'female',
            judge: ([cow]) => {
              const h = INTERVAL(cow.phenotype.milkInterval);
              return cow.phenotype.milkInterval <= target
                ? { won: true, lines: [L(`${cow.label}: a carton every ${h}! The stopwatch faints. Cup won!`, `${cow.label}: упаковка раз в ${h}! Секундомер падает в обморок. Кубок ваш!`)] }
                : {
                    won: false,
                    lines: [
                      L(
                        `${cow.label}: a carton every ${h}. The judges yawn — they need every ${INTERVAL(target)} or faster.`,
                        `${cow.label}: упаковка раз в ${h}. Судьи зевают — нужно хотя бы раз в ${INTERVAL(target)}.`,
                      ),
                    ],
                  };
            },
          },
        };
      }

      case 'chonk': {
        // one of the four contests for the heaviest cow or bull (an event saved before there were four is the old one,
        // for any animal)
        const variant = v('variant', () => (saved ? CHONK_ANY : Math.floor(this.rng.next() * CHONK_ANY)))!;
        const c = CHONK[variant] ?? CHONK[CHONK_ANY];
        const fits = (a: Animal) => a.isAdult && (c.sex === null || a.sex === c.sex);
        const best = v('best', () => {
          const candidates = adults.filter(fits);
          return candidates.length ? Math.max(...candidates.map((a) => a.phenotype.bodySize)) : null;
        });
        if (best === null) return null;
        const target = Math.min(1.22, Math.round(Math.max(1.0, best * 1.07) * 100) / 100);
        const pctTarget = Math.round(target * 100);
        const prize = scale(500, 100);
        const cow = c.sex === 'female';
        const bull = c.sex === 'male';
        return {
          ...base,
          kind,
          title: c.title,
          trait: L('Body size', 'Вес тела'),
          headline: cow
            ? L('TOWN SEEKS THE HEFTIEST COW', 'ГОРОД ИЩЕТ САМУЮ ДОРОДНУЮ КОРОВУ')
            : bull
              ? L('TOWN SEEKS THE MIGHTIEST BULL', 'ГОРОД ИЩЕТ САМОГО МОГУЧЕГО БЫКА')
              : L('TOWN SEEKS AN ABSOLUTE UNIT', 'ГОРОД ИЩЕТ НАСТОЯЩУЮ ГРОМАДИНУ'),
          story: L(
            `The county scales have been polished and reinforced (twice). ${c.name.charAt(0).toUpperCase() + c.name.slice(1)} ` +
              `celebrates the roundest, mightiest, most magnificent ${cow ? 'cow' : bull ? 'bull' : 'animal'} in the land.`,
            `Уездные весы отполировали и укрепили. В городе проходит ${c.name}` +
              (cow ? ': ищут самую тяжёлую корову.' : bull ? ': ищут самого тяжёлого быка.' : '.'),
          ),
          goal: cow
            ? L(`Show a cow of at least <b>${pctTarget}%</b> of average size for cows.`, `Покажите корову весом тела не меньше <b>${pctTarget}%</b> от среднего для коров.`)
            : bull
              ? L(`Show a bull of at least <b>${pctTarget}%</b> of average size for bulls.`, `Покажите быка весом тела не меньше <b>${pctTarget}%</b> от среднего для быков.`)
              : L(
                  `Show an animal of at least <b>${pctTarget}%</b> of average size for its kind.`,
                  `Покажите животное весом тела не меньше <b>${pctTarget}%</b> от среднего для коров (или быков).`,
                ),
          reward: L(`${prize} coins · entry fee 15 coins per try`, `${coinsRu(prize)} · взнос 15 монет за попытку`),
          endDay: until(EVENT_DAYS),
          prize,
          contest: {
            pick: 1,
            fee: 15,
            what: cow ? L('a cow', 'корову') : bull ? L('a bull', 'быка') : L('an animal', 'животное'),
            eligible: fits,
            judge: ([a]) => {
              const pct = Math.round(a.phenotype.bodySize * 100);
              return a.phenotype.bodySize >= target
                ? {
                    won: true,
                    lines: [
                      L(
                        `${a.label} weighs in at ${pct}%. The scales creak. CHAMPION!`,
                        `${a.label} тянет на ${pct}%. Весы жалобно скрипят. ${a.sex === 'female' ? 'ЧЕМПИОНКА' : 'ЧЕМПИОН'}!`,
                      ),
                    ],
                  }
                : { won: false, lines: [L(`${a.label}: ${pct}%. ${c.quip} Needs ${pctTarget}%.`, `${a.label}: ${pct}%. ${c.quip} Нужно ${pctTarget}%.`)] };
            },
          },
        };
      }

      case 'standards': {
        // Milk about as rich as your typical cow's (and anything thinner) stops selling; richer milk pays extra.
        // `cut` is the lowest quality of that 1%-wide band (quality 20 / 40 / 60 = 1.5 / 2.5 / 3.5% fat); capped so
        // milk of 4.5% fat or more always sells.
        const saved = v('cut', () => {
          if (!cows.length) return null;
          const qs = cows.map((c) => c.phenotype.milkQuality).sort((a, b) => a - b);
          const median = qs[Math.floor(qs.length / 2)];
          return [60, 40, 20].find((q) => median >= q) ?? 20;
        });
        if (saved === null) return null;
        const cut = Math.min(60, saved);
        const top = cut + 20; // one percent of fat richer: from here milk sells again, at +50%
        return {
          ...base,
          kind,
          title: L('New Milk Standards', 'Новые молочные стандарты'),
          trait: L('Milk fat', 'Жирность молока'),
          headline: L('MINISTRY OF DAIRY SNOBBERY RAISES THE BAR', 'МИНИСТЕРСТВО МОЛОЧНОГО СНОБИЗМА ПОДНИМАЕТ ПЛАНКУ'),
          story: L(
            'After the Minister found his tea “insufficiently creamy”, new rules are in force: the market will only pay properly for ' +
              `milk with <b>at least ${fatText(top)} fat</b>. Anything thinner will be bought for a single coin, out of pity.`,
            'После того как министр счёл свой чай «недостаточно сливочным», вступили в силу новые правила: как следует рынок платит только за ' +
              `молоко <b>жирностью не ниже ${fatText(top)}</b>. Всё, что жиже, купят за одну монетку — из жалости.`,
          ),
          goal: L(
            `For a whole year, milk under <b>${fatText(top)} fat</b> sells for just ${THIN_MILK_PRICE} coin — and milk with ${fatText(top)} or more pays 50% extra.`,
            `Целый год молоко жирностью ниже <b>${fatText(top)}</b> идёт всего за ${THIN_MILK_PRICE} ${plural(THIN_MILK_PRICE, 'монету', 'монеты', 'монет')}, а молоко жирностью от ${fatText(top)} приносит на 50% больше.`,
          ),
          reward: L(
            `Better milk pays; poor milk is worth ${THIN_MILK_PRICE} coin`,
            `Хорошее молоко в цене; жидкое стоит ${THIN_MILK_PRICE} ${plural(THIN_MILK_PRICE, 'монету', 'монеты', 'монет')}`,
          ),
          endDay: until(EVENT_DAYS),
          apply: () => {
            marketRules.minMilkQuality = top;
            marketRules.milkBonusQuality = top;
            marketRules.milkBonus = 1.5;
          },
          revert: () => {
            marketRules.minMilkQuality = 0;
            marketRules.milkBonusQuality = 101;
            marketRules.milkBonus = 1;
          },
        };
      }

      case 'gourmet': {
        const cut = v('cut', () => {
          // class 1 if the herd is close to it already, else class 2
          const best = Math.max(0, ...adults.map((a) => a.phenotype.meatQuality));
          return best + 5 >= CLASS_FROM[1] ? CLASS_FROM[1] : CLASS_FROM[2];
        })!;
        const meat = L(`meat of <b>class ${meatGrade(cut).cls}</b> or better`, `мясо <b>класса ${meatGrade(cut).cls}</b> или выше`);
        return {
          ...base,
          kind,
          title: L('Le Bœuf Snob Opens', 'Открытие «Le Bœuf Snob»'),
          trait: L('Meat quality', 'Качество мяса'),
          headline: L('FAMOUS CHEF OPENS RESTAURANT, IMMEDIATELY COMPLAINS', 'ЗНАМЕНИТЫЙ ШЕФ ОТКРЫЛ РЕСТОРАН И ТУТ ЖЕ ПОЖАЛОВАЛСЯ'),
          story: L(
            'Chef <b>Gaston Moozarella</b> has opened <i>Le Bœuf Snob</i> in town and declared all local beef “a tragedy”. ' +
              `He will pay <b>three times</b> the usual price for ${meat} — while the restaurant lasts.`,
            'Шеф <b>Гастон Муцарелли</b> открыл в городе <i>Le Bœuf Snob</i> и объявил всю местную говядину «трагедией». ' +
              `За ${meat} он платит <b>втрое</b> больше обычного — пока ресторан не закрылся.`,
          ),
          goal: L(`For a whole year, ${meat} sells for ×3.`, `Целый год ${meat} продаётся втрое дороже (×3).`),
          reward: L('Top meat sells for triple', 'Лучшее мясо — втридорога'),
          endDay: until(EVENT_DAYS),
          apply: () => {
            marketRules.meatBonusQuality = cut;
            marketRules.meatBonus = 3;
          },
          revert: () => {
            marketRules.meatBonusQuality = 101;
            marketRules.meatBonus = 1;
          },
        };
      }

      case 'babyboom': {
        const bonus = 15;
        const fine = 150;
        const ev: FarmEvent = {
          ...base,
          kind,
          title: L('Baby Boom Bonus', 'Демографическая стимуляция'),
          trait: L('Calf survival', 'Выживаемость телят'),
          headline: L('MINISTRY OF MOO-GRAPHICS WANTS MORE CALVES', 'МИНРОСТПОП (МИНИСТЕРСТВО РОСТА ПОПУЛЯЦИИ) ТРЕБУЕТ БОЛЬШЕ ТЕЛЯТ'),
          story: L(
            'The official cow census came up short (someone counted a haystack twice). To fix the numbers, the ' +
              `Ministry pays <b>${bonus} coins</b> for every healthy calf born. Stillbirths, however, mean ` +
              `<b>${fine} coins</b> of very sad paperwork.`,
            'Официальная перепись коров не сошлась. Чтобы подправить цифры, ' +
              `министерство платит <b>${coinsRu(bonus)}</b> за каждого здорового телёнка. Зато каждый выкидыш — это ` +
              `<b>${coinsRu(fine)}</b> очень грустной бумажной волокиты.`,
          ),
          goal: L(
            `For a whole year: +${bonus} coins per live calf, −${fine} per stillborn calf.`,
            `Целый год: +${coinsRu(bonus)} за живого телёнка, −${coinsRu(fine)} за выкидыш.`,
          ),
          reward: L(`${bonus} coins per calf`, `${coinsRu(bonus)} за телёнка`),
          endDay: until(EVENT_DAYS),
          onBirth: (alive) => {
            // the fine is taken even when the coins don't cover it: the farm goes into debt (the counter turns red,
            // and nothing can be bought until it is paid off, since every purchase checks the coins first)
            const amount = alive ? bonus : -fine;
            ev.earned += amount;
            ev.notes.push(
              alive
                ? L(`Healthy calf: +${bonus} coins`, `Здоровый телёнок: +${coinsRu(bonus)}`)
                : L(`Stillborn calf: −${fine} coins of paperwork`, `Выкидыш: −${coinsRu(fine)} на бумажную волокиту`),
            );
            this.host.pay(amount);
            this.host.report(
              alive ? L(`Baby Boom Bonus: +${bonus} coins`, `Демографическая стимуляция: +${coinsRu(bonus)}`) : L(`Sad paperwork: −${fine} coins`, `Грустная волокита: −${coinsRu(fine)}`),
            );
          },
        };
        return ev;
      }

      case 'shaman': {
        // A coat the herd has, or can breed (or buy): 15 cartons if no cow has it yet, else 15 per cow.
        const coat = v<CoatColor>('coat', () => {
          const options = [...new Set([...cows.map((c) => c.phenotype.coatColor), ...this.breedableCoats(adults)])];
          return options.length ? options[Math.floor(this.rng.next() * options.length)] : null;
        });
        if (!coat) return null;
        const name = coatCows(coat);
        const target = v('target', () => 15 * Math.max(1, cows.filter((c) => c.phenotype.coatColor === coat).length))!;
        const prize = v('prize', () => Math.round(5 * target * BEST_CARTON_PRICE))!;
        const what = L(`cartons of milk from ${name}`, `упаковки с молоком от ${name}`);
        return {
          ...base,
          kind,
          title: L('The Shaman\'s Ritual', 'Ритуал шамана'),
          coat,
          trait: L('Coat color · milk', 'Масть · молоко'),
          headline: L('MYSTERIOUS SHAMAN SETS UP TENT, ASKS FOR MILK', 'ЗАГАДОЧНЫЙ ШАМАН РАЗБИЛ ЧУМ И ПРОСИТ МОЛОКА'),
          story: L(
            'A shaman has arrived from the depths of the taiga forest. For a ritual that will “bring balance to ' +
              `the udders of the world” he needs milk — but only from <b>${name}</b>. He will pay handsomely, in gold, ` +
              'and possibly in blessings.',
            'Из глубин тайги прибыл шаман. Для ритуала, который «починит пространственно-выменной континуум», ' +
              `ему нужно молоко — но только от <b>${name}</b>. Он щедро заплатит якутскими бриллиантами.`,
          ),
          goal: L(
            `Deliver <b>${target}</b> ${what} within a year, <b>all at once</b> (hand them over from storage in Farm news; the right cartons are marked in storage).`,
            `В течение года сдайте <b>${target}</b> ${plural(target, 'упаковку', 'упаковки', 'упаковок')} с молоком от ${name}, <b>все сразу</b> (сдать их со склада можно в «Новостях фермы»; нужные упаковки помечены на складе).`,
          ),
          reward: L(`${prize} coins`, coinsRu(prize)),
          endDay: until(EVENT_DAYS),
          prize,
          delivery: {
            what,
            target,
            available: () => this.host.milkFrom(coat).length,
            take: (n) => {
              const cartons = this.host.milkFrom(coat).slice(0, n);
              this.host.useUp(cartons);
              return cartons.length;
            },
            wants: (product) => this.host.milkFrom(coat).includes(product),
          },
        };
      }

      case 'menagerie': {
        // More different coats than the herd has now: the more, the (much) better paid.
        const have = new Set(this.host.herd().map((a) => a.phenotype.coatColor)).size;
        if (have >= ALL_COATS.length) return null;
        const count = v('count', () => have + 1 + Math.floor(this.rng.next() * Math.min(3, ALL_COATS.length - have)))!;
        const prize = 40 * count * count;
        return {
          ...base,
          kind,
          title: L('The Travelling Menagerie', 'Бродячий цирковой корован'),
          trait: L('Coat color', 'Масть'),
          headline: L('CIRCUS DIRECTOR WANTS “A COW OF EVERY COLOUR”', 'ДИРЕКТОР ЦИРКА ХОЧЕТ «КОРОВ ВСЕХ ЦВЕТОВ»'),
          story: L(
            'The <b>Travelling Menagerie</b> has parked its wagons by the river. Its director dreams of a parade with a cow ' +
              'of every colour, and pays more the more colourful it gets. (The animals go with the circus — the life of a star.)',
            '<b>Бродячий цирковой корован</b> поставил свои фургоны у реки. Его директор мечтает о параде коров всех мастей ' +
              'и платит тем больше, чем пестрее выйдет. (Животные уезжают с цирком — такова звёздная жизнь.)',
          ),
          goal: L(
            `Send <b>${count}</b> animals, each with a <b>different coat</b>, all at once. They leave the farm with the circus.`,
            `Отправьте сразу <b>${count}</b> ${plural(count, 'животное', 'животных', 'животных')}, и все — <b>разной масти</b>. Они уедут с фермы вместе с цирком.`,
          ),
          reward: L(`${prize} coins`, coinsRu(prize)),
          endDay: until(EVENT_DAYS),
          prize,
          contest: {
            pick: count,
            fee: 0,
            what: L(`${count} animals with different coats`, `${count} ${plural(count, 'животное', 'животных', 'животных')} разной масти`),
            eligible: (a) => a.isAdult,
            judge: (sent) => {
              const coats = new Set(sent.map((a) => a.phenotype.coatColor));
              if (coats.size === sent.length)
                return {
                  won: true,
                  lines: [
                    L(
                      `The director claps: ${coats.size} coats, a real rainbow! The parade leaves at dawn.`,
                      `Директор аплодирует: ${coats.size} ${plural(coats.size, 'масть', 'масти', 'мастей')} — совершенство! Парад отправляется на рассвете.`,
                    ),
                  ],
                };
              const doubled = [...coats].filter((c) => sent.filter((a) => a.phenotype.coatColor === c).length > 1);
              const doubles = doubled.map(coatLabel);
              return {
                won: false,
                lines: [
                  L(
                    `"I have seen ${doubles.join(' and ')} twice," sighs the director. Every coat must be different.`,
                    `«Опять ${doubled.map((c) => COAT_RU[c].nom).join(' и ')}!» — вздыхает директор. Все масти должны быть разными.`,
                  ),
                ],
              };
            },
            onWin: (sent) => this.host.sendAway(sent),
          },
        };
      }

      case 'science': {
        // The first correct paper on a position affecting this trait wins: 300 coins plus a year of rent.
        const topic = v('topic', () => SCIENCE_TOPICS[Math.floor(this.rng.next() * SCIENCE_TOPICS.length)])!;
        const prize = v('prize', () => 300 + 12 * this.host.monthlyRent())!;
        const name = affectsLabel(String(topic));
        const nameRu = SCIENCE_TOPIC_RU[String(topic)] ?? name.toLowerCase();
        const ev: FarmEvent = {
          ...base,
          kind,
          title: L('The County Science Fair', 'Уездная научная ярмарка'),
          trait: name,
          headline: L('UNIVERSITY OFFERS PRIZE FOR COW GENETICS BREAKTHROUGH', 'УНИВЕРСИТЕТ ОБЕЩАЕТ ПРЕМИЮ ЗА ПРОРЫВ В КОРОВЬЕЙ ГЕНЕТИКЕ'),
          story: L(
            'The county university is holding a <b>Science Fair</b>. Professor Hoofstetter ' +
              `offers a prize for the first proof of a DNA position that affects <b>${name.toLowerCase()}</b>.`,
            'Уездный университет проводит <b>научную ярмарку</b>. Профессор Копытиков ' +
              `назначил премию за первое доказательство того, что некая позиция ДНК влияет на <b>${nameRu}</b>.`,
          ),
          goal: L(
            `Publish a <b>correct paper</b> (Gene guesses → Publish) on a position that affects <b>${name.toLowerCase()}</b> within a year.`,
            `В течение года опубликуйте <b>верную статью</b> (Догадки о генах → Опубликовать) о позиции, которая влияет на <b>${nameRu}</b>.`,
          ),
          reward: L(`${prize} coins`, coinsRu(prize)),
          endDay: until(EVENT_DAYS),
          prize,
          onPublish: (locus, affects, correct) => {
            if (correct && affects === topic) this.win(ev, L(`Paper on position ${locus + 1} accepted. The professor faints with joy.`, `Статья о позиции ${locus + 1} принята. Профессор падает в обморок от счастья.`));
          },
        };
        return ev;
      }

      case 'cleanbull': {
        if (!this.host.herd().some((a) => a.sex === 'male')) return null;
        const prize = scale(500, 100);
        return {
          ...base,
          kind,
          title: L('Clean Bull Certificate', 'Сертификат чистого быка'),
          trait: L('Calf survival', 'Выживаемость телят'),
          headline: L('BREEDERS\' ASSOCIATION SEEKS A BULL WITH A CLEAN RECORD', 'ПРОЕКТ «ЧИСТАЯ ЛИНИЯ»'),
          story: L(
            'The <b>Breeders\' Association</b> wants a bull for its new herd — but only one that carries <b>no lethal gene ' +
              'at all</b>. Their laboratory checks every candidate (and charges for it).',
            '<b>Ассоциации селекционеров</b> нужен бык для нового стада — но только такой, у которого <b>нет ни одного ' +
              'летального гена</b>. Их лаборатория проверяет каждого кандидата (и берёт за это деньги).',
          ),
          goal: L(
            'Send a bull with <b>no lethal allele</b> at any position. Wrong bulls are sent back, minus the lab fee.',
            'Отправьте быка <b>без летальных аллелей</b> ни в одной позиции. Неподходящих быков вернут — за вычетом платы за анализ.',
          ),
          reward: L(`${prize} coins · lab fee 100 coins per try`, `${coinsRu(prize)} · анализ 100 монет за попытку`),
          endDay: until(EVENT_DAYS),
          prize,
          contest: {
            pick: 1,
            fee: 100,
            what: L('a bull', 'быка'),
            eligible: (a) => a.isAdult && a.sex === 'male',
            judge: ([bull]) => {
              const g = this.host.genetics;
              const clean = g.lethalLoci.every((l) => g.lethalCopies(bull.genotype, l) === 0);
              return clean
                ? {
                    won: true,
                    lines: [
                      L(
                        `The lab finds nothing: ${bull.label} is clean! He leaves for the Association's herd.`,
                        `Лаборатория ничего не нашла: ${bull.label} чист! Он отправляется в стадо Ассоциации.`,
                      ),
                    ],
                  }
                : {
                    won: false,
                    lines: [
                      L(
                        `The lab found a lethal gene in ${bull.label}. He comes home; the lab keeps the fee.`,
                        `${bull.label}: лаборатория нашла летальный ген. Бык едет домой, а плата остаётся у лаборатории.`,
                      ),
                    ],
                  };
            },
            onWin: (sent) => this.host.sendAway(sent),
          },
        };
      }
    }
  }

  /** Coats the herd's genes can produce (at least 3% of simulated calves). */
  private breedableCoats(adults: readonly Animal[]): CoatColor[] {
    const cows = adults.filter((a) => a.sex === 'female');
    const bulls = adults.filter((a) => a.sex === 'male');
    if (!cows.length || !bulls.length) return [];
    const sim = new Rng(Math.floor(this.rng.next() * 2 ** 31));
    const freq = new Map<CoatColor, number>();
    const trials = 400;
    for (let i = 0; i < trials; i++) {
      const m = cows[Math.floor(sim.next() * cows.length)];
      const f = bulls[Math.floor(sim.next() * bulls.length)];
      const calf = this.host.genetics.express(breed(m.genotype, f.genotype, sim).genotype);
      freq.set(calf.coatColor, (freq.get(calf.coatColor) ?? 0) + 1);
    }
    return [...freq].filter(([, n]) => n / trials >= 0.03).map(([c]) => c);
  }

  /**
   * A coat for the pageant: one the herd's genes can produce (tried with
   * simulated matings) but that it doesn't already have enough of.
   */
  private pageantCoat(adults: readonly Animal[], count: number): CoatColor | null {
    const cows = adults.filter((a) => a.sex === 'female');
    const bulls = adults.filter((a) => a.sex === 'male');
    if (!cows.length || !bulls.length) return null;
    const sim = new Rng(Math.floor(this.rng.next() * 2 ** 31));
    const freq = new Map<CoatColor, number>();
    const trials = 400;
    for (let i = 0; i < trials; i++) {
      const m = cows[Math.floor(sim.next() * cows.length)];
      const f = bulls[Math.floor(sim.next() * bulls.length)];
      const calf = this.host.genetics.express(breed(m.genotype, f.genotype, sim).genotype);
      freq.set(calf.coatColor, (freq.get(calf.coatColor) ?? 0) + 1);
    }
    const have = (c: CoatColor) => cows.filter((a) => a.phenotype.coatColor === c).length;
    // Possible (≥ 3% of calves) but not already in hand.
    const options = [...freq].filter(([c, n]) => n / trials >= 0.03 && have(c) < count).map(([c]) => c);
    if (!options.length) return null;
    // Prefer coats you have fewest of: a real breeding goal.
    options.sort((a, b) => have(a) - have(b) || this.rng.next() - 0.5);
    return options[0];
  }
}
