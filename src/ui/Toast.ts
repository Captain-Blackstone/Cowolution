import Phaser from 'phaser';
import { GAME_WIDTH, HUD_DEPTH } from '../config';

/**
 * A short notice at the top of the screen, above every window (it is HTML, like them), that fades after a few
 * seconds. Used e.g. while a published paper saves the game.
 */
export class Toast {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly el: HTMLElement;
  private timer: number | undefined;

  constructor(scene: Phaser.Scene) {
    // Phaser sets `display` on the element it shows, so the styled notice sits in a plain wrapper.
    const wrapper = document.createElement('div');
    this.el = document.createElement('div');
    this.el.className = 'toast';
    this.el.setAttribute('role', 'status');
    wrapper.appendChild(this.el);
    this.dom = scene.add.dom(GAME_WIDTH / 2, 64, wrapper).setOrigin(0.5, 0).setDepth(HUD_DEPTH + 200).setVisible(false);
  }

  /** Shows `text` for `ms` milliseconds (real time). */
  show(text: string, ms = 3000): void {
    this.el.textContent = text;
    this.el.classList.remove('is-leaving');
    this.dom.setVisible(true);
    this.dom.updateSize();
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.el.classList.add('is-leaving');
      this.timer = window.setTimeout(() => this.dom.setVisible(false), 300);
    }, ms);
  }
}
