import Phaser from 'phaser';
import type { FoodType } from '../products';
import type { Area } from './Animal';

const BASE_SCALE = 1.5;

/**
 * Directions (degrees, screen coords: 0 = right, 90 = down) of the places
 * around a pile where animals stand to eat, so they don't pile up on top of
 * each other. Sides first, then the diagonals.
 */
const SPOT_ANGLES = [180, 0, 225, 315, 135, 45];

/**
 * A portion of food put down on the ground (a hay stack). Hungry animals walk to the nearest one in their area and eat from it;
 * it shrinks as it is eaten and disappears when empty. Up to six animals can
 * eat at once, each from its own spot around the pile.
 */
export class FoodPile extends Phaser.GameObjects.Image {
  /** Satiety points left to eat. */
  remaining: number;
  readonly capacity: number;
  /** Spot index → id of the animal that claimed it. */
  private readonly spots = new Map<number, number>();

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly food: FoodType,
    readonly area: Area,
  ) {
    super(scene, x, y, food.icon);
    this.capacity = this.remaining = food.satiety;
    // always under the animals (they sort by y, from 0 up), above the ground and the fences (-999 .. -800);
    // piles still overlap each other by y
    this.setOrigin(0.5, 0.85).setDepth(-700 + y * 0.01).setScale(0);
    scene.add.existing(this);
    scene.tweens.add({ targets: this, scale: BASE_SCALE, duration: 300, ease: 'Back.Out' });
  }

  /** Whether this animal could get a spot (it already has one, or one is free). */
  hasRoomFor(animalId: number): boolean {
    return this.spotOf(animalId) !== null || this.spots.size < SPOT_ANGLES.length;
  }

  /**
   * Reserves the free spot closest to (fromX, fromY) for this animal and
   * returns it, or null if all spots are taken. `reach` is how far from the
   * pile's centre the animal's body centre stands (about half its length).
   */
  claimSpot(animalId: number, fromX: number, fromY: number, reach: number): { x: number; y: number } | null {
    let index = this.spotOf(animalId);
    if (index === null) {
      let bestDist = Infinity;
      SPOT_ANGLES.forEach((_, i) => {
        if (this.spots.has(i)) return;
        const p = this.spotPosition(i, reach);
        const d = Phaser.Math.Distance.Between(fromX, fromY, p.x, p.y);
        if (d < bestDist) [index, bestDist] = [i, d];
      });
      if (index === null) return null;
      this.spots.set(index, animalId);
    }
    return this.spotPosition(index, reach);
  }

  releaseSpot(animalId: number): void {
    const index = this.spotOf(animalId);
    if (index !== null) this.spots.delete(index);
  }

  private spotOf(animalId: number): number | null {
    for (const [i, id] of this.spots) if (id === animalId) return i;
    return null;
  }

  private spotPosition(index: number, reach: number): { x: number; y: number } {
    const a = Phaser.Math.DegToRad(SPOT_ANGLES[index]);
    // Flattened ellipse: the field is seen from above at an angle.
    return { x: this.x + Math.cos(a) * reach, y: this.y + 2 + Math.sin(a) * 30 };
  }

  get isEmpty(): boolean {
    return this.remaining <= 0.01;
  }

  /** Eat up to `amount`; returns how much was actually eaten. */
  consume(amount: number): number {
    const eaten = Math.min(amount, this.remaining);
    this.remaining -= eaten;
    if (this.isEmpty) {
      this.remaining = 0;
      this.scene.tweens.killTweensOf(this);
      this.scene.tweens.add({ targets: this, alpha: 0, scale: 0.3, duration: 250, onComplete: () => this.destroy() });
    } else {
      this.scene.tweens.killTweensOf(this);
      this.setScale(BASE_SCALE * (0.45 + 0.55 * (this.remaining / this.capacity)));
    }
    return eaten;
  }
}
