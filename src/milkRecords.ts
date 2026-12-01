import type { MilkProduct } from './products';

/** What a record-keeping worker has written down about one cow's milk. */
export interface CowMilkStats {
  readonly cowId: number;
  readonly bottles: number;
  readonly averageQuality: number;
  /**
   * Average time the cow takes to make a bottle (ms): the mean of the recorded bottles' own intervals, so bottles
   * nobody recorded (picked up by hand, by a worker without records, never made in the corral…) don't stretch it.
   * Older records without intervals: the time from the first to the last recorded bottle over the gaps between them.
   * Null when there is too little to say.
   */
  readonly averageGapMs: number | null;
}

/**
 * Per-cow milk statistics written down by milk collectors who learned record
 * keeping. Only bottles they collect are counted, not those picked up by hand.
 */
export class MilkRecords {
  private readonly byCow = new Map<number, MilkProduct[]>();

  record(bottle: MilkProduct): void {
    const list = this.byCow.get(bottle.producerId) ?? [];
    list.push(bottle);
    this.byCow.set(bottle.producerId, list);
  }

  /** Every recorded bottle (for saving). */
  all(): MilkProduct[] {
    return [...this.byCow.values()].flat();
  }

  get isEmpty(): boolean {
    return this.byCow.size === 0;
  }

  stats(): CowMilkStats[] {
    return [...this.byCow.entries()].map(([cowId, list]) => {
      const qualities = list.map((b) => b.quality);
      const gaps = list.flatMap((b) => (b.gapMs !== undefined ? [b.gapMs] : []));
      const times = list.map((b) => b.producedAt).sort((a, b) => a - b);
      const averageGapMs = gaps.length
        ? gaps.reduce((s, g) => s + g, 0) / gaps.length
        : times.length < 2
          ? null
          : (times[times.length - 1] - times[0]) / (times.length - 1);
      return {
        cowId,
        bottles: list.length,
        averageQuality: qualities.reduce((s, q) => s + q, 0) / list.length,
        averageGapMs,
      };
    });
  }
}
