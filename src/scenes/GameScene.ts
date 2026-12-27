import { gradeText } from '../meatGrade';
import { L, RU, plural, count } from '../lang';
import { clayText, startClayDom, startClayTips, type ClayText } from '../ui/clayText';
import { startClaySelects } from '../ui/claySelect';
import { BIG_HERD, BIG_HERD_TIP, COSTLY_STAFF_TIP, LATE_GAME_YEAR, NOT_ALL_GENES_TIP, FEW_ANIMALS, FEW_ANIMALS_TIP, MANY_BULLS, MANY_BULLS_TIP, toldTips, type UrgentTip } from '../roosterTips';
import { addPlayTime, noteTutorialPart, onAchievement } from '../achievements';
import { AchievementTracker } from '../achievementTracker';
import { HOTKEYS } from '../hotkeys';
import { currentDesign, hasArt, loadArtImage } from '../art';
import { ClayBirch, hasClayBirches } from '../objects/ClayBirch';
import Phaser from 'phaser';
import { PALETTE } from '../palette';
import { Birch } from '../objects/Birch';
import { seasonLook, seasonWeights, type SeasonName } from '../seasons';
import { artUrl, SeasonalImages, sizeArt } from '../art';
import { RentNotice } from '../ui/RentNotice';
import { BakedLayer, makeMeadow, paintMeadow, type MeadowLayout } from '../objects/meadow';
import { dateAt, daysInMonth, daysOfMonth, formatDate, monthName, OLD_START_DATE, realToday, setStartDate, startDate, type GameDate } from '../calendar';
import {
  ANIMAL_PRICES,
  ANIMALS_ON_OFFER,
  LIFESPAN_DAYS,
  OFFER_AGE_DAYS,
  STARTING_AGE_DAYS,
  CORRAL,
  DAY_MS,
  MAX_WORKERS,
  MAX_NAME_LENGTH,
  DAY_MS as DAY_LENGTH_MS,
  RENT_GRACE_DAYS,
  rentInYear,
  ANALYST_SALARY,
  OFFER_DAYS,
  RECORDS_SALARY_EXTRA,
  RECORDS_UPGRADE_PRICE,
  FEEDING_SALARY_EXTRA,
  FEEDING_UPGRADE_PRICE,
  FEED_REACH,
  FEED_SPOT_RADIUS,
  MAX_FEED_SPOTS,
  WORKER_SALARY,
  DEBUG_TOOLS,
  GAME_HEIGHT,
  GAME_SPEEDS,
  GAME_WIDTH,
  HUD_DEPTH,
  MATING_MS,
  MAX_BOTTLES_ON_GROUND,
  PASTURE,
  SEQUENCER,
  OFFICE,
  STARTING_BULLS,
  STARTING_COINS,
  STARTING_COWS,
  RENDER_SCALE,
} from '../config';
import type { DebugTools } from '../debug/DebugTools';
import { GeneticArchitecture } from '../genetics/architecture';
import { NUM_LOCI, type Genotype } from '../genetics/genome';
import { breed } from '../genetics/inheritance';
import { Rng, randomSeed, seedFromString } from '../genetics/rng';
import { Animal, setNameSeason, type Parentage, type Sex, type Sire } from '../objects/Animal';
import { Corral } from '../objects/Corral';
import { Office } from '../objects/Office';
import { HerdStats } from '../herdStats';
import { FoodPile } from '../objects/FoodPile';
import { Fences, paintedFence } from '../objects/Fences';
import { MilkBottle } from '../objects/MilkBottle';
import { Sequencer, sequencingCost, type Sample } from '../objects/Sequencer';
import { Rooster } from '../objects/Rooster';
import { difficulty, difficultyLabel, savedLevel, setDifficulty } from '../difficulty';
import { breedOf } from '../breeds';
import { clock } from '../clock';
import { onTap } from '../tap';
import { cowTexture, createTextures, CURSOR_SCALE, textureDataUrl } from '../textures';
import { GeneGuesses } from '../guesses';
import { Ledger, type MoneyCategory } from '../finances';
import { StillbornTab } from '../ui/StillbornTab';
import { FinancesTab } from '../ui/FinancesTab';
import { butcher, fatText, FOODS, hayPriceOn, marketRules, milkFat, productIds, productPrice, produceBottle, type FoodType, type Product } from '../products';
import { AUTOSAVE_MS, SAVE_VERSION, writeSave, type SaveData } from '../save';
import { AnimalPopup, describeStatus, type AnimalRecord } from '../ui/AnimalPopup';
import { HelpPanel } from '../ui/HelpPanel';
import { cannotPublish, guessIsCorrect, provenGene, PUBLISH_COST, trueAffects, type Publication } from '../publishing';
import { referenceHerd, referenceId, referenceName, type ReferenceAnimal } from '../referenceHerd';
import { Hud } from '../ui/Hud';
import { MarketWindow, type MarketTab } from '../ui/MarketWindow';
import { Tutorial, type TutorialStep } from '../ui/Tutorial';
import { FarmEvents, type EventKind } from '../farmEvents';
import { NewsPanel, type RentInfo } from '../ui/NewsPanel';
import type { GameStart } from './MenuScene';
import type { TraitSeries } from '../ui/AssociationView';
import type { BreedingHistory, PedigreeAnimal, PedigreeCrossing } from '../ui/Pedigree';
import type { CoatColor, Phenotype } from '../genetics/traits';
import { Notebook } from '../ui/Notebook';
import { SequencingDialog } from '../ui/SequencingDialog';
import { SequencingRecords, type SequenceRecord } from '../ui/SequencingRecords';
import { OfficeWindow } from '../ui/OfficeWindow';
import { GuessDrafts } from '../ui/PositionEditor';
import { StatsView, type StatsViewOptions } from '../ui/StatsView';
import { StatsWindow } from '../ui/StatsWindow';
import { Toast } from '../ui/Toast';
import { AchievementToast } from '../ui/AchievementToast';
import { MilkRecords } from '../milkRecords';
import { coatLabel } from '../genetics/coat';
import { Worker, type FeedSpot } from '../objects/Worker';
import type { AnimalOffer } from '../ui/AnimalsTab';
import type { WorkerNotes } from '../ui/Notebook';
import { HelpPictures } from '../ui/helpPictures';
import { setFarmCovered } from '../renderThrottle';
import { LONG_PRESS_MS, TOUCH } from '../touch';
import { Graves, type DeathCause } from '../objects/Graves';
import { Showdown } from '../ui/Showdown';
import { contenderOf, FINAL_FEE, judge, overallGoodness, type Contender } from '../finale';
import { makeDemoHerd, type DemoLessons } from '../tutorial/demoHerd';
import { geneticsSteps } from '../tutorial/geneticsPart';
import { guessingSteps, type GuessingHost } from '../tutorial/guessingPart';
import { GUESSING_SEED, nextPart, partLabel, START_PART_KEY, TUTORIAL_PARTS, type TutorialPart } from '../tutorial/parts';

/** Emitted on `scene.events` whenever an animal joins the herd. */
export const ANIMAL_ADDED = 'animal-added';
/** Emitted on `scene.events` when an animal dies or is slaughtered. */
export const ANIMAL_REMOVED = 'animal-removed';

/**
 * One crossing in the breeding history: a single line that is updated as the
 * pregnancy goes on (no times are kept).
 */
interface Crossing {
  readonly mother: number;
  readonly father: number;
  /** The calf, once born. */
  calf: number | null;
  /** Sex of a calf born dead (two copies of the lethal allele). */
  stillborn?: Sex;
  /** Day of the mating (missing in games saved before it was recorded). */
  day?: number;
}

/** "5 days 14 h" style countdown of game time (ms), down to the game hour. */
function countdown(ms: number): string {
  const hourMs = DAY_LENGTH_MS / 24;
  const days = Math.floor(ms / DAY_LENGTH_MS);
  const hours = Math.floor((ms - days * DAY_LENGTH_MS) / hourMs);
  return days > 0
    ? L(`${days} day${days === 1 ? '' : 's'} ${hours} h`, `${count(days, '', '', 'день', 'дня', 'дней')} ${hours} ч`)
    : L(`${hours} h`, `${hours} ч`);
}

/** "5 coins" / «5 монет». */
function coins(n: number): string {
  return count(n, 'coin', 'coins', 'монета', 'монеты', 'монет');
}

/** A decimal written the local way (Russian: a comma). */
function dec(text: string): string {
  return RU ? text.replace('.', ',') : text;
}

/** The Russian verb form for an animal: feminine for a cow (or a named heifer), masculine otherwise (bulls, «Телёнок №5»). */
function ruSex(a: Animal, fem: string, masc: string): string {
  return a.sex === 'female' && (a.isAdult || a.nickname) ? fem : masc;
}

/** "every 20 h" for short gaps, "every 6.1 days" for longer ones. */
function every(ms: number): string {
  const h = (ms / DAY_MS) * 24;
  return h < 48 ? L(`every ${Math.round(h)} h`, `раз в ${Math.round(h)} ч`) : L(`every ${(h / 24).toFixed(1)} days`, `раз в ${dec((h / 24).toFixed(1))} дн.`);
}

/** The same, compact for a narrow table column: "20h", "6.1d". */
function everyShort(ms: number): string {
  const h = (ms / DAY_MS) * 24;
  return h < 48 ? L(`${Math.round(h)}h`, `${Math.round(h)}ч`) : L(`${(h / 24).toFixed(1)}d`, `${dec((h / 24).toFixed(1))}д`);
}

/** Names given to hired workers, in turn. */
/** Russian village names: the milk collectors are women (drawn in a headscarf and sarafan), the analyst a man. */
/** A hotkey press without Ctrl, Alt or ⌘ (those belong to the browser: Ctrl+Shift+Tab, Ctrl+T… must not open windows). */
const plainKey = (e: KeyboardEvent | undefined): boolean => !e || !(e.ctrlKey || e.metaKey || e.altKey);

// the workers' names, in Latin letters in English and in Cyrillic in Russian (the same names, place for place)
const COLLECTOR_NAMES_EN = ['Masha', 'Dunya', 'Nastya', 'Glasha', 'Varya', 'Olya', 'Fenya', 'Katya'];
const COLLECTOR_NAMES_RU = ['Маша', 'Дуня', 'Настя', 'Глаша', 'Варя', 'Оля', 'Феня', 'Катя'];
const ANALYST_NAMES_EN = ['Pyotr', 'Ivan', 'Fyodor', 'Semyon', 'Grigory', 'Nikolai', 'Arkady', 'Matvei'];
const ANALYST_NAMES_RU = ['Пётр', 'Иван', 'Фёдор', 'Семён', 'Григорий', 'Николай', 'Аркадий', 'Матвей'];
const COLLECTOR_NAMES = L(COLLECTOR_NAMES_EN, COLLECTOR_NAMES_RU);
const ANALYST_NAMES = L(ANALYST_NAMES_EN, ANALYST_NAMES_RU);


export class GameScene extends Phaser.Scene {
  private coins = STARTING_COINS;
  private market!: MarketWindow;
  private animalPopup!: AnimalPopup;
  private notebook!: Notebook;
  /** The field (grass, tufts, flowers) — recolored as the seasons change. */
  private fieldLayer!: BakedLayer;
  private meadow!: MeadowLayout;
  private readonly birches: Birch[] = [];
  /** The painted field (one picture per season, cross-faded) and birches, when the art is loaded. */
  private ground: SeasonalImages | null = null;
  /** Auto-feeding: the marked spots, the layer they are drawn on, and the next spot's id. */
  private feedSpots: FeedSpot[] = [];
  private feedSpotLayer!: Phaser.GameObjects.Graphics;
  private nextSpotId = 1;
  /** The season pictures of the field (their texture keys), and those being loaded again. */
  private groundKeys: Record<SeasonName, string> | null = null;
  private readonly groundLoading = new Set<string>();
  /** The day the season pictures in memory were last checked. */
  private groundDay = -1;
  private readonly birchArt: { set(w: Record<SeasonName, number>): void }[] = [];
  /** What the field was last drawn for (so it is redrawn only when the look changes). */
  private seasonKey = '';
  /** The notebook's Stillborns tab (the crossings). */
  private stillbornTab!: StillbornTab;
  /** The analyst's office's Stillborns tab (the crossings and the "Which position?" table; it keeps the player's picks). */
  private officeStillborns!: StillbornTab;
  /** The analyst's office on the field (the lean-to on the DNA lab) and its window. */
  private office!: Office;
  private officeWindow!: OfficeWindow;
  /** Unsaved gene guesses, shared by the DNA lab's and the office's notes. */
  private guessDrafts!: GuessDrafts;
  private help!: HelpPanel;
  /** Papers the player published about their gene guesses. */
  private readonly publications: Publication[] = [];
  private bottles!: Phaser.GameObjects.Group;
  private corral!: Corral;
  private hud!: Hud;
  private statusBars!: Phaser.GameObjects.Graphics;
  /** How genotypes map to traits; rolled once per game. */
  private genetics!: GeneticArchitecture;
  /** Seeded randomness for everything genetic (founders, inheritance, sex). */
  private rng!: Rng;
  private readonly animals: Animal[] = [];
  private nextAnimalId = 1;
  private readonly pastureArea = new Phaser.Geom.Rectangle(PASTURE.x, PASTURE.y, PASTURE.width, PASTURE.height);
  /** Where animals in the pasture may stand (inset so sprites stay inside the fence). */
  private readonly pastureRoam = new Phaser.Geom.Rectangle(
    PASTURE.x + 35,
    PASTURE.y + 45,
    PASTURE.width - 70,
    PASTURE.height - 55,
  );
  private matingInProgress = false;
  private slaughterMode = false;
  /** Food being put down with clicks (hay button or F); null when not placing. */
  private placingFood: FoodType | null = null;
  private modeBanner!: Phaser.GameObjects.Text;
  /** In hay mode, when a worker can feed: how to mark feeding spots, at the bottom of the screen. */
  private feedHint!: Phaser.GameObjects.Text;
  /** Stays on screen while the rent is overdue (red) or due soon and not affordable (amber). */
  /** The landlord's notice at the bottom of the field (rent overdue, or due soon and not affordable yet). */
  private rentNotice!: RentNotice;
  /** Fences drawn inside the pasture, and the fence tool's state. */
  private fences!: Fences;
  /** Graves where animals died of hunger or old age (for a few days). */
  private graves!: Graves;
  private fenceMode = false;
  /** Marking feeding spots (a click on a milk collector starts it): each click on the pasture marks a spot, or removes one. */
  private feedSpotMode = false;
  private fenceStart: { x: number; y: number } | null = null;
  private foodPiles: FoodPile[] = [];
  /** Animals actually being dragged (drags are ignored while placing food). */
  private readonly dragging = new Set<Animal>();
  /** Names of animals that are gone, so their products still show who made them. */
  private readonly formerNames = new Map<number, string>();

  /**
   * Whether `name` would clash with another animal's: one in the herd or one gone (the records still show it),
   * ignoring case, or a name like "Cow #12" that looks like an unnamed animal's.
   */
  private nameTaken(name: string, animal: Animal): boolean {
    const n = name.trim().toLowerCase();
    if (!n) return false;
    if (/^(cow|bull|calf|animal) #\d+$/.test(n) || /^(корова|бык|тел[её]нок|животное) №\d+$/.test(n)) return n !== animal.kindLabel.toLowerCase();
    if (this.animals.some((a) => a !== animal && a.label.toLowerCase() === n)) return true;
    for (const [id, label] of this.formerNames) if (id !== animal.id && label.toLowerCase() === n) return true;
    return false;
  }
  private readonly formerSexes = new Map<number, Sex>();
  private readonly formerCoats = new Map<number, CoatColor>();
  /** Meat quality the player saw when slaughtering an animal, by animal. */
  private readonly meatQualitySeen = new Map<number, number>();
  private sequencer!: Sequencer;
  private sequencingRecords!: SequencingRecords;
  private sequencingDialog!: SequencingDialog;
  private sequencingUpdates = 0;
  /** The player's guesses about each locus (notebook tab and sequencing results). */
  private readonly geneGuesses = new GeneGuesses();
  private readonly sequenceRecords: SequenceRecord[] = [];
  /** The M.Sc. level's records of top animals from the university herd (none on the other levels). */
  private references: readonly ReferenceAnimal[] = [];
  /** The reference animals as DNA lab records: every position read. */
  private referenceRecords: SequenceRecord[] = [];
  /** Every crossing, oldest first (shown in the notebook's Breeding history). */
  private readonly crossings: Crossing[] = [];
  /** Animals for sale now. */
  private offers: AnimalOffer[] = [];
  private nextOfferId = 1;
  private readonly workers: Worker[] = [];
  private nextWorkerId = 1;
  /** The data analyst, standing by the sequencer (unlocks the association plots). */
  private analyst: { name: string; sprite: Phaser.GameObjects.Image; tag: ClayText } | null = null;
  /** Per-cow milk statistics written down by record-keeping workers. */
  private readonly milkRecords = new MilkRecords();
  /** Last day shown / last month paid, to notice when they change. */
  private shownDay = 0;
  private paidMonth = -1;
  /** Every coin earned and spent, by month and source (notebook → Finances). */
  private readonly ledger = new Ledger();
  /** Monthly statistics of the herd (a new game starts in month 1). */
  private readonly herdStats = new HerdStats(1);
  /** The statistics shown when the game is over. */
  private statsWindow!: StatsWindow;
  /** Short notices above every window (e.g. "saving" after a paper). */
  private toast!: Toast;
  /** Watches this game for achievements (none are earned on a tutorial farm) … */
  private achievements!: AchievementTracker;
  /** … and shows the new ones. */
  private achievementToast!: AchievementToast;
  private shownHayPrice = -1;
  /** Game time since the start (ms, follows game speed). */
  private gameTime = 0;
  private rooster: Rooster | null = null;
  /** CSS cursor showing the axe, used in slaughter mode. */
  private axeCursor = 'crosshair';
  /** The hay stack as the cursor while putting down hay. */
  private hayCursor = 'crosshair';
  /** A hammer as the cursor while building fences. */
  private hammerCursor = 'crosshair';
  private tutorialMode = false;
  /** The tutorial part started from the menu. */
  private tutorialPart: TutorialPart = 'genetics';
  /** The saved game this scene was started from, if any. */
  private saved: SaveData | null = null;
  /** Seed chosen on the main menu for a new farm (null: random, or the URL's `?seed=`). */
  private startSeed: number | null = null;
  /** Yearly events (contests, new rules, offers) and the farm newspaper. */
  private farmEvents!: FarmEvents;
  private newsPanel!: NewsPanel;
  private readonly newsLog: { day: number; text: string }[] = [];
  /** Rent is paid through this month (GameDate.monthsSinceStart; the first month, 0, is free). */
  private rentPaidMonth = 0;
  /** Missed rent: amount and the last day to pay it. */
  private rentOverdue: { amount: number; deadline: number } | null = null;
  private calvesBorn = 0;
  private gameOver = false;
  private tutorial: Tutorial | null = null;
  /** The championship show while it runs. */
  private showdown: Showdown | null = null;
  /** Debug previews of the show so far (G cycles through them). */
  private debugShowdowns = 0;
  private debug?: DebugTools;

  constructor() {
    super('Game');
  }

  /** Started from the main menu: a normal game, or the tutorial. */
  init(data: Partial<GameStart>): void {
    this.tutorialMode = !!data?.tutorial;
    if (data?.tutorial) this.tutorialPart = data.tutorial;
    this.saved = data?.save ?? null;
    // The guessing tutorial is a fixed scenario: always the same farm.
    this.startSeed = data?.tutorial === 'guessing' ? GUESSING_SEED : (data?.seed ?? null);
    // The first autosave comes AUTOSAVE_MS after the game starts (or is loaded).
    this.lastSaveAt = Date.now();
    // A new game starts on today's real date; a saved one on the date it started on.
    setStartDate(this.saved ? (this.saved.start ?? OLD_START_DATE) : realToday());
    // milk and meat prices: the level picked for a new farm, or the save's (older saves and tutorials: hard)
    setDifficulty(this.saved ? this.saved.difficulty : data?.difficulty);
  }

  /** All animals currently in the game. */
  get herd(): readonly Animal[] {
    return this.animals;
  }

  create(): void {
    // While a big HTML window covers the farm, it is drawn only a few times a second (saves CPU; see renderThrottle.ts).
    // Not the market: it is drawn in the canvas itself, so it needs every frame.
    setFarmCovered(() =>
      this.notebook?.isOpen || this.sequencingRecords?.isOpen || this.officeWindow?.isOpen ||
      this.help?.isOpen || this.newsPanel?.isOpen || this.statsWindow?.isOpen || false,
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => setFarmCovered(() => false));
    createTextures(this);
    // The canvas is RENDER_SCALE × larger than the game area: zoom so the game fills it, sharp.
    this.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
    // Phaser also listens for presses on the whole window, so a click on an HTML
    // screen (notebook, popups, help…) would reach the cows behind it. Presses
    // stop at the HTML layer; releases still pass so drags always end.
    for (const type of ['mousedown', 'touchstart'] as const) {
      this.game.domContainer?.addEventListener(type, (e) => e.stopPropagation());
    }
    // The HTML layer is drawn at full size and scaled down to fit; Firefox may scroll it (or the page around it) to
    // reveal a focused text box at its unscaled spot, which pushes the HTML out of view. Nothing there should
    // ever scroll, so put it straight back.
    const layer = this.game.domContainer;
    if (layer) {
      const unscroll = (e: Event) => {
        const el = e.target;
        if (!(el instanceof HTMLElement)) return;
        if ((el === layer || el === layer.parentElement) && (el.scrollTop || el.scrollLeft)) el.scrollTo(0, 0);
      };
      document.addEventListener('scroll', unscroll, true);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => document.removeEventListener('scroll', unscroll, true));
    }
    // A click on the field leaves the keyboard focus where it was (Phaser cancels the press), so a button clicked
    // earlier in some window would keep it; let go of it so typing goes back to the game.
    this.input.on('pointerdown', () => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && this.game.domContainer?.contains(focused)) focused.blur();
    });
    this.drawField();

    // A new farm uses the seed from the main menu (which suggests a `?seed=...` URL parameter if there is one).
    // A saved game rebuilds the same genetics from its seed, then carries on its random stream.
    const seedParam = new URLSearchParams(window.location.search).get('seed');
    this.rng = new Rng(
      this.saved ? this.saved.seed : (this.startSeed ?? (seedParam ? seedFromString(seedParam) : randomSeed())),
    );
    this.genetics = GeneticArchitecture.random(this.rng);
    if (this.saved) this.rng.setState(this.saved.rngState);
    // B.Sc.: what every position affects is known from the start (the gene guesses say so, and it can't be changed)
    if (difficulty() === 'bsc') this.geneGuesses.fixAffects([...Array(NUM_LOCI).keys()].map((i) => trueAffects(this.genetics, i)));
    this.achievements = new AchievementTracker(!this.tutorialMode, this.genetics);

    this.bottles = this.add.group();
    this.fences = new Fences(this, this.pastureArea);
    this.graves = new Graves(this, {
      dayMs: DAY_LENGTH_MS,
      dateOf: (t) => formatDate(dateAt(t)),
      canInspect: () => !this.toolActive && !this.slaughterMode,
      noteDepth: HUD_DEPTH - 2,
    });
    this.corral = new Corral(this, CORRAL);
    this.sequencer = new Sequencer(
      this,
      SEQUENCER,
      (sample) => this.finishSequencing(sample),
      () => this.openRecords(),
    );
    this.office = new Office(this, OFFICE, () => this.openOffice(), hasArt('lab-open') ? (open) => this.sequencer.setOfficeOpen(open) : undefined);
    this.guessDrafts = new GuessDrafts(this.geneGuesses);
    this.sequencingRecords = new SequencingRecords(this, {
      records: () => this.allRecords(),
      nameOf: (id) => this.displayName(id).replace(/ †$/, ''),
      isAlive: (id) => this.animals.some((a) => a.id === id),
      isReference: (id) => this.references.some((r) => r.id === id),
      animalInfo: (id) => this.animalInfo(id),
      growth: (id) => this.animals.find((a) => a.id === id)?.growthProgress ?? null,
      proven: () => new Map(this.publications.filter((p) => p.correct).map((p) => [p.locus, provenGene(this.genetics, p.locus)])),
      drafts: this.guessDrafts,
      measurements: () => {
        type Row = { fat: string | null; milk: string | null; meat: string | null; stillborn: string | null; fatValue: number | null; milkMs: number | null; meatValue: number | null; stillbornValue: number | null };
        const out = new Map<number, Row>();
        const get = (id: number) =>
          out.get(id) ?? out.set(id, { fat: null, milk: null, meat: null, stillborn: null, fatValue: null, milkMs: null, meatValue: null, stillbornValue: null }).get(id)!;
        for (const st of this.milkRecords.stats()) {
          const m = get(st.cowId);
          m.fat = fatText(st.averageQuality);
          m.fatValue = st.averageQuality;
          m.milk = st.averageGapMs === null ? null : everyShort(st.averageGapMs);
          m.milkMs = st.averageGapMs;
        }
        for (const [id, q] of this.meatQualitySeen) {
          const m = get(id);
          m.meat = gradeText(q);
          m.meatValue = q;
        }
        // % stillborn: of the calves an animal had (as mother or father), the share born dead (pregnancies still going on don't count)
        const calves = new Map<number, { born: number; dead: number }>();
        for (const c of this.crossings) {
          if (c.calf === null && !c.stillborn) continue;
          for (const id of [c.mother, c.father]) {
            const t = calves.get(id) ?? calves.set(id, { born: 0, dead: 0 }).get(id)!;
            t.born++;
            if (c.stillborn) t.dead++;
          }
        }
        for (const [id, t] of calves) {
          const m = get(id);
          m.stillbornValue = t.dead / t.born;
          m.stillborn = `${Math.round((100 * t.dead) / t.born)}%`;
        }
        // M.Sc.: the university's records (milk for the cows only)
        for (const r of this.references) {
          const m = get(r.id);
          const { milkQuality, milkInterval } = r.phenotype;
          const meat = Math.round(r.phenotype.meatQuality);
          if (r.sex === 'female') {
            m.fat = fatText(milkQuality);
            m.fatValue = milkQuality;
            m.milk = everyShort(milkInterval);
            m.milkMs = milkInterval;
          }
          m.meat = gradeText(meat);
          m.meatValue = meat;
        }
        return out;
      },
      nickname: (id) => this.animals.find((a) => a.id === id)?.nickname ?? null,
      rename: (id, name) => {
        const animal = this.animals.find((a) => a.id === id);
        if (!animal) return L('This animal is gone', 'Этого животного уже нет');
        if (this.nameTaken(name, animal)) return L('Another animal already has this name', 'Это имя уже занято другим животным');
        animal.setNickname(name.slice(0, MAX_NAME_LENGTH));
        return null;
      },
    });
    // Axe cursor for slaughter mode (hotspot on the blade's edge).
    // the cursor's hot spot: the cleaver's blade (painted art: near its top right; the drawn axe: as before)
    const hot = this.textures.get('axe-cursor').getSourceImage() instanceof HTMLImageElement ? [28, 9] : [Math.round(20 * CURSOR_SCALE), Math.round(11 * CURSOR_SCALE)];
    this.axeCursor = `url(${textureDataUrl(this, 'axe-cursor')}) ${hot[0]} ${hot[1]}, crosshair`;
    this.hayCursor = this.makeHayCursor();
    // the user's hammer pictures (mockups/hammer/cut_hammer.py); hot spot: the striking face, the round end on the left
    const hammerHot = currentDesign() === 'clay' ? '4 15' : '2 14';
    this.hammerCursor = this.textures.exists('hammer-cursor') ? `url(${textureDataUrl(this, 'hammer-cursor')}) ${hammerHot}, crosshair` : 'crosshair';
    this.input.mouse?.disableContextMenu(); // right-click sells in the market (and cancels tools)
    startClayDom(this); // the windows' white words in clay letters
    startClayTips(); // the windows' hover notes as felt labels
    startClaySelects(); // the windows' dropdown lists in the game's own style (both designs)
    this.hud = new Hud(this, {
      onOpenSell: () => this.openMarket('sell'),
      onFoodClick: () => this.quickFeed(),
      onToggleFence: () => this.setFenceMode(!this.fenceMode),
      onOpenMarket: () => this.openMarket('animals'),
      onToggleSlaughter: () => this.setSlaughterMode(!this.slaughterMode),
      onOpenNotebook: () => this.openNotebook(),
      onChangeSpeed: (direction) => this.stepSpeed(direction),
      onTogglePause: () => !this.inLastChance && this.setPaused(!clock.paused),
      onOpenNews: () => this.openNews(),
      onSave: () => this.saveGame(),
      onMenu: () => this.backToMenu(),
      onOpenHelp: () => {
        this.animalPopup.dismiss();
        this.setSlaughterMode(false);
        this.setPlacingFood(null);
        this.setFenceMode(false);
        this.market.close();
        this.help.toggle();
      },
    });
    this.help = new HelpPanel(this, this.rng.seed);
    // this farm's seed, small, just left of the save button (right-aligned to a point left of it, so it never reaches it)
    const clayLook = currentDesign() === 'clay';
    this.add
      .text(GAME_WIDTH - 69 - 19 - 6, GAME_HEIGHT - 30, L(`Seed: ${this.rng.seed}`, `Сид: ${this.rng.seed}`), {
        fontFamily: clayLook ? "'Patrick Hand', 'Comic Sans MS', cursive" : 'Arial, sans-serif',
        fontSize: clayLook ? '13px' : '11px',
        color: clayLook ? '#4a2c20' : '#3e3632',
      })
      .setShadow(0, 0, 'rgba(255, 250, 240, 0.9)', 4, false, true)
      .setOrigin(1, 0.5)
      .setAlpha(0.85)
      .setDepth(HUD_DEPTH);
    // Ctrl+S (⌘S) saves the game instead of the web page.
    this.input.keyboard?.on('keydown-S', (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      this.saveGame();
    });
    // L opens the DNA lab (or closes it), A the analyst's office.
    this.input.keyboard?.on('keydown-L', (e: KeyboardEvent) => {
      if (!plainKey(e) || !this.hotkeysAllowed()) return;
      const was = this.sequencingRecords.isOpen;
      for (const w of this.windows()) if (w.isOpen) w.close();
      if (!was) this.openRecords();
    });
    this.input.keyboard?.on('keydown-A', (e: KeyboardEvent) => {
      if (!plainKey(e) || !this.hotkeysAllowed()) return;
      const was = this.officeWindow.isOpen;
      for (const w of this.windows()) if (w.isOpen) w.close();
      if (!was) this.openOffice();
    });
    // M opens the market (or closes it).
    this.input.keyboard?.on(`keydown-${HOTKEYS.market.key}`, (e: KeyboardEvent) => {
      if (!plainKey(e) || this.cardKey(HOTKEYS.market.key)) return;
      if (!this.hotkeysAllowed()) return;
      const was = this.market.isOpen;
      for (const w of this.windows()) if (w.isOpen) w.close();
      if (!was) this.openMarket('animals');
    });
    // Space toggles pause.
    this.input.keyboard?.on('keydown-SPACE', () => !this.showdown && !this.inLastChance && this.setPaused(!clock.paused));
    this.setGameSpeed(1);
    this.market = new MarketWindow(this, {
      nameOf: (id) => this.nameOf(id),
      coins: () => this.coins,
      onSell: (products, x, y) => this.sell(products, x, y),
      onProductsChange: (products) => {
        this.achievements.storage(products);
        this.hud.setMilk(products.filter((p) => p.kind === 'milk').length);
        this.hud.setMeat(products.filter((p) => p.kind === 'meat').length);
      },
      // the shaman's milk: marked in storage while he waits for it
      marked: (p) => this.farmEvents?.current?.status === 'running' && (this.farmEvents.current.delivery?.wants(p) ?? false),
      markedNote: () => (this.farmEvents?.current?.status === 'running' && this.farmEvents.current.delivery ? L('gold = for the shaman', 'золотые — для шамана') : null),
      // auto-sell: the coins come out just under the product's counter in the top bar
      autoSoldAt: (p) => {
        const icon = p.kind === 'milk' ? this.hud.milkIcon : this.hud.meatIcon;
        return { x: icon.x, y: icon.y + 44 };
      },
      animals: {
        offers: () => this.offers,
        daysUntilNewOffers: () => OFFER_DAYS - ((dateAt(this.gameTime).day - 1) % OFFER_DAYS),
        onBuy: (offer) => this.buyAnimal(offer),
        // the breed comes from the genes alone (average luck), so it tells what the animal passes on
        breed: (offer) => breedOf(this.genetics.express(offer.genotype), offer.id),
        nameTaken: (name, animal) => this.nameTaken(name, animal),
      },
      workers: {
        workers: () => this.workers.map((w) => ({ id: w.id, name: w.workerName, keepsRecords: w.keepsRecords, feeds: w.feeds, salary: this.salaryOf(w) })),
        nextPayday: () => this.nextPaydayText(),
        hiringCost: () => this.hiringCost(),
        onHire: () => this.hireWorker(),
        onTeachRecords: (id) => this.teachRecords(id),
        onTeachFeeding: (id) => this.teachFeeding(id),
        onFire: (id) => this.fireWorker(id),
        analyst: () => this.analyst?.name ?? null,
        analystHiringCost: () => this.hiringCost(ANALYST_SALARY),
        onHireAnalyst: () => this.hireAnalyst(),
        onFireAnalyst: () => this.fireAnalyst(),
      },
    });
    this.hud.setCoins(this.coins);
    this.hud.setHayPrice(this.hayPrice);
    marketRules.reset();
    this.farmEvents = new FarmEvents(
      {
        herd: () => this.animals,
        genetics: this.genetics,
        pay: (amount) => this.addCoins(amount, 'events'),
        coins: () => this.coins,
        announce: (ev) => {
          const ends = formatDate(dateAt((ev.endDay - 1) * DAY_LENGTH_MS));
          this.addNews(`${ev.title}: ${ev.goal.replace(/<[^>]+>/g, '')} ${L(`Ends on ${ends}.`, `Завершится ${ends}.`)}`);
          this.newsPanel.announce(ev);
          this.replaceBannedOffers();
        },
        report: (text) => {
          this.addNews(text);
          this.floatText(this.hud.bounds('news')!.centerX, 80, text, '#e1bfa8', 15);
        },
        sendAway: (animals) => {
          for (const a of animals) this.removeAnimal(a);
          const names = animals.map((a) => a.label).join(', ');
          this.addNews(L(`${names} left the farm.`, animals.length === 1 ? `${names} покидает ферму.` : `${names} покидают ферму.`));
        },
        giveCows: (names) => {
          // grown-up cows like the market's (any coat), arriving at the right-hand side of the pasture
          const r = this.pastureRoam;
          for (const name of names) {
            const genotype = this.genetics.randomGenotype(this.rng);
            const cow = this.addAnimal(r.right - Phaser.Math.Between(0, 60), Phaser.Math.Between(r.top, r.bottom), 'female', genotype, false, undefined, undefined, this.rng.int(OFFER_AGE_DAYS.min, OFFER_AGE_DAYS.max));
            cow.setNickname(name);
          }
        },
        milkFrom: (coat) =>
          this.market.stock.filter(
            (p) => p.kind === 'milk' && (this.animals.find((a) => a.id === p.producerId)?.phenotype.coatColor ?? this.formerCoats.get(p.producerId)) === coat,
          ),
        useUp: (cartons) => this.market.remove(cartons as Product[]),
        monthlyRent: () => this.rentFor(this.today),
        dateOf: (day) => formatDate(dateAt((day - 1) * DAY_LENGTH_MS)),
        forceFinal: () => this.forcedFinal(),
      },
      this.rng.seed,
    );
    const newsPictures = new HelpPictures(this);
    this.newsPanel = new NewsPanel(this, {
      icon: (key, width) => newsPictures.icon(key, width),
      event: () => this.farmEvents.current ?? this.farmEvents.history.find((e) => e.year === FarmEvents.yearOf(this.today)) ?? null,
      history: () => this.farmEvents.history,
      rent: () => this.rentInfo(),
      log: () => this.newsLog.map((n) => ({ date: formatDate(dateAt((n.day - 1) * DAY_LENGTH_MS)), text: n.text })),
      dateOf: (day) => formatDate(dateAt((day - 1) * DAY_LENGTH_MS)),
      today: () => this.today,
      coins: () => this.coins,
      animals: () => this.animals,
      portrait: (a) => this.portraitOf(a),
      enter: (animals) => {
        const r = this.farmEvents.enter(animals);
        this.hud.setCoins(this.coins);
        return r;
      },
      deliver: () => this.farmEvents.deliver(),
      payRent: () => this.tryPayRent(),
      final: () => {
        const fe = this.farmEvents;
        return {
          fee: fe.finalFee,
          tries: fe.finalTries,
          champion: fe.champion,
          forcedOn: fe.finalDay === null ? null : formatDate(dateAt((fe.finalDay - 1) * DAY_LENGTH_MS)),
          nominee: fe.nominee,
          cows: this.finalCandidates(),
          goldName: fe.gold.name,
        };
      },
      nominate: (id) => (this.farmEvents.nominee = id),
      enterFinal: (id) => {
        const cow = this.animals.find((a) => a.id === id);
        if (!cow) return L('Choose a cow first.', 'Сначала выберите корову.');
        if (this.coins < this.farmEvents.finalFee)
          return L(`The entry fee is ${this.farmEvents.finalFee} coins — you don't have enough.`, `Взнос за участие — ${coins(this.farmEvents.finalFee)}, а у вас столько нет.`);
        this.newsPanel.close();
        this.runFinal(cow, false);
        return null;
      },
    });
    this.stillbornTab = new StillbornTab({
      crossings: () => this.crossings,
      name: (id) => this.displayName(id),
      bases: (id, locus) => this.allRecords().find((r) => r.animalId === id)?.loci[locus] ?? null,
      sequenced: () => this.allRecords(),
      dateOf: (day) => formatDate(dateAt((day - 1) * DAY_LENGTH_MS)),
      guesses: this.geneGuesses,
      hasAnalyst: () => this.analyst !== null,
      mode: 'notebook',
    });
    this.officeStillborns = new StillbornTab({
      crossings: () => this.crossings,
      name: (id) => this.displayName(id),
      bases: (id, locus) => this.allRecords().find((r) => r.animalId === id)?.loci[locus] ?? null,
      sequenced: () => this.allRecords(),
      dateOf: (day) => formatDate(dateAt((day - 1) * DAY_LENGTH_MS)),
      guesses: this.geneGuesses,
      hasAnalyst: () => this.analyst !== null,
      mode: 'office',
    });
    this.officeWindow = new OfficeWindow(this, {
      records: () => this.allRecords(),
      traits: () => this.observedTraits(),
      nameOf: (id) => this.displayName(id).replace(/ †$/, ''),
      published: () => new Set(this.publications.filter((p) => p.correct).map((p) => p.locus)),
      drafts: this.guessDrafts,
      stillborns: this.officeStillborns,
      analyst: () => this.analyst?.name ?? null,
      hiringCost: () => this.hiringCost(ANALYST_SALARY),
      onHire: () => this.hireAnalyst(),
    });
    this.notebook = new Notebook(
      this,
      () => this.breedingHistory(),
      this.geneGuesses,
      () => this.workerNotes(),
      {
        publications: () => this.publications,
        publish: (locus) => this.publishPaper(locus),
      },
      new FinancesTab({
        ledger: this.ledger,
        today: () => this.today,
        monthLabel: (n) => this.monthLabel(n),
      }),
      this.stillbornTab,
      new StatsView(this.statsOptions()),
    );
    this.statsWindow = new StatsWindow(this, { ...this.statsOptions(), summary: () => this.endSummary() });
    this.toast = new Toast(this);
    this.achievementToast = new AchievementToast(this);
    const stopToasts = onAchievement((a) => this.achievementToast.show(a));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, stopToasts);
    this.ledger.onChange(() => this.notebook.refreshFinances());
    this.animalPopup = new AnimalPopup(this, {
      records: (animal) => this.animalRecords(animal),
      nameTaken: (name, animal) => this.nameTaken(name, animal),
      toCorral: (animal) => this.sendToCorral(animal),
      sequence: (animal) => this.requestSequencing(animal),
    });
    this.sequencingDialog = new SequencingDialog(this, {
      coins: () => this.coins,
      knownLoci: (animal) => this.knownLoci(animal.id),
      onConfirm: (animal, loci) => this.startSequencing(animal, loci),
      guesses: this.geneGuesses,
    });
    this.modeBanner = this.add
      .text(PASTURE.x + PASTURE.width / 2, 58, '', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '15px',
        color: '#faf6ed',
        fontStyle: 'bold',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setDepth(HUD_DEPTH)
      .setVisible(false);
    // while marking feeding spots on a phone (no Esc key), tapping the banner is "done"
    this.modeBanner.on('pointerdown', () => this.feedSpotMode && this.setFeedSpotMode(false));
    // a brown felt strip with cream words, like the hover notes
    this.feedHint = this.add
      .text(
        PASTURE.x + PASTURE.width / 2,
        GAME_HEIGHT - 6,
        TOUCH
          ? L(
              'Long press: mark a feeding spot (again to remove it) · a milk collector taught to feed keeps hay on empty spots near her',
              'Долгое нажатие — отметить место кормёжки (ещё одно долгое нажатие убирает) · обученная доярка кладёт сено на пустые места рядом с собой',
            )
          : L(
              'Shift+click: mark a feeding spot (again to remove it) · a milk collector taught to feed keeps hay on empty spots near her',
              'Shift+ЛКМ — отметить место кормёжки (повторное нажатие Shift+ЛКМ убирает) · обученная доярка кладёт сено на пустые места рядом с собой',
            ),
        { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '12px', color: '#f9dfbc', fontStyle: 'bold', backgroundColor: '#684036', padding: { x: 10, y: 4 }, align: 'center', wordWrap: { width: PASTURE.width - 20 } },
      )
      .setOrigin(0.5, 1)
      .setDepth(HUD_DEPTH)
      .setVisible(false);
    this.rentNotice = new RentNotice(this, () => this.openNews());
    // + / − keys change the game speed too.
    for (const key of ['PLUS', 'NUMPAD_ADD']) this.input.keyboard?.on(`keydown-${key}`, () => this.stepSpeed(1));
    for (const key of ['MINUS', 'NUMPAD_SUBTRACT']) this.input.keyboard?.on(`keydown-${key}`, () => this.stepSpeed(-1));
    // Hotkeys: X = slaughter axe, B = draw fences, F = feed (put down hay), R = rename the selected animal.
    this.input.keyboard?.on(`keydown-${HOTKEYS.slaughter.key}`, (e: KeyboardEvent) => plainKey(e) && !this.cardKey(HOTKEYS.slaughter.key) && this.setSlaughterMode(!this.slaughterMode));
    this.input.keyboard?.on(`keydown-${HOTKEYS.fence.key}`, (e: KeyboardEvent) => plainKey(e) && !this.cardKey(HOTKEYS.fence.key) && this.setFenceMode(!this.fenceMode));
    // N: the notebook, P: the farm news (open or close, like M, L and A)
    this.input.keyboard?.on(`keydown-${HOTKEYS.notebook.key}`, (e: KeyboardEvent) => {
      if (!plainKey(e) || this.cardKey(HOTKEYS.notebook.key)) return;
      if (!this.hotkeysAllowed()) return;
      const was = this.notebook.isOpen;
      for (const w of this.windows()) if (w.isOpen) w.close();
      if (!was) this.openNotebook();
    });
    this.input.keyboard?.on(`keydown-${HOTKEYS.news.key}`, (e: KeyboardEvent) => {
      if (!plainKey(e) || this.cardKey(HOTKEYS.news.key)) return;
      if (!this.hotkeysAllowed()) return;
      const was = this.newsPanel.isOpen;
      for (const w of this.windows()) if (w.isOpen) w.close();
      if (!was) this.openNews();
    });
    this.input.keyboard?.on(`keydown-${HOTKEYS.food.key}`, (e: KeyboardEvent) => plainKey(e) && !this.cardKey(HOTKEYS.food.key) && this.quickFeed());
    this.input.keyboard?.on(`keydown-${HOTKEYS.corral.key}`, (e: KeyboardEvent) => {
      if (plainKey(e) && this.animalPopup.showingMenu) this.animalPopup.sendToCorral();
    });
    this.input.keyboard?.on(`keydown-${HOTKEYS.sequence.key}`, (e: KeyboardEvent) => {
      if (plainKey(e) && this.animalPopup.showingMenu) this.animalPopup.sequence();
    });
    this.input.keyboard?.on(`keydown-${HOTKEYS.rename.key}`, (e: KeyboardEvent) => {
      if (!plainKey(e)) return;
      if (this.animalPopup.showingMenu) this.animalPopup.startRename();
    });
    // Esc closes whichever window is open (one per press); with none open, it drops the current tool.
    // It listens on the whole page, so it works wherever the keyboard focus is.
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !this.scene.isActive()) return;
      // a box that answers Esc itself (e.g. renaming in the DNA lab: Esc cancels the new name)
      if (e.target instanceof HTMLElement && e.target.closest('[data-own-escape]')) return;
      // the final "farm lost" note can't be closed
      if (this.newsPanel.isFinal) return;
      // the rent's last chance ends only with the ✕ (a stray Esc would lose the farm)
      if (this.inLastChance) return;
      const open = this.windows().find((w) => w.isOpen);
      if (open) open.close();
      else {
        this.setSlaughterMode(false);
        this.setPlacingFood(null);
        this.setFenceMode(false);
        this.setFeedSpotMode(false);
      }
    };
    // capture phase: before the windows' own handlers, which would stop the key from reaching the page
    document.addEventListener('keydown', onEscape, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => document.removeEventListener('keydown', onEscape, true));
    // Fence tool: press-drag-release builds a fence; a click without dragging removes one.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.fenceMode || !p.leftButtonDown() || !this.pastureArea.contains(p.worldX, p.worldY)) return;
      this.fenceStart = this.fences.snap(p.worldX, p.worldY);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.fenceStart) return;
      this.fences.showPreview(this.fences.fit(this.fenceStart, this.fences.snap(p.worldX, p.worldY)));
    });
    const finishFence = (p: Phaser.Input.Pointer) => {
      const start = this.fenceStart;
      if (!start) return;
      this.fenceStart = null;
      this.fences.showPreview(null);
      if (p.getDistance() < 6) {
        this.fences.removeNear(p.worldX, p.worldY);
        return;
      }
      const f = this.fences.fit(start, this.fences.snap(p.worldX, p.worldY));
      this.fences.add(f.x1, f.y1, f.x2, f.y2);
    };
    // Releasing outside the game area counts too (the end is clamped into the pasture).
    this.input.on('pointerup', finishFence);
    this.input.on('pointerupoutside', finishFence);
    // Clicks on the field: put down food in placing mode.
    // On a phone a tap waits to see whether it becomes a long press (a feeding spot): hay goes down when the finger
    // lifts; held still for LONG_PRESS_MS, it marks (or unmarks) a feeding spot instead; moved away, nothing.
    let press: { id: number; x: number; y: number; timer: number } | null = null;
    const cancelPress = () => {
      if (press) window.clearTimeout(press.timer);
      press = null;
    };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.placingFood || !p.leftButtonDown()) return;
      // Shift+click marks (or unmarks) a feeding spot that a feeding worker keeps in hay
      if ((p.event as MouseEvent).shiftKey) this.toggleFeedSpot(p.worldX, p.worldY);
      else if (p.wasTouch) {
        cancelPress();
        const at = { id: p.id, x: p.worldX, y: p.worldY };
        press = {
          ...at,
          timer: window.setTimeout(() => {
            press = null;
            if (!this.placingFood) return;
            navigator.vibrate?.(25);
            this.toggleFeedSpot(at.x, at.y);
          }, LONG_PRESS_MS),
        };
      } else this.placeFoodAt(p.worldX, p.worldY);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (press && p.id === press.id && Phaser.Math.Distance.Between(p.worldX, p.worldY, press.x, press.y) > 12) cancelPress();
    });
    const endPress = (p: Phaser.Input.Pointer) => {
      if (!press || p.id !== press.id) return;
      const { x, y } = press;
      cancelPress();
      if (this.placingFood) this.placeFoodAt(x, y);
    };
    this.input.on('pointerup', endPress);
    this.input.on('pointerupoutside', () => cancelPress());
    // Right-click cancels fence drawing (including a fence being dragged), slaughter and putting down hay, like Esc.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!p.rightButtonDown()) return;
      if (this.fenceMode) {
        this.fenceStart = null;
        this.fences.showPreview(null);
        this.setFenceMode(false);
      }
      if (this.placingFood) this.setPlacingFood(null);
      if (this.slaughterMode) this.setSlaughterMode(false);
    });
    // Clicking anywhere else saves what was typed and closes the animal popup.
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const target = this.animalPopup.target;
      if (target && !over.includes(target)) this.animalPopup.dismiss();
    });
    // Feeding-spot mode: a click on the pasture marks a spot there, or removes the one under the pointer (not a click on
    // a milk collector, nor on the banner, which on a phone ends the mode).
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!this.feedSpotMode || !p.leftButtonDown() || over.includes(this.modeBanner) || over.some((o) => o instanceof Worker)) return;
      if (this.pastureArea.contains(p.worldX, p.worldY)) this.toggleFeedSpot(p.worldX, p.worldY);
    });
    this.statusBars = this.add.graphics().setDepth(HUD_DEPTH - 20);
    // feeding spots lie on the ground: above the field and fences, under the hay piles (-700…) and the animals
    this.feedSpotLayer = this.add.graphics().setDepth(-750);
    this.drawFeedSpots();
    this.setUpDragging();

    if (this.saved) this.loadGame(this.saved);
    else this.startNewFarm();
    this.applySeason(dateAt(this.gameTime));
    // the rooster on the lab's roof (feet on the ridge's peak): sleeps 3 months, wakes up with a tip
    const clayLab = currentDesign() === 'clay';
    this.rooster = new Rooster(
      this,
      clayLab ? 794 : 793,
      clayLab ? 338 : 349,
      SEQUENCER.y + SEQUENCER.height / 2 + 1,
      this.rng.seed,
      () => dateAt(this.gameTime).day,
      this.saved?.rooster,
      // one-time tips, each told once per game the first time he talks while it applies
      () => {
        const alive = this.animals.filter((a) => !a.dead);
        const tips: UrgentTip[] = [];
        // from Year 2 on, a farm with too few animals
        if (dateAt(this.gameTime).year >= 2 && alive.length < FEW_ANIMALS) tips.push({ id: 'fewAnimals', text: FEW_ANIMALS_TIP });
        // more than MANY_BULLS bulls (calves included)
        if (alive.filter((a) => a.sex === 'male').length > MANY_BULLS) tips.push({ id: 'manyBulls', text: MANY_BULLS_TIP });
        // a milk collector and/or the data analyst, with fewer than FEW_ANIMALS animals
        if ((this.workers.length > 0 || this.analyst !== null) && alive.length < FEW_ANIMALS) tips.push({ id: 'costlyStaff', text: COSTLY_STAFF_TIP });
        // more than BIG_HERD animals
        if (alive.length > BIG_HERD) tips.push({ id: 'bigHerd', text: BIG_HERD_TIP });
        // after the 3rd year of play (not on the B.Sc. level: every position's function is known there)
        if (dateAt(this.gameTime).year >= LATE_GAME_YEAR && difficulty() !== 'bsc') tips.push({ id: 'notAllGenes', text: NOT_ALL_GENES_TIP });
        return tips;
      },
    );
    this.rooster.onTip = (id) => this.achievements.tips([id]);
    if (this.saved) this.achievementsSoFar();
    this.geneGuesses.onChange(() => this.achievements.guesses(difficulty(), this.geneGuesses.all()));

    // `import.meta.env.DEV` is false in production builds, so the debug module
    // is dropped from the bundle entirely, not just switched off.
    if (import.meta.env.DEV && DEBUG_TOOLS) {
      void import('../debug/DebugTools').then((m) => {
        this.debug = new m.DebugTools(this, this.genetics, this.rng.seed);
      });
    }
  }

  /**
   * A loaded game may have done already what some achievements ask (saved before there were achievements, or the
   * browser's record of them was cleared since): look once.
   */
  private achievementsSoFar(): void {
    const t = this.achievements;
    t.sequenced(this.sequenceRecords.length);
    t.papers(this.publications);
    t.stillborn(this.crossings.filter((c) => c.stillborn).length);
    const calves = new Map<number, number>();
    for (const c of this.crossings) if (c.calf !== null) calves.set(c.father, (calves.get(c.father) ?? 0) + 1);
    t.sireCalves(Math.max(0, ...calves.values()));
    for (const a of this.animals) {
      if (a.parents) t.bredAnimal(a);
      if (a.parents && a.isAdult) t.grownUp(a);
    }
    t.herd(this.animals);
    t.guesses(difficulty(), this.geneGuesses.all());
    if (this.rooster) t.tips(toldTips(this.rng.seed, this.rooster.state.tipsShown, difficulty()));
    t.finalSoFar(this.farmEvents.champion, this.farmEvents.finalTries, difficulty());
  }

  /** A fresh farm: no animals (or the tutorial's small herd). */
  private startNewFarm(): void {
    // A normal farm starts with one random cow and one random bull (like any on the market; the rest is bought there);
    // the tutorial needs a small herd.
    const founders: Sex[] = this.tutorialMode
      ? [...Array<Sex>(STARTING_COWS).fill('female'), ...Array<Sex>(STARTING_BULLS).fill('male')]
      : ['female', 'male'];
    const genotypes = founders.map(() => this.genetics.randomGenotype(this.rng));
    // The tutorial's herd has every lethal allele somewhere, so calf losses (and each lethal gene) turn up in it.
    for (const locus of this.tutorialMode ? this.genetics.lethalLoci : []) {
      if (!genotypes.some((g) => this.genetics.lethalCopies(g, locus) > 0)) {
        const k = this.rng.int(0, genotypes.length - 1);
        genotypes[k] = this.genetics.makeCarrier(genotypes[k], locus, this.rng);
      }
    }
    founders.forEach((sex, k) => {
      const p = this.pastureRoam.getRandomPoint();
      this.addAnimal(p.x, p.y, sex, genotypes[k], false, undefined, undefined, this.rng.int(STARTING_AGE_DAYS.min, STARTING_AGE_DAYS.max));
    });

    if (this.tutorialMode) {
      this.startTutorial(this.tutorialPart);
      return;
    }
    this.addNews(
      L(
        `You start with one cow and one bull. To grow your herd faster, open the market (click your coins in the top bar): new animals arrive every ${OFFER_DAYS} days.`,
        `У вас есть одна корова и один бык. Чтобы стадо росло быстрее, откройте рынок (нажмите на монеты в верхней панели): новые животные появляются каждые ${count(OFFER_DAYS, '', '', 'день', 'дня', 'дней')}.`,
      ),
      true,
    );
    if (difficulty() === 'bsc') {
      this.addNews(
        L(
          'B.Sc.: what every gene affects is already in your notebook (Gene guesses). Work out the effects of the alleles (versions of the gene).',
          'Бакалавр: на что влияет каждый ген, уже записано в блокноте (Догадки о генах). Выясните эффекты аллелей (вариантов гена).',
        ),
        true,
      );
    }
    if (difficulty() === 'msc') {
      this.setReferences(referenceHerd(this.genetics, this.rng.seed));
      this.addNews(
        L(
          "M.Sc.: your supervisor shared the records of the 10 best animals of the institute's herd. Their DNA and traits are in the DNA lab, marked with the institute's picture.",
          'Магистр: научный руководитель поделился данными о 10 лучших животных института. Их ДНК и признаки — в ДНК-лаборатории, отмечены значком института.',
        ),
        true,
      );
    }
    this.showWelcomePaper();
  }

  /**
   * The newspaper's first issue, in front of the player when a new game starts (the game waits until it is closed):
   * the goal (and that the announced championship is a single try), the rent, and what the level gives.
   */
  private showWelcomePaper(): void {
    const level = difficulty();
    const levelText = {
      bsc: L(
        "What every gene affects is already written in your notebook (the Gene guesses tab). All that's left is to work out the effects of the alleles (versions of the gene).",
        'На что влияет каждый ген, уже записано в блокноте (вкладка «Догадки о генах»). Осталось только выяснить эффекты аллелей (вариантов гена).',
      ),
      msc: L(
        "Your supervisor shared the records of the institute's 10 best animals: their DNA and traits are already in the DNA lab (marked with the institute's picture). You don't own these animals — only their data.",
        'Научный руководитель поделился данными о 10 лучших животных института: их ДНК и признаки уже в ДНК-лаборатории (отмечены значком института). Самих животных у вас нет — только данные.',
      ),
      phd: L(
        'Nothing is known in advance: which genes do what, and which of their alleles are better, you find out yourself.',
        'Заранее ничего не известно: какие гены за что отвечают и какие их аллели лучше, вы выясняете сами.',
      ),
    }[level];
    this.setPaused(true);
    this.newsPanel.welcome(
      {
        date: formatDate(dateAt(this.gameTime)),
        story: [
          L(
            'You have rented a farm. Your goal: breed a cow that beats the reigning queen in every category of the most ' +
              'prestigious international <b>Super-Cow Championship</b>. To get there, work out which genes control which traits, ' +
              'and breed the animals with the best genes. You can test your cow at the championship any time here, in the ' +
              `newspaper, for a modest fee of ${FINAL_FEE} coins, to begin with. But once the championship is announced, you will ` +
              'have only one try.',
            'Вы взяли в аренду ферму. Ваша цель — вывести корову, которая обойдёт нынешнюю мисс «Пластилиновая Корова» во всех ' +
              'категориях престижнейшего международного <b>конкурса «Пластилиновая Корова»</b>. Для этого выясните, какие гены ' +
              'отвечают за какие признаки, и скрещивайте животных с лучшими генами. Протестировать корову на конкурс можно в любой ' +
              `момент здесь, в газете, за скромную плату в ${coins(FINAL_FEE)}, для начала. Но когда конкурс будет объявлен, ` +
              'у вас будет лишь одна попытка.',
          ),
          L(
            "Breeding is all very well, but don't forget the farm! Rent is due on the 1st of every month, and it goes up every " +
              "year. Don't let those scoundrels in black top hats take your farm for unpaid rent.",
            'Селекция селекцией, но не забывайте и о хозяйстве! 1-го числа каждого месяца нужно платить аренду, и каждый год ' +
              'аренда растёт. Не дайте этим мерзавцам в чёрных цилиндрах забрать вашу ферму за неуплату.',
          ),
        ],
        sections: [
          { title: L(`Your level: ${difficultyLabel(level)}`, `Ваш уровень: ${difficultyLabel(level)}`), html: `<p>${levelText}</p>` },
        ],
      },
      () => this.setPaused(false),
    );
  }

  /** Sets the M.Sc. level's reference animals (from a new farm or a save) and their DNA lab records. */
  private setReferences(list: readonly ReferenceAnimal[]): void {
    this.references = list;
    this.referenceRecords = list.map((r) => ({
      no: 0,
      animalId: r.id,
      sex: r.sex,
      coat: r.phenotype.coatColor,
      size: r.phenotype.bodySize,
      loci: r.genotype[0].map((b, i) => [b, r.genotype[1][i]] as const),
      updated: 0,
    }));
  }

  /** What the DNA lab and the analyst work from: the farm's sequenced animals, and the M.Sc. level's reference animals. */
  private allRecords(): readonly SequenceRecord[] {
    return this.referenceRecords.length ? [...this.sequenceRecords, ...this.referenceRecords] : this.sequenceRecords;
  }

  // --- Saving and loading --------------------------------------------------

  /** Why the game can't be saved right now, or null if it can. */
  private cannotSave(): string | null {
    // nothing on a tutorial farm is saved (not even after its last card): it would replace the player's real game
    if (this.tutorial || this.tutorialMode) return L('Nothing is saved in the tutorial.', 'В обучении игра не сохраняется.');
    if (this.gameOver) return L('The farm is lost — nothing to save.', 'Ферма потеряна — сохранять нечего.');
    if (this.matingInProgress) return L('Wait until the mating is over to save.', 'Дождитесь конца случки, чтобы сохраниться.');
    return null;
  }

  /** Real time (ms since 1970) of the last save, manual or automatic: the next autosave is AUTOSAVE_MS later. */
  private lastSaveAt = 0;

  /** Every AUTOSAVE_MS of real play, saves into the autosave slot (as soon as saving is possible). */
  private autosave(): void {
    if (Date.now() - this.lastSaveAt < AUTOSAVE_MS || this.cannotSave()) return;
    this.lastSaveAt = Date.now();
    const error = writeSave(this.saveData(), 'auto');
    const at = { x: this.hud.bounds('save')!.centerX, y: 80 };
    if (error) this.floatText(at.x, at.y, L(`Autosave failed: ${error}`, `Автосохранение не удалось: ${error}`), '#faf6ed', 14);
    else this.floatText(at.x, at.y, L('Autosaved', 'Автосохранено'), '#faf6ed', 13);
  }

  /**
   * Back to the main menu. The game is saved into the autosave slot first, so
   * Continue picks it up; if it can't be saved right now, asks before leaving.
   */
  private backToMenu(): void {
    // the tutorial is never saved: straight back, without asking
    if (this.tutorialMode) return window.location.reload();
    const why = this.cannotSave();
    if (why && !this.gameOver) {
      if (!window.confirm(`${why}\n\n${L('Go back to the main menu anyway? Progress since your last save will be lost.', 'Всё равно выйти в главное меню? Всё, что было после последнего сохранения, пропадёт.')}`)) return;
    } else if (!why) {
      const error = writeSave(this.saveData(), 'auto');
      if (error && !window.confirm(L(`Could not save the game (${error}).\n\nGo back to the main menu anyway?`, `Не удалось сохранить игру (${error}).\n\nВсё равно выйти в главное меню?`))) return;
    }
    // A fresh start is the safest way back to the menu (the game keeps a lot of state).
    window.location.reload();
  }

  /** Saves the game in the browser (one save; a new one replaces it). */
  saveGame(): void {
    const why = this.cannotSave();
    const at = { x: this.hud.bounds('save')!.centerX, y: 80 };
    if (why) {
      this.floatText(at.x, at.y, why, '#faf6ed', 15);
      return;
    }
    const date = dateAt(this.gameTime);
    const error = writeSave(this.saveData());
    if (!error) this.lastSaveAt = Date.now();
    if (error) this.floatText(at.x, at.y, L(`Could not save: ${error}`, `Не удалось сохранить: ${error}`), '#faf6ed', 15);
    else this.floatText(at.x, at.y, L(`Game saved (${formatDate(date)})`, `Игра сохранена (${formatDate(date)})`), '#faf6ed', 16);
  }

  /** Everything about this game as plain data. */
  private saveData(): SaveData {
    const date = dateAt(this.gameTime);
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      day: date.day,
      date: formatDate(date),
      seed: this.rng.seed,
      start: startDate(),
      rngState: this.rng.getState(),
      gameTime: this.gameTime,
      coins: this.coins,
      counters: {
        animal: this.nextAnimalId,
        offer: this.nextOfferId,
        worker: this.nextWorkerId,
        product: productIds.next,
        sequencing: this.sequencingUpdates,
        calves: this.calvesBorn,
      },
      animals: this.animals.map((a) => {
        // Animals in the corral (or being moved) are saved where they last stood in the pasture.
        const inPasture = a.area === 'pasture' && this.pastureArea.contains(a.x, a.y);
        const pos = inPasture ? { x: a.x, y: a.y } : a.lastPasturePos;
        return {
          id: a.id,
          sex: a.sex,
          genotype: a.genotype,
          phenotype: a.phenotype,
          parents: a.parents,
          x: pos.x,
          y: pos.y,
          area: 'pasture',
          ageMs: a.ageMs,
          lifespanMs: a.lifespanMs,
          life: a.lifeState,
        };
      }),
      former: {
        names: [...this.formerNames],
        sexes: [...this.formerSexes],
        coats: [...this.formerCoats],
        meatQuality: [...this.meatQualitySeen],
      },
      offers: this.offers,
      workers: this.workers.map((w) => ({ id: w.id, name: w.workerName, keepsRecords: w.keepsRecords, feeds: w.feeds, x: w.x, y: w.y })),
      feedSpots: this.feedSpots.map((s) => ({ x: s.x, y: s.y })),
      graves: this.graves.saved,
      analyst: this.analyst?.name ?? null,
      sequencer: this.sequencer.saved,
      sequenceRecords: this.sequenceRecords,
      guesses: this.geneGuesses.all().map((g) => ({ ...g, effects: { ...g.effects }, alleles: { ...g.alleles } })),
      guessDrafts: this.guessDrafts.export(),
      crossings: this.crossings,
      stillbornGuesses: this.officeStillborns.export(),
      milkRecords: this.milkRecords.all(),
      products: [...this.market.stock],
      autoSell: this.market.autoSell,
      bottles: (this.bottles.getChildren() as MilkBottle[]).filter((b) => b.active).map((b) => ({ x: b.x, y: b.y, milk: b.milk })),
      food: this.foodPiles.filter((p) => p.active && !p.isEmpty).map((p) => ({ x: p.x, y: p.y, area: p.area, remaining: p.remaining })),
      fences: [...this.fences.all],
      notes: this.notebook.text,
      publications: this.publications,
      news: this.newsLog,
      ledger: this.ledger.export(),
      herdStats: this.herdStats.save(),
      events: this.farmEvents.save(),
      calendar: {
        paidMonth: this.paidMonth,
        hayPrice: this.shownHayPrice,
        rentPaidMonth: this.rentPaidMonth,
        rentOverdue: this.rentOverdue,
      },
      rooster: this.rooster?.state,
      difficulty: savedLevel(),
      ...(this.references.length ? { references: this.references } : {}),
      tally: this.achievements.tally,
    };
  }

  /** Puts a saved game back (called from `create`, once everything is built). */
  private loadGame(s: SaveData): void {
    this.gameTime = s.gameTime;
    this.coins = s.coins;
    this.nextOfferId = s.counters.offer;
    this.nextWorkerId = s.counters.worker;
    productIds.next = s.counters.product;
    this.sequencingUpdates = s.counters.sequencing;
    this.calvesBorn = s.counters.calves;

    for (const a of s.animals) {
      const animal = this.addAnimal(a.x, a.y, a.sex, a.genotype, a.life.growthMs > 0, a.parents, a.phenotype, a.ageMs / DAY_LENGTH_MS, {
        id: a.id,
        lifespanMs: a.lifespanMs,
      });
      animal.restoreLife(a.life);
    }
    this.nextAnimalId = s.counters.animal;
    for (const [id, name] of s.former.names) this.formerNames.set(id, name);
    for (const [id, sex] of s.former.sexes) this.formerSexes.set(id, sex);
    for (const [id, coat] of s.former.coats) this.formerCoats.set(id, coat);
    for (const [id, q] of s.former.meatQuality) this.meatQualitySeen.set(id, q);

    this.offers = s.offers.map((o) => ({ ...o }));
    // Saves from before the Russian names: give old-named workers a Russian name (collectors a woman's, by their
    // id so each is different; the analyst a man's).
    // a saved worker's name in the current language (a save made in the other language has the same name in the other
    // script); an unknown name gets one from the list
    const russian = (name: string, list: readonly string[], i: number) => {
      const pairs = list === COLLECTOR_NAMES ? [COLLECTOR_NAMES_EN, COLLECTOR_NAMES_RU] : [ANALYST_NAMES_EN, ANALYST_NAMES_RU];
      const at = Math.max(pairs[0].indexOf(name), pairs[1].indexOf(name));
      return list[(at >= 0 ? at : i) % list.length];
    };
    for (const w of s.workers) {
      const worker = this.addWorker(w.x, w.y, w.id, russian(w.name, COLLECTOR_NAMES, w.id - 1));
      worker.keepsRecords = w.keepsRecords;
      worker.feeds = w.feeds ?? false;
    }
    if (s.analyst) this.placeAnalyst(russian(s.analyst, ANALYST_NAMES, this.nextWorkerId));

    this.sequencer.restore(s.sequencer.queue, s.sequencer.progressMs);
    this.sequenceRecords.push(...s.sequenceRecords);
    this.setReferences(s.references ?? []);
    this.markSequenced();
    s.guesses.forEach((guess, i) => this.geneGuesses.set(i, guess));
    this.guessDrafts.import(s.guessDrafts ?? []);
    for (const spot of s.feedSpots ?? []) this.feedSpots.push({ id: this.nextSpotId++, x: spot.x, y: spot.y });
    for (const g of s.graves ?? []) this.graves.add(g);
    // (games saved before predictions were removed still carry them)
    this.crossings.push(...s.crossings.map(({ prediction, ...c }) => ({ ...c })));
    this.officeStillborns.import(s.stillbornGuesses ?? []);
    for (const m of s.milkRecords) this.milkRecords.record(m);
    for (const p of s.products) this.market.add(p);
    // (after the products, so putting them back doesn't sell them)
    this.market.setAutoSell(s.autoSell ?? false, false);
    for (const b of s.bottles) this.bottles.add(new MilkBottle(this, b.x, b.y, b.milk, (bottle) => this.collectMilk(bottle)));
    for (const f of s.food) {
      const pile = new FoodPile(this, f.x, f.y, FOODS[0], f.area);
      if (f.remaining < pile.capacity) pile.consume(pile.capacity - f.remaining);
      this.foodPiles.push(pile);
    }
    for (const f of s.fences) this.fences.add(f.x1, f.y1, f.x2, f.y2);

    this.publications.push(...s.publications);
    this.notebook.restore(s.notes);
    this.newsLog.push(...s.news);
    this.ledger.import(s.ledger);
    if (s.herdStats) this.herdStats.restore(s.herdStats);
    else this.herdStats.startAt(dateAt(s.gameTime).monthsSinceStart + 1);
    this.farmEvents.restore(s.events);
    this.achievements.restore(s.tally, s.ledger.some(([, category, amount]) => category === 'animals' && amount < 0));

    // Older saves counted months as calendar year × 12 + month, with Year 1 starting on 1 April.
    this.paidMonth = s.start || s.calendar.paidMonth === -1 ? s.calendar.paidMonth : s.calendar.paidMonth - 15;
    this.shownHayPrice = s.calendar.hayPrice;
    this.rentPaidMonth = s.calendar.rentPaidMonth;
    this.rentOverdue = s.calendar.rentOverdue;
    // Today was already handled when the game was saved: don't start it again (new offers, payday…).
    const date = dateAt(this.gameTime);
    this.shownDay = date.day;
    this.hud.setDate(date.day, formatDate(date));
    this.hud.setHayPrice(this.hayPrice);
    this.hud.setCoins(this.coins);
    this.sequencingRecords.refresh();
    this.officeWindow.refresh();
    this.notebook.refreshWorkerNotes();
    this.newsPanel.refresh();
    this.floatText(GAME_WIDTH / 2, 120, L(`Welcome back — ${formatDate(date)}`, `С возвращением! ${formatDate(date)}`), '#e1bfa8', 18);
  }

  update(_time: number, delta: number): void {
    const dt = delta * clock.scale;
    this.gameTime += dt;
    this.graves.update(this.gameTime);
    this.sequencer.tick(dt);
    this.rooster?.update(delta);
    this.updateCalendar();
    this.updateRentWarning();
    this.autosave();
    this.achievements.coins(this.coins);
    // real time on a farm (not while the page is hidden; a long frame, as when it comes back, counts as a short one)
    if (!document.hidden) addPlayTime(Math.min(delta, 250));
    this.drawStatusBars();
    this.animalPopup.update();
    this.debug?.update();
    this.tutorial?.update();
  }

  // --- Tutorial -------------------------------------------------------------

  /**
   * The tutorial, in three parts (each can be started alone from the menu, and each offers the next at its end):
   * genetics (how genes work, with simulators and questions), the farm (each step asks the player to do one
   * thing — collect milk, sell it, feed, breed, sequence… — highlights where, and moves on once it's done), and
   * making guesses (worked examples on the previous owner's sequenced herd). Each part ends with the next part
   * or the main menu.
   */
  private startTutorial(part: TutorialPart): void {
    const steps =
      part === 'genetics' ? geneticsSteps(new HelpPictures(this)) : part === 'guessing' ? guessingSteps(this.guessingHost(), new HelpPictures(this)) : this.farmTutorialSteps();
    const next = nextPart(part);
    const partButton = (id: TutorialPart) => {
      const n = TUTORIAL_PARTS.findIndex((t) => t.id === id) + 1;
      return `<button type="button" data-end="part:${id}">${L('Part', 'Часть')} ${n}: ${TUTORIAL_PARTS[n - 1].title} ›</button>`;
    };
    // the farm part shows saving on a card of its own, before the end
    if (part === 'farm') {
      steps.push({
        title: L('Saving your game', 'Сохранение игры'),
        text: L(
          'You can save the game with the button in the bottom-right corner (or <kbd>Ctrl</kbd>+<kbd>S</kbd>). Only the last save is kept.',
          'Сохранить игру можно кнопкой в правом нижнем углу (или <kbd>Ctrl</kbd>+<kbd>S</kbd>). Запоминается только последнее сохранение.',
        ),
        target: () => this.hud.bounds('save'),
      });
    }
    steps.push(
      part === 'genetics'
        ? // the genetics part ends with a choice: either of the other two parts, or the menu
          {
            title: L('End of this part', 'Конец этой части'),
            wide: true,
            text:
              L(
                'The other two parts of the tutorial teach you the interface (part 2) and the guessing techniques (part 3). ' +
                  'Which one do you want to do next?',
                'Две другие части обучения знакомят с интерфейсом (часть 2) и с приёмами разгадывания генов (часть 3). ' +
                  'Какую пройдём дальше?',
              ) +
              `<div class="tutorial__end">${partButton('farm')}${partButton('guessing')}<button type="button" data-end="menu">${L('Main menu', 'Главное меню')}</button></div>`,
          }
        : {
            title: part === 'guessing' ? L('You are ready!', 'Вы готовы!') : L('End of this part', 'Конец этой части'),
            text:
              (part === 'farm'
                ? L(
                    'That\'s the farm. Breed, watch the calves, sequence, and work out what each DNA position does. ' +
                      'Next: working out what DNA positions do.',
                    'Вот и вся ферма. Скрещивайте коров с быками, следите за телятами, секвенируйте и выясняйте, за что отвечает каждая позиция в геноме. ' +
                      'Дальше: как это выяснять.',
                  )
                : L(
                    'That\'s everything: breed, measure, sequence, ask the analyst, and write down what you find. Breed the best cow ' +
                      'and beat the current queen of the Super-Cow Championship! Good luck!',
                    'Вот и всё: скрещивайте, измеряйте, секвенируйте, спрашивайте аналитика и записывайте находки. Выведите лучшую корову ' +
                      'и обойдите нынешнюю мисс «Пластилиновая Корова» на конкурсе «Пластилиновая Корова»! Удачи!',
                  )) +
              '<div class="tutorial__end">' +
              (next ? partButton(next.id) : '') +
              `<button type="button" data-end="menu">${L('Main menu', 'Главное меню')}</button></div>`,
          },
    );
    // Reading and data work need no time to pass: those parts pause the farm (the herd would get hungry).
    this.setPaused(part !== 'farm');
    this.tutorial = new Tutorial(this, steps, {
      label: partLabel(part),
      backEverywhere: part === 'guessing',
      onLastCard: () => noteTutorialPart(part),
      onEnd: (action) => {
        this.tutorial = null;
        this.setPaused(false);
        // A fresh start is the safest way back to the menu (the game keeps a lot of state).
        // Main menu, and also Leave tutorial: back to the menu
        if (action === 'menu' || action === 'skip') window.location.reload();
        else if (action.startsWith('part:')) {
          const id = action.slice(5) as TutorialPart;
          // Part 3 plays on its own fixed farm: start it fresh (the page reloads and the menu starts it).
          if (id === 'guessing') {
            try {
              sessionStorage.setItem(START_PART_KEY, id);
            } catch {
              // storage blocked: the player lands on the menu and can pick part 3 there
            }
            window.location.reload();
          } else this.startTutorial(id);
        }
      },
    });
    this.tutorial.start();
  }

  /** What the guessing part of the tutorial needs from the game. */
  private guessingHost(): GuessingHost {
    const seq = SEQUENCER;
    return {
      loadDemoHerd: () => this.loadDemoHerd(),
      guesses: this.geneGuesses,
      records: this.sequencingRecords,
      office: this.officeWindow,
      notebook: this.notebook,
      market: this.market,
      hud: (c) => this.hud.bounds(c),
      sequencer: () => new Phaser.Geom.Rectangle(seq.x - seq.width / 2, seq.y - seq.height / 2, seq.width, seq.height),
      officeBuilding: () => this.office.area,
      hasAnalyst: () => this.analyst !== null,
      lethalCheck: (locus, base) => this.officeStillborns.check(locus, base),
      ensureCoins: (n) => {
        const gift = Math.max(0, n - this.coins);
        if (!gift) return;
        this.addCoins(gift);
        this.floatText(this.hud.coinIcon.x + 40, this.hud.coinIcon.y + 40, L(`+${gift} coins for the lesson`, `+${gift} ${plural(gift, 'монета', 'монеты', 'монет')} на урок`), '#e1bfa8', 15);
      },
    };
  }

  /**
   * The institute's animals for the guessing tutorial: 10, like the M.Sc. level's (their genomes and traits, marked with
   * the institute's picture), made with this farm's genetics, and — only in the tutorial — their breeding history,
   * stillbirths included (the Stillborns tab and the family tree need it).
   */
  private loadDemoHerd(): { lessons: DemoLessons; animals: number } {
    // Made by hand for the guessing tutorial's fixed farm (GUESSING_SEED); if genetics code changes ever break it, say so.
    const herd = makeDemoHerd(this.genetics);
    if (!herd.verified) console.warn('The tutorial herd no longer fits its farm\'s genetics: make it anew (src/tutorial/demoHerd.ts).');
    const named = { female: 0, male: 0 };
    const first = this.references.length;
    const refs = herd.animals.map(
      (a, k): ReferenceAnimal => ({ id: referenceId(first + k), sex: a.sex, name: named[a.sex]++, genotype: a.genotype, phenotype: a.phenotype }),
    );
    this.setReferences([...this.references, ...refs]);
    for (const c of herd.crossings) {
      this.crossings.push({
        mother: refs[c.mother].id,
        father: refs[c.father].id,
        calf: c.calf === null ? null : refs[c.calf].id,
        ...(c.stillborn ? { stillborn: c.stillborn } : {}),
      });
    }
    this.sequencingRecords.refresh();
    this.officeWindow.refresh();
    this.notebook.refreshHistory();
    return { lessons: herd.lessons, animals: herd.animals.length };
  }

  /** Tutorial part 2: running the farm, on the tutorial's small herd. */
  private farmTutorialSteps(): TutorialStep[] {
    const milkInStore = () => this.market.stock.filter((p) => p.kind === 'milk').length;
    const bottleOnGround = () => (this.bottles.getChildren() as MilkBottle[]).find((b) => b.active && !b.isCollected) ?? null;
    const cow = () => this.animals.find((a) => a.sex === 'female' && a.isAdult && !a.pregnancy) ?? null;
    const bull = () => this.animals.find((a) => a.sex === 'male' && a.isAdult) ?? null;
    const box = (a: { getBounds(): Phaser.Geom.Rectangle } | null) => a?.getBounds() ?? null;
    const html = (selector: string) => document.querySelector<HTMLElement>(selector);
    let coinsBefore = 0;
    let foodBefore = 0;
    let crossingsBefore = 0;
    let recordsBefore = 0;
    let herdBefore = 0;
    let workersBefore = 0;
    let newsSeen = false;
    let animalsBefore = 0;
    let historySeen = false;
    let pilesBefore = new Set<unknown>();

    // The pasture's parts once fences split it: a grid of cells, neighbours joined unless a fence lies between them.
    // Worked out again only when the fences change.
    const CELL = 20;
    let sidesFor = -1;
    let sides: { count: number; of: (x: number, y: number) => number } = { count: 1, of: () => 0 };
    const fieldSides = () => {
      const n = this.fences.all.length;
      if (n === sidesFor) return sides;
      sidesFor = n;
      const r = this.pastureArea;
      const cols = Math.max(1, Math.floor(r.width / CELL));
      const rows = Math.max(1, Math.floor(r.height / CELL));
      const cx = (i: number) => r.x + (i + 0.5) * (r.width / cols);
      const cy = (j: number) => r.y + (j + 0.5) * (r.height / rows);
      const part = new Int32Array(cols * rows).fill(-1);
      let count = 0;
      for (let start = 0; start < part.length; start++) {
        if (part[start] >= 0) continue;
        part[start] = count;
        const queue = [start];
        while (queue.length) {
          const k = queue.pop()!;
          const i = k % cols;
          const j = (k - i) / cols;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ni = i + di;
            const nj = j + dj;
            if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
            const nk = nj * cols + ni;
            // blocked only by a fence actually in between: blocks() also keeps animals off a fence's side, one way only
            const a = [cx(i), cy(j)] as const;
            const b = [cx(ni), cy(nj)] as const;
            if (part[nk] >= 0 || (this.fences.blocks(a[0], a[1], b[0], b[1]) && this.fences.blocks(b[0], b[1], a[0], a[1]))) continue;
            part[nk] = count;
            queue.push(nk);
          }
        }
        count++;
      }
      // tiny pockets (a corner cut off by a fence end) don't count as a part of the pasture
      const sizes = new Array(count).fill(0);
      for (const p of part) sizes[p]++;
      const big = sizes.filter((z) => z >= 6).length;
      sides = {
        count: big,
        of: (x, y) => {
          const i = Phaser.Math.Clamp(Math.floor(((x - r.x) / r.width) * cols), 0, cols - 1);
          const j = Phaser.Math.Clamp(Math.floor(((y - r.y) / r.height) * rows), 0, rows - 1);
          return part[j * cols + i];
        },
      };
      return sides;
    };
    /** Are the bulls and the cows in the pasture on different sides of a fence? (and the first animal on the wrong side) */
    const herdSides = () => {
      const { of } = fieldSides();
      const out = this.animals.filter((a) => a.area === 'pasture' && a.isAdult);
      const bulls = out.filter((a) => a.sex === 'male');
      const cows = out.filter((a) => a.sex === 'female');
      const bullParts = new Set(bulls.map((a) => of(a.x, a.y)));
      const cowParts = new Set(cows.map((a) => of(a.x, a.y)));
      const shared = [...bullParts].filter((p) => cowParts.has(p));
      // the animals sharing a part with the other sex: point at the fewer of them
      const bullsThere = bulls.filter((a) => shared.includes(of(a.x, a.y)));
      const cowsThere = cows.filter((a) => shared.includes(of(a.x, a.y)));
      const misplaced = (bullsThere.length <= cowsThere.length ? bullsThere[0] : cowsThere[0]) ?? null;
      // nothing to sort when the pasture has no bulls (or no cows) at all: the step must not get stuck then
      return { separated: shared.length === 0, misplaced };
    };
    /** How many parts of the pasture have a feeding spot. */
    const spotSides = () => {
      const { of } = fieldSides();
      return new Set(this.feedSpots.map((p) => of(p.x, p.y))).size;
    };

    const steps: TutorialStep[] = [
      {
        title: L('Welcome to your farm!', 'Добро пожаловать на ферму!'),
        text: L(
          'This part shows you how to run the farm. Just do what each card asks, and you\'ll be ready in no time.',
          'Здесь вы научитесь вести хозяйство. Просто делайте то, о чём просит каждая карточка, и скоро всё освоите.',
        ),
      },
      {
        title: L('Collect milk', 'Соберите молоко'),
        text: L(
          'Cows drop milk cartons on the grass from time to time. Click the carton to collect it.',
          'Время от времени коровы оставляют на траве упаковки с молоком. Нажмите на упаковку, чтобы её подобрать.',
        ),
        enter: () => {
          const c = this.animals.find((a) => a.sex === 'female' && a.area === 'pasture');
          if (c && !bottleOnGround()) this.produceMilk(c);
        },
        target: () => box(bottleOnGround()),
        // done as soon as a carton is clicked: no pause while it flies to the counter
        done: () => milkInStore() > 0 || (this.bottles.getChildren() as MilkBottle[]).some((b) => b.active && b.isCollected),
        noBack: true,
      },
      {
        title: L('Open the storage', 'Откройте склад'),
        text: L(
          'Collected milk goes to your storage — the milk and meat counter, top left. Open it.',
          'Собранное молоко попадает на склад — это счётчик молока и мяса слева вверху. Откройте его.',
        ),
        target: () => this.hud.bounds('milk'),
        done: () => this.market.isOpen,
      },
      {
        title: L('Sell your milk', 'Продайте молоко'),
        text: () =>
          !this.market.isOpen
            ? L('Open Storage (click your coins).', 'Откройте склад (нажмите на монеты).')
            : this.market.currentTab !== 'sell'
              ? L('Go to the Sell tab.', 'Перейдите на вкладку «Склад».')
              : L(
                  'Press Sell all. (You can also right-click a single carton to sell just that one.)',
                  'Нажмите «Продать всё». Можно и продать одну упаковку: нажмите на неё ПКМ (правая кнопка мыши).',
                ),
        enter: () => (coinsBefore = this.coins),
        // the market fills the screen: the card goes over its empty middle, not over its tabs and text
        centered: true,
        target: () =>
          !this.market.isOpen ? this.hud.bounds('coins') : this.market.bounds(this.market.currentTab === 'sell' ? 'sellAll' : 'sellTab'),
        done: () => milkInStore() === 0 && this.coins > coinsBefore,
      },
      {
        title: L('Animals for sale', 'Животные на продажу'),
        text: () =>
          !this.market.isOpen
            ? L('Coins! Open the market again (click your coins).', 'Подзаработали деньжат! Снова откройте рынок (нажмите на монеты).')
            : L('Coins! Now open the Animals tab.', 'Подзаработали деньжат! Теперь откройте вкладку «Животные».'),
        target: () => (this.market.isOpen ? this.market.bounds('animalsTab') : this.hud.bounds('coins')),
        done: () => this.market.isOpen && this.market.currentTab === 'animals',
      },
      {
        title: L('Buying animals', 'Покупка животных'),
        text: () =>
          !this.market.isOpen
            ? L('Open the market again (click your coins), then the Animals tab.', 'Снова откройте рынок (нажмите на монеты), а в нём — вкладку «Животные».')
            : this.market.currentTab !== 'animals'
              ? L('Go to the Animals tab.', 'Перейдите на вкладку «Животные».')
              : L(
                  `New cows and bulls come up for sale every ${OFFER_DAYS} days; you can see their coat, age and breed. Each breed ` +
                    'has its own advantages. You can see the full list by clicking ? in the top right corner.' +
                    '<p>A new game starts with one cow, one bull and some coins; the rest of your herd you buy here. Buy one cow just to try.</p>',
                  `Новые коровы и быки появляются в продаже каждые ${OFFER_DAYS} ${plural(OFFER_DAYS, 'день', 'дня', 'дней')}; видны их масть, возраст и порода. ` +
                    'У каждой породы свои достоинства — полный список откроется по кнопке ? в правом верхнем углу.' +
                    '<p>Новая игра начинается с одной коровы, одного быка и небольшого запаса монет; остальное стадо нужно будет купить здесь. Купите для пробы одну корову.</p>',
                ),
        enter: () => {
          herdBefore = this.animals.length;
          // enough coins for the cheapest cow on sale
          const prices = this.offers.filter((o) => !o.sold && o.sex === 'female').map((o) => o.price);
          const gift = prices.length ? Math.max(0, Math.min(...prices) - this.coins) : 0;
          if (gift) {
            this.addCoins(gift);
            this.floatText(this.hud.coinIcon.x + 40, this.hud.coinIcon.y + 40, L(`+${gift} coins for the lesson`, `+${gift} ${plural(gift, 'монета', 'монеты', 'монет')} на урок`), '#e1bfa8', 15);
          }
        },
        target: () =>
          !this.market.isOpen
            ? this.hud.bounds('coins')
            : this.market.currentTab !== 'animals'
              ? this.market.bounds('animalsTab')
              : this.market.cowCardsBounds(),
        done: () => this.animals.length > herdBefore,
      },
      {
        title: L('Close the market', 'Закройте рынок'),
        text: L(
          'Your new cow is on the farm. (You can give her a name on her card.) Close the market for now (✕ or <kbd>Esc</kbd>).',
          'Новая корова уже на ферме. (Имя ей можно дать в её карточке.) А пока закройте рынок (✕ или <kbd>Esc</kbd>).',
        ),
        target: () => (this.market.isOpen ? this.market.bounds('close') : null),
        done: () => !this.market.isOpen,
      },
      {
        title: L('Build a fence', 'Поставьте изгородь'),
        text: () =>
          !this.fenceMode
            ? L(
                'For keeping order in your herd you will want to build fences: groups of animals you want to tell apart (say, ' +
                  'the best breeders from the rest) can each have their own part of the pasture. ' +
                  `Split the pasture into two parts with a fence: click the fence button (or press <kbd>${HOTKEYS.fence.label}</kbd>).`,
                'Для порядка в стаде пригодятся изгороди: можно отгораживать животных, которых вы хотите отличать от остальных ' +
                  '(скажем, лучших производителей). ' +
                  `Разделите пастбище изгородью на две части: нажмите кнопку изгороди (или <kbd>${HOTKEYS.fence.label}</kbd>).`,
              )
            : L(
                'Press on the pasture, drag and let go: a fence goes up between the two points. Run it from one border to the ' +
                  'other (fence ends snap to the borders and to other fences), so the pasture is split in two. Clicking a fence removes it.',
                'Нажмите на пастбище, протяните и отпустите — между двумя точками встанет изгородь. Ведите её от края до края ' +
                  '(концы липнут к краям и к другим изгородям), чтобы пастбище разделилось надвое. ЛКМ по изгороди её убирает.',
              ),
        enter: () => this.animalPopup.close(),
        target: () => (this.fenceMode ? this.pastureArea : this.hud.bounds('fence')),
        done: () => fieldSides().count >= 2,
      },
      {
        title: L('Stop building', 'Хватит строить'),
        text: L(
          'The pasture is split in two. Click the fence button again (or press <kbd>Esc</kbd>) to stop building.',
          'Пастбище разделено надвое. Нажмите кнопку изгороди ещё раз (или <kbd>Esc</kbd>), чтобы закончить стройку.',
        ),
        target: () => this.hud.bounds('fence'),
        done: () => !this.fenceMode,
      },
      {
        title: L('Bulls on one side, cows on the other', 'Быки по одну сторону, коровы по другую'),
        text: L(
          'Animals can\'t walk through fences, but you can drag them over. For practice, drag the bulls to one side of the fence and the cows to the other.',
          'Сквозь изгородь животные не ходят, но их можно перетащить. Для тренировки перетащите быков по одну сторону изгороди, а коров — по другую.',
        ),
        target: () => {
          const wrong = herdSides().misplaced;
          return wrong ? box(wrong) : null;
        },
        done: () => herdSides().separated,
      },
      {
        title: L('Feed your animals', 'Накормите животных'),
        text: () =>
          this.placingFood
            ? L(
                `Now click on the pasture to put the hay down. Each portion costs ${this.hayPrice} coins (the price goes up a little every few months), paid as it goes down. Hungry animals walk over and eat. (Keep clicking to put down more; <kbd>Esc</kbd> stops.)`,
                `Теперь нажмите на пастбище, чтобы положить сено. Порция стоит ${coins(this.hayPrice)} (раз в несколько месяцев цена чуть растёт), платите, когда кладёте. Голодные животные подойдут и поедят. (Нажимайте ЛКМ ещё, чтобы положить больше; <kbd>Esc</kbd> — хватит.)`,
              )
            : L(
                'Animals get hungry, and starve if never fed. Click the hay button (or press <kbd>F</kbd>) to start putting hay down.',
                `Животные голодают, а без корма и вовсе погибнут. Нажмите кнопку сена (или <kbd>${HOTKEYS.food.label}</kbd>), чтобы раскладывать сено.`,
              ),
        enter: () => (foodBefore = this.foodPiles.length),
        target: () =>
          this.placingFood ? this.pastureArea : this.hud.bounds('food'),
        done: () => this.foodPiles.length > foodBefore,
      },
      {
        title: L('Hire a milk collector', 'Наймите доярку'),
        text: () =>
          !this.market.isOpen
            ? L('Collecting milk gets tiring when there is a lot of it. Open the market (click your coins) to hire a milk collector.', 'Собирать молоко утомительно, когда его много. Откройте рынок (нажмите на монеты), чтобы нанять доярку.')
            : this.market.currentTab !== 'workers'
              ? L('Go to the Workers tab.', 'Перейдите на вкладку «Работники».')
              : L(
                  'Press Hire: a milk collector walks the pasture and picks up the cartons for you, for a monthly salary.',
                  'Нажмите «Нанять»: доярка будет ходить по пастбищу и собирать упаковки за вас — за ежемесячную зарплату.',
                ),
        enter: () => {
          this.setPlacingFood(null);
          workersBefore = this.workers.length;
          // enough coins to hire her and teach her to feed
          const gift = Math.max(0, this.hiringCost() + FEEDING_UPGRADE_PRICE - this.coins);
          if (gift) {
            this.addCoins(gift);
            this.floatText(this.hud.coinIcon.x + 40, this.hud.coinIcon.y + 40, L(`+${gift} coins for the lesson`, `+${gift} ${plural(gift, 'монета', 'монеты', 'монет')} на урок`), '#e1bfa8', 15);
          }
        },
        target: () =>
          !this.market.isOpen
            ? this.hud.bounds('coins')
            : this.market.currentTab !== 'workers'
              ? this.market.bounds('workersTab')
              : this.market.bounds('hireCollector'),
        done: () => this.workers.length > workersBefore,
      },
      {
        title: L('Teach her to feed', 'Научите её кормить'),
        text: () =>
          !this.market.isOpen || this.market.currentTab !== 'workers'
            ? L('Open the market\'s Workers tab again (click your coins).', 'Снова откройте на рынке вкладку «Работники» (нажмите на монеты).')
            : L(
                `She can also put hay down for the animals. Press Teach feeding (${FEEDING_UPGRADE_PRICE} coins once, and her pay goes up by ${FEEDING_SALARY_EXTRA} a month).`,
                `Она может и раскладывать сено для животных. Нажмите «Научить кормить» (${coins(FEEDING_UPGRADE_PRICE)} один раз, и зарплата вырастет на ${FEEDING_SALARY_EXTRA} в месяц).`,
              ),
        target: () =>
          !this.market.isOpen ? this.hud.bounds('coins') : this.market.currentTab !== 'workers' ? this.market.bounds('workersTab') : this.market.bounds('teachFeed'),
        done: () => this.workers.some((w) => w.feeds),
      },
      {
        title: L('Mark feeding spots', 'Отметьте места кормёжки'),
        // Two ways: click the milk collector (marking feeding spots, then clicks on the pasture), or the hay tool with
        // Shift+click (a long press on a phone).
        text: () => {
          const why = L(
            'she keeps hay on every empty spot near her. Mark one on each side of the fence, so the bulls and the cows both get fed.',
            'если доярка проходит мимо пустого места кормёжки, она кладёт на него стог сена. Отметьте по месту с каждой стороны изгороди, чтобы сыты были и быки, и коровы.',
          );
          const more = spotSides() === 1 ? L(' Now one on the other side.', ' Теперь одно с другой стороны.') : '';
          if (this.market.isOpen) return L('Close the market (✕ or <kbd>Esc</kbd>).', 'Закройте рынок (✕ или <kbd>Esc</kbd>).');
          if (this.feedSpotMode) {
            return (
              L(
                TOUCH ? 'Tap the pasture to mark a feeding spot (tap it again to remove it); ' : 'Click the pasture to mark a feeding spot (click it again to remove it); ',
                TOUCH ? 'Нажмите на пастбище, чтобы отметить место кормёжки (повторное нажатие его убирает); ' : 'ЛКМ по пастбищу отмечает место кормёжки (повторное нажатие ЛКМ его убирает); ',
              ) + why + more
            );
          }
          if (this.placingFood) {
            return (
              L(
                TOUCH ? 'Long-press the pasture to mark a feeding spot (long-press it again to remove it); ' : 'Shift+click the pasture to mark a feeding spot (Shift+click it again to remove it); ',
                TOUCH ? 'Долгое нажатие на пастбище отмечает место кормёжки (ещё одно долгое нажатие его убирает); ' : 'Shift+ЛКМ по пастбищу отмечает место кормёжки (повторное нажатие Shift+ЛКМ его убирает); ',
              ) + why + more
            );
          }
          return L(
            `Now show her where. Click your milk collector: that switches on marking feeding spots. (Or click the hay button, <kbd>${HOTKEYS.food.label}</kbd>, and mark the spots with ${TOUCH ? 'a long press' : 'Shift+click'}.)`,
            `Теперь покажите ей, куда класть. Нажмите на доярку — включится разметка мест кормёжки. (Или нажмите кнопку сена, <kbd>${HOTKEYS.food.label}</kbd>, и отмечайте места ${TOUCH ? 'долгим нажатием' : 'с Shift+ЛКМ'}.)`,
          );
        },
        target: () => {
          if (this.market.isOpen) return this.market.bounds('close');
          if (this.feedSpotMode || this.placingFood) return this.pastureArea;
          return this.workers[0]?.getBounds() ?? this.hud.bounds('food');
        },
        done: () => spotSides() >= Math.min(2, fieldSides().count),
      },
      {
        title: L('Watch her feed', 'Посмотрите, как она кормит'),
        text: L(
          'Your milk collector will now walk to the empty feeding spots near her and put hay down. Wait a moment and watch her ' +
            '(you can speed time up with +).',
          'Теперь доярка сама подойдёт к пустым местам кормёжки рядом с ней и положит сено. Подождите немного и понаблюдайте ' +
            '(время можно ускорить кнопкой +).',
        ),
        enter: () => {
          // hay mode and spot marking off, so the hay that counts is hers; and the piles already lying there don't count
          this.setPlacingFood(null);
          this.setFeedSpotMode(false);
          pilesBefore = new Set(this.foodPiles);
          // she pays for the hay out of the farm's coins: make sure there are enough for a few portions
          const gift = Math.max(0, this.hayPrice * 5 - this.coins);
          if (gift) {
            this.addCoins(gift);
            this.floatText(this.hud.coinIcon.x + 40, this.hud.coinIcon.y + 40, L(`+${gift} coins for the lesson`, `+${gift} ${plural(gift, 'монета', 'монеты', 'монет')} на урок`), '#e1bfa8', 15);
          }
        },
        target: () => this.hud.bounds('faster'),
        done: () =>
          this.foodPiles.some(
            (p) => p.active && !pilesBefore.has(p) && this.feedSpots.some((spot) => Phaser.Math.Distance.Between(p.x, p.y, spot.x, spot.y) <= FEED_SPOT_RADIUS),
          ),
      },
      {
        title: L('Meet a cow', 'Знакомство с коровой'),
        text: L('Click a cow to see her menu.', 'Нажмите на корову, чтобы открыть её меню.'),
        // Putting food down stays on until Esc; switch it off so the click reaches the cow.
        enter: () => this.setPlacingFood(null),
        target: () => box(cow()),
        done: () => this.animalPopup.target !== null,
      },
      {
        title: L('Give her a name', 'Дайте ей имя'),
        text: () =>
          this.animalPopup.target
            ? L(
                'Choose Rename (or press <kbd>R</kbd>), type a name and press <kbd>Enter</kbd>.',
                `Выберите «Переименовать» (или <kbd>${HOTKEYS.rename.label}</kbd>), введите имя и нажмите <kbd>Enter</kbd>.`,
              )
            : L('Click a cow, then choose Rename.', 'Нажмите на корову и выберите «Переименовать».'),
        target: () => (this.animalPopup.target ? null : box(cow())),
        done: () => this.animals.some((a) => a.nickname !== null),
      },
      {
        title: L('Breed a calf', 'Выведите телёнка'),
        text: () =>
          this.corral.cows.length && !this.corral.bull
            ? L('Now drag the bull into the corral too.', 'Теперь перетащите в загон и быка.')
            : !this.corral.cows.length && this.corral.bull
              ? L('Now drag a cow into the corral too.', 'Теперь перетащите в загон и корову.')
              : L(
                  'Drag a cow into the breeding corral (top right), then drag the bull in as well.',
                  'Перетащите корову в загон для размножения (справа вверху), а следом и быка.',
                ),
        enter: () => {
          crossingsBefore = this.crossings.length;
          // a breeding lesson needs a cow and a bull: if the herd has lost them (old age…), the farm gets one each
          const lend = (sex: Sex) => {
            const p = this.pastureRoam.getRandomPoint();
            this.addAnimal(p.x, p.y, sex, this.genetics.randomGenotype(this.rng), false, undefined, undefined, STARTING_AGE_DAYS.min);
          };
          if (!this.animals.some((a) => a.sex === 'male' && a.isAdult && !a.dead)) lend('male');
          if (!this.animals.some((a) => a.sex === 'female' && a.isAdult && !a.pregnancy && !a.dead)) lend('female');
        },
        target: () => {
          if (this.dragging.size) return this.corral.area;
          if (!this.corral.cows.length) return box(cow());
          if (!this.corral.bull) return box(bull());
          return this.corral.area;
        },
        done: () => this.matingInProgress || this.crossings.length > crossingsBefore,
      },
      {
        title: L('The field notebook', 'Полевой блокнот'),
        text: L(
          'The calf will be born in a few minutes. Meanwhile let\'s examine your field notebook - the crossing was recorded there. Open it.',
          'Телёнок родится через несколько минут. А пока загляните в полевой блокнот — скрещивание записано там. Откройте его.',
        ),
        target: () => this.hud.bounds('notebook'),
        done: () => this.notebook.isOpen,
      },
      {
        title: L('Breeding history', 'Родословная'),
        text: () => {
          if (this.notebook.isOpen && this.notebook.currentTab === 'history') historySeen = true;
          return historySeen
            ? L(
                'Every crossing is recorded here automatically, as a family tree. Close the notebook when you are ready.',
                'Каждое скрещивание записывается сюда само, в виде генеалогического дерева. Когда будете готовы, закройте блокнот.',
              )
            : this.notebook.isOpen
              ? L(
                  'Open the Breeding history tab: every crossing is recorded there automatically, as a family tree.',
                  'Откройте вкладку «Родословная»: каждое скрещивание записывается туда само, в виде генеалогического дерева.',
                )
              : L('Open the notebook again.', 'Снова откройте блокнот.');
        },
        enter: () => (historySeen = false),
        target: () =>
          historySeen
            ? this.notebook.isOpen
              ? html('.notebook__close')
              : null
            : this.notebook.isOpen
              ? this.notebook.tabButton('history')
              : this.hud.bounds('notebook'),
        done: () => historySeen && !this.notebook.isOpen,
      },
      {
        title: L('Read an animal\'s DNA', 'Прочтите ДНК животного'),
        text: () =>
          this.dragging.size
            ? L('Drop it on the DNA lab.', 'Отпустите его над ДНК-лабораторией.')
            : L(
                'The DNA lab reads an animal\'s genes. Drag any animal onto it.',
                'ДНК-лаборатория читает гены животного. Перетащите на неё любое животное.',
              ),
        enter: () => {
          recordsBefore = this.sequenceRecords.length;
          const gift = Math.max(0, 200 - this.coins);
          if (gift) {
            this.addCoins(gift);
            this.floatText(this.hud.coinIcon.x + 40, this.hud.coinIcon.y + 40, L(`+${gift} coins for the lesson`, `+${gift} ${plural(gift, 'монета', 'монеты', 'монет')} на урок`), '#e1bfa8', 15);
          }
        },
        target: () => (this.dragging.size ? new Phaser.Geom.Rectangle(SEQUENCER.x - SEQUENCER.width / 2, SEQUENCER.y - SEQUENCER.height / 2, SEQUENCER.width, SEQUENCER.height) : box(cow() ?? bull())),
        done: () => this.sequencingDialog.isOpen || this.sequencer.pending > 0,
      },
      {
        title: L('Choose what to read', 'Выберите, что прочесть'),
        text: () =>
          this.sequencingDialog.isOpen
            ? L(
                'Each DNA position costs a few coins. All are selected — press Sequence.',
                'Каждая позиция ДНК стоит несколько монет. Выбраны все — нажмите «Секвенировать».',
              )
            : L('Drag an animal onto the DNA lab again.', 'Снова перетащите животное на ДНК-лабораторию.'),
        target: () =>
          this.sequencingDialog.isOpen
            ? this.sequencingDialog.goButton
            : new Phaser.Geom.Rectangle(SEQUENCER.x - SEQUENCER.width / 2, SEQUENCER.y - SEQUENCER.height / 2, SEQUENCER.width, SEQUENCER.height),
        done: () => this.sequencer.pending > 0 || this.sequenceRecords.length > recordsBefore,
      },
      {
        title: L('See the results', 'Посмотрите результаты'),
        text: () =>
          this.sequencer.pending > 0
            ? L(
                'The machine needs a little while. You can speed time up with +. When it\'s done, click the machine.',
                'Машине нужно немного времени. Время можно ускорить кнопкой +. Когда она закончит, нажмите на неё.',
              )
            : L('Done! Click the DNA lab to see the results.', 'Готово! Нажмите на ДНК-лабораторию, чтобы увидеть результаты.'),
        // while the machine works, the + (faster) button; then the machine
        target: () =>
          this.sequencer.pending > 0
            ? this.hud.bounds('faster')
            : new Phaser.Geom.Rectangle(SEQUENCER.x - SEQUENCER.width / 2, SEQUENCER.y - SEQUENCER.height / 2, SEQUENCER.width, SEQUENCER.height),
        done: () => this.sequencingRecords.isOpen && this.sequenceRecords.length > recordsBefore,
      },
      {
        title: L('Reading the table', 'Как читать таблицу'),
        text: L(
          'Each row is an animal, each column a DNA position with its two alleles (one from each parent). Click a column to ' +
            'note what it might do (how would you know? Take a look at part 3 of the tutorial). Close the results when you are ready.',
          'Каждая строка — животное, каждый столбец — позиция ДНК с двумя аллелями (по одному от каждого родителя). Нажмите на столбец, ' +
            'чтобы записать, за что он может отвечать (как это узнать? Загляните в часть 3 обучения). Когда будете готовы, закройте результаты.',
        ),
        target: () => (this.sequencingRecords.isOpen ? html('.seqres__close') : null),
        done: () => !this.sequencingRecords.isOpen,
      },
      {
        title: L('Meat', 'Мясо'),
        text: () =>
          this.slaughterMode
            ? L(
                'Now click an animal to slaughter it. Its meat goes to your storage, and you learn its meat quality.',
                'Теперь нажмите на животное, чтобы его забить. Мясо отправится на склад, а вы узнаете его качество.',
              )
            : L(
                `The axe slaughters an animal for meat — the only way to learn its meat quality. Click the axe button (or press <kbd>${HOTKEYS.slaughter.label}</kbd>).`,
                `Нож нужен для забоя на мясо — только так можно узнать качество мяса животного. Нажмите кнопку с ножом (или <kbd>${HOTKEYS.slaughter.label}</kbd>).`,
              ),
        enter: () => (animalsBefore = this.animals.length),
        target: () => (this.slaughterMode ? this.pastureArea : this.hud.bounds('slaughter')),
        done: () => this.animals.length < animalsBefore,
      },
      {
        title: L('News, rent and events', 'Новости, аренда и события'),
        text: () => {
          if (this.newsPanel.isOpen) newsSeen = true;
          return !newsSeen
            ? L(
                `The newspaper brings the farm news. Click it (or press <kbd>${HOTKEYS.news.label}</kbd>).`,
                `В газете — новости фермы. Нажмите на неё (или <kbd>${HOTKEYS.news.label}</kbd>).`,
              )
            : this.newsPanel.isOpen
              ? L(
                  'Rent is due on the 1st of every month, so keep some coins aside. Every so often an event comes to town — a contest ' +
                    'or a special buyer that rewards one trait, like a coat color — announced here. Close the newspaper when you are ready.',
                  'Аренду платят 1-го числа каждого месяца, так что держите нужное количество денег в запасе. Время от времени в городе случается событие — конкурс ' +
                    'или особый покупатель, которому важен один признак, например масть; о нём пишут здесь. Когда будете готовы, закройте газету.',
                )
              : L('Done.', 'Готово.');
        },
        enter: () => (newsSeen = false),
        target: () => (!newsSeen ? this.hud.bounds('news') : this.newsPanel.isOpen ? html('.news__close') : null),
        done: () => newsSeen && !this.newsPanel.isOpen,
      },
    ];
    return steps;
  }

  // --- Calendar, market offers, salaries -----------------------------------

  /** New day: update the date; every few days: new animals for sale; new month: payday. */
  private updateCalendar(): void {
    const date = dateAt(this.gameTime);
    if (date.day === this.shownDay) return;
    this.shownDay = date.day;
    this.hud.setDate(date.day, formatDate(date));
    this.applySeason(date);
    if ((date.day - 1) % OFFER_DAYS === 0) this.refreshOffers();
    const monthKey = date.monthsSinceStart;
    // The month just ended goes into the statistics (before the wages and the rent are paid).
    this.herdStats.onDay(monthKey + 1, this.animals, this.coins);
    if (this.paidMonth === -1) this.paidMonth = monthKey; // hiring already covers the first month
    else if (monthKey !== this.paidMonth) {
      this.paidMonth = monthKey;
      this.payday();
    }
    this.updateHayPrice(date);
    this.updateRent(date.day);
    this.achievements.herd(this.animals);
    // no contests or other events on a tutorial farm
    if (!this.gameOver && !this.tutorialMode) this.farmEvents.onNewDay(date.day);
    this.newsPanel.refresh();
    if (this.market.isOpen) this.market.refresh();
  }

  /** Hay gets 1 coin dearer every few months; tell the player when it does. */
  private updateHayPrice(date: GameDate): void {
    const price = hayPriceOn(date);
    if (price === this.shownHayPrice) return;
    if (this.shownHayPrice !== -1)
      this.addNews(L(`Hay now costs ${price} coins a portion (was ${this.shownHayPrice}).`, `Сено подорожало: теперь ${coins(price)} за порцию (было ${this.shownHayPrice}).`));
    this.shownHayPrice = price;
    this.hud.setHayPrice(price);
    this.updateBanner();
  }

  /** Today's price of one portion of hay. */
  private get hayPrice(): number {
    return hayPriceOn(dateAt(this.gameTime));
  }

  // --- Rent and news ---------------------------------------------------------

  /** Today's day number (1 = the first day of the game). */
  private get today(): number {
    return dateAt(this.gameTime).day;
  }

  /** Monthly rent on a day: RENT_MONTHLY in farm year 1, then RENT_YEARLY_RISE_PCT percent more each year. */
  private rentFor(day: number): number {
    return rentInYear(FarmEvents.yearOf(day));
  }

  private rentInfo(): RentInfo {
    if (this.rentOverdue) {
      return { amount: this.rentOverdue.amount, due: '', inDays: 0, graceLeft: Math.max(0, this.rentOverdue.deadline - this.today) };
    }
    // The next unpaid month starts on bookkeeping month rentPaidMonth + 2 (those are numbered from 1).
    const dueDay = daysOfMonth(this.rentPaidMonth + 2).first;
    return {
      amount: this.rentFor(dueDay),
      due: formatDate(dateAt((dueDay - 1) * DAY_LENGTH_MS)),
      inDays: dueDay - this.today,
      graceLeft: null,
    };
  }

  /** Game time (ms) left to pay overdue rent: the grace ends with its last day. */
  private rentGraceMs(): number {
    return this.rentOverdue ? Math.max(0, this.rentOverdue.deadline * DAY_LENGTH_MS - this.gameTime) : 0;
  }

  /** New day: paying the rent on the 1st, and the grace period after missing it. */
  private updateRent(day: number): void {
    if (this.gameOver) return;
    const month = dateAt((day - 1) * DAY_LENGTH_MS).monthsSinceStart;
    // no rent while the tutorial runs: its months count as paid
    if (this.tutorial) {
      this.rentPaidMonth = month;
      return;
    }
    if (!this.rentOverdue && month > this.rentPaidMonth) {
      const amount = this.rentFor(day);
      if (this.coins >= amount) this.payRentNow(month, amount);
      else {
        this.rentOverdue = { amount, deadline: day + RENT_GRACE_DAYS - 1 };
        const graceDays = count(RENT_GRACE_DAYS, '', '', 'день', 'дня', 'дней');
        this.addNews(
          L(`Rent of ${amount} coins is due and you can't pay! You have ${RENT_GRACE_DAYS} days.`, `Пора платить аренду (${coins(amount)}), а монет не хватает! У вас есть ${graceDays}.`),
          true,
        );
        this.floatText(GAME_WIDTH / 2, 120, L(`Rent overdue: ${amount} coins within ${RENT_GRACE_DAYS} days!`, `Аренда просрочена: ${coins(amount)} за ${graceDays}!`), '#faf6ed', 18);
      }
    } else if (this.rentOverdue) {
      if (this.coins >= this.rentOverdue.amount) this.tryPayRent();
      else if (day > this.rentOverdue.deadline) this.lastChanceToSell();
    }
  }

  private payRentNow(month: number, amount: number): void {
    // last month's rent (bookkeeping months are numbered from 1, so month `month` is the one before)
    const before = this.rentFor(daysOfMonth(month).first);
    this.coins -= amount;
    this.book('rent', -amount);
    this.hud.setCoins(this.coins);
    this.rentPaidMonth = month;
    // The news only when the rent went up (a new farm year); the coins float up every month.
    if (amount !== before) this.addNews(L(`The rent went up: it is now ${amount} coins a month.`, `Аренда подорожала: теперь ${coins(amount)} в месяц.`));
    this.floatText(this.hud.coinIcon.x + 40, this.hud.coinIcon.y + 40, L(`Rent paid: −${amount} coins`, `Аренда оплачена: −${coins(amount)}`), '#faf6ed', 16);
  }

  /** The lasting warning about the rent: red with a countdown while overdue, amber when due within a week and not affordable. */
  private updateRentWarning(): void {
    if (this.gameOver || this.tutorial || this.inLastChance) {
      this.rentNotice.hide();
      return;
    }
    const info = this.rentInfo();
    if (this.rentOverdue) {
      this.rentNotice.show(
        true,
        L('RENT OVERDUE', 'АРЕНДА ПРОСРОЧЕНА'),
        L(
          `${info.amount} coins due — you have ${this.coins} · ${countdown(this.rentGraceMs())} left before the farm is lost`,
          `Нужно ${coins(info.amount)}, у вас ${this.coins} · до потери фермы ${countdown(this.rentGraceMs())}`,
        ),
        L(
          'Paid automatically as soon as you have the coins — sell milk, meat or animals.',
          'Продайте молоко, мясо или животных — аренда спишется сама.',
        ),
      );
    } else if (info.inDays <= 7 && this.coins < info.amount) {
      this.rentNotice.show(
        false,
        L('RENT DUE SOON', 'СКОРО АРЕНДА'),
        L(
          `${info.amount} coins due on ${info.due} (in ${info.inDays} day${info.inDays === 1 ? '' : 's'}) — you have ${this.coins}`,
          `${info.due} нужно ${coins(info.amount)} (через ${count(info.inDays, '', '', 'день', 'дня', 'дней')}), у вас ${this.coins}`,
        ),
        L('Sell milk, meat or animals before the 1st.', 'Продайте молоко, мясо или животных до 1-го числа.'),
      );
    } else {
      this.rentNotice.hide();
    }
  }

  /** Pays missed rent if there are enough coins. */
  private tryPayRent(): boolean {
    const due = this.rentOverdue;
    if (!due || this.coins < due.amount) return false;
    this.rentOverdue = null;
    this.payRentNow(dateAt(this.gameTime).monthsSinceStart, due.amount);
    return true;
  }

  /** Cows that can enter the championship (grown-up cows), best first by how they would do. */
  private finalCandidates(): Animal[] {
    const score = (a: Animal) => overallGoodness(contenderOf(a, this.genetics));
    return this.animals.filter((a) => a.sex === 'female' && a.isAdult).sort((a, b) => score(b) - score(a));
  }

  /** The championship is due (no events left): the nominated cow goes, or the best one; none — put off. */
  private forcedFinal(): void {
    if (this.showdown || this.gameOver) return;
    const cows = this.finalCandidates();
    const cow = cows.find((a) => a.id === this.farmEvents.nominee) ?? cows[0];
    if (!cow) {
      this.farmEvents.postponeFinal();
      this.addNews(L('The Super-Cow Championship was put off: you had no grown-up cow to send.', 'Финал конкурса «Пластилиновая Корова» перенесли: у вас не нашлось взрослой коровы.'), true);
      return;
    }
    this.addNews(L(`The Super-Cow Championship is today! ${cow.label} goes on stage.`, `Сегодня финал конкурса «Пластилиновая Корова»! На сцену выходит ${cow.label}.`), true);
    this.runFinal(cow, true);
  }

  /** Puts a cow on stage against this game's queen (the farm pauses while the show runs). */
  private runFinal(cow: Animal, forced: boolean): void {
    if (this.showdown) return;
    const result = this.farmEvents.playFinal(cow, forced);
    if (!result) return;
    // the achievements this brings wait until the show is over (they would give the result away)
    this.achievementToast.hold();
    this.achievements.final(result.won, this.farmEvents.finalTries, FarmEvents.yearOf(this.today), difficulty(), this.farmEvents.history);
    for (const w of this.windows()) if (w.isOpen) w.close();
    const wasPaused = clock.paused;
    this.setPaused(true);
    const wins = result.results.filter((r) => r.playerWins).length;
    const score = L(`${wins} of ${result.results.length}`, `${wins} из ${result.results.length}`);
    const queen = result.gold.name;
    this.addNews(
      result.won
        ? L(`${cow.label} beat ${queen}, the queen, in every category: you are the champion!`, `${cow.label} обходит нынешнюю мисс «Пластилиновая Корова» — «${queen}» — во всех категориях: вы чемпион!`)
        : result.forced
          ? L(
              `${cow.label} won ${score} categories against ${queen} in the final championship. The farm is lost.`,
              `${cow.label} выигрывает у нынешней мисс «Пластилиновая Корова» («${queen}») лишь ${score} категорий в финале конкурса. Ферма потеряна.`,
            )
          : L(`${cow.label} won ${score} categories against ${queen}, the queen.`, `${cow.label} выигрывает у нынешней мисс «Пластилиновая Корова» («${queen}») ${score} категорий.`),
      true,
    );
    // The final (forced) championship decides the game: lost, and the farm is lost.
    if (result.forced && !result.won) this.gameOver = true;
    this.showdown = new Showdown(
      this,
      new HelpPictures(this),
      result,
      (action) => {
        this.showdown = null;
        this.achievementToast.release();
        if (action === 'menu') window.location.reload();
        else this.setPaused(wasPaused);
      },
      '',
      // The game ends here (won, or the final lost): offer the farm's statistics.
      result.won
        ? () => this.statsWindow.open()
        : result.forced
          ? () =>
              this.statsWindow.openEnd(
                L('FARM LOST', 'ФЕРМА ПОТЕРЯНА'),
                L(`${cow.label} could not beat the queen in the final championship. The farm is lost.`, `${cow.label} не смогла обойти нынешнюю мисс «Пластилиновая Корова» в финале конкурса. Ферма потеряна.`),
              )
          : undefined,
    );
  }

  /**
   * Debug: shows the championship without changing anything — each press the next of: a win (a superb
   * cow), a loss (the herd's best cow as it really is, or a plain one), and the final forced one lost (game over screen).
   */
  debugShowdown(): void {
    if (this.showdown) return;
    const kind = (['win', 'lose', 'forced'] as const)[this.debugShowdowns++ % 3];
    const best = this.finalCandidates()[0];
    const plain: Contender = {
      name: 'Daisy',
      coat: 'brown-white',
      values: { milkInterval: 55_000, milkQuality: 35, bodySize: 1.05, meatQuality: 33, lethals: 1 },
    };
    const base = best ? contenderOf(best, this.genetics) : plain;
    const player: Contender =
      kind === 'win'
        ? { ...base, values: { milkInterval: 9_000, milkQuality: 93, bodySize: 1.39, meatQuality: 91, lethals: 0 } }
        : kind === 'lose'
          ? base
          : plain;
    const random = Math.random;
    const result = judge(player, this.farmEvents.gold, random, 0, kind === 'forced');
    const wasPaused = clock.paused;
    this.setPaused(true);
    const note = `Preview (${kind === 'forced' ? 'final championship lost' : kind}) — nothing changes · G again: next preview`;
    this.showdown = new Showdown(
      this,
      new HelpPictures(this),
      result,
      () => {
        this.showdown = null;
        this.setPaused(wasPaused);
      },
      note,
      kind === 'win' ? () => this.statsWindow.open() : kind === 'forced' ? () => this.statsWindow.openEnd('FARM LOST', 'Daisy could not beat the queen in the final championship. The farm is lost.') : undefined,
    );
  }

  /** Game over: the rent wasn't paid in time. */
  /**
   * The rent's grace is over and there aren't enough coins: before the farm is lost, the market opens on the Sell tab
   * (time stopped) so the stash can still be sold. Closing it pays the rent if there is enough now; if not, the farm
   * is lost. Nothing to sell: lost straight away.
   */
  private inLastChance = false;
  private lastChanceToSell(): void {
    if (this.inLastChance || this.gameOver || !this.rentOverdue) return;
    if (!this.market.stock.length) return this.evict();
    this.inLastChance = true;
    this.setPaused(true);
    for (const w of this.windows()) if (w.isOpen && w !== this.market) w.close();
    this.animalPopup.dismiss();
    this.setSlaughterMode(false);
    this.setFenceMode(false);
    this.setPlacingFood(null);
    this.market.openLastChance(
      () => Math.max(0, (this.rentOverdue?.amount ?? 0) - this.coins),
      () => {
        this.inLastChance = false;
        if (this.tryPayRent()) {
          this.addNews(L('The rent was paid at the last minute. The farm is safe, for now.', 'Аренду заплатили в последний момент. Ферма спасена — пока что.'), true);
          this.setPaused(false);
        } else this.evict();
      },
    );
  }

  private evict(): void {
    this.gameOver = true;
    this.achievements.evicted();
    this.setPaused(true);
    this.addNews(L('The farm was lost over unpaid rent.', 'Ферму забрали за неуплату аренды.'));
    this.statsWindow.openEnd(
      L('FARM LOST OVER UNPAID RENT', 'ФЕРМУ ЗАБРАЛИ ЗА ДОЛГИ ПО АРЕНДЕ'),
      L(
        'The landlord arrived with a very official hat and a very long list. The cows have been politely asked to leave. They took it better than expected; one of them ate the list.',
        'Хозяин земли явился в очень официальной шляпе и с очень длинным списком. Коров вежливо попросили на выход. Они восприняли это спокойнее, чем ожидалось; одна даже съела список.',
      ),
    );
    this.scene.pause();
  }

  /** "Mar" and "March, Year 2" for a bookkeeping month (1 = the game's first). */
  private monthLabel(n: number): { short: string; long: string } {
    const d = dateAt((daysOfMonth(n).first - 1) * DAY_LENGTH_MS);
    return { short: monthName(d.month).slice(0, 3), long: L(`${monthName(d.month)}, Year ${d.year}`, `${monthName(d.month)}, год ${d.year}`) };
  }

  /** What the monthly statistics read: the months written down and this month so far. */
  private statsOptions(): StatsViewOptions {
    return {
      history: () => this.herdStats.history,
      current: () => this.herdStats.current(this.animals, this.coins),
      monthLabel: (n) => this.monthLabel(n),
    };
  }

  /** A few totals for the end of the game. */
  private endSummary(): string[] {
    const won = this.farmEvents.history.filter((e) => e.status === 'won').length;
    const months = [...this.herdStats.history, this.herdStats.current(this.animals, this.coins)];
    const biggest = months.reduce((best, m) => (m.cows + m.bulls + m.calves > best.cows + best.bulls + best.calves ? m : best), months[0]);
    const cartons = months.reduce((n, m) => n + m.cartons, 0);
    const size = biggest.cows + biggest.bulls + biggest.calves;
    return [
      L(`Days on the farm: ${this.today}`, `Дней на ферме: ${this.today}`),
      L(`Calves born: ${this.calvesBorn}`, `Родилось телят: ${this.calvesBorn}`),
      L(`Milk cartons gathered: ${cartons}`, `Собрано упаковок с молоком: ${cartons}`),
      L(`Animals at the end: ${this.animals.length}`, `Животных в конце: ${this.animals.length}`),
      L(
        `Biggest herd: ${size} animal${size === 1 ? '' : 's'} (${this.monthLabel(biggest.month).long})`,
        `Самое большое стадо: ${count(size, '', '', 'животное', 'животных', 'животных')} (${this.monthLabel(biggest.month).long})`,
      ),
      L(`Events won: ${won}`, `Выиграно событий: ${won}`),
    ];
  }

  private addNews(text: string, important = false): void {
    this.newsLog.push({ day: this.today, text });
    if (!this.newsPanel.isOpen || important) this.hud.setNewsBadge(true);
    this.newsPanel.refresh();
  }

  private openNews(): void {
    this.animalPopup.dismiss();
    this.setSlaughterMode(false);
    this.setFenceMode(false);
    this.setPlacingFood(null);
    this.market.close();
    this.hud.setNewsBadge(false);
    this.newsPanel.open();
  }

  /** Dev only: start an event right now. */
  debugStartEvent(kind?: EventKind): void {
    this.farmEvents.start(FarmEvents.yearOf(this.today), this.today, kind);
  }

  /** Dev only: wake the rooster on the lab's roof now. */
  debugWakeRooster(): void {
    this.rooster?.wakeUp();
  }

  /** Dev only: jump ahead in time (days pass at once; the calendar catches up). */
  debugSkipDays(days: number): void {
    this.gameTime += days * DAY_LENGTH_MS;
  }

  /** Coat picture of an animal as a data URL. */
  private portraitOf(a: Animal): string {
    const key = cowTexture(this, a.phenotype.coatColor, a.sex);
    return textureDataUrl(this, key);
  }

  private refreshOffers(): void {
    // Two cows and a bull (more cows if more offers are configured).
    this.offers = Array.from({ length: ANIMALS_ON_OFFER }, (_, i) => this.makeOffer(i === ANIMALS_ON_OFFER - 1 ? 'male' : 'female'));
    this.market?.animalsReplaced();
  }

  /** The coat a running pageant asks for: the market won't sell it (the player has to breed it). */
  private get bannedCoat(): CoatColor | null {
    const ev = this.farmEvents?.current;
    return ev?.status === 'running' && ev.kind === 'pageant' && ev.coat ? ev.coat : null;
  }

  /** A random animal for sale, never of the pageant's coat. */
  private makeOffer(sex: Sex): AnimalOffer {
    const banned = this.bannedCoat;
    let genotype = this.genetics.randomGenotype(this.rng);
    for (let tries = 0; banned && this.genetics.express(genotype).coatColor === banned && tries < 200; tries++) {
      genotype = this.genetics.randomGenotype(this.rng);
    }
    return {
      id: this.nextOfferId++,
      sex,
      genotype,
      phenotype: this.genetics.express(genotype, this.genetics.rollEnvironment(this.rng)),
      ageDays: this.rng.int(OFFER_AGE_DAYS.min, OFFER_AGE_DAYS.max),
      price: ANIMAL_PRICES[sex],
      sold: false,
    };
  }

  /** A pageant just started: swap any unsold animals of its coat on the market for others. */
  private replaceBannedOffers(): void {
    const banned = this.bannedCoat;
    if (!banned) return;
    const before = this.offers;
    this.offers = this.offers.map((o) => (!o.sold && o.phenotype.coatColor === banned ? this.makeOffer(o.sex) : o));
    if (this.offers.some((o, i) => o !== before[i])) this.market.animalsReplaced();
  }

  private buyAnimal(offer: AnimalOffer): Animal | null {
    if (offer.sold || this.coins < offer.price) return null;
    this.coins -= offer.price;
    this.book('animals', -offer.price);
    this.hud.setCoins(this.coins);
    offer.sold = true;
    this.achievements.animalBought();
    // Arrives at the right-hand side of the pasture.
    const r = this.pastureRoam;
    return this.addAnimal(r.right - Phaser.Math.Between(0, 60), Phaser.Math.Between(r.top, r.bottom), offer.sex, offer.genotype, false, undefined, offer.phenotype, offer.ageDays);
  }

  private salaryOf(w: Worker): number {
    return WORKER_SALARY + (w.keepsRecords ? RECORDS_SALARY_EXTRA : 0) + (w.feeds ? FEEDING_SALARY_EXTRA : 0);
  }

  /** Pay for the rest of the current month, due when hiring. */
  private hiringCost(salary = WORKER_SALARY): number {
    const d = dateAt(this.gameTime);
    const left = daysInMonth(d.month) - d.dayOfMonth + 1;
    return Math.ceil((salary * left) / daysInMonth(d.month));
  }

  private hireAnalyst(): boolean {
    const cost = this.hiringCost(ANALYST_SALARY);
    if (this.analyst || this.coins < cost) return false;
    this.coins -= cost;
    this.book('wages', -cost);
    this.hud.setCoins(this.coins);
    this.placeAnalyst(ANALYST_NAMES[(this.nextWorkerId++ - 1) % ANALYST_NAMES.length]);
    if (this.market.isOpen) this.market.refresh();
    this.officeWindow.refresh();
    return true;
  }

  /** Puts the analyst on the field, by the door of the office (which opens). */
  private placeAnalyst(name: string): void {
    const x = OFFICE.x + 16;
    const y = OFFICE.y + OFFICE.height / 2 + 16;
    // In front of the office and the DNA lab.
    const depth = this.office.depth + 2;
    const painted = this.textures.exists('worker-analyst');
    const sprite = this.add.image(x, y, painted ? 'worker-analyst' : 'worker').setOrigin(0.5, 0.95).setDepth(depth);
    if (!painted) sprite.setTint(0xd4d3c9);
    // clay: handwritten like the cows' names (dark brown, a soft pale glow, no outline); painted: as before
    const tag =
      currentDesign() === 'clay'
        ? this.add
            .text(x, y + 1, name, { fontFamily: "'Patrick Hand', 'Comic Sans MS', cursive", fontSize: '15px', color: '#4a2c20' })
            .setShadow(0, 0, 'rgba(255, 250, 240, 0.85)', 4, false, true)
            .setResolution(2)
            .setOrigin(0.5, 0)
            .setDepth(depth + 0.5)
        : clayText(this, x, y + 1, name, 10, { fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#faf6ed', fontStyle: 'bold' })
            .setOrigin(0.5, 0)
            .setDepth(depth + 0.5);
    if (tag instanceof Phaser.GameObjects.Text && currentDesign() !== 'clay') tag.setStroke('#363230', 3);
    // Keep the name on the field.
    tag.x = Math.min(x, GAME_WIDTH - 4 - tag.width / 2);
    this.analyst = { name, sprite, tag };
    this.office.setOpen(true);
  }

  private fireAnalyst(): void {
    if (!this.analyst) return;
    this.analyst.sprite.destroy();
    this.analyst.tag.destroy();
    this.analyst = null;
    this.office.setOpen(false);
    this.officeWindow.refresh(); // the analysis goes with the analyst
  }

  private nextPaydayText(): string {
    const d = dateAt(this.gameTime);
    const inDays = daysInMonth(d.month) - d.dayOfMonth + 1;
    return L(
      `1 ${monthName((d.month + 1) % 12)} (in ${inDays} day${inDays === 1 ? '' : 's'})`,
      `1 ${monthName((d.month + 1) % 12, true)} (через ${count(inDays, '', '', 'день', 'дня', 'дней')})`,
    );
  }

  private hireWorker(): boolean {
    const cost = this.hiringCost();
    if (this.workers.length >= MAX_WORKERS || this.coins < cost) return false;
    this.coins -= cost;
    this.book('wages', -cost);
    this.hud.setCoins(this.coins);
    const r = this.pastureRoam;
    const name = COLLECTOR_NAMES[(this.nextWorkerId - 1) % COLLECTOR_NAMES.length];
    this.addWorker(r.right - 20, r.bottom - 10, this.nextWorkerId++, name);
    return true;
  }

  private addWorker(x: number, y: number, id: number, name: string): Worker {
    const worker = new Worker(this, x, y, id, name, this.pastureRoam, {
      findBottle: (w) => this.nearestFreeBottle(w),
      collect: (w, bottle) => this.workerCollects(w, bottle),
      findFeedSpot: (w) => this.nearestEmptySpot(w),
      spotNeedsHay: (spot) => this.feedSpots.includes(spot) && !this.spotHasHay(spot),
      feed: (w, spot) => this.workerFeeds(w, spot),
    });
    // a click on her switches straight to marking feeding spots (only Esc ends it); one who can't feed yet says so
    worker.setInteractive({ useHandCursor: true });
    worker.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!p.leftButtonDown() || this.slaughterMode || this.feedSpotMode) return;
      this.setFeedSpotMode(true);
      if (!worker.feeds) {
        this.floatText(
          worker.x,
          worker.y - worker.displayHeight - 8,
          L(`${worker.workerName} can't feed yet: teach her at the market (Workers)`, `${worker.workerName} пока не умеет кормить: обучите её на рынке («Работники»)`),
          '#faf6ed',
          14,
        );
      }
    });
    this.workers.push(worker);
    return worker;
  }

  private teachFeeding(workerId: number): boolean {
    const w = this.workers.find((x) => x.id === workerId);
    if (!w || w.feeds || this.coins < FEEDING_UPGRADE_PRICE) return false;
    this.coins -= FEEDING_UPGRADE_PRICE;
    this.book('wages', -FEEDING_UPGRADE_PRICE);
    this.hud.setCoins(this.coins);
    w.feeds = true;
    return true;
  }

  // --- Auto-feeding: marked spots that a feeding worker keeps in hay ---------------------------------------

  /** Is there hay on (or right by) this spot? */
  private spotHasHay(spot: FeedSpot): boolean {
    return this.foodPiles.some((p) => p.active && !p.isEmpty && Phaser.Math.Distance.Between(p.x, p.y, spot.x, spot.y) <= FEED_SPOT_RADIUS);
  }

  /** For a feeding worker: the nearest empty spot within reach that no other worker is heading for (and can be paid for). */
  private nearestEmptySpot(w: Worker): FeedSpot | null {
    if (this.coins < this.hayPrice) return null;
    const taken = new Set(this.workers.filter((o) => o !== w && o.feedTarget).map((o) => o.feedTarget!.id));
    let best: FeedSpot | null = null;
    let bestDist = FEED_REACH;
    for (const spot of this.feedSpots) {
      if (taken.has(spot.id) || this.spotHasHay(spot)) continue;
      const d = Phaser.Math.Distance.Between(w.x, w.y, spot.x, spot.y);
      if (d <= bestDist) [best, bestDist] = [spot, d];
    }
    return best;
  }

  /** A feeding worker reached a spot: puts down a portion if it still has none (paid for like any other). */
  private workerFeeds(w: Worker, spot: FeedSpot): void {
    if (!this.feedSpots.includes(spot) || this.spotHasHay(spot)) return;
    if (!this.putDownFood(FOODS[0], spot.x, spot.y, 'pasture')) {
      this.floatText(w.x, w.y - 50, L('No coins for hay', 'Нет монет на сено'), '#faf6ed', 13);
    }
  }

  /** Hay mode, Shift+click: marks a feeding spot there, or unmarks the one under the pointer. */
  private toggleFeedSpot(x: number, y: number): void {
    const near = this.feedSpots.find((s) => Phaser.Math.Distance.Between(s.x, s.y, x, y) <= FEED_SPOT_RADIUS);
    if (near) {
      this.feedSpots = this.feedSpots.filter((s) => s !== near);
    } else {
      if (!this.pastureArea.contains(x, y) || this.corral.area.contains(x, y)) {
        this.floatText(x, y - 20, L('Feeding spots go on the pasture', 'Места кормёжки — только на пастбище'), '#faf6ed', 14);
        return;
      }
      if (this.feedSpots.length >= MAX_FEED_SPOTS) {
        this.floatText(x, y - 20, L(`At most ${MAX_FEED_SPOTS} feeding spots`, `Не больше ${MAX_FEED_SPOTS} мест кормёжки`), '#faf6ed', 14);
        return;
      }
      const r = this.pastureRoam;
      this.feedSpots.push({ id: this.nextSpotId++, x: Phaser.Math.Clamp(x, r.left, r.right), y: Phaser.Math.Clamp(y, r.top, r.bottom) });
      if (!this.workers.some((w) => w.feeds)) {
        this.floatText(x, y - 20, L('Marked. Teach a milk collector to feed (Market → Workers).', 'Отмечено. Научите доярку кормить (Рынок → Работники).'), '#faf6ed', 13);
      }
    }
    this.drawFeedSpots();
  }

  /** The feeding spots on the ground: a dashed ring with a hay-coloured dot in the middle. */
  private drawFeedSpots(): void {
    if (!this.feedSpotLayer) return;
    const g = this.feedSpotLayer.clear();
    for (const s of this.feedSpots) {
      const rx = FEED_SPOT_RADIUS;
      const ry = FEED_SPOT_RADIUS * 0.55;
      g.fillStyle(0xe6b84a, 0.18).fillEllipse(s.x, s.y, rx * 2, ry * 2);
      g.lineStyle(2, 0x6b4a2a, 0.75);
      const steps = 16;
      for (let i = 0; i < steps; i += 2) {
        const a0 = (i / steps) * Math.PI * 2;
        const a1 = ((i + 1) / steps) * Math.PI * 2;
        g.beginPath();
        g.moveTo(s.x + Math.cos(a0) * rx, s.y + Math.sin(a0) * ry);
        g.lineTo(s.x + Math.cos(a1) * rx, s.y + Math.sin(a1) * ry);
        g.strokePath();
      }
      g.fillStyle(0xd9a03c, 0.9).fillCircle(s.x, s.y, 3);
    }
  }

  private teachRecords(workerId: number): boolean {
    const w = this.workers.find((x) => x.id === workerId);
    if (!w || w.keepsRecords || this.coins < RECORDS_UPGRADE_PRICE) return false;
    this.coins -= RECORDS_UPGRADE_PRICE;
    this.book('wages', -RECORDS_UPGRADE_PRICE);
    this.hud.setCoins(this.coins);
    w.keepsRecords = true;
    return true;
  }

  private fireWorker(workerId: number): void {
    const index = this.workers.findIndex((x) => x.id === workerId);
    if (index < 0) return;
    const [w] = this.workers.splice(index, 1);
    w.destroy();
  }

  /** 1st of the month: pay every worker; those you can't pay leave. The analyst is paid last, so when money is short the analyst goes first. */
  private payday(): void {
    for (const w of [...this.workers]) {
      const salary = this.salaryOf(w);
      if (this.coins >= salary) {
        this.coins -= salary;
        this.book('wages', -salary);
        this.floatText(w.x, w.y - 40, L(`Paid ${salary} coins`, `Зарплата: ${coins(salary)}`), '#e1bfa8', 14);
      } else {
        this.floatText(w.x, w.y - 40, L(`${w.workerName} quit: no pay!`, `${w.workerName} уволилась: нечем платить!`), '#faf6ed', 15);
        this.fireWorker(w.id);
        this.achievements.staffQuit();
      }
    }
    if (this.analyst) {
      const { sprite, name } = this.analyst;
      if (this.coins >= ANALYST_SALARY) {
        this.coins -= ANALYST_SALARY;
        this.book('wages', -ANALYST_SALARY);
        this.floatText(sprite.x, sprite.y - 40, L(`Paid ${ANALYST_SALARY} coins`, `Зарплата: ${coins(ANALYST_SALARY)}`), '#e1bfa8', 14);
      } else {
        this.floatText(sprite.x, sprite.y - 40, L(`${name} quit: no pay!`, `${name} уволился: нечем платить!`), '#faf6ed', 15);
        this.fireAnalyst();
        this.achievements.staffQuit();
      }
    }
    this.hud.setCoins(this.coins);
  }

  /** Nearest bottle on the ground that no other worker is heading for. */
  private nearestFreeBottle(w: Worker): MilkBottle | null {
    const taken = new Set(this.workers.filter((o) => o !== w).map((o) => o.target));
    let best: MilkBottle | null = null;
    let bestDist = Infinity;
    for (const b of this.bottles.getChildren() as MilkBottle[]) {
      if (!b.active || taken.has(b)) continue;
      const d = Phaser.Math.Distance.Between(w.x, w.y, b.x, b.y);
      if (d < bestDist) [best, bestDist] = [b, d];
    }
    return best;
  }

  private workerCollects(w: Worker, bottle: MilkBottle): boolean {
    if (!bottle.active || !this.bottles.contains(bottle)) return false;
    this.bottles.remove(bottle);
    bottle.disableInteractive();
    bottle.flyTo(this.hud.milkIcon.x, this.hud.milkIcon.y, () => this.market.add(bottle.milk));
    this.herdStats.countCarton();
    this.achievements.milkCollected(bottle.milk);
    if (w.keepsRecords) {
      this.milkRecords.record(bottle.milk);
      this.notebook.refreshWorkerNotes();
    }
    return true;
  }

  /** Rows for the notebook's Worker's notes tab. */
  private workerNotes(): WorkerNotes {
    return {
      recorders: this.workers.filter((w) => w.keepsRecords).length,
      rows: this.milkRecords
        .stats()
        .sort((a, b) => b.bottles - a.bottles)
        .map((st) => ({
          animal: this.displayName(st.cowId),
          bottles: st.bottles,
          averageQuality: st.averageQuality,
          gap: st.averageGapMs === null ? '–' : every(st.averageGapMs),
          gapMs: st.averageGapMs,
          alive: this.animals.some((a) => a.id === st.cowId),
        })),
    };
  }

  private openNotebook(): void {
    this.animalPopup.dismiss();
    this.setSlaughterMode(false);
    this.setFenceMode(false);
    this.setPlacingFood(null);
    this.market.close();
    this.notebook.open();
  }

  // --- Game speed -----------------------------------------------------------

  /**
   * Freezes or resumes time: animals, hunger, milk, pregnancies, workers,
   * sequencing and the calendar stop. While paused the player can only look
   * around (menus, notebook, results), buy and sell — no collecting milk, moving
   * or breeding animals, sequencing, slaughtering, feeding or building fences.
   */
  setPaused(paused: boolean): void {
    if (paused) {
      this.setSlaughterMode(false);
      this.setPlacingFood(null);
      this.sequencingDialog.close();
    }
    clock.paused = paused;
    this.time.paused = paused;
    this.hud.setPaused(paused);
  }

  /**
   * True (and tells the player) if the game is paused and so this action isn't
   * allowed. (x, y) is where to show the note; defaults to the pointer.
   */
  private blockedByPause(x?: number, y?: number): boolean {
    if (!clock.paused) return false;
    const p = this.input.activePointer;
    this.floatText(x ?? p.worldX, (y ?? p.worldY) - 20, L('Paused — press Space to continue', 'Пауза — нажмите Пробел, чтобы продолжить'), '#faf6ed', 14);
    return true;
  }

  /** Sets how fast the game runs (animals, timers and animations). */
  /**
   * Publishes a paper on the player's guess about one position: costs
   * PUBLISH_COST and tells only whether the guess is right.
   */
  private publishPaper(locus: number): Publication | string {
    const guess = this.geneGuesses.get(locus);
    const why = cannotPublish(guess);
    if (why) return why;
    if (this.coins < PUBLISH_COST) return L(`Not enough coins (a paper costs ${PUBLISH_COST}).`, `Не хватает монет (статья стоит ${PUBLISH_COST}).`);
    this.addCoins(-PUBLISH_COST, 'papers');
    const paper: Publication = {
      date: formatDate(dateAt(this.gameTime)),
      day: this.today,
      locus,
      affects: guess.affects,
      correct: guessIsCorrect(this.genetics, guess, locus),
    };
    this.publications.push(paper);
    this.achievements.papers(this.publications);
    this.farmEvents.onPublish(locus, paper.affects, paper.correct);
    this.saveAfterPaper();
    return paper;
  }

  /**
   * A published paper is final: the game is written into both the save and the autosave at once, so loading an
   * older save can't take the referees' answer back. A notice says so for a few seconds.
   */
  private saveAfterPaper(): void {
    if (this.cannotSave()) return; // the tutorial (nothing is saved there)
    const data = this.saveData();
    const error = writeSave(data, 'manual') ?? writeSave(data, 'auto');
    if (error) {
      this.toast.show(L(`Paper published — but the game could not be saved: ${error}`, `Статья опубликована, но игру сохранить не удалось: ${error}`), 5000);
      return;
    }
    this.lastSaveAt = Date.now();
    this.toast.show(L('Paper published · saving the game (your save and the autosave)…', 'Статья опубликована · сохраняем игру (ваше сохранение и автосохранение)…'));
  }

  /** Writes a change of coins (already made) into the farm's books. */
  private book(category: MoneyCategory, amount: number): void {
    this.ledger.record(this.today, category, amount);
  }

  /** Adds (or, if negative, takes away) coins, written in the books under `category`. */
  addCoins(amount: number, category: MoneyCategory = 'other'): void {
    this.coins += amount;
    this.book(category, amount);
    this.hud.setCoins(this.coins);
    if (this.market.isOpen) this.market.refresh();
  }

  setGameSpeed(speed: number): void {
    clock.speed = speed;
    this.time.timeScale = speed;
    this.tweens.timeScale = speed;
    this.hud.setSpeed(speed, speed > GAME_SPEEDS[0], speed < GAME_SPEEDS[GAME_SPEEDS.length - 1]);
  }

  /** One step slower (−1) or faster (+1) through GAME_SPEEDS. */
  private stepSpeed(direction: -1 | 1): void {
    const current = clock.speed;
    const next =
      direction > 0 ? GAME_SPEEDS.find((s) => s > current) : [...GAME_SPEEDS].reverse().find((s) => s < current);
    if (next !== undefined) this.setGameSpeed(next);
  }

  /** The game's windows, topmost first (Esc closes the first open one). */
  private windows(): { readonly isOpen: boolean; close(): void }[] {
    return [this.sequencingDialog, this.sequencingRecords, this.officeWindow, this.notebook, this.newsPanel, this.help, this.market, this.animalPopup];
  }

  /** M / L / A open windows only when nothing must be answered first (the final note). */
  private hotkeysAllowed(): boolean {
    return !this.inLastChance && !this.newsPanel.isFinal && !this.statsWindow.isFinal;
  }

  private openRecords(): void {
    this.animalPopup.dismiss();
    this.setSlaughterMode(false);
    this.setFenceMode(false);
    this.setPlacingFood(null);
    this.market.close();
    this.sequencingRecords.open();
  }

  /** Opens the analyst's office (while boarded up, it offers to hire an analyst). */
  private openOffice(tab?: 'stillborns' | 'assoc'): void {
    this.animalPopup.dismiss();
    this.setSlaughterMode(false);
    this.setFenceMode(false);
    this.setPlacingFood(null);
    this.market.close();
    this.officeWindow.open(tab);
  }

  // --- DNA sequencing -------------------------------------------------------

  /** Loci (0-based) already read for this animal. */
  private knownLoci(animalId: number): Set<number> {
    const record = this.sequenceRecords.find((r) => r.animalId === animalId);
    const known = new Set<number>();
    record?.loci.forEach((l, i) => l && known.add(i));
    return known;
  }

  /** The animal card's "Breed" button: walks the animal there, as if it had been dragged in. */
  private sendToCorral(a: Animal): void {
    if (this.blockedByPause(a.x, a.y - a.displayHeight)) return;
    const at = { x: a.x, y: a.y - a.displayHeight / 2 - 20 };
    if (a.area === 'corral') {
      this.floatText(at.x, at.y, L(`${a.label} is already in the corral`, `${a.label}: уже в загоне`), '#faf6ed', 14);
      return;
    }
    const reason = this.corral.rejectReason(a);
    if (reason) {
      this.floatText(at.x, at.y, reason, '#faf6ed', 15);
      return;
    }
    this.animalPopup.close();
    this.corral.add(a);
    const r = this.corral.roam;
    a.relocate('corral', r, Phaser.Math.Between(r.left + 12, r.right - 12), Phaser.Math.Between(r.top + 8, r.bottom - 8));
    this.time.delayedCall(560, () => this.tryMating()); // once it has arrived (the walk takes half a second)
  }

  /**
   * While an animal's card is open, the card's keys (to the corral, sequence) win over the game's own: in Russian
   * they share keys with the market (Р) and hay (С), in English the corral's B is the fence tool's.
   */
  private cardKey(key: string): boolean {
    return this.animalPopup.showingMenu && (key === HOTKEYS.corral.key || key === HOTKEYS.sequence.key);
  }

  /** Opens the position picker for this animal (unless it's queued or fully read). */
  private requestSequencing(a: Animal): void {
    if (this.blockedByPause(a.x, a.y - a.displayHeight)) return;
    const at = { x: a.x, y: a.y - a.displayHeight / 2 };
    if (this.sequencer.has(a.id)) {
      this.floatText(at.x, at.y - 20, L(`${a.label} is already in the queue`, `${a.label}: уже в очереди`), '#faf6ed', 14);
      return;
    }
    if (this.knownLoci(a.id).size === NUM_LOCI) {
      this.floatText(at.x, at.y - 20, L(`${a.label} is already fully sequenced`, `${a.label}: геном уже прочитан целиком`), '#faf6ed', 14);
      return;
    }
    if (this.coins < sequencingCost(1)) {
      this.floatText(at.x, at.y - 20, L(`Sequencing costs ${sequencingCost(1)} coins per position`, `Секвенирование стоит ${coins(sequencingCost(1))} за позицию`), '#faf6ed', 14);
      return;
    }
    this.animalPopup.dismiss();
    this.sequencingDialog.open(a);
  }

  /** Pays for and sends off a DNA sample (a vial flies from the animal to the machine). */
  private startSequencing(a: Animal, loci: number[]): void {
    if (this.blockedByPause()) return;
    const cost = sequencingCost(loci.length);
    if (a.dead || this.sequencer.has(a.id) || loci.length === 0 || this.coins < cost) return;
    const at = { x: a.x, y: a.y - a.displayHeight / 2 };
    this.coins -= cost;
    this.book('sequencing', -cost);
    this.hud.setCoins(this.coins);
    const sample: Sample = {
      animalId: a.id,
      label: a.label,
      sex: a.sex,
      coat: a.phenotype.coatColor,
      size: a.phenotype.bodySize,
      genotype: a.genotype,
      loci,
    };
    // Reserve the place in the queue now so it can't be ordered twice.
    this.sequencer.enqueue(sample);
    const vial = this.add.image(at.x, at.y, 'vial').setDepth(HUD_DEPTH - 5);
    this.tweens.add({
      targets: vial,
      x: this.sequencer.x,
      y: this.sequencer.y - 10,
      duration: 700,
      ease: 'Sine.InOut',
      onComplete: () => vial.destroy(),
    });
    this.floatText(at.x, at.y - 20, L(`−${cost} coins: DNA sample taken`, `−${coins(cost)}: образец ДНК взят`), '#faf6ed', 14);
  }

  /** Gives every animal the DNA lab has read (at one position or more) its blue ear tag. */
  private markSequenced(): void {
    const read = new Set(this.sequenceRecords.filter((r) => r.loci.some(Boolean)).map((r) => r.animalId));
    for (const a of this.animals) if (!a.dead) a.setSequenced(read.has(a.id));
  }

  /** Adds what was read to the animal's record and notes it in the notebook. */
  private finishSequencing(sample: Sample): void {
    let record = this.sequenceRecords.find((r) => r.animalId === sample.animalId);
    if (!record) {
      record = {
        no: this.sequenceRecords.length + 1,
        animalId: sample.animalId,
        sex: sample.sex,
        coat: sample.coat,
        size: sample.size,
        loci: Array(NUM_LOCI).fill(null),
        updated: 0,
      };
      this.sequenceRecords.push(record);
    }
    const [c1, c2] = sample.genotype;
    for (const i of sample.loci) record.loci[i] = [c1[i], c2[i]];
    record.updated = ++this.sequencingUpdates;
    this.markSequenced();
    this.achievements.sequenced(this.sequenceRecords.length);

    const name = this.nameOf(sample.animalId);
    this.floatText(this.sequencer.x, this.sequencer.y - 110, L(`DNA of ${name} sequenced`, `ДНК прочитана: ${name}`), '#faf6ed', 15);
    this.sequencingRecords.refresh();
    this.officeWindow.refresh();
  }

  // --- Breeding history ----------------------------------------------------

  /** The latest crossing of this cow that hasn't ended in a birth or loss yet. */
  private openCrossing(motherId: number): Crossing | undefined {
    return [...this.crossings]
      .reverse()
      .find((c) => c.mother === motherId && c.calf === null && !c.stillborn);
  }

  /**
   * One line per crossing, always showing current names:
   * "Daisy × Ferdinand → ♂ Bambi" (unnamed animals show their number, e.g. "Calf #6").
   */
  private describeCrossing(c: Crossing): string {
    const parents = `${this.displayName(c.mother)} × ${this.displayName(c.father)}`;
    let outcome: string;
    if (c.stillborn) outcome = `${c.stillborn === 'female' ? '♀' : '♂'} ${L('stillborn calf', 'выкидыш')}`;
    else if (c.calf === null) outcome = L('expecting a calf', 'ждёт телёнка');
    else {
      const calf = this.animals.find((a) => a.id === c.calf);
      const sex = this.sexOf(c.calf) === 'female' ? '♀' : '♂';
      outcome = `${sex} ${this.displayName(c.calf)}${calf ? ` (${coatLabel(calf.phenotype.coatColor)})` : ''}`;
    }
    return `${parents} → ${outcome}`;
  }

  /**
   * Traits as the player can observe them, for the association plots: coat and
   * size are seen at sequencing time; milk comes from the worker's records;
   * meat quality from animals the player slaughtered.
   */
  private observedTraits(): TraitSeries[] {
    // the M.Sc. level's reference animals are measured too (milk for the cows only), as if a worker had recorded it
    const milk: { cowId: number; averageQuality: number; averageGapMs: number | null }[] = [
      ...this.milkRecords.stats(),
      ...this.references
        .filter((r) => r.sex === 'female')
        .map((r) => ({ cowId: r.id, averageQuality: r.phenotype.milkQuality, averageGapMs: r.phenotype.milkInterval })),
    ];
    const meat = new Map(this.meatQualitySeen);
    for (const r of this.references) meat.set(r.id, Math.round(r.phenotype.meatQuality));
    const howMilk = L(
      'Hire a milk collector and teach them record keeping (Market → Workers): their records give each cow\'s milk.',
      'Наймите доярку и обучите её ведению записей (Рынок → Работники): по её записям видно молоко каждой коровы.',
    );
    return [
      // Body size, cows and bulls on one plot: each animal's size is already relative to the average of its own sex
      // (1.0× = an average cow, or an average bull; bulls are only drawn bigger), so the two don't form separate clumps.
      {
        key: 'size',
        affects: 'bodySize',
        label: L('Body size', 'Вес тела'),
        unit: L('% of average for its sex', '% от среднего для пола'),
        values: new Map(this.allRecords().map((r) => [r.animalId, Math.round(r.size * 100)])),
        howToGet: L('Sequence some animals.', 'Секвенируйте несколько животных.'),
      },
      {
        key: 'milkRate',
        affects: 'milkInterval',
        label: L('Milk rate', 'Удойность'),
        unit: L('cartons per month', 'упаковок в месяц'),
        values: new Map(milk.filter((m) => m.averageGapMs).map((m) => [m.cowId, Math.round(((30 * DAY_MS) / m.averageGapMs!) * 100) / 100])),
        howToGet: howMilk,
      },
      {
        key: 'milkQuality',
        affects: 'milkQuality',
        label: L('Milk fat', 'Жирность молока'),
        unit: L('average fat %', 'средняя жирность, %'),
        values: new Map(milk.map((m) => [m.cowId, milkFat(m.averageQuality)])),
        howToGet: howMilk,
      },
      {
        key: 'meatQuality',
        affects: 'meatQuality',
        label: L('Meat quality', 'Качество мяса'),
        unit: L('marbling score', 'балл мраморности'),
        values: meat,
        howToGet: L('Meat quality is seen when an animal is slaughtered.', 'Качество мяса видно, когда животное забивают.'),
      },
    ];
  }

  /** The breeding history for the notebook's family tree, with current names. */
  private breedingHistory(): BreedingHistory {
    const animals = new Map<number, PedigreeAnimal>();
    const add = (id: number | null) => {
      if (id === null || animals.has(id)) return;
      const live = this.animals.find((a) => a.id === id);
      // an institute animal (the guessing tutorial's have a breeding history): not on the farm, but not gone either
      const reference = this.references.find((r) => r.id === id);
      const sex = live?.sex ?? reference?.sex ?? this.formerSexes.get(id);
      const coat = live?.phenotype.coatColor ?? reference?.phenotype.coatColor ?? this.formerCoats.get(id);
      if (!sex || !coat) return;
      animals.set(id, { id, name: this.nameOf(id), sex, coat, gone: !live && !reference });
    };
    for (const c of this.crossings) [c.mother, c.father, c.calf].forEach(add);
    const crossings: PedigreeCrossing[] = this.crossings.map((c) => ({
      mother: c.mother,
      father: c.father,
      calf: c.calf,
      outcome: c.stillborn ? 'stillborn' : c.calf === null ? 'expecting' : 'born',
      stillbornSex: c.stillborn,
      text: this.describeCrossing(c),
    }));
    return { animals, crossings };
  }

  /** Sex of an animal, living or not. */
  private sexOf(id: number): Sex | undefined {
    return this.animals.find((a) => a.id === id)?.sex ?? this.formerSexes.get(id);
  }

  /**
   * The animal's name ("Daisy"), or its number if unnamed ("Cow #3"); "†" marks animals that are gone. The M.Sc.
   * level's university animals have their own names (and no "†": they are alive, just not here).
   */
  private displayName(id: number): string {
    const live = this.animals.find((a) => a.id === id);
    if (live) return live.label;
    const reference = this.references.find((r) => r.id === id);
    if (reference) return referenceName(reference);
    return `${this.formerName(id) ?? L(`Animal #${id}`, `Животное №${id}`)} †`;
  }

  private openMarket(tab?: MarketTab): void {
    this.animalPopup.dismiss();
    this.setSlaughterMode(false);
    this.setFenceMode(false);
    this.setPlacingFood(null);
    this.market.open(tab);
  }

  /** Display name of a living animal, or the last name of one that is gone. */
  /**
   * A gone animal's name as remembered — its default name ("Cow #3" / «Корова №3») in the current language, since a
   * save made in the other language remembers it in that one.
   */
  private formerName(id: number): string | undefined {
    const name = this.formerNames.get(id);
    if (!name) return name;
    const en = /^(Cow|Bull|Calf|Animal) #(\d+)$/.exec(name);
    const ru = /^(Корова|Бык|Телёнок|Животное) №(\d+)$/.exec(name);
    const kinds = { Cow: 'Корова', Bull: 'Бык', Calf: 'Телёнок', Animal: 'Животное' } as const;
    if (RU && en) return `${kinds[en[1] as keyof typeof kinds]} №${en[2]}`;
    if (!RU && ru) return `${(Object.keys(kinds) as (keyof typeof kinds)[]).find((k) => kinds[k] === ru[1])} #${ru[2]}`;
    return name;
  }

  private nameOf(id: number): string {
    const reference = this.references.find((r) => r.id === id);
    if (reference) return referenceName(reference);
    return this.animals.find((a) => a.id === id)?.label ?? this.formerName(id) ?? L(`Animal #${id}`, `Животное №${id}`);
  }

  /** What the player has on record about an animal, for its popup: parents, milk, calves. */
  private animalRecords(animal: Animal): AnimalRecord[] {
    return this.recordsOf(animal.id);
  }

  /**
   * What the player has on record about an animal by id — on the farm, gone, or one of the institute's: parents, milk
   * (a worker's records, or the institute's), meat (seen at slaughter, or the institute's), calves.
   */
  private recordsOf(id: number): AnimalRecord[] {
    const out: AnimalRecord[] = [];
    const live = this.animals.find((a) => a.id === id);
    const reference = this.references.find((r) => r.id === id);
    const parents = live?.parents ?? this.crossings.find((c) => c.calf === id);
    if (parents) out.push({ label: L('Parents', 'Родители'), text: `${this.displayName(parents.mother)} × ${this.displayName(parents.father)}` });
    const milk = this.milkRecords.stats().find((m) => m.cowId === id);
    if (milk) {
      const gap = milk.averageGapMs === null ? '' : L(`, milked ${every(milk.averageGapMs)}`, `, доится ${every(milk.averageGapMs)}`);
      const cartons = count(milk.bottles, 'carton', 'cartons', 'упаковка', 'упаковки', 'упаковок');
      out.push({
        label: L('Milk', 'Молоко'),
        text: `${cartons}, ${L('avg fat', 'ср. жирность')} ${fatText(milk.averageQuality)}${gap}`,
        // the same with icons: cartons recorded, average fat, how often she gives milk
        items: [
          { icon: 'milk', text: String(milk.bottles), title: L(`${cartons} recorded`, `Записано: ${cartons}`) },
          { icon: 'cat-fat', text: fatText(milk.averageQuality), title: L('Average fat', 'Средняя жирность') },
          ...(milk.averageGapMs === null
            ? []
            : [{ icon: 'cat-milkrate', text: every(milk.averageGapMs), title: L('How often she gives milk', 'Как часто доится') }]),
        ],
      });
    } else if (reference?.sex === 'female') {
      // an institute cow: her measured milk, from the institute's records
      const { milkQuality, milkInterval } = reference.phenotype;
      out.push({
        label: L('Milk', 'Молоко'),
        text: `${L('avg fat', 'ср. жирность')} ${fatText(milkQuality)}, ${L(`milked ${every(milkInterval)}`, `доится ${every(milkInterval)}`)}`,
        items: [
          { icon: 'cat-fat', text: fatText(milkQuality), title: L('Average fat', 'Средняя жирность') },
          { icon: 'cat-milkrate', text: every(milkInterval), title: L('How often she gives milk', 'Как часто доится') },
        ],
      });
    }
    const meat = this.meatQualitySeen.get(id) ?? (reference ? Math.round(reference.phenotype.meatQuality) : undefined);
    if (meat !== undefined) {
      out.push({
        label: L('Meat', 'Мясо'),
        text: gradeText(meat),
        items: [{ icon: 'cat-meat', text: gradeText(meat), title: L('Meat class (marbling)', 'Класс мяса (мраморность)') }],
      });
    }
    const own = this.crossings.filter((c) => c.mother === id || c.father === id);
    const calves = own.flatMap((c) => (c.calf === null ? [] : [this.displayName(c.calf)]));
    const stillborn = own.filter((c) => c.stillborn).length;
    if (calves.length || stillborn) {
      // every calf by name (the card wraps a long list)
      const parts = [];
      if (calves.length) parts.push(`${calves.length} (${calves.join(', ')})`);
      if (stillborn) parts.push(L(`${stillborn} stillborn`, `${stillborn} ${plural(stillborn, 'выкидыш', 'выкидыша', 'выкидышей')}`));
      out.push({ label: L('Calves', 'Телята'), text: parts.join(' + ') });
    }
    return out;
  }

  /**
   * The DNA lab's card for an animal (on hovering its picture): as the field's card when it is on the farm (name,
   * status, records); for one gone or the institute's, what is on record about it.
   */
  private animalInfo(id: number): { title: string; status: string; gone: boolean; records: AnimalRecord[] } {
    const live = this.animals.find((a) => a.id === id);
    const reference = this.references.find((r) => r.id === id);
    // one gone from the farm (sold, slaughtered, dead) gets the field's grave instead of a status
    const status = live
      ? describeStatus(live)
      : reference
        ? L("From the institute's herd: your supervisor's records", 'Из стада института: данные научного руководителя')
        : '';
    return { title: this.displayName(id).replace(/ †$/, ''), status, gone: !live && !reference, records: this.recordsOf(id) };
  }

  // --- Herd -----------------------------------------------------------------

  private addAnimal(
    x: number,
    y: number,
    sex: Sex,
    genotype: Genotype,
    calf: boolean,
    parents?: Parentage,
    /** Already-rolled traits (an animal bought as offered); otherwise rolled now. */
    phenotype?: Phenotype,
    /** Age in days when it enters the game (a calf is newborn). */
    ageDays = 0,
    /** An animal from a saved game keeps its id and lifespan. */
    saved?: { id: number; lifespanMs: number },
  ): Animal {
    const animal = new Animal(this, x, y, {
      id: saved ? saved.id : this.nextAnimalId++,
      sex,
      genotype,
      phenotype: phenotype ?? this.genetics.express(genotype, this.genetics.rollEnvironment(this.rng)),
      calf,
      parents,
      ageMs: ageDays * DAY_LENGTH_MS,
      lifespanMs: saved ? saved.lifespanMs : this.rng.int(LIFESPAN_DAYS.min * DAY_LENGTH_MS, LIFESPAN_DAYS.max * DAY_LENGTH_MS),
      bounds: this.pastureRoam,
      events: {
        onMilk: (a) => this.produceMilk(a),
        onBirth: (mother, sire) => this.giveBirth(mother, sire),
        onGrownUp: (a) => {
          this.floatText(a.x, a.y - 40, L(`${a.label} grew up!`, `${a.label} ${a.sex === 'female' ? 'подросла' : 'подрос'}!`), '#faf6ed', 15);
          if (a.input) a.input.cursor = this.cursorOver(a); // grown up, it can be slaughtered now
          this.achievements.grownUp(a);
        },
        onStarved: (a) => this.starve(a),
        onOldAge: (a) => {
          this.floatText(a.x, a.y - a.displayHeight - 8, L(`${a.label} died of old age`, `${a.label} ${ruSex(a, 'умерла', 'умер')} от старости`), '#f5f0e4', 16);
          this.leaveGrave(a, 'oldAge');
          this.removeAnimal(a);
        },
        findFood: (a) => this.nearestFood(a),
        canWalk: (_a, fx, fy, tx, ty) => !this.fences.blocks(fx, fy, tx, ty),
      },
    });
    animal.setInteractive({ useHandCursor: true, draggable: true });
    if (animal.input) animal.input.cursor = this.cursorOver(animal);
    // A left press-and-release without moving counts as a tap: opens its menu,
    // or the slaughter confirmation in slaughter mode.
    onTap(animal, () => animal.emit('tap'));
    animal.on('tap', () => {
      if (this.toolActive) return; // the click put down food / drew a fence instead
      if (this.slaughterMode) this.slaughter(animal);
      else this.animalPopup.open(animal);
    });
    this.animals.push(animal);
    this.events.emit(ANIMAL_ADDED, animal);
    return animal;
  }

  /** Takes an animal out of the game (it plays its own death animation). */
  private removeAnimal(a: Animal): void {
    const index = this.animals.indexOf(a);
    if (index < 0) return;
    this.formerSexes.set(a.id, a.sex);
    this.formerCoats.set(a.id, a.phenotype.coatColor);
    const crossing = a.pregnancy ? this.openCrossing(a.id) : undefined;
    if (crossing) {
      // The calf will never be born: the crossing tells nothing, so it leaves the breeding history.
      this.crossings.splice(this.crossings.indexOf(crossing), 1);
      this.notebook.refreshHistory();
    }
    this.animals.splice(index, 1);
    this.formerNames.set(a.id, a.label);
    this.corral.remove(a);
    if (this.animalPopup.target === a) this.animalPopup.close();
    a.die();
    this.events.emit(ANIMAL_REMOVED, a);
  }

  // --- Food -----------------------------------------------------------------

  /** Puts one portion on the ground, paid for on the spot; returns false if the player can't afford it. */
  private putDownFood(food: FoodType, x: number, y: number, area: 'pasture' | 'corral'): boolean {
    const price = this.hayPrice;
    if (this.coins < price) return false;
    const r = area === 'corral' ? this.corral.roam : this.pastureRoam;
    x = Phaser.Math.Clamp(x, r.left - 10, r.right + 10);
    y = Phaser.Math.Clamp(y, r.top, r.bottom + 10);
    this.addCoins(-price, 'hay');
    this.floatText(x, y - 24, `−${price}`, '#f7ebe2', 14);
    this.foodPiles.push(new FoodPile(this, x, y, food, area));
    return true;
  }

  /** Nearest uneaten food pile in the animal's area. */
  private nearestFood(a: Animal): FoodPile | null {
    this.foodPiles = this.foodPiles.filter((p) => p.active && !p.isEmpty);
    let best: FoodPile | null = null;
    let bestDist = Infinity;
    for (const pile of this.foodPiles) {
      if (pile.area !== a.area || !pile.hasRoomFor(a.id)) continue;
      // Only food it can walk to in a straight line (not behind a fence).
      if (a.area === 'pasture' && this.fences.blocks(a.x, a.y, pile.x, pile.y)) continue;
      const d = Phaser.Math.Distance.Between(a.x, a.y, pile.x, pile.y);
      if (d < bestDist) [best, bestDist] = [pile, d];
    }
    return best;
  }

  /** Food-placing mode (food counter or F): each click on the field puts down one portion. */
  private setPlacingFood(food: FoodType | null): void {
    if (food && this.blockedByPause()) return;
    if (food) {
      this.animalPopup.dismiss();
      this.setSlaughterMode(false);
      this.setFenceMode(false);
      this.feedSpotMode = false;
    }
    this.placingFood = food;
    this.hud.setFeedActive(food !== null);
    this.applyToolCursor();
    this.updateBanner();
    this.feedHint.setVisible(food !== null && this.workers.some((w) => w.feeds));
  }

  private placeFoodAt(x: number, y: number): void {
    const food = this.placingFood;
    if (!food) return;
    const area = this.corral.area.contains(x, y) ? 'corral' : this.pastureArea.contains(x, y) ? 'pasture' : null;
    if (!area) {
      if (y > 52) this.floatText(x, y - 20, L('Put food inside the pasture or corral', 'Кладите сено на пастбище или в загон'), '#faf6ed', 14);
      return;
    }
    if (!this.putDownFood(food, x, y, area)) {
      this.floatText(x, y - 20, L(`Not enough coins (hay costs ${this.hayPrice})`, `Не хватает монет (сено стоит ${this.hayPrice})`), '#faf6ed', 14);
    }
  }

  /**
   * Hay button or F key: start putting down hay (again to stop). Each portion
   * is paid for when it goes down.
   */
  private quickFeed(): void {
    if (this.placingFood) {
      this.setPlacingFood(null);
      return;
    }
    if (this.blockedByPause(this.hud.foodIcon.x + 30, this.hud.foodIcon.y + 50)) return;
    const hay = FOODS[0];
    if (this.coins < this.hayPrice) {
      this.floatText(this.hud.foodIcon.x + 30, this.hud.foodIcon.y + 40, L(`Not enough coins (hay costs ${this.hayPrice})`, `Не хватает монет (сено стоит ${this.hayPrice})`), '#faf6ed', 14);
      return;
    }
    this.market.close();
    this.setPlacingFood(hay);
  }

  /** Fence tool on/off (top-bar Fence button). */
  /** Fence drawing works while paused too (it changes nothing that runs on the clock). */
  private setFenceMode(on: boolean): void {
    if (on) {
      this.animalPopup.dismiss();
      this.setSlaughterMode(false);
      this.placingFood = null;
      this.hud.setFeedActive(false);
      this.feedHint?.setVisible(false);
      this.feedSpotMode = false;
    }
    this.fenceMode = on;
    this.fenceStart = null;
    this.fences.showPreview(null);
    this.hud.setFenceActive(on);
    this.applyToolCursor();
    this.updateBanner();
  }

  /** True while a tool (food placing, fence drawing) takes over clicks on the field. */
  private get toolActive(): boolean {
    return this.placingFood !== null || this.fenceMode || this.feedSpotMode;
  }

  private updateBanner(): void {
    if (this.fenceMode) {
      this.modeBanner
        .setText(
          L(
            'Drag to build a fence  ·  Click a fence to remove it  ·  Esc when done',
            'Протяните, чтобы поставить изгородь  ·  ЛКМ по изгороди убирает её  ·  Esc — готово',
          ),
        )
        .setBackgroundColor('#4a413ddd');
    }
    if (this.feedSpotMode) {
      this.modeBanner
        .setText(
          TOUCH
            ? L('Tap: mark or remove a feeding spot  ·  Tap here when done', 'Нажатие — поставить или убрать место кормёжки  ·  Нажмите сюда — готово')
            : L('Click: mark or remove a feeding spot  ·  Esc when done', 'ЛКМ — поставить или убрать место кормёжки  ·  Esc — готово'),
        )
        .setBackgroundColor('#684036ee');
    }
    // The fence tool and feeding-spot marking have a banner (how to remove, how to finish); the others' hover notes
    // say how they work.
    this.modeBanner.setVisible(this.fenceMode || this.feedSpotMode);
    // a phone has no Esc key: there, tapping the banner ends feeding-spot marking
    if (this.feedSpotMode && TOUCH) this.modeBanner.setInteractive({ useHandCursor: true });
    else this.modeBanner.disableInteractive();
  }

  /** Marking feeding spots: a click on a milk collector starts it, Esc ends it (on a phone, a tap on the banner). */
  private setFeedSpotMode(on: boolean): void {
    if (on) {
      this.animalPopup.dismiss();
      this.setSlaughterMode(false);
      this.setFenceMode(false);
      this.setPlacingFood(null);
    }
    this.feedSpotMode = on;
    this.applyToolCursor();
    this.updateBanner();
  }

  private starve(a: Animal): void {
    this.floatText(a.x, a.y - a.displayHeight - 8, L(`${a.label} died of hunger`, `${a.label} ${ruSex(a, 'умерла', 'умер')} от голода`), '#faf6ed', 16);
    this.leaveGrave(a, 'hunger');
    this.removeAnimal(a);
    this.achievements.animalStarved();
  }

  /** A grave where an animal died (of hunger or old age), for GRAVE_DAYS game days. */
  private leaveGrave(a: Animal, cause: DeathCause): void {
    this.graves.add({ x: a.x, y: a.y, name: a.label, female: a.sex === 'female', cause, diedAt: this.gameTime });
  }

  // --- Slaughter ------------------------------------------------------------

  private setSlaughterMode(on: boolean): void {
    if (on && this.blockedByPause()) return;
    if (on) {
      this.animalPopup.dismiss();
      this.market.close();
      this.placingFood = null;
      this.hud.setFeedActive(false);
      this.feedHint?.setVisible(false);
      if (this.fenceMode) this.setFenceMode(false);
      this.feedSpotMode = false;
    }
    this.slaughterMode = on;
    this.hud.setSlaughterActive(on);
    this.updateBanner();
    // Show the axe as the cursor everywhere, including over animals.
    this.applyToolCursor();
  }

  /** The cursor for the tool in use: the axe (slaughter), the hay stack (feeding), the hammer (fences), a crosshair (feeding spots). */
  private get toolCursor(): string {
    return this.slaughterMode ? this.axeCursor : this.placingFood ? this.hayCursor : this.fenceMode ? this.hammerCursor : this.feedSpotMode ? 'crosshair' : '';
  }

  /** The cursor over an animal: the tool's (the hand without one), but a "no" sign over a calf with the knife (calves can't be slaughtered). */
  private cursorOver(a: Animal): string {
    if (this.slaughterMode && !a.isAdult) return 'not-allowed';
    return this.toolCursor || 'pointer';
  }

  /** The cursor for the tool in use, also over animals. */
  private applyToolCursor(): void {
    this.input.setDefaultCursor(this.toolCursor);
    for (const a of this.animals) if (a.input) a.input.cursor = this.cursorOver(a);
  }

  /** The hay stack picture, cursor-sized (32 px tall), with its hot spot where the hay lands (its middle). */
  private makeHayCursor(): string {
    if (!this.textures.exists('food-hay')) return 'crosshair';
    const img = this.textures.get('food-hay').getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const sw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
    const sh = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
    const h = 32;
    const w = Math.round((sw / sh) * h);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return `url(${c.toDataURL()}) ${Math.round(w / 2)} ${Math.round(h / 2)}, crosshair`;
  }

  private slaughter(a: Animal): void {
    if (!a.isAdult && !a.dead) {
      // Calves can't be slaughtered. The knife stays in hand, to pick a grown animal instead.
      this.floatText(a.x, a.y - a.displayHeight / 2 - 20, L('Too young to slaughter', 'Слишком молодое для забоя'), '#faf6ed', 15);
      return;
    }
    this.setSlaughterMode(false);
    if (a.dead) return;
    const meat = butcher(a);
    this.meatQualitySeen.set(a.id, meat.quality);
    this.herdStats.countSlaughter(meat.quality);
    this.achievements.slaughtered(a, meat);
    const { x, y } = { x: a.x, y: a.y - a.displayHeight / 2 };
    this.removeAnimal(a);
    this.floatText(x, y - 20, L(
        `+${meat.kg} kg of meat, ${gradeText(meat.quality).toLowerCase()}${meat.old ? ' (old: half price)' : ''}`,
        `+${meat.kg} кг мяса, ${gradeText(meat.quality).toLowerCase()}${meat.old ? ' (старое: полцены)' : ''}`,
      ), '#faf6ed', 16);
    const icon = this.add.image(x, y, 'meat').setDepth(HUD_DEPTH + 1);
    this.tweens.add({
      targets: icon,
      x: this.hud.meatIcon.x,
      y: this.hud.meatIcon.y,
      duration: 700,
      delay: 300,
      ease: 'Cubic.In',
      onComplete: () => {
        icon.destroy();
        this.market.add(meat);
      },
    });
  }

  private setUpDragging(): void {
    this.input.dragDistanceThreshold = 6;
    this.input.on('dragstart', (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => {
      if (!(obj instanceof Animal) || this.toolActive) return;
      if (this.blockedByPause(obj.x, obj.y - obj.displayHeight)) return; // no moving or breeding while paused
      this.dragging.add(obj);
      obj.beginDrag();
    });
    this.input.on('drag', (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject, x: number, y: number) => {
      if (obj instanceof Animal && this.dragging.has(obj)) obj.setPosition(x, y);
    });
    this.input.on('dragend', (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => {
      if (!(obj instanceof Animal) || !this.dragging.delete(obj)) return;
      this.dropAnimal(obj);
    });
  }

  /** Decides what happens when the player lets go of a dragged animal. */
  private dropAnimal(a: Animal): void {
    if (this.sequencer.area.contains(a.x, a.y) && !this.office.area.contains(a.x, a.y)) {
      // A sample is taken; the animal goes back where it came from.
      this.requestSequencing(a);
      a.returnHome();
      return;
    }
    if (this.corral.area.contains(a.x, a.y)) {
      if (a.area !== 'corral') {
        const reason = this.corral.rejectReason(a);
        if (reason) {
          this.floatText(a.x, a.y - 45, reason, '#faf6ed', 15);
          a.returnHome();
          return;
        }
        this.corral.add(a);
      }
      a.setArea('corral', this.corral.roam);
      a.endDrag();
      this.tryMating();
    } else if (this.pastureArea.contains(a.x, a.y)) {
      if (a.area === 'corral') this.corral.remove(a);
      a.setArea('pasture', this.pastureRoam);
      a.endDrag();
    } else {
      a.returnHome();
    }
  }

  // --- Breeding -------------------------------------------------------------

  /** Takes an animal out of the corral, back to where it stood in the pasture (its own section). */
  private leaveCorral(a: Animal): void {
    this.corral.remove(a);
    a.relocate('pasture', this.pastureRoam, a.lastPasturePos.x, a.lastPasturePos.y);
  }

  /**
   * A bull and one or more cows (not pregnant) are in the corral: they spend a moment together (hearts), then
   * every cow is pregnant and they all go back to where they stood in the pasture.
   */
  private tryMating(): void {
    const { bull } = this.corral;
    const cows = this.corral.cows.filter((c) => !c.pregnancy);
    if (!bull || !cows.length || this.matingInProgress) return;
    this.matingInProgress = true;

    let turn = 0;
    const hearts = this.time.addEvent({
      delay: 350,
      repeat: Math.floor(MATING_MS / 350) - 1,
      callback: () => {
        const cow = cows[turn++ % cows.length];
        const x = (cow.x + bull.x) / 2 + Phaser.Math.Between(-20, 20);
        const y = Math.min(cow.y, bull.y) - 35;
        this.floatText(x, y, '♥', '#cc4a33', 20);
      },
    });

    this.time.delayedCall(MATING_MS, () => {
      hearts.remove();
      this.matingInProgress = false;
      // The player may have dragged the bull out meanwhile: the cows wait for a bull.
      if (this.corral.bull !== bull) {
        this.tryMating();
        return;
      }
      let bred = false;
      for (const cow of cows) {
        // … or one of the cows.
        if (!this.corral.cows.includes(cow)) continue;
        cow.conceive({ id: bull.id, genotype: bull.genotype });
        this.crossings.push({ mother: cow.id, father: bull.id, calf: null, day: this.today });
        this.floatText(cow.x, cow.y - 45, L(`${cow.label} is pregnant!`, `${cow.label} стельная!`), '#faf6ed', 16);
        this.leaveCorral(cow);
        bred = true;
      }
      if (bred) this.notebook.refreshHistory();
      // Cows put in while they were busy get their turn; otherwise the bull goes back too.
      if (this.corral.cows.some((c) => !c.pregnancy)) this.tryMating();
      else this.leaveCorral(bull);
    });
  }

  private giveBirth(mother: Animal, sire: Sire): void {
    const { genotype, mutations } = breed(mother.genotype, sire.genotype, this.rng);
    const sex: Sex = this.rng.next() < 0.5 ? 'female' : 'male';
    const r = this.pastureRoam;
    let x = Phaser.Math.Clamp(mother.x + Phaser.Math.Between(-30, 30), r.left, r.right);
    let y = Phaser.Math.Clamp(mother.y + Phaser.Math.Between(8, 20), r.top, r.bottom);
    // Born on the mother's side of any fence.
    if (this.fences.blocks(mother.x, mother.y, x, y)) [x, y] = [mother.x, mother.y];
    const crossingNow = this.openCrossing(mother.id);

    // Two copies of the recessive lethal allele: the calf doesn't survive.
    if (this.genetics.isLethal(genotype)) {
      if (crossingNow) crossingNow.stillborn = sex;
      this.achievements.stillborn(this.crossings.filter((c) => c.stillborn).length);
      this.farmEvents.onBirth(false);
      this.herdStats.countBirth(false);
      this.notebook.refreshHistory();
      this.floatText(x, y - 40, L(`${mother.label}'s calf was stillborn`, `${mother.label}: выкидыш`), '#faf6ed', 16);
      return;
    }

    const calf = this.addAnimal(x, y, sex, genotype, true, { mother: mother.id, father: sire.id, mutations });
    this.calvesBorn++;
    this.farmEvents.onBirth(true);
    this.herdStats.countBirth(true);
    if (crossingNow) crossingNow.calf = calf.id;
    this.achievements.sireCalves(this.crossings.filter((c) => c.father === sire.id && c.calf !== null).length);
    this.achievements.bredAnimal(calf);
    this.notebook.refreshHistory();
    const kind = sex === 'female' ? 'heifer' : 'bull';
    this.floatText(x, y - 40, L(`A ${kind} calf is born!`, sex === 'female' ? 'Родилась тёлочка!' : 'Родился бычок!'), '#e1bfa8', 16);
  }

  /**
   * Small bars above animals: hunger (bright orange; red and blinking when starving,
   * showing time left), pregnancy (pink) and growth (green).
   */
  private drawStatusBars(): void {
    const g = this.statusBars.clear();
    const blink = Math.floor(this.time.now / 300) % 2 === 0;
    for (const a of this.animals) {
      const bars: [number, number][] = [];
      // the painted art's colours: amber hay, rose, moss; starving blinks between two reds
      if (a.hungerState === 'starving') bars.push([1 - a.starvationProgress, blink ? 0xe0533f : 0xa8382a]);
      else if (a.hungerState === 'hungry') bars.push([a.satiety / 100, 0xdca23c]);
      if (a.pregnancyProgress !== null) bars.push([a.pregnancyProgress, 0xd9708a]);
      if (a.growthProgress !== null) bars.push([a.growthProgress, 0x86a24e]);
      bars.forEach(([progress, color], i) => {
        // a little wooden-framed bar: a dark brown rim, a cream paper track, the colour with a light streak on top
        const w = 32;
        const x = a.x - w / 2;
        const y = a.y - a.displayHeight * 0.95 - 7 - i * 9;
        g.fillStyle(0x000000, 0.18).fillRoundedRect(x - 2, y - 1, w + 4, 9, 4); // soft shadow
        g.fillStyle(0x5b3a28).fillRoundedRect(x - 2, y - 2, w + 4, 9, 4);
        g.fillStyle(0xf6f1e8).fillRoundedRect(x - 0.5, y - 0.5, w + 1, 6, 3);
        if (progress > 0) {
          const fw = Math.max(3, w * progress);
          g.fillStyle(color).fillRoundedRect(x, y, fw, 5, 2.5);
          g.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 1, y + 0.6, Math.max(1, fw - 2), 1.4, 0.7);
          g.fillStyle(0x000000, 0.15).fillRect(x + 1, y + 3.8, Math.max(1, fw - 2), 1.2);
        }
      });
      // Dying of old age (its last DYING_DAYS): a small hourglass above the head, running out.
      const dying = a.dyingProgress;
      if (dying !== null) {
        const cx = a.x;
        const cy = a.y - a.displayHeight * 0.95 - 16 - bars.length * 9;
        // a little wooden hourglass: two dark-wood caps, side posts, pale glass, amber sand running out
        const hw = 5;
        const hh = 7;
        g.fillStyle(0x000000, 0.18).fillEllipse(cx + 1, cy + hh + 5, hw * 3, 4);
        g.fillStyle(0xe6eef2, 0.9).fillTriangle(cx - hw, cy - hh, cx + hw, cy - hh, cx, cy);
        g.fillTriangle(cx - hw, cy + hh, cx + hw, cy + hh, cx, cy);
        const top = 1 - dying;
        g.fillStyle(0xdca23c, 1);
        if (top > 0.02) g.fillTriangle(cx - hw * top, cy - hh * top, cx + hw * top, cy - hh * top, cx, cy);
        g.fillTriangle(cx - hw * dying, cy + hh, cx + hw * dying, cy + hh, cx, cy + hh * (1 - dying));
        // a thin stream of sand falling through the neck, its grains moving down
        if (top > 0.02) {
          const t = (this.time.now / 380) % 1;
          g.fillStyle(0xdca23c, 1).fillRect(cx - 0.45, cy, 0.9, hh * (1 - dying) * 0.9);
          for (let k = 0; k < 3; k++) {
            const u = (t + k / 3) % 1;
            g.fillStyle(0xf2c66a, 1).fillCircle(cx, cy + 0.5 + u * (hh * (1 - dying) * 0.9 - 1), 0.75);
          }
        }
        g.lineStyle(1, 0x8fa4b0, 0.9).strokeTriangle(cx - hw, cy - hh, cx + hw, cy - hh, cx, cy).strokeTriangle(cx - hw, cy + hh, cx + hw, cy + hh, cx, cy);
        g.fillStyle(0x7a4a2c).fillRect(cx - hw - 1.6, cy - hh, 1.6, hh * 2).fillRect(cx + hw, cy - hh, 1.6, hh * 2);
        g.fillStyle(0x5b3a28).fillRoundedRect(cx - hw - 3, cy - hh - 3.4, hw * 2 + 6, 3.4, 1.5).fillRoundedRect(cx - hw - 3, cy + hh, hw * 2 + 6, 3.4, 1.5); // caps outside the glass, so all the sand shows
      }
    }
  }

  // --- Milk ---------------------------------------------------------------

  private produceMilk(cow: Animal): void {
    // Only cows out in the pasture leave bottles.
    if (cow.area !== 'pasture' || this.bottles.countActive() >= MAX_BOTTLES_ON_GROUND) return;

    const { x, y } = cow.milkSpot;
    const bx = Phaser.Math.Clamp(x, PASTURE.x + 16, PASTURE.x + PASTURE.width - 16);
    const by = Phaser.Math.Clamp(y, PASTURE.y + 40, PASTURE.y + PASTURE.height - 10);
    this.bottles.add(new MilkBottle(this, bx, by, produceBottle(cow, this.gameTime), (b) => this.collectMilk(b)));

    if (Math.random() < 0.5) this.floatText(cow.x, cow.y - 45, L('Moo!', 'Му-у!'), '#faf6ed', 15);
  }

  private collectMilk(bottle: MilkBottle): boolean {
    if (this.toolActive) return false; // that click put down food / drew a fence
    if (this.blockedByPause(bottle.x, bottle.y - 10)) return false;
    this.bottles.remove(bottle);
    bottle.flyTo(this.hud.milkIcon.x, this.hud.milkIcon.y, () => this.market.add(bottle.milk));
    this.herdStats.countCarton();
    this.achievements.milkCollected(bottle.milk);
    return true;
  }

  /** Called by the market when the player sells one or more products (shown around (x, y)). */
  private sell(products: readonly Product[], x: number, y: number): void {
    const price = products.reduce((sum, p) => sum + productPrice(p), 0);
    this.coins += price;
    for (const kind of ['milk', 'meat'] as const) {
      this.book(kind, products.filter((p) => p.kind === kind).reduce((sum, p) => sum + productPrice(p), 0));
    }
    this.floatText(x, y - 20, `+${price}`, '#e1bfa8', 18, HUD_DEPTH + 40);
    // A few coins fly to the top bar (one per item, at most five).
    const flying = Math.min(products.length, 5);
    for (let i = 0; i < flying; i++) {
      const coin = this.add.image(x + Phaser.Math.Between(-12, 12), y, 'coin').setDepth(HUD_DEPTH + 40);
      this.tweens.add({
        targets: coin,
        x: this.hud.coinIcon.x,
        y: this.hud.coinIcon.y,
        delay: i * 80,
        duration: 500,
        ease: 'Cubic.In',
        onComplete: () => {
          coin.destroy();
          if (i === flying - 1) {
            this.hud.setCoins(this.coins);
            if (this.market.isOpen) this.market.refresh();
          }
        },
      });
    }
  }

  // --- Visuals --------------------------------------------------------------

  private floatText(x: number, y: number, text: string, color: string, size = 20, depth = HUD_DEPTH - 1): void {
    const t = this.add
      .text(x, y, text, { fontFamily: 'Arial, sans-serif', fontSize: `${size}px`, color, fontStyle: 'bold' })
      .setOrigin(0.5)
      .setStroke('#363230', 4)
      .setDepth(depth);
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1200, ease: 'Sine.Out', onComplete: () => t.destroy() });
  }

  /**
   * The field: grass, tufts and wildflowers (redrawn by applySeason, always in
   * the same places), the pasture fence and the birches.
   */
  private drawField(): void {
    if (this.textures.exists('backdrop-spring')) {
      // the clay backdrop: one picture per season with the fences, birches, corral and DNA lab already in it
      this.groundKeys = seasonKeys('backdrop');
      this.ground = new SeasonalImages(this, 0, 0, this.groundKeys, -1000);
      this.ground.each((img) => img.setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT));
      return;
    }
    if (hasArt('ground-spring')) {
      // the season pictures the date needs are loaded as they are needed (updateGround)
      this.groundKeys = seasonKeys('ground');
      this.ground = new SeasonalImages(this, 0, 0, this.groundKeys, -1000);
      this.ground.each((img) => img.setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT));
      const { x, y, width: w, height: h } = PASTURE;
      for (const [x1, y1, x2, y2] of [[x, y, x + w, y], [x, y + h, x + w, y + h], [x, y, x, y + h], [x + w, y, x + w, y + h]]) paintedFence(this, x1, y1, x2, y2, -999);
      this.drawBirches();
      return;
    }
    this.fieldLayer = new BakedLayer(this, 0, 0, GAME_WIDTH, GAME_HEIGHT, -1000);
    this.meadow = makeMeadow(GAME_WIDTH, GAME_HEIGHT, 50, 160, 150);

    // fence
    const g = this.add.graphics().setDepth(-999);
    const { x, y, width: w, height: h } = PASTURE;
    g.lineStyle(5, PALETTE.fence);
    g.strokeRect(x, y, w, h);
    g.fillStyle(PALETTE.fencePost);
    const post = (px: number, py: number) => g.fillRect(px - 4, py - 4, 8, 8);
    for (let px = x; px <= x + w; px += 50) {
      post(px, y);
      post(px, y + h);
    }
    for (let py = y; py <= y + h; py += 50) {
      post(x, py);
      post(x + w, py);
    }

    this.drawBirches();
  }

  /**
   * Keeps in memory only the field's season pictures that show now or will within three weeks (each is a big
   * picture: four of them took most of the graphics memory). The others are let go, and loaded again in the background
   * before their season comes (the main menu loads anything missing anew).
   */
  private keepSeasonPictures(): void {
    if (!this.ground || !this.groundKeys) return;
    const needed = new Set<SeasonName>();
    for (let d = 0; d <= 21; d += 3) {
      const at = dateAt(this.gameTime + d * DAY_MS);
      const w = seasonWeights(at.month, at.dayOfMonth);
      for (const s of Object.keys(w) as SeasonName[]) if (w[s] > 0.001) needed.add(s);
    }
    for (const s of Object.keys(this.groundKeys) as SeasonName[]) {
      const key = this.groundKeys[s];
      const img = this.ground.images[s];
      if (needed.has(s)) {
        if (this.textures.exists(key) || this.groundLoading.has(key)) continue;
        const url = artUrl(key);
        if (!url) continue;
        this.groundLoading.add(key);
        loadArtImage(this, key, url);
        this.load.once(`filecomplete-image-${key}`, () => {
          this.groundLoading.delete(key);
          sizeArt(this);
          img.setTexture(key).setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
          this.seasonKey = ''; // blend again with the picture back
          this.applySeason(dateAt(this.gameTime));
        });
        this.load.start();
      } else if (this.textures.exists(key)) {
        img.setTexture('__DEFAULT').setVisible(false);
        this.textures.remove(key);
      }
    }
  }

  /** Recolors the field, the birches and the corral floor for the date (seasons blend over a few weeks). */
  private applySeason(date: GameDate): void {
    if (this.ground && date.day !== this.groundDay) {
      this.groundDay = date.day;
      this.keepSeasonPictures();
    }
    if (this.ground) {
      const w = seasonWeights(date.month, date.dayOfMonth);
      const key = (Object.values(w) as number[]).map((v) => v.toFixed(3)).join('|');
      if (key === this.seasonKey) return;
      this.seasonKey = key;
      this.ground.set(w);
      setNameSeason(w.winter > 0.5); // cow names: dark on snow, white on grass
      for (const b of this.birchArt) b.set(w);
      this.corral.setSeasonWeights(w);
      this.sequencer.setSnow(w.winter);
      this.office.setSnow(w.winter);
      return;
    }
    const look = seasonLook(date.month, date.dayOfMonth);
    const key = [look.grass, look.flowers[0], look.leaves.toFixed(2), look.snow.toFixed(2), look.leafShare.toFixed(2), look.itemShare.toFixed(2)].join('|');
    if (key === this.seasonKey) return;
    this.seasonKey = key;
    this.fieldLayer.paint((g) => paintMeadow(g, look, this.meadow, GAME_WIDTH, GAME_HEIGHT));
    for (const b of this.birches) b.draw(look);
    this.corral.setSeason(look);
    this.sequencer.setSnow(look.snow);
    this.office.setSnow(look.snow);
  }

  /** Birch trees around the pasture, the corral and the sequencer (decoration only). */
  private drawBirches(): void {
    const spots: [number, number, number][] = [
      [currentDesign() === 'clay' ? 3 : 13, 330, 0.85], // clay: its trunk clear of the fence (partly off the edge)
      [698, 205, 0.8],
      [700, currentDesign() === 'clay' ? 424 : 470, 0.85], // beside the DNA lab (clay: just above the grass tuft)
      [944, 316, 0.75],
      [currentDesign() === 'clay' ? 2 : 14, 636, 0.75], // clay: its trunk clear of the fence corner (partly off the edge)
    ];
    if (hasClayBirches(this)) {
      for (const [bx, by, sc] of spots) this.birchArt.push(new ClayBirch(this, bx, by + 2, sc, by));
      return;
    }
    if (this.textures.exists('birch-spring')) {
      for (const [bx, by, sc] of spots) {
        const b = new SeasonalImages(this, bx, by + 2, seasonKeys('birch'), by, true, 'birch-bare');
        b.each((img) => img.setOrigin(76 / 150, 320 / 330).setScale(sc)); // the painted birch: its trunk's foot
        this.birchArt.push(b);
      }
      return;
    }
    spots.forEach(([bx, by, sc], i) => this.birches.push(new Birch(this, bx, by, sc, i)));
  }
}

/** The four season pictures of one piece of art: 'ground' → ground-spring, ground-summer… */
function seasonKeys(prefix: string): Record<SeasonName, string> {
  return { spring: `${prefix}-spring`, summer: `${prefix}-summer`, autumn: `${prefix}-autumn`, winter: `${prefix}-winter` };
}
