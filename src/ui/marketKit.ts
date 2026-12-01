import Phaser from 'phaser';

/** Shared look for the market window's pages. */
export const MARKET_FONT = 'Georgia, "Times New Roman", serif';

/** The area a market tab page may draw in. */
export interface PageArea {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A tab page hosted by the market window. */
export interface MarketPage {
  readonly layer: Phaser.GameObjects.Container;
  /** Hint shown at the bottom of the window while this page is open. */
  readonly hint: string;
  refresh(): void;
}

/** A market-style text button (brown on beige, or green for primary actions). */
export function marketButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  primary = false,
): Phaser.GameObjects.Text {
  const t = scene.add
    .text(x, y, label, {
      fontFamily: MARKET_FONT,
      fontSize: '16px',
      color: primary ? '#f9dfbc' : '#3a2a22',
      fontStyle: 'bold',
      backgroundColor: primary ? '#5b3a28' : '#e8dcc6',
      padding: { x: 8, y: 3 },
    })
    .setInteractive({ useHandCursor: true });
  t.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
  return t;
}
