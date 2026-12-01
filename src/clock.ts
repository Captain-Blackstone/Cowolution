/**
 * Global game clock settings applied to animal timers and movement.
 * `speed` is the player's chosen game speed; `paused` stops the game while a
 * menu (market, notebook, sequencing results…) is open.
 */
export const clock = {
  speed: 1,
  paused: false,
  /** Multiplier to apply to real elapsed time: 0 while paused. */
  get scale(): number {
    return this.paused ? 0 : this.speed;
  },
};
