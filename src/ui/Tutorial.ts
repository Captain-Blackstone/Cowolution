import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';
import { L } from '../lang';

/** A screen area in game coordinates. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the tutorial points at: an area of the game, or an HTML element on screen. */
export type Target = Area | HTMLElement | null;

/** A multiple-choice question on a card: the step is done once the right answer is picked. */
export interface Quiz {
  readonly question: string;
  readonly options: readonly { readonly text: string; readonly right?: boolean; readonly why: string }[];
}

export interface TutorialStep {
  readonly title: string;
  /** May contain simple HTML (<i>, <kbd>, help pictures; no bold). A function is re-read every frame. */
  readonly text: string | (() => string);
  /** What to highlight right now (re-read every frame, so it can follow a moving cow). */
  readonly target?: () => Target;
  /** The step is done when this turns true; steps without it (and without a quiz) have a Next button. */
  readonly done?: () => boolean;
  /** The card in the middle of the screen (e.g. over an empty part of a window), not in a corner away from the target. */
  readonly centered?: boolean;
  /** A wide, low card along the bottom edge of the screen (to leave a window's middle, e.g. plots, uncovered). */
  readonly low?: boolean;
  /** A narrower (or wider) card than usual, in game px: e.g. to fit beside a window's table without covering it. */
  readonly width?: number;
  /** No ‹ Back on this card. */
  readonly noBack?: boolean;
  /** Runs once when the step starts (e.g. puts a milk bottle down). */
  readonly enter?: () => void;
  /** A big card (for pictures and widgets), centred when nothing is highlighted. */
  readonly wide?: boolean;
  /** A question under the text; Next appears once it is answered right. */
  readonly quiz?: Quiz;
  /** Hooks up interactive bits of the text (buttons, little simulators); called whenever the text is (re)drawn. */
  readonly mount?: (text: HTMLElement) => void;
}

export interface TutorialOptions {
  /** e.g. "Part 1 of 3 · Genetics", shown above the title. */
  readonly label?: string;
  /**
   * Called when the tutorial ends: 'skip' (the player skipped it), 'done' (the last step's Next), or the
   * `data-end` value of a button the last card offers (e.g. 'play', 'menu', 'next').
   */
  onEnd(action: string): void;
  /** ‹ Back on every card (not only after reading cards): a task card gone back to shows Next if its task is already done. */
  readonly backEverywhere?: boolean;
  /** Called when the last card is reached (the part is done, whatever the player does next). */
  onLastCard?(): void;
}

const CARD_W = 360;
const WIDE_W = 600;
/** The low card's width: nearly the whole screen. */
const LOW_W = 940;

/**
 * Walks the player through the game, one step at a time: a card explains what
 * to do, a pulsing spotlight marks the button or place to use, and the step
 * moves on by itself once the player has done it. Cards can also carry
 * pictures, small interactive widgets and quiz questions.
 */
export class Tutorial {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly card: HTMLElement;
  private readonly title: HTMLElement;
  private readonly text: HTMLElement;
  private readonly quiz: HTMLElement;
  private readonly progress: HTMLElement;
  private readonly next: HTMLButtonElement;
  private readonly back: HTMLButtonElement;
  private readonly spot: HTMLElement;
  private index = -1;
  /** The card was reached with ‹ Back and its task was already done: it waits for Next instead of moving on by itself. */
  private revisited = false;
  private finished = false;
  private lastText = '';
  private quizSolved = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly steps: readonly TutorialStep[],
    private readonly opts: TutorialOptions,
  ) {
    const el = document.createElement('div');
    el.className = 'tutorial';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="tutorial__spot"></div>
      <div class="tutorial__card">
        <div class="tutorial__top"><span class="tutorial__progress"></span>
          <button type="button" class="tutorial__skip">${L('Leave tutorial', 'Выйти из обучения')}</button></div>
        <div class="tutorial__title"></div>
        <div class="tutorial__text"></div>
        <div class="tutorial__quiz"></div>
        <div class="tutorial__buttons">
          <button type="button" class="tutorial__back">${L('‹ Back', '‹ Назад')}</button>
          <button type="button" class="tutorial__next">${L('Next ›', 'Далее ›')}</button>
        </div>
      </div>`;
    this.card = el.querySelector('.tutorial__card')!;
    this.title = el.querySelector('.tutorial__title')!;
    this.text = el.querySelector('.tutorial__text')!;
    this.quiz = el.querySelector('.tutorial__quiz')!;
    this.progress = el.querySelector('.tutorial__progress')!;
    this.next = el.querySelector('.tutorial__next')!;
    this.back = el.querySelector('.tutorial__back')!;
    this.spot = el.querySelector('.tutorial__spot')!;
    this.next.addEventListener('click', () => this.advance());
    this.back.addEventListener('click', () => this.index > 0 && this.show(this.index - 1, true));
    el.querySelector('.tutorial__skip')!.addEventListener('click', () => this.end('skip'));
    this.quiz.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-answer]');
      if (b) this.answer(Number(b.dataset.answer));
    });
    // Buttons the last step offers (next part, main menu).
    this.card.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-end]')?.dataset.end;
      if (action) this.end(action);
    });
    // Created last, so it sits above every other HTML screen.
    this.dom = scene.add.dom(0, 0, el).setOrigin(0).setDepth(HUD_DEPTH + 100);
    // Clicks pass through the overlay to the game; only the card takes them (see CSS).
    this.dom.pointerEvents = 'none';
  }

  get isRunning(): boolean {
    return !this.finished;
  }

  start(): void {
    this.show(0);
  }

  /** Call every frame: follows the target and checks whether the step is done. */
  update(): void {
    if (this.finished || this.index < 0) return;
    const step = this.steps[this.index];
    if (typeof step.text === 'function') this.setText(step.text());
    this.place(step.target?.() ?? null, !!step.wide, !!step.centered, !!step.low, step.width);
    // Quiz steps wait for the player's Next (they should read why the answer is right).
    if (!step.done || step.quiz) return;
    // done: straight on to the next card (no "done" tick and pause)
    if (step.done() && !this.revisited) this.advance();
  }

  private advance(): void {
    if (this.index + 1 >= this.steps.length) this.end('done');
    else this.show(this.index + 1);
  }

  private show(i: number, back = false): void {
    this.index = i;
    this.quizSolved = false;
    const step = this.steps[i];
    step.enter?.();
    this.revisited = back && !!step.done?.();
    this.card.classList.remove('is-done');
    this.card.classList.toggle('is-wide', !!step.wide);
    this.title.textContent = step.title;
    this.lastText = '';
    this.setText(typeof step.text === 'function' ? step.text() : step.text);
    this.renderQuiz(step.quiz);
    this.text.scrollTop = 0;
    const where = L(`Step ${i + 1} of ${this.steps.length}`, `Шаг ${i + 1} из ${this.steps.length}`);
    this.progress.textContent = this.opts.label ? `${this.opts.label} · ${where}` : where;
    this.updateButtons();
    this.update();
    if (i === this.steps.length - 1) this.opts.onLastCard?.();
  }

  /** Next: on reading steps, and on quiz steps once solved. Back: to a previous reading step. */
  private updateButtons(): void {
    const step = this.steps[this.index];
    const last = this.index === this.steps.length - 1;
    const waits = step.quiz ? !this.quizSolved : !!step.done && !this.revisited;
    // a class, not style.display: the clay letters make these buttons display: inline-flex !important
    this.next.classList.toggle('is-hidden', waits || last);
    const prev = this.steps[this.index - 1];
    const backOk = this.opts.backEverywhere ? !!prev : !!prev && !prev.done;
    this.back.classList.toggle('is-hidden', !backOk || !!step.noBack);
  }

  private renderQuiz(quiz: Quiz | undefined): void {
    if (!quiz) {
      this.quiz.innerHTML = '';
      this.quiz.style.display = 'none';
      return;
    }
    this.quiz.style.display = '';
    this.quiz.innerHTML =
      `<div class="tutorial__question">${quiz.question}</div>` +
      quiz.options.map((o, k) => `<button type="button" class="tutorial__answer" data-answer="${k}">${o.text}</button>`).join('') +
      '<div class="tutorial__why"></div>';
  }

  private answer(k: number): void {
    const quiz = this.steps[this.index]?.quiz;
    if (!quiz || this.quizSolved) return;
    const o = quiz.options[k];
    const button = this.quiz.querySelector<HTMLElement>(`[data-answer="${k}"]`)!;
    button.classList.add(o.right ? 'is-right' : 'is-wrong');
    const why = this.quiz.querySelector<HTMLElement>('.tutorial__why')!;
    why.className = `tutorial__why ${o.right ? 'is-right' : 'is-wrong'}`;
    why.innerHTML = (o.right ? L('Right! ', 'Верно! ') : L('Not quite. ', 'Не совсем. ')) + o.why;
    if (o.right) {
      this.quizSolved = true;
      this.card.classList.add('is-done');
      this.quiz.querySelectorAll<HTMLButtonElement>('[data-answer]').forEach((b) => (b.disabled = true));
      this.updateButtons();
    }
  }

  private setText(html: string): void {
    if (html === this.lastText) return;
    this.lastText = html;
    this.text.innerHTML = html;
    this.steps[this.index]?.mount?.(this.text);
  }

  /** Moves the spotlight onto the target and the card out of its way. */
  private place(target: Target, wide: boolean, centered = false, low = false, width?: number): void {
    const area = target instanceof HTMLElement ? this.fromScreen(target) : target;
    const w = low ? LOW_W : (width ?? (wide ? WIDE_W : CARD_W));
    // a card of its own width hugs the screen's edge (it was sized to fit beside something)
    const margin = width ? 8 : 16;
    this.card.style.width = `${w}px`;
    this.card.classList.toggle('is-low', low);
    if (low) {
      this.spot.style.display = 'none';
      this.card.style.left = `${(GAME_WIDTH - w) / 2}px`;
      this.card.style.top = '';
      this.card.style.bottom = '4px';
      return;
    }
    if (!area || area.width <= 0) {
      this.spot.style.display = 'none';
      this.card.style.left = `${(GAME_WIDTH - w) / 2}px`;
      if (wide) {
        this.card.style.top = '58px';
        this.card.style.bottom = '';
      } else {
        this.card.style.top = '';
        this.card.style.bottom = '40px';
      }
      return;
    }
    const pad = 6;
    Object.assign(this.spot.style, {
      display: 'block',
      left: `${area.x - pad}px`,
      top: `${area.y - pad}px`,
      width: `${area.width + 2 * pad}px`,
      height: `${area.height + 2 * pad}px`,
    });
    if (centered) {
      this.card.style.left = `${(GAME_WIDTH - w) / 2}px`;
      this.card.style.bottom = '';
      this.card.style.top = `${Math.round((GAME_HEIGHT - this.card.offsetHeight) / 2 + 30)}px`;
      return;
    }
    // Card in the corner away from the target.
    const cx = area.x + area.width / 2;
    const cy = area.y + area.height / 2;
    this.card.style.left = cx < GAME_WIDTH / 2 ? `${GAME_WIDTH - w - margin}px` : `${margin}px`;
    if (cy < GAME_HEIGHT / 2) {
      this.card.style.top = '';
      this.card.style.bottom = '16px';
    } else {
      this.card.style.bottom = '';
      this.card.style.top = '62px';
    }
  }

  /** An HTML element's area in game coordinates (the DOM layer is scaled with the game). */
  private fromScreen(el: HTMLElement): Area | null {
    if (!el.isConnected || el.offsetParent === null) return null;
    const box = this.scene.game.domContainer?.getBoundingClientRect();
    if (!box) return null;
    const k = box.width / GAME_WIDTH;
    const r = el.getBoundingClientRect();
    return { x: (r.left - box.left) / k, y: (r.top - box.top) / k, width: r.width / k, height: r.height / k };
  }

  private end(action: string): void {
    if (this.finished) return;
    this.finished = true;
    this.dom.destroy();
    this.opts.onEnd(action);
  }
}
