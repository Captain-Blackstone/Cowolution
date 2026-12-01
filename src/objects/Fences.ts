import Phaser from 'phaser';
import { PALETTE } from '../palette';

export interface FenceSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** How close (px) an animal's feet may come to a fence. */
const CLEARANCE = 8;
/** Fence ends snap to borders, other fences or their ends within this distance. */
const SNAP = 20;
/** A new fence that runs past another fence by up to this much at either end is cut back to meet it there. */
const OVERSHOOT = 30;
/** Shorter drags don't build a fence. */
export const MIN_FENCE_LENGTH = 20;

/** Height of a painted fence rail in the game, and the size of a post. */
const RAIL_H = 5;
const POST = 10;

/**
 * A painted fence from (x1, y1) to (x2, y2): the rail picture repeated along it, and posts at both ends and
 * about every `spacing` px (needs the 'fence-rail' and 'fence-post' art). Returns what it made, so it can be removed.
 */
export function paintedFence(
  scene: Phaser.Scene,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  depth: number,
  spacing = 50,
): Phaser.GameObjects.GameObject[] {
  if (scene.textures.exists('fence-unit-h')) return clayFence(scene, x1, y1, x2, y2, depth);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const rail = scene.textures.getFrame('fence-rail');
  const k = RAIL_H / rail.height;
  const tile = scene.add
    .tileSprite(x1, y1, len / k, rail.height, 'fence-rail')
    .setOrigin(0, 0.5)
    .setScale(k)
    .setRotation(Math.atan2(y2 - y1, x2 - x1))
    .setDepth(depth);
  const made: Phaser.GameObjects.GameObject[] = [tile];
  const posts = Math.max(1, Math.round(len / spacing));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    made.push(scene.add.image(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 'fence-post').setDisplaySize(POST, POST).setDepth(depth + 0.5));
  }
  return made;
}

/** The clay fence's sections (post in the middle, rail to either side) have 4x the game's pixels: drawn at a quarter. */
const CLAY_SCALE = 0.25;
/** The rail runs from post centre to post centre; a round knob (its own picture) caps each end. */
const CLAY_END = 0;

/**
 * The clay fence: a section cut from the user's field picture (a post with half a rail on each side, and its shadow
 * on the grass) repeated along the fence, stretched a little so a whole number of sections fits and it ends on a
 * post at both ends. Mostly-upright fences use the upright section (shaded as in the picture), turned to lie along.
 */
function clayFence(scene: Phaser.Scene, x1: number, y1: number, x2: number, y2: number, depth: number): Phaser.GameObjects.GameObject[] {
  const upright = Math.abs(y2 - y1) > Math.abs(x2 - x1);
  // always drawn left → right, or top → bottom, so the shading and the shadow fall the same way as in the picture
  if (upright ? y2 < y1 : x2 < x1) [x1, y1, x2, y2] = [x2, y2, x1, y1];
  const key = upright ? 'fence-unit-v' : 'fence-unit-h';
  const frame = scene.textures.getFrame(key);
  const unit = frame.width; // texture px
  const len = Math.hypot(x2 - x1, y2 - y1) / CLAY_SCALE; // texture px
  const n = Math.max(1, Math.round(len / unit));
  const stretch = len / (n * unit);
  const width = n * unit + 2 * CLAY_END;
  const tile = scene.add
    .tileSprite(x1, y1, width, frame.height, key)
    .setOrigin(CLAY_END / width, 0.5)
    .setScale(CLAY_SCALE * stretch, CLAY_SCALE)
    .setRotation(Math.atan2(y2 - y1, x2 - x1))
    .setDepth(depth);
  // the sections have their post in the middle: start half a section in, so a post sits on the fence's start
  tile.tilePositionX = unit / 2 - CLAY_END;
  // a whole round knob on each end, so the fence doesn't stop on a cut-off rail
  const knob = upright ? 'fence-knob-v' : 'fence-knob-h';
  const made: Phaser.GameObjects.GameObject[] = [tile];
  if (scene.textures.exists(knob)) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    for (const [kx, ky] of [[x1, y1], [x2, y2]])
      made.push(scene.add.image(kx, ky, knob).setOrigin(0.5).setScale(CLAY_SCALE).setRotation(angle).setDepth(depth + 0.01));
  }
  return made;
}

/**
 * Fences the player draws inside the pasture to split it into sections.
 * Animals can't walk through them (see `blocks`); the player can still drag
 * animals across.
 */
export class Fences {
  private readonly segments: FenceSegment[] = [];
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly preview: Phaser.GameObjects.Graphics;
  /** The painted fences' pictures, remade on every change. */
  private painted: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    /** The pasture: fences stay inside it and snap to its edges. */
    private readonly area: Phaser.Geom.Rectangle,
  ) {
    this.graphics = scene.add.graphics().setDepth(-800);
    this.preview = scene.add.graphics().setDepth(-799);
  }

  get all(): readonly FenceSegment[] {
    return this.segments;
  }

  /** Would walking in a straight line from (ax, ay) to (bx, by) hit a fence? */
  blocks(ax: number, ay: number, bx: number, by: number): boolean {
    for (const f of this.segments) {
      if (segmentsIntersect(ax, ay, bx, by, f.x1, f.y1, f.x2, f.y2)) return true;
      // Don't get closer than CLEARANCE (moving away from a fence is always fine).
      const dTo = distanceToSegment(bx, by, f);
      if (dTo < CLEARANCE && dTo < distanceToSegment(ax, ay, f)) return true;
    }
    return false;
  }

  /** Point clamped into the pasture and snapped to a nearby edge, fence or fence end. */
  snap(x: number, y: number): { x: number; y: number } {
    const a = this.area;
    x = Phaser.Math.Clamp(x, a.left, a.right);
    y = Phaser.Math.Clamp(y, a.top, a.bottom);
    // Fence ends first (so sections share corners), then lines.
    for (const f of this.segments) {
      for (const [px, py] of [
        [f.x1, f.y1],
        [f.x2, f.y2],
      ]) {
        if (Math.hypot(px - x, py - y) < SNAP) return { x: px, y: py };
      }
    }
    for (const f of this.segments) {
      const p = closestPointOnSegment(x, y, f);
      if (Math.hypot(p.x - x, p.y - y) < SNAP) return p;
    }
    if (x - a.left < SNAP) x = a.left;
    else if (a.right - x < SNAP) x = a.right;
    if (y - a.top < SNAP) y = a.top;
    else if (a.bottom - y < SNAP) y = a.bottom;
    return { x, y };
  }

  /**
   * A new fence from start to end (both already snapped), with an end that runs a little past another fence cut back to
   * the crossing, so it meets that fence instead of poking through it (a real crossing, further from the ends, stays).
   */
  fit(start: { x: number; y: number }, end: { x: number; y: number }): FenceSegment {
    const len = Math.hypot(end.x - start.x, end.y - start.y);
    if (len < MIN_FENCE_LENGTH) return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
    let tStart = 0;
    let tEnd = 1;
    for (const f of this.segments) {
      const t = crossingAt(start.x, start.y, end.x, end.y, f);
      if (t === null) continue;
      if ((1 - t) * len <= OVERSHOOT && t > tStart) tEnd = Math.min(tEnd, t);
      else if (t * len <= OVERSHOOT) tStart = Math.max(tStart, t);
    }
    const at = (t: number) => ({ x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t });
    const a = at(tStart);
    const b = at(tEnd);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  }

  add(x1: number, y1: number, x2: number, y2: number): boolean {
    if (Math.hypot(x2 - x1, y2 - y1) < MIN_FENCE_LENGTH) return false;
    this.segments.push({ x1, y1, x2, y2 });
    this.redraw();
    return true;
  }

  /** Removes the fence nearest to (x, y) if it's within reach; returns whether one was removed. */
  removeNear(x: number, y: number, reach = 10): boolean {
    let best = -1;
    let bestDist = reach;
    this.segments.forEach((f, i) => {
      const d = distanceToSegment(x, y, f);
      if (d < bestDist) [best, bestDist] = [i, d];
    });
    if (best < 0) return false;
    this.segments.splice(best, 1);
    this.redraw();
    return true;
  }

  /** Shows (or with null, hides) the fence being drawn. */
  showPreview(seg: FenceSegment | null): void {
    const g = this.preview.clear();
    if (!seg) return;
    const ok = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) >= MIN_FENCE_LENGTH;
    g.lineStyle(5, ok ? 0xfaf6ed : 0xcc4a33, 0.7).lineBetween(seg.x1, seg.y1, seg.x2, seg.y2);
    g.fillStyle(0xfaf6ed, 0.9).fillCircle(seg.x1, seg.y1, 4).fillCircle(seg.x2, seg.y2, 4);
  }

  private redraw(): void {
    const g = this.graphics.clear();
    for (const o of this.painted) o.destroy();
    this.painted = [];
    if (this.scene.textures.exists('fence-rail')) {
      for (const f of this.segments) this.painted.push(...paintedFence(this.scene, f.x1, f.y1, f.x2, f.y2, -800, 40));
      // (no extra tint: with the quieter ground, the player's fences match the field's as they are)
      return;
    }
    for (const f of this.segments) {
      // A rail and posts every ~40 px, in the outer fence's colors.
      g.lineStyle(5, PALETTE.fence).lineBetween(f.x1, f.y1, f.x2, f.y2);
      const len = Math.hypot(f.x2 - f.x1, f.y2 - f.y1);
      const posts = Math.max(1, Math.round(len / 40));
      g.fillStyle(PALETTE.fencePost);
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        g.fillRect(f.x1 + (f.x2 - f.x1) * t - 4, f.y1 + (f.y2 - f.y1) * t - 6, 8, 9);
      }
    }
  }
}

function closestPointOnSegment(px: number, py: number, f: FenceSegment): { x: number; y: number } {
  const dx = f.x2 - f.x1;
  const dy = f.y2 - f.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Phaser.Math.Clamp(((px - f.x1) * dx + (py - f.y1) * dy) / len2, 0, 1);
  return { x: f.x1 + dx * t, y: f.y1 + dy * t };
}

function distanceToSegment(px: number, py: number, f: FenceSegment): number {
  const p = closestPointOnSegment(px, py, f);
  return Math.hypot(px - p.x, py - p.y);
}

/** Where the line a→b crosses fence f, as a fraction along a→b (0 at a, 1 at b), or null if it doesn't cross it. */
function crossingAt(ax: number, ay: number, bx: number, by: number, f: FenceSegment): number | null {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = f.x2 - f.x1;
  const sy = f.y2 - f.y1;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null; // parallel
  const t = ((f.x1 - ax) * sy - (f.y1 - ay) * sx) / den;
  const u = ((f.x1 - ax) * ry - (f.y1 - ay) * rx) / den;
  return t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 ? t : null;
}

function segmentsIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const cross = (ux: number, uy: number, vx: number, vy: number) => ux * vy - uy * vx;
  const d1 = cross(dx - cx, dy - cy, ax - cx, ay - cy);
  const d2 = cross(dx - cx, dy - cy, bx - cx, by - cy);
  const d3 = cross(bx - ax, by - ay, cx - ax, cy - ay);
  const d4 = cross(bx - ax, by - ay, dx - ax, dy - ay);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
