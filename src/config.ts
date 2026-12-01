/** Central place for gameplay tuning values. */

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 640;
/**
 * The canvas is drawn this many times larger than the game area (cameras zoom to match): as many pixels as the game
 * takes on the screen (its size in the window × the screen's pixel density), between 1 and 2. Sharp everywhere, but no
 * pixels drawn that the screen can't show (a game in a small window on an ordinary screen draws a quarter as many as
 * on a retina screen). Follows the window when it is resized (setRenderScale).
 */
export let RENDER_SCALE = pickRenderScale();

/** The render scale the window and screen call for now. */
export function pickRenderScale(): number {
  if (typeof window === 'undefined') return 2;
  const cssWidth = Math.min(window.innerWidth, (window.innerHeight * GAME_WIDTH) / GAME_HEIGHT);
  const s = (cssWidth * (window.devicePixelRatio || 1)) / GAME_WIDTH;
  return Math.round(Math.min(2, Math.max(1, s)) * 20) / 20;
}

export function setRenderScale(s: number): void {
  RENDER_SCALE = s;
}

/** Fenced pasture where the herd roams. */
export const PASTURE = { x: 30, y: 80, width: 650, height: 530 };

/** Breeding corral: drop one cow and one bull in here. */
export const CORRAL = { x: 716, y: 72, width: 228, height: 170 };

/** DNA sequencer (centre and size): drag an animal onto it to read its genotype. */
export const SEQUENCER = { x: 794, y: 432, width: 152, height: 164 };
/** How the sequencer is drawn: 'russian' (log izba with shutters and a price signpost) or 'foreign' (the wooden shed). */
export const SEQUENCER_STYLE: 'russian' | 'foreign' = 'russian';
/** The analyst's office: a plank lean-to on the right of the DNA lab (centre and size of its walls). */
export const OFFICE = { x: 908, y: 482, width: 82, height: 64 };
/** The painted DNA lab with its lean-to (both in one picture): top-left corner and width on the field. */
/** Where the DNA lab's picture goes (its top-left and width), for each design. */
export const LAB_PICTURE = { x: 712, y: 334, width: 242 };
export const LAB_PICTURE_PAINTED = { x: 704, y: 346, width: 250 };
/**
 * Coins and time to sequence an animal's whole genome. Reading only some
 * positions costs (and takes) the same share: price / number of loci each.
 */
export const SEQUENCING_PRICE = 75;
export const SEQUENCING_MS = 10_000;

/** A normal game starts with no animals (buy them at the market); the tutorial gets this small herd. */
export const STARTING_COWS = 2;
export const STARTING_BULLS = 2;

/** Sprite scale of grown animals; calves start at CALF_SCALE and grow. */
export const COW_SCALE = 0.62;
export const BULL_SCALE = 0.72;
export const CALF_SCALE = 0.3;

/** Walking speed in pixels per second. */
export const COW_SPEED = 30;

/**
 * A cow's average milk interval is genetic (see `genetics/traits.ts`);
 * each actual interval varies randomly by up to ± this fraction.
 */
export const MILK_INTERVAL_JITTER = 0.15;
/** Cows stop producing while this many bottles are lying uncollected. */
export const MAX_BOTTLES_ON_GROUND = 15;

/** How long the cow and bull spend together in the corral before she is pregnant. */
export const MATING_MS = 2_500;
export const PREGNANCY_MS = 3 * 60_000;
/** Time for a newborn calf to become an adult. */
export const CALF_GROWTH_MS = 3 * 60_000;

/** Coins the player starts with. */
export const STARTING_COINS = 1000;

/**
 * How much faster the calendar (dates, seasons, years) runs than it used to. Everything measured in game time
 * (lifespans, milking, hunger, pregnancy…) lasts as long as before; only the dates move faster. Durations
 * counted in days below are multiplied by it, so they still last the same real time.
 */
export const CALENDAR_SPEEDUP = 3;
/** Length of one in-game calendar day (ms of game time). A new game starts on today's real date (see calendar.ts). */
export const DAY_MS = 10_000 / CALENDAR_SPEEDUP;

/** Animals for sale at the market: new offers every OFFER_DAYS days. */
export const ANIMAL_PRICES = { female: 120, male: 140 };
export const ANIMALS_ON_OFFER = 3;
export const OFFER_DAYS = 3 * CALENDAR_SPEEDUP;

/**
 * Rent for the land: due on the 1st of every calendar month (the month the game starts in is free), RENT_MONTHLY
 * coins in the first farm year, then RENT_YEARLY_RISE_PCT percent more (rounded up to a whole coin) in each farm year after that.
 */
export const RENT_MONTHLY = 10;
export const RENT_YEARLY_RISE_PCT = 30;
/** Monthly rent in a farm year (1 = the first): 10, 13, 17, 23, 30, 39… */
export function rentInYear(year: number): number {
  let rent = RENT_MONTHLY;
  for (let y = 2; y <= year; y++) rent = Math.ceil((rent * (100 + RENT_YEARLY_RISE_PCT)) / 100);
  return rent;
}
/** Days to find the money after missing the rent, before the farm is lost (one calendar week). */
export const RENT_GRACE_DAYS = 7;
/** A farm year (rent and yearly events follow it). */
export const DAYS_PER_YEAR = 365;

/**
 * Workers: hired at the market, paid on the 1st of every month. Months go by CALENDAR_SPEEDUP times faster
 * than they used to, so salaries were cut to a third (record keeping +10, analyst 50); milk collectors now earn as much as the analyst.
 */
export const MAX_WORKERS = 3;
/** A milk collector's pay: the same as the analyst's. */
export const WORKER_SALARY = 50;
/** One-time cost to teach a milk collector to keep records, and the extra monthly pay. */
export const RECORDS_UPGRADE_PRICE = 150;
export const RECORDS_SALARY_EXTRA = 10;
/**
 * Auto-feeding: a milk collector taught to feed (one-time cost, extra monthly pay) keeps hay on the feeding spots the
 * player marks: when a spot near them is empty, they walk there and put down a portion (paid for as usual).
 */
export const FEEDING_UPGRADE_PRICE = 150;
export const FEEDING_SALARY_EXTRA = 15;
/** How near (px) a feeding worker has to be to take care of an empty spot. */
export const FEED_REACH = 230;
/** A spot counts as having hay when a pile is this near (px). */
export const FEED_SPOT_RADIUS = 26;
/** At most this many feeding spots. */
export const MAX_FEED_SPOTS = 12;
/** A data analyst (at most one) unlocks the association plots in the sequencing results. */
export const ANALYST_SALARY = 50;
/** Worker walking speed in pixels per second. */
export const WORKER_SPEED = 55;

/**
 * Hunger: satiety runs from 100 (just fed) to 0 over this long for an
 * average-sized animal (bigger animals get hungry faster). At 0 the animal is
 * starving: it gives no milk, and dies if not fed within STARVATION_MS — short on purpose: by the time the
 * red (starving) bar shows, there is little time left.
 */
export const SATIETY_DRAIN_MS = 5 * 60_000;
export const STARVATION_MS = 10_000;
/**
 * Below this satiety (i.e. more than 30% hungry) an animal shows a hunger bar
 * and walks to the nearest food pile in its area to eat.
 */
export const HUNGRY_BELOW = 70;
/** Satiety points an animal eats per second from a food pile. */
export const EAT_RATE_PER_S = 10;
/** Hungry animals heading for food walk this much faster. */
export const HUNGRY_SPEED_FACTOR = 1.5;

/**
 * Meat from an adult: from MEAT_KG_MIN (a small cow, body size ×0.8 or less) to MEAT_KG_MAX (the biggest possible
 * bull, ×1.5), in a straight line on body size × BULL_MEAT_FACTOR (bulls are meatier). Calves give less. See meatKgFor.
 */
export const MEAT_KG_MIN = 200;
export const MEAT_KG_MAX = 700;
export const BULL_MEAT_FACTOR = 1.3;
/** Body sizes (times the bull factor) that give MEAT_KG_MIN and MEAT_KG_MAX. */
export const MEAT_SIZE_RANGE = [0.8, 1.5 * 1.3] as const;
/**
 * Coins per kg of average-quality (50/100) meat. Lowered from 0.4 when meat went to 200–700 kg, so an average
 * animal (half cows, half bulls) still sells for about the same: ~115 coins at average quality.
 */
export const MEAT_BASE_PRICE_PER_KG = 0.33;

/** Coins for one carton (always 1 L) of average-quality (50/100) milk; see `productPrice` in products.ts. */
export const MILK_BASE_PRICE = 5;
/** A bottle's quality varies from the cow's genetic quality by up to ± this. */
export const MILK_QUALITY_JITTER = 5;

/** Longest name a player can give an animal. */
export const MAX_NAME_LENGTH = 16;

export const HUD_DEPTH = 10_000;

/** Game speeds the player can step through with the − / + buttons. */
export const GAME_SPEEDS = [0.5, 1, 2, 4, 8];

/**
 * Debug: click an animal to see its hidden genotype; keys 1/2/3 change game
 * speed. Only ever available in the dev server (`npm run dev`); production
 * builds (`npm run build`) don't contain it at all. Set to false to hide it
 * during development too.
 */
export const DEBUG_TOOLS = true;

/**
 * Old age: every animal gets a lifespan, rolled at birth (or when it enters the
 * game), between these many days of age; it dies of old age when it reaches it.
 */
export const LIFESPAN_DAYS = { min: 189 * CALENDAR_SPEEDUP, max: 256 * CALENDAR_SPEEDUP } as const;
/** For this many days before it dies of old age, an animal shows that it is dying. */
export const DYING_DAYS = 30 * CALENDAR_SPEEDUP;
/** Age of the starting herd, in days. */
export const STARTING_AGE_DAYS = { min: 20 * CALENDAR_SPEEDUP, max: 150 * CALENDAR_SPEEDUP } as const;
/** Age of animals for sale at the market, in days. */
export const OFFER_AGE_DAYS = { min: 20 * CALENDAR_SPEEDUP, max: 120 * CALENDAR_SPEEDUP } as const;
