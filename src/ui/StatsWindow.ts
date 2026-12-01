import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';
import { L } from '../lang';
import { StatsView, type StatsViewOptions } from './StatsView';

/**
 * The farm's statistics shown when the game is over (lost over the rent or in the final championship, or
 * won): the same charts as the notebook's Farm stats tab, above everything, with a way back to
 * the end screen and to the main menu.
 */
export class StatsWindow {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly view: StatsView;
  private readonly summary: HTMLElement;

  constructor(scene: Phaser.Scene, opts: StatsViewOptions & { summary(): string[] }) {
    const el = document.createElement('div');
    el.className = 'statswin';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="statswin__paper">
        <div class="statswin__header">
          <span class="statswin__title">${L('Your farm, month by month', 'Ваша ферма по месяцам')}</span>
          <button type="button" data-action="back">${L('‹ Back', '‹ Назад')}</button>
          <button type="button" data-action="menu" class="is-main">${L('Main menu', 'Главное меню')}</button>
        </div>
        <div class="statswin__end" hidden><h2 class="statswin__headline"></h2><p class="statswin__story"></p></div>
        <ul class="statswin__summary"></ul>
      </div>`;
    this.summary = el.querySelector('.statswin__summary')!;
    this.endBox = el.querySelector('.statswin__end')!;
    this.backButton = el.querySelector('[data-action="back"]')!;
    this.view = new StatsView(opts);
    this.view.el.classList.add('statswin__body');
    el.querySelector('.statswin__paper')!.appendChild(this.view.el);
    this.renderSummary = () => {
      this.summary.innerHTML = opts
        .summary()
        .map((s) => {
          // "Calves born: 488" → the label, then the number in larger bold
          const safe = s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
          const i = safe.indexOf(': ');
          return i < 0 ? `<li>${safe}</li>` : `<li>${safe.slice(0, i)}: <span class="statswin__num">${safe.slice(i + 2)}</span></li>`;
        })
        .join('');
    };
    el.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
      if (action === 'back') this.close();
      else if (action === 'menu') window.location.reload();
    });
    // Keys stay here (the game is over underneath).
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' && !this.isEnd) this.close();
    });
    this.dom = scene.add.dom(0, 0, el).setOrigin(0).setDepth(HUD_DEPTH + 120).setVisible(false);
  }

  private readonly renderSummary: () => void;
  private readonly endBox: HTMLElement;
  private readonly backButton: HTMLElement;
  /** Shown as the end of the game (the farm lost): can't be closed, only the main menu. */
  private isEnd = false;

  /** Whether this is up as the game's end screen. */
  get isFinal(): boolean {
    return this.isOpen && this.isEnd;
  }

  get isOpen(): boolean {
    return this.dom.visible;
  }

  open(): void {
    this.isEnd = false;
    this.endBox.hidden = true;
    this.backButton.style.display = '';
    this.renderSummary();
    this.view.render();
    this.dom.setVisible(true);
  }

  /** The end of the game on one screen: the headline and story, the farm's totals and all the charts. */
  openEnd(headline: string, story: string): void {
    this.open();
    this.isEnd = true;
    this.endBox.hidden = false;
    this.endBox.querySelector('.statswin__headline')!.textContent = headline;
    this.endBox.querySelector('.statswin__story')!.textContent = story;
    this.backButton.style.display = 'none';
  }

  close(): void {
    if (this.isEnd) return;
    this.dom.setVisible(false);
  }
}
