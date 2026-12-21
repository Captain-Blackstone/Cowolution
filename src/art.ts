import Phaser from 'phaser';
import { ART as ART_CLAY } from './artManifest';
import { ART_PAINTED } from './artManifestPainted';
import { seasonWeights, type SeasonName } from './seasons';
import { realToday } from './calendar';
import { RU } from './lang';

/** The two looks of the game, chosen in the main menu (remembered in this browser). */
export type Design = 'clay' | 'painted';
const DESIGN_KEY = 'cowgame-design';

/** The chosen design (clay unless the player picked the painted one). */
export function currentDesign(): Design {
  try {
    return localStorage.getItem(DESIGN_KEY) === 'painted' ? 'painted' : 'clay';
  } catch {
    return 'clay';
  }
}

/** Switches the design: every picture changes, so the page reloads (from the main menu, where nothing is lost). */
export function switchDesign(to: Design): void {
  try {
    localStorage.setItem(DESIGN_KEY, to);
  } catch {
    /* can't remember it: the reload shows clay */
  }
  window.location.reload();
}

const DESIGN = currentDesign();
const ART = DESIGN === 'painted' ? ART_PAINTED : ART_CLAY;
const ART_DIR = DESIGN === 'painted' ? 'art-painted' : 'art';

/** The address of a file in the current design's art folder (public/art or public/art-painted), by its file name. */
export function artFileUrl(file: string): string {
  return `${import.meta.env.BASE_URL ?? '/'}${ART_DIR}/${file}`;
}
if (typeof document !== 'undefined') document.body.classList.toggle('design-painted', DESIGN === 'painted');

/**
 * The painted art (public/art, listed in artManifest.ts). Loaded once by the menu; every scene can use it after.
 * Most files have twice as many pixels as they are drawn with: after loading they are told their size in the game,
 * so they show at that size and stay sharp on the 2x canvas (the same trick as the baked textures, WebGL only).
 */
export function preloadArt(scene: Phaser.Scene, only?: readonly string[]): void {
  const base = import.meta.env.BASE_URL ?? '/';
  const skip = notNeededNow();
  for (const a of ART) {
    if (only ? !only.includes(a.key) : skip.has(a.key)) continue;
    if (!scene.textures.exists(a.key)) loadArtImage(scene, a.key, `${base}${ART_DIR}/${a.file}`);
  }
  // the sequenced animals' ear tag (not in the manifests: made by mockups/ear-tag/make_ear_tag.py, both designs)
  if (!only && !scene.textures.exists('ear-tag')) scene.load.image('ear-tag', `${base}${ART_DIR}/ear-tag.png`);
  // the grave where an animal died (made by mockups/corpse/make_grave.py, both designs)
  if (!only && !scene.textures.exists('grave')) scene.load.image('grave', `${base}${ART_DIR}/grave.png`);
  // the fence tool's cursor (the user's hammer pictures, cut by mockups/hammer/cut_hammer.py)
  if (!only && !scene.textures.exists('hammer-cursor')) scene.load.image('hammer-cursor', `${base}${ART_DIR}/hammer-cursor.png`);
}

/** Gives every loaded picture its size in the game (once). */
export function sizeArt(scene: Phaser.Scene): void {
  const webgl = scene.game.renderer.type === Phaser.WEBGL;
  for (const a of ART) {
    if (!a.halve || !scene.textures.exists(a.key)) continue;
    const tex = scene.textures.get(a.key);
    const data = tex.customData as { sized?: boolean };
    if (data.sized) continue;
    data.sized = true;
    if (!webgl) continue;
    tex.source[0].width = a.w;
    tex.source[0].height = a.h;
    tex.get().setSize(a.w, a.h);
  }
}

/**
 * The art is loaded as WebP (about a quarter of the PNG/JPG size: made by mockups/webp/make_webp.py, next to the
 * originals, which stay). If a .webp is missing (new art exported but not converted yet), the original is loaded instead.
 */
const webp = (url: string) => url.replace(/\.(png|jpe?g)$/i, '.webp');
const originals = new Map<string, string>();
const withFallback = new WeakSet<Phaser.Loader.LoaderPlugin>();

/** Loads one piece of art (its WebP copy; the original file if that fails). */
export function loadArtImage(scene: Phaser.Scene, key: string, url: string): void {
  const load = scene.load;
  if (!withFallback.has(load)) {
    withFallback.add(load);
    // a .webp that isn't there (a 404) or isn't a picture (a server's fallback page): load the original instead,
    // once the batch is done (a file that fails to decode never reports a load error)
    // loaded fine: forget the original (season pictures are unloaded and loaded again later, as WebP)
    load.on(Phaser.Loader.Events.FILE_COMPLETE, (key: string) => originals.delete(key));
    load.on(Phaser.Loader.Events.COMPLETE, () => {
      const retry = [...originals].filter(([key]) => !scene.textures.exists(key));
      if (!retry.length) return;
      for (const [key, original] of retry) {
        originals.delete(key);
        load.image(key, original);
      }
      load.start();
    });
  }
  const w = webp(url);
  if (w !== url) originals.set(key, url);
  load.image(key, w);
}

/**
 * Art left out of the first load (less to download before the menu):
 * - the other language's pictures (the page reloads when the language changes): in Russian the English DNA lab signs,
 *   title and judges, in English the Russian ones;
 * - the field pictures of the seasons it isn't now (the menu shows today's season; the farm loads the season it needs
 *   itself, see GameScene, and a season picture not loaded yet is simply not shown, see SeasonalImages.set).
 */
function notNeededNow(): Set<string> {
  const keys = new Set(ART.map((a) => a.key));
  const skip = new Set<string>();
  for (const k of keys) {
    if (RU ? keys.has(`${k}-ru`) || /^(clay-)?judge-(duck|mayor|granny|painter)$/.test(k) : /(-ru$|-ru-)/.test(k)) skip.add(k);
  }
  const today = realToday();
  const w = seasonWeights(today.month, today.day);
  for (const s of Object.keys(w) as SeasonName[]) if (w[s] <= 0.001) skip.add(`ground-${s}`);
  return skip;
}

/** Is there art for this key (loaded or not yet)? */
export function hasArt(key: string): boolean {
  return ART.some((a) => a.key === key);
}

/** Where a picture's file is (its WebP copy, for loading it again later), or null if it isn't art. */
export function artUrl(key: string): string | null {
  const a = ART.find((f: { key: string }) => f.key === key);
  return a ? `${import.meta.env.BASE_URL ?? '/'}${ART_DIR}/${a.file}` : null;
}

/** The art's size in the game for a key (or null if it isn't art). */
export function artSize(key: string): { w: number; h: number } | null {
  const a = ART.find((f: { key: string }) => f.key === key);
  return a ? { w: a.w, h: a.h } : null;
}

export type SeasonWeights = Record<SeasonName, number>;

/**
 * Pictures that come in one version per season, cross-faded by how much of each season the date has
 * (see seasonWeights): one image per season, stacked, each at its season's weight.
 */
export class SeasonalImages {
  readonly images: Record<SeasonName, Phaser.GameObjects.Image>;
  private readonly base: Phaser.GameObjects.Image | null;
  private readonly clumps: Phaser.GameObjects.Image[];
  private readonly clumpKeys: { autumn: string; spring: string };
  /** This tree's order: the clumps that stay longest come first. */
  private clumpOrder: number[] = [0, 1, 2, 3, 4, 5];

  /**
   * `see-through` pictures (trees, with sky between the branches) can't simply be cross-faded: the leafy picture
   * would show through the bare one. They are layered instead: the bare winter tree (or the first season) at full
   * strength underneath, and the other seasons over it at their own weight, so leaves fade out (and grow back).
   */
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    keys: Record<SeasonName, string>,
    depth: number,
    private readonly seeThrough = false,
    /** see-through only: a plain picture always shown underneath (the bare tree, no leaves, no snow). */
    baseKey?: string,
  ) {
    this.base = seeThrough && baseKey ? scene.add.image(x, y, baseKey).setDepth(depth - 0.001) : null;
    // the six leaf clumps, each its own picture ('birch-autumn-c0'…), dropped (or grown) in this tree's own random order
    this.clumpKeys = { autumn: keys.autumn, spring: keys.spring };
    this.clumps = [];
    if (seeThrough && scene.textures.exists(`${keys.autumn}-c0`)) {
      for (let j = 0; j < 6; j++) this.clumps.push(scene.add.image(x, y, `${keys.autumn}-c${j}`).setDepth(depth + 0.001).setVisible(false));
      this.clumpOrder = Phaser.Utils.Array.Shuffle([0, 1, 2, 3, 4, 5]);
    }
    const make = (s: SeasonName) => scene.add.image(x, y, keys[s]).setDepth(depth).setAlpha(0);
    // winter first, so in see-through mode the bare tree is the bottom layer
    this.images = { winter: make('winter'), spring: make('spring'), summer: make('summer'), autumn: make('autumn') };
    // stack them in the order set() blends them (a hair apart in depth, so the order doesn't depend on creation)
    this.order.forEach((season, i) => this.images[season].setDepth(depth + i * 0.0001));
  }

  private get order(): SeasonName[] {
    return this.seeThrough ? ['winter', 'spring', 'summer', 'autumn'] : ['spring', 'summer', 'autumn', 'winter'];
  }

  set(w: SeasonWeights): void {
    const order = this.order;
    if (this.seeThrough && this.base) {
      // The bare tree underneath, winter's snow at winter's weight. The leafy seasons are stacked so that they show
      // in proportion and together cover exactly as much as there are leaves (1 − winter): from the top down, each
      // layer's alpha is its weight over what the layers above leave uncovered. (Plain weights would let the bare
      // tree and the sky show through two half-faded crowns: washed-out, creamy leaves.)
      this.images.winter.setVisible(w.winter > 0.001).setAlpha(w.winter);
      for (const c of this.clumps) c.setVisible(false);
      // Next to winter (autumn → winter, winter → spring) the leaves don't fade: whole clumps fall (or grow) one by
      // one, so a crown is never a pale ghost over the snow.
      const leafy = w.autumn > 0.001 ? 'autumn' : w.spring > 0.001 ? 'spring' : null;
      if (w.winter > 0.001 && leafy) {
        for (const s of ['spring', 'summer', 'autumn'] as SeasonName[]) this.images[s].setVisible(false);
        const n = Math.round(w[leafy] * 6);
        if (!this.clumps.length) {
          this.images[leafy].setVisible(n > 0).setAlpha(1);
          return;
        }
        this.clumpOrder.slice(0, n).forEach((j) => this.clumps[j].setTexture(`${this.clumpKeys[leafy]}-c${j}`).setAlpha(1).setVisible(true));
        return;
      }
      let above = 0;
      for (const s of ['autumn', 'summer', 'spring'] as SeasonName[]) {
        const a = w[s] > 0.001 ? Math.min(1, w[s] / Math.max(1e-6, 1 - above)) : 0;
        this.images[s].setVisible(a > 0.001).setAlpha(a);
        above += w[s];
      }
      return;
    }
    if (this.seeThrough) {
      const base = order.find((s) => w[s] > 0.001);
      for (const s of order) this.images[s].setVisible(w[s] > 0.001).setAlpha(s === base ? 1 : w[s]);
      return;
    }
    // Opaque pictures: drawn bottom to top; each layer's alpha is its share of what is left, so the mix adds up.
    // A season whose picture isn't loaded yet counts as nothing; if none of the wanted ones is, a loaded one stands in.
    const loaded = (s: SeasonName) => this.images[s].texture.key !== '__MISSING';
    if (order.some((s) => w[s] > 0.001 && !loaded(s))) {
      const ww = { ...w };
      for (const s of order) if (!loaded(s)) ww[s] = 0;
      if (order.every((s) => ww[s] <= 0.001)) {
        const stand = order.find(loaded);
        if (stand) ww[stand] = 1;
      }
      w = ww;
    }
    let shown = 0;
    for (const s of order) {
      const share = w[s];
      const total = shown + share;
      this.images[s].setAlpha(total > 0 ? share / total : 0).setVisible(share > 0.001);
      shown = total;
    }
    const first = order.find((s) => w[s] > 0.001);
    if (first) this.images[first].setAlpha(1);
  }

  each(fn: (img: Phaser.GameObjects.Image) => void): void {
    for (const img of Object.values(this.images)) fn(img);
    if (this.base) fn(this.base);
    for (const c of this.clumps) fn(c);
  }
}
