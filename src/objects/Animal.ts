import { type ClayText } from '../ui/clayText';
import { currentDesign } from '../art';
import Phaser from 'phaser';
import { L } from '../lang';
import { clock } from '../clock';
import {
  BULL_MEAT_FACTOR,
  BULL_SCALE,
  CALF_GROWTH_MS,
  DAY_MS,
  DYING_DAYS,
  CALF_SCALE,
  COW_SCALE,
  COW_SPEED,
  EAT_RATE_PER_S,
  HUD_DEPTH,
  HUNGRY_SPEED_FACTOR,
  HUNGRY_BELOW,
  MEAT_KG_MAX,
  MEAT_KG_MIN,
  MEAT_SIZE_RANGE,
  MILK_INTERVAL_JITTER,
  PREGNANCY_MS,
  SATIETY_DRAIN_MS,
  STARVATION_MS,
} from '../config';
import type { Genotype } from '../genetics/genome';
import type { Mutation } from '../genetics/inheritance';
import type { Phenotype } from '../genetics/traits';
import { cowTexture } from '../textures';
import type { FoodPile } from './FoodPile';
import { EAR_TAG_KEY, placeEarTag } from './earTag';

export type Sex = 'female' | 'male';
export type Area = 'pasture' | 'corral';

/** What a mother needs to remember about the father until the calf is born. */
export interface Sire {
  readonly id: number;
  readonly genotype: Genotype;
}

export interface AnimalEvents {
  onMilk(animal: Animal): void;
  onBirth(mother: Animal, sire: Sire): void;
  onGrownUp(animal: Animal): void;
  onStarved(animal: Animal): void;
  /** It reached its lifespan. */
  onOldAge(animal: Animal): void;
  /** Nearest food pile this animal can reach (same area), or null. */
  findFood(animal: Animal): FoodPile | null;
  /** False if a fence is in the way of walking straight from one point to another. */
  canWalk(animal: Animal, fromX: number, fromY: number, toX: number, toY: number): boolean;
}

type StepResult = 'arrived' | 'moving' | 'blocked';

export type HungerState = 'fed' | 'hungry' | 'starving';

/** Where a bred animal came from. Its chromosome 0 is from the mother, 1 from the father. */
/** Meat (kg) an adult of this body size and sex gives: MEAT_KG_MIN … MEAT_KG_MAX (see config.ts). */
/** Clay: whether it is winter on the field (names are written dark on snow, white on grass). Set by the game. */
let namesWinter = false;
export function setNameSeason(winter: boolean): void {
  namesWinter = winter;
}

export function meatKgFor(bodySize: number, sex: Sex): number {
  const size = bodySize * (sex === 'male' ? BULL_MEAT_FACTOR : 1);
  const [lo, hi] = MEAT_SIZE_RANGE;
  const t = Phaser.Math.Clamp((size - lo) / (hi - lo), 0, 1);
  return Math.round(MEAT_KG_MIN + t * (MEAT_KG_MAX - MEAT_KG_MIN));
}

/** How big an animal of this body size is drawn (relative to average): in proportion to its body size. */
export function drawnSize(bodySize: number): number {
  return bodySize;
}

export interface Parentage {
  readonly mother: number;
  readonly father: number;
  /** Point mutations that arose when this animal was conceived. */
  readonly mutations: readonly Mutation[];
}

/** The parts of an animal that change while it lives (see `Animal.lifeState`). */
export interface AnimalLifeState {
  readonly nickname: string | null;
  readonly satiety: number;
  readonly starvingMs: number;
  readonly growthMs: number;
  readonly milkTimer: number;
  /** The full interval being counted down (missing in older saves). */
  readonly milkInterval?: number | null;
  readonly pregnancy: { readonly remainingMs: number; readonly sire: Sire } | null;
}

export interface AnimalOptions {
  id: number;
  sex: Sex;
  genotype: Genotype;
  phenotype: Phenotype;
  /** Newborn calf (true) or adult (false). */
  calf: boolean;
  parents?: Parentage;
  /** Age when it enters the game (0 for a newborn calf), in game ms. */
  ageMs: number;
  /** Age at which it dies of old age, in game ms. */
  lifespanMs: number;
  bounds: Phaser.Geom.Rectangle;
  events: AnimalEvents;
}

/**
 * A cow, bull or calf. Wanders inside its current area, can be dragged by the
 * player, and handles its own milk, pregnancy, growth and hunger timers. Its
 * looks, size, milk and meat come from its phenotype; the genotype is hidden
 * from the player.
 */
export class Animal extends Phaser.GameObjects.Sprite {
  readonly id: number;
  readonly sex: Sex;
  readonly genotype: Genotype;
  readonly phenotype: Phenotype;
  readonly parents?: Parentage;
  area: Area = 'pasture';
  /** Name given by the player, or null. (`name` is taken by Phaser.) */
  nickname: string | null = null;
  pregnancy: { remainingMs: number; sire: Sire } | null = null;
  /** 100 = just fed, 0 = empty stomach (then starving). */
  satiety = 100;
  /** How long it has been starving (satiety 0). */
  starvingMs = 0;
  /** Set once it dies or is slaughtered; it stops doing anything. */
  dead = false;
  /** Age in game ms. */
  ageMs: number;
  /** Age at which it dies of old age, in game ms. */
  readonly lifespanMs: number;

  private bounds: Phaser.Geom.Rectangle;
  private readonly events: AnimalEvents;
  /** Remaining time as a calf; 0 once adult. */
  private growthMs: number;
  /** True while the player drags it or it is being moved by a tween (no wandering). */
  private controlled = false;
  private dragHome = { x: 0, y: 0 };
  /** Where it last stood in the pasture (to go back there after the corral). */
  lastPasturePos = { x: 0, y: 0 };
  private walking = false;
  private readonly target = new Phaser.Math.Vector2();
  private restTimer = Phaser.Math.Between(0, 2500);
  private milkTimer = 0;
  /** The full interval the milk timer is counting down now (null: the staggered first one, or unknown after loading). */
  private milkInterval: number | null = null;
  /** How long the carton just made took (the interval its timer counted), or null if unknown: for the milk records. */
  lastMilkGap: number | null = null;
  private walkPhase = Math.random() * Math.PI * 2;
  private readonly nameTag: ClayText;
  /** The blue DNA ear tag, once the DNA lab has read it (at one position or more). */
  private earTag: Phaser.GameObjects.Image | null = null;
  /** Food pile it is walking to or eating from. */
  private foodTarget: FoodPile | null = null;
  private eating = false;
  private foodSearchTimer = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, o: AnimalOptions) {
    super(scene, x, y, cowTexture(scene, o.phenotype.coatColor, o.sex));
    this.id = o.id;
    this.sex = o.sex;
    this.genotype = o.genotype;
    this.phenotype = o.phenotype;
    this.parents = o.parents;
    this.bounds = o.bounds;
    this.events = o.events;
    this.growthMs = o.calf ? CALF_GROWTH_MS : 0;
    this.ageMs = o.ageMs;
    this.lifespanMs = o.lifespanMs;
    this.resetMilkTimer(true);

    this.lastPasturePos = { x, y };
    // Origin at the feet so depth sorting by y looks right.
    this.setOrigin(0.5, 0.9);
    this.setFlipX(Math.random() < 0.5);
    this.applyScale();
    scene.add.existing(this);

    // clay design: handwritten (Patrick Hand), no outline: white with a soft dark glow on the green grass, dark brown
    // with a pale glow on winter's snow (see setNameSeason); painted: as before
    this.nameTag = currentDesign() === 'clay'
      ? scene.add.text(x, y, this.label, { fontFamily: "'Patrick Hand', 'Comic Sans MS', cursive", fontSize: '15px', color: '#4a2c20' }).setOrigin(0.5, 0).setShadow(0, 0, 'rgba(255, 250, 240, 0.85)', 4, false, true).setResolution(2)
      : scene.add.text(x, y, this.label, { fontFamily: 'Arial, sans-serif', fontSize: '12px', color: '#faf6ed', fontStyle: 'bold' }).setOrigin(0.5, 0).setStroke('#383432', 3);
    // if the handwriting arrives after the tag was drawn, draw it again with it
    if (currentDesign() === 'clay') void document.fonts?.load("15px 'Patrick Hand'").then(() => this.nameTag.active && (this.nameTag as Phaser.GameObjects.Text).updateText());
  }

  /** Sequenced (at one position or more): wears the blue DNA ear tag. */
  setSequenced(on: boolean): void {
    if (on === !!this.earTag) return;
    if (!on) {
      this.earTag?.destroy();
      this.earTag = null;
      return;
    }
    if (!this.scene.textures.exists(EAR_TAG_KEY)) return;
    this.earTag = this.scene.add.image(this.x, this.y, EAR_TAG_KEY);
    placeEarTag(this.earTag, this, this.sex === 'male');
  }

  /** Clay: the name's colours for the season it was last drawn in (null: not set yet). */
  private nameWinter: boolean | null = null;

  /** Clay: colours the name for the season (white on grass, brown on snow); does nothing if it already is. */
  private styleName(): void {
    if (currentDesign() !== 'clay' || this.nameWinter === namesWinter) return;
    this.nameWinter = namesWinter;
    const t = this.nameTag as Phaser.GameObjects.Text;
    if (namesWinter) t.setColor('#4a2c20').setShadow(0, 0, 'rgba(255, 250, 240, 0.85)', 4, false, true);
    else t.setColor('#fffaf0').setShadow(0, 0, 'rgba(58, 32, 18, 0.9)', 4, false, true);
  }

  // --- State ----------------------------------------------------------------

  get isAdult(): boolean {
    return this.growthMs <= 0;
  }

  /** What changes over an animal's life, for saving the game. */
  get lifeState(): AnimalLifeState {
    return {
      nickname: this.nickname,
      satiety: this.satiety,
      starvingMs: this.starvingMs,
      growthMs: this.growthMs,
      milkTimer: this.milkTimer,
      milkInterval: this.milkInterval,
      pregnancy: this.pregnancy ? { remainingMs: this.pregnancy.remainingMs, sire: this.pregnancy.sire } : null,
    };
  }

  /** Puts back what `lifeState` saved (age and lifespan come in through the options). */
  restoreLife(s: AnimalLifeState): void {
    this.setNickname(s.nickname);
    this.satiety = s.satiety;
    this.starvingMs = s.starvingMs;
    this.growthMs = s.growthMs;
    this.milkTimer = s.milkTimer;
    this.milkInterval = s.milkInterval ?? null;
    this.pregnancy = s.pregnancy ? { remainingMs: s.pregnancy.remainingMs, sire: s.pregnancy.sire } : null;
    this.applyScale();
  }

  /** e.g. "Cow #3" / "Bull #5" / "Calf #7". */
  get kindLabel(): string {
    const kind = !this.isAdult ? L('Calf', 'Телёнок') : this.sex === 'female' ? L('Cow', 'Корова') : L('Bull', 'Бык');
    return L(`${kind} #${this.id}`, `${kind} №${this.id}`);
  }

  /** What the player sees: the given name if any, otherwise the kind label. */
  get label(): string {
    return this.nickname ?? this.kindLabel;
  }

  setNickname(name: string | null): void {
    this.nickname = name && name.trim() ? name.trim() : null;
    this.nameTag.setText(this.label);
  }

  /** Whether this animal produces milk at all (starving cows don't). */
  get milks(): boolean {
    return this.sex === 'female' && this.isAdult && this.hungerState !== 'starving';
  }

  get isEating(): boolean {
    return this.eating;
  }

  get hungerState(): HungerState {
    if (this.satiety <= 0) return 'starving';
    return this.satiety < HUNGRY_BELOW ? 'hungry' : 'fed';
  }

  /** Age in whole days. */
  get ageDays(): number {
    return Math.floor(this.ageMs / DAY_MS);
  }

  /** Within DYING_DAYS of dying of old age: 0 when it starts, 1 at death; otherwise null. */
  get dyingProgress(): number | null {
    const left = this.lifespanMs - this.ageMs;
    const span = DYING_DAYS * DAY_MS;
    return left > span ? null : Math.min(1, 1 - left / span);
  }

  /** 0..1 of the time it can still survive while starving. */
  get starvationProgress(): number {
    return this.starvingMs / STARVATION_MS;
  }

  feed(satiety: number): void {
    this.satiety = Math.min(100, this.satiety + satiety);
    this.starvingMs = 0;
  }

  /** Meat it would give if slaughtered now (kg). */
  get meatKg(): number {
    const adult = meatKgFor(this.phenotype.bodySize, this.sex);
    const growth = this.growthProgress;
    return Math.round(growth === null ? adult : adult * (0.15 + 0.85 * growth));
  }

  /** Stops all behaviour, plays a short fall-over animation, then removes it. */
  die(): void {
    if (this.dead) return;
    this.stopEating();
    this.dead = true;
    this.disableInteractive();
    this.scene.tweens.killTweensOf(this);
    this.nameTag.setVisible(false);
    this.scene.tweens.add({
      targets: this,
      angle: this.flipX ? -90 : 90,
      alpha: 0,
      duration: 900,
      ease: 'Quad.In',
      // the ear tag falls over with it
      onUpdate: () => this.earTag && placeEarTag(this.earTag, this, this.sex === 'male'),
      onComplete: () => this.destroy(),
    });
  }

  destroy(fromScene?: boolean): void {
    this.nameTag?.destroy();
    this.earTag?.destroy();
    super.destroy(fromScene);
  }

  /** 0..1 while pregnant, otherwise null. */
  get pregnancyProgress(): number | null {
    return this.pregnancy ? 1 - this.pregnancy.remainingMs / PREGNANCY_MS : null;
  }

  /** 0..1 while a calf, otherwise null. */
  get growthProgress(): number | null {
    return this.isAdult ? null : 1 - this.growthMs / CALF_GROWTH_MS;
  }

  get growthRemainingMs(): number {
    return this.growthMs;
  }

  conceive(sire: Sire): void {
    this.pregnancy = { remainingMs: PREGNANCY_MS, sire };
  }

  /** Spot just behind the animal where a fresh bottle appears. */
  get milkSpot(): { x: number; y: number } {
    const behind = this.flipX ? 1 : -1; // texture faces right; flipX = facing left
    return { x: this.x + behind * this.displayWidth * 0.38, y: this.y + 2 };
  }

  // --- Moving between areas -------------------------------------------------

  /** Sets where the animal may wander and keeps it inside. */
  setArea(area: Area, bounds: Phaser.Geom.Rectangle): void {
    this.area = area;
    this.bounds = bounds;
    this.x = Phaser.Math.Clamp(this.x, bounds.left, bounds.right);
    this.y = Phaser.Math.Clamp(this.y, bounds.top, bounds.bottom);
    this.walking = false;
    this.angle = 0;
    this.restTimer = Phaser.Math.Between(300, 1500);
    this.stopEating();
  }

  beginDrag(): void {
    this.scene.tweens.killTweensOf(this);
    this.controlled = true;
    this.walking = false;
    this.angle = 0;
    this.stopEating();
    this.dragHome = { x: this.x, y: this.y };
    if (this.area === 'pasture') this.lastPasturePos = { x: this.x, y: this.y };
  }

  endDrag(): void {
    this.controlled = false;
  }

  /** Glide back to where the drag started (e.g. after an invalid drop). */
  returnHome(): void {
    this.moveTo(this.dragHome.x, this.dragHome.y, () => this.endDrag());
  }

  /** Glide to a point in another area, then start wandering there. */
  relocate(area: Area, bounds: Phaser.Geom.Rectangle, x: number, y: number): void {
    this.beginDrag();
    this.moveTo(x, y, () => {
      this.setArea(area, bounds);
      this.endDrag();
    });
  }

  private moveTo(x: number, y: number, onDone: () => void): void {
    this.setFlipX(x < this.x);
    this.scene.tweens.add({ targets: this, x, y, duration: 500, ease: 'Sine.InOut', onComplete: onDone });
  }

  // --- Per-frame update -----------------------------------------------------

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.dead) return;
    const dt = delta * clock.scale;

    this.applyScale();
    this.setDepth(this.controlled ? HUD_DEPTH - 10 : this.y);
    // Name tag under the animal: its given name, or "Cow #3" etc. (a calf's tag changes when it grows up).
    if (this.nameTag.text !== this.label) this.nameTag.setText(this.label);
    this.styleName();
    this.nameTag.setPosition(this.x, this.y + 1).setDepth(this.depth + 0.5);
    if (this.earTag) placeEarTag(this.earTag, this, this.sex === 'male');
    if (this.controlled) return;

    if (!this.updateFeeding(dt)) {
      if (this.walking) this.walk(dt);
      else {
        this.restTimer -= dt;
        if (this.restTimer <= 0) this.startWalking();
      }
    }

    this.updateLifeCycle(dt);
  }

  /**
   * Hungry animals head for the nearest food pile and eat until full or the
   * pile is gone. Returns true while this overrides normal wandering.
   */
  private updateFeeding(dt: number): boolean {
    const pile = this.foodTarget;
    if (pile && (pile.isEmpty || !pile.active || pile.area !== this.area)) this.stopEating();

    if (this.eating && this.foodTarget) {
      const want = 100 - this.satiety;
      this.feed(this.foodTarget.consume(Math.min(want, (EAT_RATE_PER_S * dt) / 1000)));
      // Head bobbing while munching.
      this.walkPhase += (dt / 1000) * 12;
      this.angle = Math.sin(this.walkPhase) * 4;
      if (this.satiety >= 99.5 || this.foodTarget.isEmpty) {
        this.stopEating();
        this.restTimer = Phaser.Math.Between(500, 2000);
      }
      return true;
    }

    if (this.satiety >= HUNGRY_BELOW) return false;

    if (!this.foodTarget) {
      this.foodSearchTimer -= dt;
      if (this.foodSearchTimer > 0) return false;
      this.foodSearchTimer = 500;
      this.foodTarget = this.events.findFood(this);
      if (!this.foodTarget) return false;
    }

    // Walk to our own spot around the pile (claimed so others stand elsewhere).
    const target = this.foodTarget;
    const spot = target.claimSpot(this.id, this.x, this.y, this.displayWidth * 0.45 + 6);
    if (!spot) {
      this.foodTarget = null; // every spot taken; look again later
      return false;
    }
    const step = this.stepToward(spot.x, spot.y, dt, COW_SPEED * HUNGRY_SPEED_FACTOR);
    if (step === 'arrived') {
      this.eating = true;
      this.walking = false;
      this.setFlipX(spot.x > target.x); // face the pile
    } else if (step === 'blocked') {
      // A fence is in the way: give up on this pile for a while.
      this.stopEating();
      this.foodSearchTimer = 3000;
      return false;
    }
    return true;
  }

  private stopEating(): void {
    this.foodTarget?.releaseSpot(this.id);
    this.eating = false;
    this.foodTarget = null;
    this.angle = 0;
  }

  private updateLifeCycle(dt: number): void {
    this.ageMs += dt;
    if (this.ageMs >= this.lifespanMs) {
      this.events.onOldAge(this);
      return;
    }
    // Dying of old age: the coat greys a little.
    if (this.dyingProgress !== null && !this.isTinted) this.setTint(0xc6c5c0);

    // Hunger: bigger animals get hungry faster.
    this.satiety = Math.max(0, this.satiety - (dt / SATIETY_DRAIN_MS) * 100 * this.phenotype.bodySize);
    if (this.satiety <= 0) {
      this.starvingMs += dt;
      if (this.starvingMs >= STARVATION_MS) {
        this.events.onStarved(this);
        return;
      }
    }

    if (!this.isAdult) {
      this.growthMs -= dt;
      if (this.isAdult) {
        this.growthMs = 0;
        this.resetMilkTimer(true);
        this.events.onGrownUp(this);
      }
    }

    if (this.pregnancy) {
      this.pregnancy.remainingMs -= dt;
      if (this.pregnancy.remainingMs <= 0) {
        const { sire } = this.pregnancy;
        this.pregnancy = null;
        this.events.onBirth(this, sire);
      }
    }

    if (this.milks) {
      this.milkTimer -= dt;
      if (this.milkTimer <= 0) {
        this.lastMilkGap = this.milkInterval;
        this.resetMilkTimer(false);
        this.events.onMilk(this);
      }
    }
  }

  private resetMilkTimer(first: boolean): void {
    const interval = this.phenotype.milkInterval;
    // Stagger the first bottle so cows don't all produce at once.
    this.milkTimer = first
      ? Phaser.Math.FloatBetween(0.2, 1) * interval
      : interval * (1 + Phaser.Math.FloatBetween(-MILK_INTERVAL_JITTER, MILK_INTERVAL_JITTER));
    // the first one is only part of an interval (it staggers the cows), so its carton tells nothing about the rate
    this.milkInterval = first ? null : this.milkTimer;
  }

  private applyScale(): void {
    const adult = (this.sex === 'male' ? BULL_SCALE : COW_SCALE) * drawnSize(this.phenotype.bodySize);
    const growth = this.growthProgress;
    const base = growth === null ? adult : CALF_SCALE + (adult - CALF_SCALE) * growth;
    this.setScale(base * (this.controlled ? 1.12 : 1));
  }

  private startWalking(): void {
    // Pick a nearby point it can walk straight to (no fence in between), so
    // movement looks like grazing, not crossing the map.
    const b = this.bounds;
    const range = 200;
    for (let attempt = 0; attempt < 8; attempt++) {
      const x = Phaser.Math.Clamp(this.x + Phaser.Math.Between(-range, range), b.left, b.right);
      const y = Phaser.Math.Clamp(this.y + Phaser.Math.Between(-range / 2, range / 2), b.top, b.bottom);
      if (this.area !== 'pasture' || this.events.canWalk(this, this.x, this.y, x, y)) {
        this.target.set(x, y);
        this.walking = true;
        return;
      }
    }
    this.restTimer = Phaser.Math.Between(1000, 3000); // boxed in for now; try again later
  }

  private walk(dtMs: number): void {
    const step = this.stepToward(this.target.x, this.target.y, dtMs, COW_SPEED);
    if (step !== 'moving') {
      this.walking = false;
      this.angle = 0;
      this.restTimer = step === 'arrived' ? Phaser.Math.Between(1500, 5000) : Phaser.Math.Between(300, 1200);
    }
  }

  /** Moves one frame towards (x, y), staying in bounds and stopping at fences. */
  private stepToward(x: number, y: number, dtMs: number, speed: number): StepResult {
    const b = this.bounds;
    x = Phaser.Math.Clamp(x, b.left, b.right);
    y = Phaser.Math.Clamp(y, b.top, b.bottom);
    const dt = dtMs / 1000;
    const dx = x - this.x;
    const dy = y - this.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;

    const arrive = dist <= step;
    const nx = arrive ? x : this.x + (dx / dist) * step;
    const ny = arrive ? y : this.y + (dy / dist) * step;
    if (this.area === 'pasture' && !this.events.canWalk(this, this.x, this.y, nx, ny)) return 'blocked';
    this.setPosition(nx, ny);
    if (arrive) {
      this.angle = 0;
      return 'arrived';
    }
    if (Math.abs(dx) > 1) this.setFlipX(dx < 0);

    // Little side-to-side waddle while walking.
    this.walkPhase += dt * 9;
    this.angle = Math.sin(this.walkPhase) * 3;
    return 'moving';
  }
}
