import Phaser from 'phaser';
import { achievementPicture, type Achievement } from '../achievements';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';
import { L } from '../lang';

/** How long each one stays (real time). */
const SHOW_MS = 5000;
/** Its fade (as in the CSS). */
const FADE_MS = 400;
/** Its height (the picture and the padding, as in the CSS). */
const TOAST_H = 70;

/**
 * "New achievement!": its picture and name at the bottom of the farm (the windows' titles and the end screen's headline
 * are at the top), above every window, for a few seconds. Several earned at once come one after another. While held
 * (the championship's show: it would give the result away), they wait.
 */
export class AchievementToast {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly el: HTMLElement;
  private readonly picture: HTMLImageElement;
  private readonly name: HTMLElement;
  private readonly queue: Achievement[] = [];
  private showing = false;
  private held = false;
  private timer: number | undefined;

  constructor(scene: Phaser.Scene) {
    // Phaser sets `display` on the element it shows, so the styled notice sits in a plain wrapper: as wide as the game,
    // centring it (Phaser would centre it by its size, which isn't known while it is hidden)
    const wrapper = document.createElement('div');
    wrapper.style.width = `${GAME_WIDTH}px`;
    wrapper.style.textAlign = 'center';
    this.el = document.createElement('div');
    this.el.className = 'ach-toast';
    this.el.setAttribute('role', 'status');
    this.picture = document.createElement('img');
    this.picture.width = 56;
    this.picture.height = 56;
    this.picture.alt = '';
    const words = document.createElement('div');
    const head = document.createElement('div');
    head.className = 'ach-toast__head';
    head.textContent = L('New achievement!', 'Новое достижение!');
    this.name = document.createElement('div');
    this.name.className = 'ach-toast__name';
    words.append(head, this.name);
    this.el.append(this.picture, words);
    wrapper.appendChild(this.el);
    this.dom = scene.add.dom(0, GAME_HEIGHT - TOAST_H - 24, wrapper).setOrigin(0, 0).setDepth(HUD_DEPTH + 210).setVisible(false);
    this.dom.pointerEvents = 'none'; // the farm under it can still be clicked
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.clearTimeout(this.timer));
  }

  show(a: Achievement): void {
    this.queue.push(a);
    this.next();
  }

  /** Keeps new ones waiting until release(). */
  hold(): void {
    this.held = true;
  }

  release(): void {
    this.held = false;
    this.next();
  }

  private next(): void {
    if (this.showing || this.held) return;
    const a = this.queue.shift();
    if (!a) return;
    this.showing = true;
    this.picture.src = achievementPicture(a.id);
    this.name.textContent = a.name;
    this.el.classList.remove('is-leaving');
    this.dom.setVisible(true);
    this.timer = window.setTimeout(() => {
      this.el.classList.add('is-leaving');
      this.timer = window.setTimeout(() => {
        this.dom.setVisible(false);
        this.showing = false;
        this.next();
      }, FADE_MS);
    }, SHOW_MS);
  }
}
