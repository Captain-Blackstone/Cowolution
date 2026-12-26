import { achievementPicture, achievementsFile, earnedAchievements, importAchievements, SHOWN_ACHIEVEMENTS, type Achievement, type AchievementId } from '../achievements';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { count, L, RU } from '../lang';

/** Where the corner sits in the main menu (its top-left, game px). */
export const CORNER_X = 12;
export const CORNER_Y = 12;
/** The first row (the two buttons, then badges) ends before the seed box in the top-right corner. */
const ROW_RIGHT = 756;
const BADGE = 36;
const GAP = 4;
/** The two round buttons with their margins, and the badges' own margin (as in the CSS). */
const BUTTONS_W = 2 * (36 + 4) + 6;

/**
 * The main menu's top-left corner: Save and Load achievements (round buttons with an arrow down into a tray and up out
 * of it; what they do is said on hover: a file), and the
 * achievements earned so far as small badges, the newest first (those that don't fit on the first row go on in a
 * column under the buttons, left of the title). Pointing at a badge (or tapping it) shows it big in the middle of the
 * screen with what it was for. The rest aren't shown at all: they are a surprise.
 */
export class AchievementsCorner {
  /** The corner as one element (in a plain wrapper: Phaser sets `display` on the element it shows). */
  readonly el: HTMLElement;
  private readonly badges: HTMLElement;
  private readonly more: HTMLElement;
  private readonly card: HTMLElement;
  private readonly status: HTMLElement;
  private readonly file: HTMLInputElement;
  private statusTimer: number | undefined;
  /** Shown by a tap (touch screens), until the next tap. */
  private pinned: string | null = null;
  private readonly offDocument: () => void;

  constructor() {
    this.el = document.createElement('div');
    const root = document.createElement('div');
    root.className = 'ach-corner';
    root.innerHTML = `
      <div class="ach-corner__row">
        <button type="button" class="ach-corner__button ach-corner__button--save" data-action="save" aria-label="${L('Save achievements', 'Сохранить достижения')}" title="${L(
          "Save your achievements to a file. Browsers can clear them after a while (Safari, after a week away from the game), and the file brings them back.",
          'Сохранить достижения в файл. Браузер может со временем стереть их (Safari — если неделю не заходить в игру), а из файла их можно вернуть.',
        )}"></button>
        <button type="button" class="ach-corner__button ach-corner__button--load" data-action="load" aria-label="${L('Load achievements', 'Загрузить достижения')}" title="${L(
          'Load achievements from a saved file. The ones you have stay.',
          'Загрузить достижения из сохранённого файла. Те, что уже есть, не пропадут.',
        )}"></button>
        <div class="ach-corner__badges"></div>
      </div>
      <div class="ach-corner__more"></div>
      <div class="ach-corner__status" role="status"></div>
      <div class="ach-card" aria-hidden="true">
        <img class="ach-card__picture" alt="" width="180" height="180" />
        <div class="ach-card__name"></div>
        <div class="ach-card__text"></div>
        <div class="ach-card__when"></div>
      </div>
      <input type="file" accept=".json,application/json" hidden />`;
    this.el.appendChild(root);
    this.badges = root.querySelector('.ach-corner__badges')!;
    this.more = root.querySelector('.ach-corner__more')!;
    this.card = root.querySelector('.ach-card')!;
    this.status = root.querySelector('.ach-corner__status')!;
    this.file = root.querySelector('input[type="file"]')!;
    // the card sits in the middle of the screen (the corner's own position is where everything inside it is measured from)
    this.card.style.left = `${GAME_WIDTH / 2 - CORNER_X}px`;
    this.card.style.top = `${GAME_HEIGHT / 2 - CORNER_Y}px`;

    root.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
      if (action === 'save') this.save();
      else if (action === 'load') this.file.click();
    });
    // a mouse shows a badge while on it; a finger (or pen) shows it until the next tap
    root.addEventListener('pointerover', (e) => {
      const badge = (e.target as HTMLElement).closest<HTMLElement>('[data-id]');
      if (badge && e.pointerType === 'mouse') this.show(badge.dataset.id!);
    });
    root.addEventListener('pointerout', (e) => {
      const badge = (e.target as HTMLElement).closest<HTMLElement>('[data-id]');
      if (badge && e.pointerType === 'mouse' && !badge.contains(e.relatedTarget as Node | null)) this.show(this.pinned);
    });
    const tap = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      const badge = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('.ach-corner [data-id]');
      this.pinned = badge && badge.dataset.id !== this.pinned ? badge.dataset.id! : null;
      this.show(this.pinned);
    };
    document.addEventListener('pointerdown', tap, true);
    this.offDocument = () => document.removeEventListener('pointerdown', tap, true);
    this.file.addEventListener('change', () => {
      const chosen = this.file.files?.[0];
      this.file.value = ''; // the same file can be picked again
      if (chosen) void chosen.text().then((text) => this.load(text), () => this.say(L('Could not read the file.', 'Не удалось прочитать файл.')));
    });
    // keys stay here (Enter on a button would also start the game underneath)
    root.addEventListener('keydown', (e) => e.stopPropagation());
    this.render();
  }

  /** Stops listening to the page (the menu is closing). */
  destroy(): void {
    this.offDocument();
    window.clearTimeout(this.statusTimer);
  }

  /** The badges as the record is now. */
  render(): void {
    const earned = earnedAchievements();
    const mine = SHOWN_ACHIEVEMENTS.filter((a) => a.id in earned).sort((a, b) => earned[b.id]! - earned[a.id]!);
    const inRow = Math.max(0, Math.floor((ROW_RIGHT - CORNER_X - BUTTONS_W + GAP) / (BADGE + GAP)));
    const badge = (a: Achievement) =>
      `<button type="button" class="ach-corner__badge" data-id="${a.id}" aria-label="${a.name.replace(/"/g, '&quot;')}">` +
      `<img src="${achievementPicture(a.id)}" alt="" width="${BADGE}" height="${BADGE}" draggable="false" /></button>`;
    this.badges.innerHTML = mine.slice(0, inRow).map(badge).join('');
    this.more.innerHTML = mine.slice(inRow).map(badge).join('');
  }

  /** The big card for this achievement in the middle of the screen, or none. */
  private show(id: string | null): void {
    const a = id === null ? undefined : SHOWN_ACHIEVEMENTS.find((x) => x.id === (id as AchievementId));
    const at = a && earnedAchievements()[a.id];
    if (!a || at === undefined) {
      this.card.classList.remove('is-shown');
      return;
    }
    (this.card.querySelector('.ach-card__picture') as HTMLImageElement).src = achievementPicture(a.id);
    this.card.querySelector('.ach-card__name')!.textContent = a.name;
    this.card.querySelector('.ach-card__text')!.textContent = a.text;
    this.card.querySelector('.ach-card__when')!.textContent = RU
      ? `Получено ${new Date(at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}`
      : `Earned ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    this.card.classList.add('is-shown');
  }

  /** A short note under the buttons for a few seconds. */
  private say(text: string): void {
    this.status.textContent = text;
    this.status.classList.add('is-shown');
    window.clearTimeout(this.statusTimer);
    this.statusTimer = window.setTimeout(() => this.status.classList.remove('is-shown'), 5000);
  }

  /** Downloads the record as a file. */
  private save(): void {
    const { name, text } = achievementsFile();
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    this.say(L(`Saved to ${name}`, `Сохранено в файл ${name}`));
  }

  /** Adds the achievements from a saved file. */
  private load(text: string): void {
    const result = importAchievements(text);
    if (!result) this.say(L("That isn't a Cowolution achievements file.", 'Это не файл с достижениями «Пластилиновой коровы».'));
    else if (result.added === 0) this.say(L('Nothing new in the file.', 'Новых достижений в файле нет.'));
    else this.say(RU ? `Загружено: ${count(result.added, '', '', 'новое достижение', 'новых достижения', 'новых достижений')}.` : `Loaded ${result.added} new achievement${result.added === 1 ? '' : 's'}.`);
    this.render();
  }
}
