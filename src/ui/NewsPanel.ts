import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH, RENT_YEARLY_RISE_PCT } from '../config';
import type { FarmEvent } from '../farmEvents';
import type { Animal } from '../objects/Animal';
import { isTextEntry, keepKeyInWindow } from './keys';
import { count, L, plural, RU } from '../lang';

/** “15 coins” / “15 монет”. */
const coins = (n: number) => count(n, 'coin', 'coins', 'монета', 'монеты', 'монет');
/** “3 days” / “3 дня”. */
const days = (n: number) => count(n, 'day', 'days', 'день', 'дня', 'дней');

export interface RentInfo {
  readonly amount: number;
  /** e.g. "1 April, Year 2". */
  readonly due: string;
  readonly inDays: number;
  /** Missed: days left before the farm is lost, else null. */
  readonly graceLeft: number | null;
}

export interface NewsPanelOptions {
  event(): FarmEvent | null;
  history(): readonly FarmEvent[];
  rent(): RentInfo;
  log(): readonly { readonly date: string; readonly text: string }[];
  dateOf(day: number): string;
  today(): number;
  coins(): number;
  animals(): readonly Animal[];
  portrait(a: Animal): string;
  /** One of the game's drawn icons as an <img> (e.g. 'trophy'). */
  icon(key: string, width: number): string;
  enter(animals: Animal[]): { ok: boolean; lines: string[] };
  /** The Super-Cow Championship: its state and the cows that could enter (the first is the one sent by default). */
  final(): { fee: number; tries: number; champion: boolean; forcedOn: string | null; nominee: number | null; cows: readonly Animal[]; goldName: string };
  /** The cow picked for the championship (also the one sent if it is forced). */
  nominate(id: number | null): void;
  /** Enters the picked cow (pays the fee and starts the show); returns why it can't, or null. */
  enterFinal(id: number): string | null;
  /** Hands over what the current delivery event wants from storage. */
  deliver(): { ok: boolean; lines: string[] };
  payRent(): boolean;
}

/** Small-town news for the quiet years, one a month or so (English; the Russian paper just says Кузьма is practising). */
const QUIET_JOKES = [
  'Wild Goose from the last jury has been seen practising his frown.',
  'A haystack was reported missing. It was found exactly where it was left.',
  'Wild Goose has filed a noise complaint against the church bell. Again.',
  'Local scarecrow wins “Most Outstanding in His Field” for the third year running.',
  'The weather vane is pointing at the bakery. Experts say it is just hungry.',
  'A cow in the next village learned to open gates. Farmers are advised to stay calm and buy better gates.',
  'The town clock is seven minutes fast. Nobody knows since when, and nobody wants to be the one to ask.',
  'Sheep still refuse to comment on the cow situation.',
];

const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
/** Escapes a judge's line or an event note, then shows a *word* between asterisks in italics. */
const rich = (t: string) => esc(t).replace(/\*([^*\n]+)\*/g, '<i>$1</i>');

/**
 * "The Daily Udder" («Коровести с полей»): the farm's newspaper. Announces each yearly event on its
 * front page, and (from the top-bar button) shows the current event — with a
 * way to send animals to contests — the rent, and past news.
 */
export class NewsPanel {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly body: HTMLElement;
  private readonly title: HTMLElement;
  private readonly closeButton: HTMLElement;
  private chosen = new Set<number>();
  private verdict: string[] = [];
  /** Why the last championship entry didn't go ahead. */
  private finalNote = '';
  private mode: 'panel' | 'announce' | 'evicted' | 'welcome' = 'panel';
  /** Runs once when the first issue (a new game's) is closed. */
  private onWelcomeClosed: (() => void) | null = null;
  /** Opens the farm's statistics (from the game-over page). */
  private onStats: (() => void) | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly opts: NewsPanelOptions,
  ) {
    const el = document.createElement('div');
    el.className = 'news';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="news__paper">
        <div class="news__mast"><span class="news__title"></span>
          <button type="button" class="news__close" title="${L('Close (Esc)', 'Закрыть (Esc)')}">✕</button></div>
        <div class="news__body" tabindex="0"></div>
      </div>`;
    this.body = el.querySelector('.news__body')!;
    this.title = el.querySelector('.news__title')!;
    this.closeButton = el.querySelector('.news__close')!;
    this.closeButton.addEventListener('click', () => this.close());
    el.addEventListener('pointerdown', (e) => {
      if (e.target === el && this.mode !== 'evicted') this.close();
    });
    el.addEventListener('keydown', (e) => {
      if (keepKeyInWindow(e)) e.stopPropagation();
      if (e.key === 'Escape' && this.mode !== 'evicted') this.close();
    });
    el.addEventListener('keyup', (e) => {
      if (isTextEntry(e.target) || e.key === 'Enter') e.stopPropagation();
    });
    this.body.addEventListener('focusout', () => {
      if (!this.redrawLater) return;
      this.redrawLater = false;
      window.setTimeout(() => this.refresh(), 0);
    });
    this.body.addEventListener('change', (e) => {
      const box = e.target as HTMLInputElement;
      if (box.matches('[data-final-cow]')) {
        this.opts.nominate(Number(box.value));
        return;
      }
      if (!box.dataset.animal) return;
      const id = Number(box.dataset.animal);
      if (box.checked) this.chosen.add(id);
      else this.chosen.delete(id);
      this.render();
    });
    this.body.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
      if (action === 'send') this.send();
      else if (action === 'final') {
        const id = Number(this.body.querySelector<HTMLSelectElement>('[data-final-cow]')?.value);
        const why = this.opts.enterFinal(id);
        if (why) {
          this.finalNote = why;
          this.render();
        }
      } else if (action === 'deliver') {
        this.verdict = this.opts.deliver().lines;
        this.render();
      }
      else if (action === 'panel') this.open();
      else if (action === 'close') this.close();
      else if (action === 'rent') {
        this.opts.payRent();
        this.render();
      } else if (action === 'menu') window.location.reload();
      else if (action === 'stats') this.onStats?.();
    });
    this.dom = scene.add
      .dom(GAME_WIDTH / 2, GAME_HEIGHT / 2, el)
      .setDepth(HUD_DEPTH + 52)
      .setVisible(false);
  }

  get isOpen(): boolean {
    return this.dom.visible;
  }

  /** Showing the "farm lost" note, which can't be closed (the game is over). */
  get isFinal(): boolean {
    return this.isOpen && this.mode === 'evicted';
  }

  /** The farm news panel. */
  open(): void {
    this.mode = 'panel';
    this.dom.setVisible(true);
    this.render();
  }

  close(): void {
    if (this.mode === 'evicted') return;
    (document.activeElement as HTMLElement | null)?.blur();
    this.dom.setVisible(false);
    if (this.mode === 'welcome') {
      this.mode = 'panel';
      const done = this.onWelcomeClosed;
      this.onWelcomeClosed = null;
      done?.();
    }
  }

  /**
   * The first issue, at the start of a new game: what the game is about and how not to lose the farm (`story`, a
   * paragraph each), then sections (the level's head start). `onClose` runs when it is closed.
   */
  welcome(
    issue: {
      readonly date: string;
      readonly story: readonly string[];
      readonly sections: readonly { readonly title: string; readonly html: string }[];
    },
    onClose: () => void,
  ): void {
    this.mode = 'welcome';
    this.onWelcomeClosed = onClose;
    this.title.textContent = L('The Daily Udder', 'Коровести с полей');
    this.body.innerHTML = `
      <div class="news__dateline">${esc(issue.date)} · ${L('First issue · Free', 'Первый выпуск · Бесплатно')}</div>
      <h2 class="news__headline">${L('A NEW FARMER IN TOWN!', 'В ГОРОДЕ НОВЫЙ ФЕРМЕР!')}</h2>
      ${issue.story.map((p) => `<p class="news__story">${p}</p>`).join('')}
      ${issue.sections.map((sec) => `<section class="news__section news__welcome"><h3>${sec.title}</h3>${sec.html}</section>`).join('')}
      <div class="news__buttons"><button type="button" data-action="close" class="news__primary">${L("Let's get to work!", 'За работу!')}</button></div>`;
    this.dom.setVisible(true);
  }

  /** Front page for a new event. */
  announce(ev: FarmEvent): void {
    this.mode = 'announce';
    this.chosen.clear();
    this.verdict = [];
    this.title.textContent = L('The Daily Udder', 'Коровести с полей');
    this.body.innerHTML = `
      <div class="news__dateline">${esc(this.opts.dateOf(ev.startDay))} · ${L('Special edition · Price: one carrot', 'Специальный выпуск · Цена: одна морковка')}</div>
      <h2 class="news__headline">${esc(ev.headline)}</h2>
      <p class="news__story">${ev.story}</p>
      ${this.factsHtml(ev)}
      <div class="news__buttons">
        ${ev.contest ? `<button type="button" data-action="panel" class="news__primary">${L('Enter animals…', 'Выставить животных…')}</button>` : ''}
        ${ev.delivery ? `<button type="button" data-action="panel" class="news__primary">${L('Deliver milk…', 'Сдать молоко…')}</button>` : ''}
        <button type="button" data-action="close">${ev.contest || ev.delivery ? L('Later', 'Позже') : L('Got it', 'Понятно')}</button>
      </div>`;
    this.dom.setVisible(true);
  }

  /** Game over: the farm is lost for unpaid rent. */
  evicted(stats: string[], onStats: () => void): void {
    this.onStats = onStats;
    this.mode = 'evicted';
    this.closeButton.style.display = 'none';
    this.title.textContent = L('The Daily Udder', 'Коровести с полей');
    this.body.innerHTML = `
      <h2 class="news__headline">${L('FARM LOST OVER UNPAID RENT', 'ФЕРМУ ОТОБРАЛИ ЗА НЕУПЛАТУ АРЕНДЫ')}</h2>
      <p class="news__story">${L(
        `The landlord arrived with a very official hat and a very long list. The cows have been
        politely asked to leave. They took it better than expected; one of them ate the list.`,
        `Хозяин земли явился в очень официальной шляпе и с очень длинным списком. Коров вежливо
        попросили на выход. Они восприняли это лучше, чем ожидалось.`,
      )}</p>
      <ul class="news__stats">${stats.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      <div class="news__buttons"><button type="button" data-action="stats">${L('Farm statistics', 'Статистика фермы')}</button><button type="button" data-action="menu" class="news__primary">${L('Main menu', 'Главное меню')}</button></div>`;
    this.dom.setVisible(true);
  }

  /** Call when something changed (coins, herd, event progress). */
  refresh(): void {
    if (!this.isOpen || this.mode !== 'panel') return;
    // not while the player is using a dropdown in it (the cup's cow picker): redrawing would replace it under their
    // cursor and lose the pick; it is redrawn as soon as they leave it
    if (document.activeElement instanceof HTMLSelectElement && this.body.contains(document.activeElement)) {
      this.redrawLater = true;
      return;
    }
    this.render();
  }

  /** A redraw was put off while a dropdown was in use. */
  private redrawLater = false;

  private factsHtml(ev: FarmEvent): string {
    const left = ev.endDay - this.opts.today();
    return `<div class="news__facts">
      <div><b>${L('Trait:', 'Признак:')}</b> ${esc(ev.trait)}</div>
      <div><b>${L('Goal:', 'Цель:')}</b> ${ev.goal}</div>
      <div><b>${L('Reward:', 'Награда:')}</b> ${esc(ev.reward)}</div>
      <div><b>${L('Until:', 'До:')}</b> ${esc(this.opts.dateOf(ev.endDay))}${ev.status === 'running' && left >= 0 ? L(` (${days(left)} left)`, ` (${plural(left, 'остался', 'осталось', 'осталось')} ${days(left)})`) : ''}</div>
    </div>`;
  }

  private render(): void {
    this.title.textContent = L('Farm news', 'Коровести с полей');
    const ev = this.opts.event();
    const rent = this.opts.rent();
    const parts: string[] = [];

    // This year's event.
    if (ev) {
      parts.push(`<section class="news__section"><h3>${esc(ev.title)}</h3>${this.factsHtml(ev)}`);
      if (ev.contest && ev.status === 'running') parts.push(this.contestHtml(ev));
      if (ev.delivery && ev.status === 'running') parts.push(this.deliveryHtml(ev));
      if (ev.notes.length) parts.push(`<ul class="news__notes">${ev.notes.slice(-6).map((n) => `<li>${rich(n)}</li>`).join('')}</ul>`);
      if (ev.earned) parts.push(`<div class="news__earned${ev.earned < 0 ? ' is-negative' : ''}">${L('So far:', 'Пока что:')} ${ev.earned > 0 ? '+' : ''}${coins(ev.earned)}</div>`);
      parts.push('</section>');
    } else {
      parts.push(`<section class="news__section"><h3>${L('Events', 'События')}</h3>
        <p class="news__quiet">${RU ? 'Кузьма репетирует суровый взгляд.' : `All quiet in town. ${QUIET_JOKES[Math.floor(this.opts.today() / 30) % QUIET_JOKES.length]}`}</p></section>`);
    }

    parts.push(this.finalHtml());

    // Rent.
    const overdue = rent.graceLeft !== null;
    parts.push(`<section class="news__section ${overdue ? 'is-alarm' : ''}"><h3>${L('Rent', 'Аренда')}</h3>
      <p>${
        overdue
          ? L(
              `<b>Overdue!</b> ${rent.amount} coins — pay within <b>${rent.graceLeft} day${rent.graceLeft === 1 ? '' : 's'}</b> or lose the farm.
             It is paid automatically as soon as you have the coins.`,
              `<b>Просрочено!</b> ${coins(rent.amount)} — заплатите в течение <b>${days(rent.graceLeft ?? 0)}</b>, иначе ферма будет потеряна.
             Аренда спишется сама, как только у вас появятся деньги.`,
            )
          : L(
              `<b>${rent.amount} coins</b> due on <b>${esc(rent.due)}</b> (in ${rent.inDays} day${rent.inDays === 1 ? '' : 's'}). Rent is paid on the 1st of every month and rises by ${RENT_YEARLY_RISE_PCT}% every farm year.`,
              `<b>${coins(rent.amount)}</b> к оплате <b>${esc(rent.due)}</b> (через ${days(rent.inDays)}). Аренда платится 1-го числа каждого месяца и каждый год дорожает на ${RENT_YEARLY_RISE_PCT}%.`,
            )
      }</p>
      ${overdue ? `<button type="button" data-action="rent" ${this.opts.coins() < rent.amount ? 'disabled' : ''}>${L(`Pay ${rent.amount} coins now`, `Оплатить сейчас: ${coins(rent.amount)}`)}</button>` : ''}
    </section>`);

    // Past events and news.
    const past = this.opts.history().filter((e) => e !== ev);
    if (past.length) {
      parts.push(`<section class="news__section"><h3>${L('Past events', 'Прошлые события')}</h3><ul class="news__notes">${past
        .map(
          (e) =>
            `<li>${L('Year', 'Год')} ${e.year}: ${esc(e.title)} — ${
              e.status === 'won' ? L(`won (+${e.prize} coins)`, `победа (+${coins(e.prize ?? 0)})`) : e.earned ? `${e.earned > 0 ? '+' : ''}${coins(e.earned)}` : L('over', 'завершено')
            }</li>`,
        )
        .join('')}</ul></section>`);
    }
    const log = this.opts.log();
    if (log.length) {
      parts.push(`<section class="news__section"><h3>${L('News', 'Новости')}</h3><ul class="news__log">${[...log]
        .reverse()
        .slice(0, 12)
        .map((n) => `<li><span>${esc(n.date)}</span> ${esc(n.text)}</li>`)
        .join('')}</ul></section>`);
    }
    // The panel is redrawn on every change (each day, each tick of a checkbox). The contest's list of animals keeps
    // its own scroll: while it holds the same animals, the list already on screen stays (only its ticks change), so
    // it doesn't jump back to the top; the panel keeps its scroll too, and the checkbox in use keeps the focus.
    const oldList = this.body.querySelector<HTMLElement>('.news__animals');
    const focused = oldList?.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    const scroll = this.body.scrollTop;
    const listScroll = oldList?.scrollTop ?? 0; // a list taken out of the page can lose its scroll: put it back after
    this.body.innerHTML = parts.join('');
    const newList = this.body.querySelector<HTMLElement>('.news__animals');
    if (oldList && newList) {
      if (oldList.dataset.key === newList.dataset.key) {
        newList.replaceWith(oldList);
        oldList.scrollTop = listScroll;
        this.syncTicks(oldList);
        focused?.focus({ preventScroll: true });
      } else newList.scrollTop = listScroll;
    }
    this.body.scrollTop = scroll;
  }

  /** Ticks the chosen animals in a contest list (and greys out the rest once enough are chosen). */
  private syncTicks(list: HTMLElement): void {
    const full = this.chosen.size >= Number(list.dataset.pick);
    for (const box of list.querySelectorAll<HTMLInputElement>('input[data-animal]')) {
      const chosen = this.chosen.has(Number(box.dataset.animal));
      box.checked = chosen;
      box.disabled = !chosen && full;
      box.closest('.news__animal')?.classList.toggle('is-chosen', chosen);
    }
  }

  /** The drawn gold cup in the championship's heading. */
  private trophy(): string {
    return this.opts.icon('trophy', 24).replace('class="hp-icon"', 'class="hp-icon news__trophy"');
  }

  /** The championship: what it is, the cow to send, the fee, and when it is forced. */
  private finalHtml(): string {
    const f = this.opts.final();
    if (f.champion) {
      return `<section class="news__section news__final"><h3>${this.trophy()} ${L('The Super-Cow Championship', 'Конкурс «Пластилиновая Корова»')}</h3><p>${L('<b>You are the champion!</b> Your cow beat the queen in every category.', '<b>Вы чемпион!</b> Ваша корова обошла нынешнюю мисс «Пластилиновая Корова» во всех категориях.')}</p></section>`;
    }
    // Alphabetical, so the list doesn't give away which cow is best in what can't be seen.
    const sorted = [...f.cows].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    const pick = f.cows.some((c) => c.id === f.nominee) ? f.nominee : (sorted[0]?.id ?? null);
    const options = sorted.map((c) => `<option value="${c.id}" ${c.id === pick ? 'selected' : ''}>${esc(c.label)}</option>`).join('');
    return `<section class="news__section news__final"><h3>${this.trophy()} ${L('The Super-Cow Championship', 'Конкурс «Пластилиновая Корова»')}</h3>
      <p>${L(
        `The goal of your farm: breed a cow that beats <b>the queen</b> — a cow about <b>80% of the way to perfect</b> in
      milk rate, milk fat, size and meat quality, and carrying <b>no lethal allele</b> — in <b>every</b> category (for lethal alleles a
      tie goes to you, so your cow must carry none either). Win, and the game is won.
      The current queen is <b>${esc(f.goldName)}</b>, and she defends her crown at every try.`,
        `Цель вашей фермы — вывести корову, которая обойдёт <b>нынешнюю мисс «Пластилиновая Корова»</b> во <b>всех</b> категориях. Нынешняя мисс «Пластилиновая Корова» прошла
      <b>около 80% пути к идеалу</b> по удойности, жирности молока, весу тела и качеству мяса и <b>не несёт ни одного летального
      аллеля</b> (по летальным аллелям ничья засчитывается вам, так что и ваша корова не должна их нести). Победите — и игра выиграна.
      Нынешняя мисс «Пластилиновая Корова» — <b>${esc(f.goldName)}</b>, и она защищает корону при каждой попытке.`,
      )}</p>
      ${
        f.forcedOn
          ? `<p class="news__forced">${L(
              `No more town events: the <b>final</b> championship will be held on <b>${esc(f.forcedOn)}</b> (free), with the cow you pick here (if you never pick one, your best cow goes). <b>Win it and the game is won; lose it and the farm is lost.</b>`,
              `Городских событий больше не будет: <b>финальный</b> финал конкурса пройдёт <b>${esc(f.forcedOn)}</b> (бесплатно) с коровой, которую вы выберете здесь (если не выберете никакую, поедет ваша лучшая). <b>Победите — и игра выиграна; проиграете — и ферма потеряна.</b>`,
            )}</p>`
          : ''
      }
      ${
        f.cows.length
          ? `<div class="news__finalrow"><label>${L('Your cow', 'Ваша корова')} <select data-final-cow>${options}</select></label>
             <button type="button" data-action="final" class="news__primary" ${this.opts.coins() < f.fee ? 'disabled' : ''}>${L(`Enter — ${f.fee} coins`, `Участвовать — ${coins(f.fee)}`)}</button></div>
             <div class="news__pickhint">${f.tries ? L(`Tries so far: ${f.tries}; each one costs 100 more.`, `Попыток пока: ${f.tries}; каждая следующая дороже на 100.`) : L('Each try costs 100 more than the last.', 'Каждая попытка дороже предыдущей на 100.')}</div>`
          : `<p><i>${L('You need a grown-up cow to enter.', 'Для участия нужна взрослая корова.')}</i></p>`
      }
      ${this.finalNote ? `<div class="news__verdict">${esc(this.finalNote)}</div>` : ''}
    </section>`;
  }

  /** A delivery event: how much of it storage holds, and a button to hand it all over at once. */
  private deliveryHtml(ev: FarmEvent): string {
    const d = ev.delivery!;
    const have = d.available();
    const need = d.target - ev.progress;
    const ready = have >= need;
    return `<div class="news__contest">
      <div class="news__pickhint">${L(
        `Wanted: <b>${need}</b> ${esc(d.what)}, all at once (marked in storage). In storage now: <b>${have}</b>.`,
        `Требуются ${esc(d.what)}: <b>${need}</b> шт., все сразу (они помечены на складе). Сейчас на складе: <b>${have}</b>.`,
      )}</div>
      <div class="news__progress"><span style="width:${Math.min(100, Math.round((100 * have) / need))}%"></span></div>
      <button type="button" data-action="deliver" class="news__primary" ${ready ? '' : 'disabled'}>${ready ? L(`Deliver all ${need}`, `Сдать все ${need}`) : L(`${need - have} more needed`, `Не хватает ещё ${need - have}`)}</button>
      ${this.verdict.length ? `<div class="news__verdict">${this.verdict.map(rich).join('<br>')}</div>` : ''}
    </div>`;
  }

  private contestHtml(ev: FarmEvent): string {
    const c = ev.contest!;
    const animals = this.opts.animals().filter((a) => c.eligible(a));
    for (const id of [...this.chosen]) if (!animals.some((a) => a.id === id)) this.chosen.delete(id);
    const fee = c.fee * c.pick;
    const ready = this.chosen.size === c.pick && this.opts.coins() >= fee;
    const rows = animals
      .map(
        (a) => `<label class="news__animal ${this.chosen.has(a.id) ? 'is-chosen' : ''}">
          <input type="checkbox" data-animal="${a.id}" ${this.chosen.has(a.id) ? 'checked' : ''}
            ${!this.chosen.has(a.id) && this.chosen.size >= c.pick ? 'disabled' : ''}>
          <img src="${this.opts.portrait(a)}" alt=""><span>${a.sex === 'female' ? '♀' : '♂'} ${esc(a.label)}</span></label>`,
      )
      .join('');
    return `<div class="news__contest">
      <div class="news__pickhint">${L(
        `Choose ${esc(c.what)} to ${c.showOnly ? 'show' : 'send'} (${this.chosen.size}/${c.pick} chosen)${fee ? ` · entry fee ${fee} coins` : ''}:`,
        `Выберите ${esc(c.what)}, чтобы ${c.showOnly ? 'показать' : 'отправить'} судьям (выбрано ${this.chosen.size}/${c.pick})${fee ? ` · взнос ${coins(fee)}` : ''}:`,
      )}</div>
      <div class="news__animals" data-key="${animals.map((a) => a.id).join(',')}" data-pick="${c.pick}">${rows || `<i>${L('No animals here meet the requirement yet.', 'Подходящих животных пока нет.')}</i>`}</div>
      <button type="button" data-action="send" class="news__primary" ${ready ? '' : 'disabled'}>${c.showOnly ? L('Show to the judges', 'Показать судьям') : L('Send to the judges', 'Отправить судьям')}</button>
      ${this.verdict.length ? `<div class="news__verdict">${this.verdict.map(rich).join('<br>')}</div>` : ''}
    </div>`;
  }

  private send(): void {
    const animals = this.opts.animals().filter((a) => this.chosen.has(a.id));
    const result = this.opts.enter(animals);
    this.verdict = result.lines;
    if (result.ok) this.chosen.clear();
    this.render();
  }
}
