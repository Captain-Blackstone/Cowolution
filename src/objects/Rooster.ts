import Phaser from 'phaser';
import { currentDesign } from '../art';
import { clock } from '../clock';
import { HUD_DEPTH } from '../config';
import { difficulty } from '../difficulty';
import { css, PALETTE } from '../palette';
import { NO_MORE_TIPS, nextTip, type UrgentTip } from '../roosterTips';
import { clayText } from '../ui/clayText';

/** Days the rooster sleeps between tips (about 3 months). */
export const ROOSTER_SLEEP_DAYS = 91;
/** How long a tip stays up (ms of real time; it waits while the game is paused by a window). */
const TIP_MS = 10_000;
/** The beak opens and shuts this often while he talks (ms). */
const BEAK_MS = 170;
/** How long a blink keeps his eyes shut (ms). */
const BLINK_MS = 140;
/** The eyes open this long between the two blinks of a pair (ms). */
const BLINK_GAP_MS = 170;
/**
 * A pair of hops, bouncy: he crouches, springs up (stretched), lands squashed and springs straight up again, then lands
 * with a little wobble. How long each part takes (ms), and how high a hop goes (px).
 */
const CROUCH_MS = 80;
const AIR_MS = 240;
const BOUNCE_MS = 90;
const LAND_MS = 160;
const HOP_PX = 6;
const HOPS_MS = CROUCH_MS + AIR_MS + BOUNCE_MS + AIR_MS + LAND_MS;
/** Awake, he rests this long between a pair of hops and a pair of blinks (ms): at least the first, up to both together. */
const REST_MS = 2000;
const REST_SPREAD_MS = 1500;

/** Whether his eyes are shut `t` ms into a pair of blinks. */
function blinking(t: number): boolean {
  return t < BLINK_MS || (t >= BLINK_MS + BLINK_GAP_MS && t < 2 * BLINK_MS + BLINK_GAP_MS);
}

/** How he stands: lifted this many px, his width and height times these (his feet stay put). */
interface Pose {
  readonly up: number;
  readonly sx: number;
  readonly sy: number;
}
const STANDING: Pose = { up: 0, sx: 1, sy: 1 };

/** Squashed by `a` (0.1: 10% lower and 6% wider); a negative `a` stretches him. */
const squashed = (a: number): Pose => ({ up: 0, sx: 1 + 0.6 * a, sy: 1 - a });

/** In the air, `p` (0…1) of the way through a hop: up and down like a thrown ball, stretched while fast (near the roof). */
function airborne(p: number): Pose {
  const speed = Math.abs(1 - 2 * p);
  return { up: HOP_PX * 4 * p * (1 - p), sx: 1 - 0.05 * speed, sy: 1 + 0.08 * speed };
}

/** His pose `t` ms into a pair of hops. */
function hopPose(t: number): Pose {
  if (t < CROUCH_MS) return squashed(0.1 * Math.sin((Math.PI / 2) * (t / CROUCH_MS)));
  t -= CROUCH_MS;
  if (t < AIR_MS) return airborne(t / AIR_MS);
  t -= AIR_MS;
  if (t < BOUNCE_MS) return squashed(0.12 * Math.sin(Math.PI * (t / BOUNCE_MS)));
  t -= BOUNCE_MS;
  if (t < AIR_MS) return airborne(t / AIR_MS);
  const q = Math.min(1, (t - AIR_MS) / LAND_MS);
  return squashed(0.13 * Math.sin(2 * Math.PI * q) * (1 - q)); // squashed on landing, then springs back a little past
}

/** What a save keeps of him: the day he wakes up and how far he has got through the tips. */
export interface RoosterState {
  readonly wakeDay: number;
  /** How far through the game's shuffled tips he has got (tips that don't apply on the level are counted, never told). */
  readonly tipsShown: number;
  /** Has he told the one-time "you need more cows" tip (older saves; now in `told`)? */
  readonly fewAnimalsTold?: boolean;
  /** The one-time tips he has told (their ids). */
  readonly told?: readonly string[];
}

/**
 * The rooster on the DNA lab's roof. He sleeps for about 3 months, then wakes up; clicked while awake, he tells the
 * player a tip (in a speech bubble for 10 seconds, his beak moving), then goes back to sleep for another 3 months.
 */
export class Rooster {
  private readonly bird: Phaser.GameObjects.Image;
  private bubble: Phaser.GameObjects.Container | null = null;
  private talkLeft = 0;
  private beakTimer = 0;
  private wakeDay: number;
  private tipsShown: number;
  /** Called with a tip's id each time he tells one of his shuffled tips (for the achievements). */
  onTip: ((id: string) => void) | null = null;
  private readonly told: Set<string>;
  private sway: Phaser.Tweens.Tween | null = null;
  private readonly baseY: number;
  private zCount = 0;
  /**
   * Awake, he goes: a rest, two hops, a rest, two blinks, a rest, two hops… `idle` is the pair under way (and ms
   * since it began), `restLeft` the rest before the next one, `nextIdle` which pair comes next.
   */
  private idle: { readonly kind: 'hop' | 'blink'; t: number } | null = null;
  private restLeft = REST_MS;
  private nextIdle: 'hop' | 'blink' = 'hop';
  /** His scale standing still (squashing and stretching is relative to it). */
  private readonly baseScale: number;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    depth: number,
    private readonly seed: number,
    private readonly today: () => number,
    state?: RoosterState,
    /** One-time tips that apply now (see FEW_ANIMALS_TIP); the first not yet told replaces the next shuffled one. */
    private readonly urgentTips: () => readonly UrgentTip[] = () => [],
  ) {
    // he sleeps through the first 3 months of a new farm
    this.wakeDay = state?.wakeDay ?? today() + ROOSTER_SLEEP_DAYS;
    this.tipsShown = state?.tipsShown ?? 0;
    this.told = new Set(state?.told ?? (state?.fewAnimalsTold ? ['fewAnimals'] : []));
    this.baseY = y;
    this.bird = scene.add.image(x, y, 'rooster-sleep').setOrigin(0.5, 1).setDepth(depth);
    this.baseScale = this.bird.scaleX;
    // a generous box around the whole bird (pixel-perfect testing samples the 3x picture at game-size coordinates,
    // which put the clickable spot below and to the right of him)
    const fw = this.bird.width;
    const fh = this.bird.height;
    this.bird.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-fw * 0.2, -fh * 0.1, fw * 1.4, fh * 1.2),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    this.bird.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.leftButtonDown() && this.awake && !this.talking) this.talk();
    });
    // z-z-z rising from his head while he sleeps
    scene.time.addEvent({ delay: 900, loop: true, callback: () => this.asleep && this.snore() });
    this.refresh();
  }

  get state(): RoosterState {
    return { wakeDay: this.wakeDay, tipsShown: this.tipsShown, told: [...this.told] };
  }

  private get talking(): boolean {
    return this.bubble !== null;
  }

  private get asleep(): boolean {
    return !this.awake && !this.talking;
  }

  private get awake(): boolean {
    return this.today() >= this.wakeDay;
  }

  /** Dev only: wake him now. */
  wakeUp(): void {
    this.wakeDay = this.today();
    this.refresh();
  }

  /** Called every frame with the real time passed (ms). */
  update(delta: number): void {
    if (this.talking) {
      if (clock.paused) return;
      this.talkLeft -= delta;
      this.beakTimer += delta;
      if (this.beakTimer >= BEAK_MS) {
        this.beakTimer = 0;
        this.bird.setTexture(this.bird.texture.key === 'rooster-open' ? 'rooster-shut' : 'rooster-open');
      }
      if (this.talkLeft <= 0) this.goToSleep();
      return;
    }
    // awake: a rest, two little hops, a rest, two blinks, and so on
    if (this.awake) {
      if (this.idle) {
        this.idle.t += delta;
        if (this.idle.t >= (this.idle.kind === 'hop' ? HOPS_MS : 2 * BLINK_MS + BLINK_GAP_MS)) {
          this.idle = null;
          this.restLeft = REST_MS + Math.random() * REST_SPREAD_MS;
        }
      } else if ((this.restLeft -= delta) <= 0) {
        this.idle = { kind: this.nextIdle, t: 0 };
        this.nextIdle = this.nextIdle === 'hop' ? 'blink' : 'hop';
      }
    }
    this.refresh();
  }

  /** In the middle of a blink (when there is a blinking picture). */
  private get eyesShut(): boolean {
    return this.idle?.kind === 'blink' && blinking(this.idle.t) && this.scene.textures.exists('rooster-blink');
  }

  /** The right picture for now: asleep (swaying, snoring) or awake (hopping and blinking now and then). */
  private refresh(): void {
    const awake = this.awake && !this.talking;
    if (this.bird.input) this.bird.input.cursor = awake ? 'pointer' : 'default';
    const pose = awake && this.idle?.kind === 'hop' ? hopPose(this.idle.t) : STANDING;
    this.bird.y = this.baseY - pose.up;
    this.bird.setScale(this.baseScale * pose.sx, this.baseScale * pose.sy);
    if (this.talking) return;
    const key = awake ? (this.eyesShut ? 'rooster-blink' : 'rooster-shut') : 'rooster-sleep';
    if (this.bird.texture.key !== key) this.bird.setTexture(key);
    // asleep: a slow sway from the feet, as if breathing
    if (this.asleep && !this.sway) {
      this.bird.setAngle(-2);
      this.sway = this.scene.tweens.add({ targets: this.bird, angle: 2, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    } else if (!this.asleep && this.sway) {
      this.sway.remove();
      this.sway = null;
      this.bird.setAngle(0);
    }
  }

  /** One "z" from his head (the sleeping head hangs to the left), drifting up and fading, a little bigger each time. */
  private snore(): void {
    this.zCount = (this.zCount + 1) % 3;
    const hx = this.bird.x - this.bird.displayWidth * 0.3;
    const hy = this.baseY - this.bird.displayHeight * 0.78;
    const size = 9 + this.zCount * 2.5;
    const z = clayText(this.scene, hx, hy, 'z', size, {
      fontFamily: 'Arial, sans-serif',
      fontSize: `${size}px`,
      color: '#ffffff',
      fontStyle: 'bold',
    })
      .setOrigin(0.5)
      .setDepth(this.bird.depth + 0.1)
      .setAlpha(0);
    if (z instanceof Phaser.GameObjects.Text) z.setStroke('#5a3a2c', 3);
    this.scene.tweens.add({
      targets: z,
      x: hx - 10 - this.zCount * 4,
      y: hy - 22,
      duration: 2000,
      ease: 'Sine.Out',
      onComplete: () => z.destroy(),
    });
    this.scene.tweens.add({ targets: z, alpha: { from: 0, to: 1 }, duration: 400, yoyo: true, hold: 1100 });
  }

  private talk(): void {
    // the one-time tip comes first, without using up a shuffled one
    const urgent = this.urgentTips().find((t) => !this.told.has(t.id));
    let tip: string;
    if (urgent) {
      tip = urgent.text;
      this.told.add(urgent.id);
    } else {
      // each shuffled tip once (none that doesn't apply on the level); after the last one, he says so (and keeps saying it)
      const next = nextTip(this.seed, this.tipsShown, difficulty());
      tip = next?.text ?? NO_MORE_TIPS;
      if (next) {
        this.tipsShown = next.shown;
        this.onTip?.(next.id);
      }
    }
    this.talkLeft = TIP_MS;
    this.beakTimer = 0;
    this.idle = null;
    this.restLeft = REST_MS;
    this.nextIdle = 'hop';
    this.refresh(); // standing (out of any hop) before the bubble is placed by his size
    this.bird.setTexture('rooster-open');
    this.bubble = this.makeBubble(tip);
    this.refresh();
  }

  private goToSleep(): void {
    this.bubble?.destroy();
    this.bubble = null;
    this.wakeDay = this.today() + ROOSTER_SLEEP_DAYS;
    this.bird.setTexture('rooster-sleep');
    this.refresh();
  }

  /** A speech bubble to the upper left of the rooster, its tail at his beak. Clicking it closes it early. */
  private makeBubble(text: string): Phaser.GameObjects.Container {
    const clay = currentDesign() === 'clay';
    const w = 300;
    const pad = 14;
    const label = this.scene.add.text(0, 0, text, {
      fontFamily: clay ? "'Patrick Hand', 'Comic Sans MS', cursive" : 'Arial, sans-serif',
      fontSize: clay ? '17px' : '14px',
      color: clay ? '#4a2c20' : css(PALETTE.ink),
      wordWrap: { width: w - 2 * pad },
      lineSpacing: clay ? 0 : 2,
    }).setResolution(2);
    const h = label.height + 2 * pad;
    // the bubble's box: its lower-right corner a little left of and above the beak
    const beak = { x: this.bird.x - this.bird.displayWidth * 0.32, y: this.baseY - this.bird.displayHeight * 0.72 };
    const right = beak.x - 10;
    const bottom = beak.y - 6;
    const left = Math.max(8, right - w);
    const top = Math.max(64, bottom - h);
    const fill = clay ? 0xf6ecd8 : PALETTE.paper;
    const rim = clay ? 0x684036 : PALETTE.paperLine;
    const g = this.scene.add.graphics();
    g.fillStyle(0x000000, 0.18).fillRoundedRect(left + 2, top + 3, w, h, 14);
    g.fillStyle(fill).fillRoundedRect(left, top, w, h, 14);
    g.lineStyle(3, rim).strokeRoundedRect(left, top, w, h, 14);
    // the tail: from the box's lower-right towards the beak
    const tx = right - 34;
    const ty = top + h - 1.5;
    g.fillStyle(fill).fillTriangle(tx, ty, tx + 22, ty, beak.x - 2, beak.y);
    g.lineStyle(3, rim).lineBetween(tx, ty + 1, beak.x - 2, beak.y).lineBetween(tx + 22, ty + 1, beak.x - 2, beak.y);
    label.setPosition(left + pad, top + pad);
    const box = this.scene.add.container(0, 0, [g, label]).setDepth(HUD_DEPTH - 5); // above the animals' bars (HUD_DEPTH - 20) and a dragged animal (HUD_DEPTH - 10)
    const zone = this.scene.add.zone(left, top, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.goToSleep());
    box.add(zone);
    box.setAlpha(0);
    this.scene.tweens.add({ targets: box, alpha: 1, duration: 180 });
    return box;
  }
}
