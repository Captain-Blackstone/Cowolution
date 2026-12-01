import Phaser from 'phaser';
import { currentDesign } from '../art';
import { L } from '../lang';

/** How long a grave stays on the field, in game days. */
export const GRAVE_DAYS = 5;
/** The grave's picture (public/art{,-painted}/grave.png, made by mockups/corpse/make_grave.py) and its width on the field. */
export const GRAVE_KEY = 'grave';
const GRAVE_W = 40;

export type DeathCause = 'hunger' | 'oldAge';

/** A grave as a save keeps it. */
export interface SavedGrave {
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly female: boolean;
  readonly cause: DeathCause;
  /** Game time (ms) of the death. */
  readonly diedAt: number;
}

interface Grave extends SavedGrave {
  readonly image: Phaser.GameObjects.Image;
}

/**
 * Graves: where an animal died of hunger or old age, an earth mound with a cow skull stays for GRAVE_DAYS game days.
 * Clicking one says who lies there, what it died of and when (not slaughtered animals, nor stillborn calves).
 */
export class Graves {
  private readonly graves: Grave[] = [];
  private note: Phaser.GameObjects.Container | null = null;
  private noteTimer = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: {
      readonly dayMs: number;
      /** e.g. "3 December" for a game time. */
      dateOf(gameTime: number): string;
      /** False while a tool (hay, fences, slaughter) takes clicks on the field. */
      canInspect(): boolean;
      /** Depth for the note (above the field and animals). */
      readonly noteDepth: number;
    },
  ) {}

  get saved(): SavedGrave[] {
    return this.graves.map(({ x, y, name, female, cause, diedAt }) => ({ x, y, name, female, cause, diedAt }));
  }

  add(g: SavedGrave): void {
    if (!this.scene.textures.exists(GRAVE_KEY)) return;
    const image = this.scene.add.image(g.x, g.y, GRAVE_KEY).setOrigin(0.5, 0.85);
    // on the ground (like the hay piles): every animal and its name tag is drawn over it
    image.setScale(GRAVE_W / image.width).setDepth(-710 + g.y * 0.01);
    image.setInteractive({ useHandCursor: true });
    image.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.leftButtonDown() && this.opts.canInspect()) this.showNote(grave);
    });
    const grave: Grave = { ...g, image };
    this.graves.push(grave);
  }

  /** Removes the graves older than GRAVE_DAYS (call with the game time). */
  update(gameTime: number): void {
    for (let i = this.graves.length - 1; i >= 0; i--) {
      const g = this.graves[i];
      if (gameTime - g.diedAt < GRAVE_DAYS * this.opts.dayMs) continue;
      this.graves.splice(i, 1);
      this.scene.tweens.add({ targets: g.image, alpha: 0, duration: 800, onComplete: () => g.image.destroy() });
    }
  }

  private showNote(g: Grave): void {
    const cause =
      g.cause === 'hunger'
        ? L('died of hunger', g.female ? 'умерла от голода' : 'умер от голода')
        : L('died of old age', g.female ? 'умерла от старости' : 'умер от старости');
    this.note?.destroy();
    window.clearTimeout(this.noteTimer);
    // a small card in the windows' style: cream paper with a brown rim, a little point down to the grave;
    // handwritten in the clay design (as the notebook), a serif in the painted one
    const clay = currentDesign() === 'clay';
    const font = clay ? "'Patrick Hand', 'Comic Sans MS', cursive" : 'Georgia, "Times New Roman", serif';
    const ink = clay ? '#5a3424' : '#3a2a22';
    const name = this.scene.add.text(0, 0, g.name, { fontFamily: font, fontSize: clay ? '17px' : '14px', color: ink, fontStyle: clay ? 'normal' : 'bold' }).setOrigin(0.5, 0).setResolution(2);
    const line = this.scene.add
      .text(0, 0, `${cause}, ${this.opts.dateOf(g.diedAt)}`, { fontFamily: font, fontSize: clay ? '14px' : '12px', color: clay ? '#7a5a44' : '#6c5a4c', fontStyle: clay ? 'normal' : 'italic' })
      .setOrigin(0.5, 0)
      .setResolution(2);
    const padX = 12;
    const padY = 6;
    const w = Math.ceil(Math.max(name.width, line.width) + 2 * padX);
    const h = Math.ceil(name.height + line.height + 2 * padY - 2);
    const tip = 7;
    name.setY(-h - tip + padY);
    line.setY(name.y + name.height - 2);
    const bg = this.scene.add.graphics();
    // soft shadow, then the card and its point, then the rim
    bg.fillStyle(0x2a1c14, 0.25).fillRoundedRect(-w / 2 + 2, -h - tip + 3, w, h, 9);
    bg.fillStyle(0xfaf3e3, 1).fillRoundedRect(-w / 2, -h - tip, w, h, 9);
    bg.fillTriangle(-tip, -tip - 1, tip, -tip - 1, 0, 0);
    bg.lineStyle(clay ? 2.5 : 1.5, clay ? 0x684036 : 0xb59a7a, 1).strokeRoundedRect(-w / 2, -h - tip, w, h, 9);
    bg.lineBetween(-tip, -tip, 0, 0).lineBetween(0, 0, tip, -tip);
    bg.fillStyle(0xfaf3e3, 1).fillRect(-tip + 1.5, -tip - 2.5, 2 * tip - 3, 3);
    const note = this.scene.add.container(g.x, g.image.getTopCenter().y - 2, [bg, name, line]).setDepth(this.opts.noteDepth);
    note.setAlpha(0).setScale(0.9);
    this.scene.tweens.add({ targets: note, alpha: 1, scale: 1, duration: 160, ease: 'Back.Out' });
    this.note = note;
    // real time, so it also goes while the game is paused
    this.noteTimer = window.setTimeout(() => {
      if (this.note !== note) return;
      this.note = null;
      if (!note.active) return;
      this.scene.tweens.add({ targets: note, alpha: 0, duration: 250, onComplete: () => note.destroy() });
    }, 4000);
  }
}
