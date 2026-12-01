/**
 * "Spring meadow" palette: a fresh green field with wildflowers in every color,
 * rust-brown fences, a sandy corral, a golden log izba with a dark plank roof,
 * birches, a dark forest-green top bar and warm white paper. Animals and icons
 * are drawn brighter so they stand out. The HTML windows use the same family
 * (see index.html).
 */
export const PALETTE = {
  // field: fresh but not too bright, so animals, milk and icons stand out
  grass: 0x8aa152,
  grassTuft: 0x7d9446,
  /** Wildflowers in many colors. */
  flowers: [0xfbf7f0, 0xf2c037, 0xfbdd73, 0xe8534a, 0xf5a08a, 0xeb8aa4, 0xf7bfc9, 0x8e78c4, 0xc0b4de, 0x78a6dc],
  fence: 0x95593a,
  fencePost: 0x553728,
  /** Top bar and the round corner buttons: walnut brown, which goes with every season. */
  bar: 0x4a3a2e,
  barLight: 0x5e4a3b,
  hayBright: 0xf2c037,
  // buildings
  roof: 0xc87a48,
  roofLine: 0xa5603a,
  roofEdge: 0x553728,
  wood: 0xe3bd80,
  woodLine: 0xc8a27a,
  trim: 0x553728,
  sign: 0x553728,
  logs: 0xe3bd80,
  logLine: 0xa77f5f,
  logEnd: 0xc8a27a,
  roofPlanks: 0x553728,
  roofPlankLine: 0x302a28,
  gable: 0xe3bd80,
  shutter: 0x9cc7c4,
  shutterLine: 0x553728,
  shutterWood: 0x95593a,
  shutterGrain: 0x6e3f28,
  /** The izba roof edge board (wood, not red). */
  roofTrim: 0xc8a27a,
  /** Warm light in the little heart window under the izba roof. */
  atticGlass: 0xfbdd73,
  signPost: 0x553728,
  signBoard: 0x95593a,
  // birch trees
  birchBark: 0xfbf7f0,
  birchMark: 0x302a28,
  birchLeaf: 0x7aa03c,
  birchLeafLight: 0xa3bf45,
  // paper and ink
  paper: 0xfbf7f0,
  paperLine: 0xe8d2ae,
  barnRed: 0xc87a48,
  ochre: 0xe3bd80,
  moss: 0x8aa152,
  sage: 0x9aa678,
  ink: 0x302a28,
} as const;

/** The same colors as CSS strings, for Phaser text. */
export const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
