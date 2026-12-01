import Phaser from 'phaser';
import { clock } from '../clock';
import { WORKER_SPEED } from '../config';
import type { MilkBottle } from './MilkBottle';

/** A place the player marked to always have hay on it (auto-feeding). */
export interface FeedSpot {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export interface WorkerActions {
  /** The nearest bottle no other worker is heading for, or null. */
  findBottle(worker: Worker): MilkBottle | null;
  /** The worker reached `bottle`; returns false if it was already gone. */
  collect(worker: Worker, bottle: MilkBottle): boolean;
  /** A feeding worker: the nearest empty feeding spot near them that no other worker is heading for, or null. */
  findFeedSpot(worker: Worker): FeedSpot | null;
  /** Is this spot still marked and still without hay (worth walking on to)? */
  spotNeedsHay(spot: FeedSpot): boolean;
  /** The worker reached `spot`: puts down a portion of hay (if it still needs one and can be paid for). */
  feed(worker: Worker, spot: FeedSpot): void;
}

/**
 * A hired milk collector: walks the pasture to the nearest milk bottle and
 * collects it. With the record-keeping upgrade, every bottle they collect is
 * written down per cow (see MilkRecords). With the feeding upgrade, they keep hay on the marked feeding spots near
 * them (before going for milk).
 */
export class Worker extends Phaser.GameObjects.Sprite {
  /** Learned record keeping (upgrade). */
  keepsRecords = false;
  /** Learned to feed (upgrade): keeps hay on the marked feeding spots near them. */
  feeds = false;
  /** Bottle this worker is heading for. */
  target: MilkBottle | null = null;
  /** Feeding spot this worker is heading for (no other worker takes it meanwhile). */
  feedTarget: FeedSpot | null = null;
  private readonly wanderTo = new Phaser.Math.Vector2();
  private restMs = 0;
  private searchMs = 0;
  private walkPhase = Math.random() * Math.PI * 2;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly id: number,
    readonly workerName: string,
    private readonly bounds: Phaser.Geom.Rectangle,
    private readonly actions: WorkerActions,
  ) {
    super(scene, x, y, 'worker');
    this.setOrigin(0.5, 0.95);
    this.wanderTo.set(x, y);
    scene.add.existing(this);
  }

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    const dt = delta * clock.scale;
    this.setDepth(this.y);
    if (dt === 0) return;

    // Drop a target that someone else (or the player) already picked up, or a spot that got hay (or was unmarked).
    if (this.target && !this.target.active) this.target = null;
    if (this.feedTarget && !this.actions.spotNeedsHay(this.feedTarget)) this.feedTarget = null;
    if (!this.target && !this.feedTarget) {
      this.searchMs -= dt;
      if (this.searchMs <= 0) {
        this.searchMs = 400;
        // hungry cows first: an empty feeding spot nearby, else milk
        if (this.feeds) this.feedTarget = this.actions.findFeedSpot(this);
        if (!this.feedTarget) this.target = this.actions.findBottle(this);
      }
    }

    if (this.feedTarget) {
      if (this.stepToward(this.feedTarget.x + 14, this.feedTarget.y + 4, dt)) {
        this.actions.feed(this, this.feedTarget);
        this.feedTarget = null;
        this.restMs = 400;
      }
      return;
    }

    if (this.target) {
      if (this.stepToward(this.target.x, this.target.y - 2, dt)) {
        this.actions.collect(this, this.target);
        this.target = null;
        this.restMs = 300;
      }
      return;
    }

    // Nothing to collect: stroll around.
    this.restMs -= dt;
    if (this.restMs > 0) return;
    if (this.stepToward(this.wanderTo.x, this.wanderTo.y, dt)) {
      const b = this.bounds;
      this.wanderTo.set(
        Phaser.Math.Between(b.left, b.right),
        Phaser.Math.Between(b.top, b.bottom),
      );
      this.restMs = Phaser.Math.Between(1000, 3000);
    }
  }

  private stepToward(x: number, y: number, dtMs: number): boolean {
    const dx = x - this.x;
    const dy = y - this.y;
    const dist = Math.hypot(dx, dy);
    const step = (WORKER_SPEED * dtMs) / 1000;
    if (dist <= step) {
      this.setPosition(x, y);
      this.angle = 0;
      return true;
    }
    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;
    if (Math.abs(dx) > 1) this.setFlipX(dx < 0);
    this.walkPhase += (dtMs / 1000) * 12;
    this.angle = Math.sin(this.walkPhase) * 4;
    return false;
  }
}
