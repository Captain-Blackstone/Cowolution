import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';
import { CATEGORY_INFO, formatValue, goodness, JUDGES, type Contender, type FinalResult } from '../finale';
import { drawnSize } from '../objects/Animal';
import { fatText, qualityColor } from '../products';
import type { HelpPictures } from './helpPictures';
import { L } from '../lang';

/** Time each category takes on stage (ms), and the steps within it. */
const ROW_MS = 2600;
const CARDS_AT = 1000;
const WINNER_AT = 1900;
/** Cow pictures: this scale for an average cow, times its drawn size (as on the field). */
const COW_SCALE = 1.5;
/** Width of the space each cow walks in (px). */
const PEN_W = 190;
/** Walking speed (px per second). */
const WALK_SPEED = 22;
/** Cows drop cartons this many times faster than on the farm, so a few appear while the judges score. */
const MILK_SPEEDUP = 4;
/** Cartons kept on the ground per cow (the oldest go). */
const MAX_CARTONS = 12;

/** One cow walking to and fro in its pen and dropping cartons. */
interface Walker {
  readonly el: HTMLElement;
  readonly ground: HTMLElement;
  readonly width: number;
  readonly c: Contender;
  x: number;
  dir: 1 | -1;
  /** Time until the next carton (ms). */
  milkIn: number;
}

const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/**
 * The Super-Cow Championship, on a sheet in the newspaper's style: the player's cow and the queen, at
 * their real sizes, walk to and fro in their corners, dropping milk cartons (labelled with their fat) at their own
 * milking rates, sped up; category by category their bars grow, three judges flip up their scorecards (the numbers
 * count up), the winner of the category lights up and the tally pops. At the end: "Champion!" — or the Gold
 * Standard's bow. Skip shows everything at once.
 */
export class Showdown {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly el: HTMLElement;
  private readonly timers: number[] = [];
  private finished = false;
  private you = 0;
  private gold = 0;
  private readonly walkers: Walker[] = [];
  private walkFrame = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly pictures: HelpPictures,
    private readonly result: FinalResult,
    private readonly onClose: (action: 'farm' | 'menu') => void,
    /** Shown in the title corner for previews (debug). */
    note = '',
    /** Opens the farm's statistics (offered when the game ends: won, or the final championship lost). */
    private readonly onStats?: () => void,
  ) {
    const r = result;
    this.el = document.createElement('div');
    this.el.className = 'sd';
    this.el.style.width = `${GAME_WIDTH}px`;
    this.el.style.height = `${GAME_HEIGHT}px`;
    const rows = r.results
      .map((c, i) => {
        const info = CATEGORY_INFO[c.category];
        const side = (who: 'you' | 'gold', v: number) =>
          `<div class="sd__val sd__val--${who}"><span class="sd__bar"><i data-w="${Math.round(Math.max(0.03, Math.min(1.1, goodness(c.category, v))) * 90)}"></i></span>` +
          `<b>${esc(formatValue(c.category, v))}</b></div>`;
        return `<div class="sd__row" data-row="${i}">${side('you', r.player.values[c.category])}
          <div class="sd__cat"><span class="sd__icon">${pictures.icon(info.texture, 24)}</span>${info.label}<small>${L(`${info.better} wins`, info.better)}</small></div>
          ${side('gold', r.gold.values[c.category])}</div>`;
      })
      .join('');
    const judges = JUDGES.map(
      (j, k) => `<div class="sd__judge" data-judge="${k}"><span class="sd__judgeicon">${pictures.icon(j.texture, 48)}</span>
        <div class="sd__card"><div class="sd__cardin"><div class="sd__front">?</div>
          <div class="sd__back"><span class="sd__score sd__score--you">0.0</span><span class="sd__score sd__score--gold">0.0</span></div></div></div>
        <span class="sd__judgename">${j.name}</span></div>`,
    ).join('');
    // Each cow in its pen: a ground strip for its cartons, and the walking picture (real size, as on the field).
    const pen = (c: Contender, who: 'you' | 'gold') =>
      `<div class="sd__cow" data-pen="${who}"><div class="sd__ground"></div>` +
      `<div class="sd__walker">${who === 'gold' ? `<div class="sd__crown">${pictures.icon('crown', 34)}</div>` : ''}` +
      `${pictures.cow(c.coat, { scale: COW_SCALE * drawnSize(c.values.bodySize), title: c.name })}</div></div>`;
    this.el.innerHTML = `
      <div class="sd__paper">
      <div class="sd__mast"><div class="sd__title">${L('The Super-Cow Championship', 'Конкурс «Пластилиновая Корова»')}</div>${note ? `<div class="sd__note">${esc(note)}</div>` : ''}</div>
      <div class="sd__stage">
        <div class="sd__side sd__side--you">
          ${pen(r.player, 'you')}
          <div class="sd__plate">${esc(r.player.name)}</div>
          <div class="sd__tally" data-tally="you">0</div>
        </div>
        <div class="sd__rows">${rows}</div>
        <div class="sd__side sd__side--gold">
          ${pen(r.gold, 'gold')}
          <div class="sd__plate">${esc(r.gold.name)}</div>
          <div class="sd__tally" data-tally="gold">0</div>
        </div>
      </div>
      <div class="sd__judges">${judges}</div>
      <div class="sd__verdict"></div>
      <div class="sd__buttons"><button type="button" data-sd="skip">${L('Skip ›', 'Пропустить ›')}</button></div>
      </div>`;
    this.el.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-sd]')?.dataset.sd;
      if (action === 'skip') this.finishAll();
      else if (action === 'stats') this.onStats?.();
      else if (action === 'farm' || action === 'menu') this.close(action);
    });
    // Keys stay here (the farm is paused underneath).
    this.el.addEventListener('keydown', (e) => e.stopPropagation());
    this.dom = scene.add.dom(0, 0, this.el).setOrigin(0).setDepth(HUD_DEPTH + 95);
    this.startWalking();
    this.play();
  }

  /** Both cows walk to and fro in their pens (the player's from the left, the queen's from the right). */
  private startWalking(): void {
    for (const [who, c] of [['you', this.result.player], ['gold', this.result.gold]] as const) {
      const penEl = this.el.querySelector<HTMLElement>(`[data-pen="${who}"]`)!;
      const width = Math.round(64 * COW_SCALE * drawnSize(c.values.bodySize));
      const room = Math.max(0, PEN_W - width);
      this.walkers.push({
        el: penEl.querySelector<HTMLElement>('.sd__walker')!,
        ground: penEl.querySelector<HTMLElement>('.sd__ground')!,
        width,
        c,
        x: who === 'you' ? room * 0.2 : room * 0.8,
        dir: who === 'you' ? 1 : -1,
        milkIn: 600 + Math.random() * 1200,
      });
    }
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      for (const w of this.walkers) this.walk(w, dt);
      this.walkFrame = requestAnimationFrame(tick);
    };
    this.walkFrame = requestAnimationFrame(tick);
  }

  /** Moves a cow on (turning at the ends of its pen) and drops a carton when one is due. */
  private walk(w: Walker, dt: number): void {
    const room = Math.max(0, PEN_W - w.width);
    w.x += w.dir * WALK_SPEED * (dt / 1000);
    if (w.x >= room) [w.x, w.dir] = [room, -1];
    if (w.x <= 0) [w.x, w.dir] = [0, 1];
    // The picture faces right; walking left, it turns round.
    w.el.style.transform = `translateX(${w.x.toFixed(1)}px) scaleX(${w.dir})`;
    w.milkIn -= dt;
    if (w.milkIn > 0) return;
    w.milkIn += w.c.values.milkInterval / MILK_SPEEDUP;
    // The carton lands under the cow's back end; it can't be picked up.
    const carton = document.createElement('span');
    carton.className = 'sd__carton';
    const q = w.c.values.milkQuality;
    carton.innerHTML = `${this.pictures.icon('milk', 18)}<b style="background:${qualityColor(q)}">${fatText(q)}</b>`;
    const tail = w.dir === 1 ? w.x + w.width * 0.18 : w.x + w.width * 0.72;
    carton.style.left = `${Math.round(tail)}px`;
    w.ground.appendChild(carton);
    while (w.ground.children.length > MAX_CARTONS) w.ground.firstElementChild!.remove();
  }

  /** The categories one after another, then the verdict. */
  private play(): void {
    const at = (ms: number, fn: () => void) => this.timers.push(window.setTimeout(fn, ms));
    at(400, () => this.el.classList.add('is-on'));
    this.result.results.forEach((_, i) => {
      const t0 = 1200 + i * ROW_MS;
      at(t0, () => this.showRow(i));
      at(t0 + CARDS_AT, () => this.showCards(i, true));
      at(t0 + WINNER_AT, () => this.showWinner(i));
    });
    at(1200 + this.result.results.length * ROW_MS, () => this.showVerdict());
  }

  private row(i: number): HTMLElement {
    return this.el.querySelector<HTMLElement>(`[data-row="${i}"]`)!;
  }

  /** A category steps into the light: both bars grow to how good each cow is. */
  private showRow(i: number): void {
    this.el.querySelectorAll('.sd__row.is-active').forEach((r) => r.classList.remove('is-active'));
    const row = this.row(i);
    row.classList.add('is-shown', 'is-active');
    row.querySelectorAll<HTMLElement>('.sd__bar i').forEach((bar) => (bar.style.width = `${bar.dataset.w}%`));
    this.el.querySelectorAll('.sd__card').forEach((c) => c.classList.remove('is-flipped'));
  }

  /** The judges flip up their cards for this category; the numbers count up. */
  private showCards(i: number, animate: boolean): void {
    const c = this.result.results[i];
    c.judges.forEach((score, k) => {
      const judge = this.el.querySelector<HTMLElement>(`[data-judge="${k}"]`)!;
      const card = judge.querySelector('.sd__card')!;
      const you = judge.querySelector<HTMLElement>('.sd__score--you')!;
      const gold = judge.querySelector<HTMLElement>('.sd__score--gold')!;
      card.classList.add('is-flipped');
      if (!animate) {
        you.textContent = score.player.toFixed(1);
        gold.textContent = score.gold.toFixed(1);
        return;
      }
      const start = performance.now() + k * 150;
      const tick = () => {
        if (this.finished) return;
        const t = Math.min(1, Math.max(0, (performance.now() - start) / 600));
        const ease = 1 - (1 - t) ** 3;
        you.textContent = (score.player * ease).toFixed(1);
        gold.textContent = (score.gold * ease).toFixed(1);
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /** The category's winner lights up and the tally pops. */
  private showWinner(i: number): void {
    const c = this.result.results[i];
    const row = this.row(i);
    row.classList.add(c.playerWins ? 'is-you' : 'is-gold');
    if (c.playerWins) this.you++;
    else this.gold++;
    const who = c.playerWins ? 'you' : 'gold';
    const tally = this.el.querySelector<HTMLElement>(`[data-tally="${who}"]`)!;
    tally.textContent = String(c.playerWins ? this.you : this.gold);
    tally.classList.remove('is-pop');
    void tally.offsetWidth; // restart the pop animation
    tally.classList.add('is-pop');
    const cow = this.el.querySelector<HTMLElement>(`.sd__side--${who} .sd__cow`)!;
    cow.classList.remove('is-hop');
    void cow.offsetWidth;
    cow.classList.add('is-hop');
  }

  private showVerdict(): void {
    if (this.finished) return;
    this.finished = true;
    this.el.querySelectorAll('.sd__row.is-active').forEach((r) => r.classList.remove('is-active'));
    const r = this.result;
    const v = this.el.querySelector<HTMLElement>('.sd__verdict')!;
    const lost = r.results.filter((c) => !c.playerWins).map((c) => CATEGORY_INFO[c.category].label.toLowerCase());
    if (!r.won && r.forced) {
      this.el.classList.add('is-lost');
      v.innerHTML =
        `<div class="sd__banner sd__banner--lost">${L('The farm is lost', 'Ферма потеряна')}</div>` +
        L(
          `<p>This was the final championship, and ${esc(r.gold.name)} kept the crown (${esc(r.player.name)} still had to beat: <b>${lost.join(', ')}</b>). ` +
            'The bank takes the farm; the cows take it calmly. <b>Game over.</b></p>',
          `<p>Это был финал конкурса, и корона осталась у нынешней мисс «Пластилиновая Корова» ${esc(r.gold.name)} (${esc(r.player.name)} так и не обошла её в категориях: <b>${lost.join(', ')}</b>). ` +
            'Банк забирает ферму; коровы воспринимают это спокойно. <b>Игра окончена.</b></p>',
        );
    } else if (r.won) {
      this.el.classList.add('is-won');
      // (the crown only ever floats above the queen's head)
      v.innerHTML = L(
        `<div class="sd__banner">Champion!</div><p><b>${esc(r.player.name)}</b> beat the queen in every category. You have bred the cow of everyone's dreams — <b>you win the game!</b></p>`,
        `<div class="sd__banner">Чемпион!</div><p><b>${esc(r.player.name)}</b> обходит нынешнюю мисс «Пластилиновая Корова» во всех категориях. Вы вывели корову всеобщей мечты — <b>вы выиграли игру!</b></p>`,
      );
    } else {
      this.el.classList.add('is-lost');
      v.innerHTML =
        L(
          `<div class="sd__banner sd__banner--lost">${esc(r.gold.name)} keeps the crown</div>` +
            `<p>${esc(r.player.name)} won ${r.results.length - lost.length} of ${r.results.length}. Still to beat: <b>${lost.join(', ')}</b>. Keep breeding — you can try again any time from Farm news.</p>`,
          `<div class="sd__banner sd__banner--lost">Корона остаётся у нынешней мисс «Пластилиновая Корова»</div>` +
            `<p>${esc(r.gold.name)} сохраняет титул. ${esc(r.player.name)}: побед ${r.results.length - lost.length} из ${r.results.length}. Ещё предстоит обойти: <b>${lost.join(', ')}</b>. Продолжайте селекцию — попробовать снова можно в любой момент в «Новостях фермы».</p>`,
        );
    }
    v.classList.add('is-shown');
    const stats = this.onStats ? `<button type="button" data-sd="stats">${L('Farm statistics', 'Статистика фермы')}</button>` : '';
    this.el.querySelector('.sd__buttons')!.innerHTML = r.won
      ? `<button type="button" data-sd="farm" class="is-main">${L('Keep playing', 'Играть дальше')}</button>${stats}<button type="button" data-sd="menu">${L('Main menu', 'Главное меню')}</button>`
      : r.forced
        ? this.onStats
          ? `<button type="button" data-sd="stats" class="is-main">${L('Continue', 'Продолжить')}</button>`
          : `<button type="button" data-sd="menu" class="is-main">${L('Main menu', 'Главное меню')}</button>`
        : `<button type="button" data-sd="farm" class="is-main">${L('Back to the farm', 'Вернуться на ферму')}</button>`;
  }

  /** Skip: every category, card and winner at once, then the verdict. */
  private finishAll(): void {
    if (this.finished) return;
    for (const t of this.timers) clearTimeout(t);
    this.el.classList.add('is-on');
    this.you = 0;
    this.gold = 0;
    this.result.results.forEach((c, i) => {
      const row = this.row(i);
      row.classList.remove('is-you', 'is-gold');
      this.showRow(i);
      row.classList.add(c.playerWins ? 'is-you' : 'is-gold');
      if (c.playerWins) this.you++;
      else this.gold++;
    });
    this.showCards(this.result.results.length - 1, false);
    this.el.querySelector<HTMLElement>('[data-tally="you"]')!.textContent = String(this.you);
    this.el.querySelector<HTMLElement>('[data-tally="gold"]')!.textContent = String(this.gold);
    this.showVerdict();
  }

  private close(action: 'farm' | 'menu'): void {
    for (const t of this.timers) clearTimeout(t);
    cancelAnimationFrame(this.walkFrame);
    this.finished = true;
    this.dom.destroy();
    this.onClose(action);
  }
}
