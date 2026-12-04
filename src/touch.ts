/**
 * Played on a phone or tablet (a finger is the main pointer, not a mouse): no Shift key there, so a feeding spot is
 * marked with a long press instead of Shift+click, and the texts say so.
 */
export const TOUCH = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/** How long a finger must stay down (ms, without moving) to mark a feeding spot. */
export const LONG_PRESS_MS = 500;
