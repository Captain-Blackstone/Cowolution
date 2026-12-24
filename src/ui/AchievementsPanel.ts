import {
  achievementPicture,
  achievementsFile,
  earnedAchievements,
  importAchievements,
  SHOWN_ACHIEVEMENTS,
  type Achievement,
} from '../achievements';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { L, RU, count } from '../lang';

/**
 * The main menu's achievements: every one that can be earned (those earned in colour, the rest greyed out), what
 * each is for (pointed at, focused or tapped), and saving them to a file and loading them back from one.
 */
export class AchievementsPanel {
  /** The whole panel (the size of the game), to put on the menu as a DOM element. */
  readonly el: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly counter: HTMLElement;
  private readonly info: HTMLElement;
  private readonly status: HTMLElement;
  /** The achievement tapped (its description stays shown), or null. */
  private selected: Achievement | null = null;

  constructor(onBack: () => void) {
    const el = (this.el = document.createElement('div'));
    el.className = 'ach';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="ach__paper">
        <div class="ach__head"><span class="ach__title">${L('Achievements', 'Достижения')}</span><span class="ach__count"></span></div>
        <div class="ach__grid"></div>
        <div class="ach__info" aria-live="polite"></div>
        <p class="ach__note">${L(
          "Browsers can clear them after a while (Safari after a week away from the game), so save them to a file now and then. If they're gone, load the file.",
          'Браузер может со временем стереть достижения (Safari — если неделю не заходить в игру). Иногда сохраняйте их в файл, а если пропадут, загрузите его.',
        )}</p>
        <div class="ach__buttons">
          <button type="button" data-action="save">${L('Save achievements', 'Сохранить достижения')}</button>
          <button type="button" data-action="load">${L('Load achievements', 'Загрузить достижения')}</button>
          <button type="button" data-action="back">${L('Back', 'Назад')}</button>
        </div>
        <div class="ach__status" role="status"></div>
        <input type="file" accept=".json,application/json" hidden />
      </div>`;
    this.grid = el.querySelector('.ach__grid')!;
    this.counter = el.querySelector('.ach__count')!;
    this.info = el.querySelector('.ach__info')!;
    this.status = el.querySelector('.ach__status')!;
    const file = el.querySelector<HTMLInputElement>('input[type="file"]')!;

    el.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const item = target.closest<HTMLElement>('[data-id]');
      if (item) {
        const a = SHOWN_ACHIEVEMENTS.find((x) => x.id === item.dataset.id) ?? null;
        this.selected = this.selected === a ? null : a;
        this.markSelected();
        this.describe(this.selected);
        return;
      }
      const action = target.closest<HTMLElement>('[data-action]')?.dataset.action;
      if (action === 'save') this.save();
      else if (action === 'load') file.click();
      else if (action === 'back') onBack();
    });
    // pointing at (or moving the keyboard onto) a picture describes it; away again, the tapped one (if any)
    const over = (e: Event) => {
      const item = (e.target as HTMLElement).closest<HTMLElement>('[data-id]');
      if (item) this.describe(SHOWN_ACHIEVEMENTS.find((x) => x.id === item.dataset.id) ?? null);
    };
    this.grid.addEventListener('pointerover', over);
    this.grid.addEventListener('focusin', over);
    this.grid.addEventListener('pointerleave', () => this.describe(this.selected));
    file.addEventListener('change', () => {
      const chosen = file.files?.[0];
      file.value = ''; // the same file can be picked again
      if (chosen) void chosen.text().then((text) => this.load(text), () => this.say(L('Could not read the file.', 'Не удалось прочитать файл.')));
    });
    // keys stay in the panel (Enter would start the game underneath); Esc goes back
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') onBack();
    });
    this.render();
  }

  /** Draws the pictures and the count from the record as it is now. */
  private render(): void {
    const earned = earnedAchievements();
    this.grid.innerHTML = SHOWN_ACHIEVEMENTS.map(
      (a) =>
        `<button type="button" class="ach__item${a.id in earned ? ' is-earned' : ''}" data-id="${a.id}" aria-label="${a.name.replace(/"/g, '&quot;')}">` +
        `<img src="${achievementPicture(a.id)}" alt="" width="70" height="70" draggable="false" /></button>`,
    ).join('');
    const n = SHOWN_ACHIEVEMENTS.filter((a) => a.id in earned).length;
    this.counter.textContent = L(`${n} of ${SHOWN_ACHIEVEMENTS.length} earned`, `Получено ${n} из ${SHOWN_ACHIEVEMENTS.length}`);
    this.markSelected();
    this.describe(this.selected);
  }

  private markSelected(): void {
    for (const b of this.grid.querySelectorAll<HTMLElement>('[data-id]')) b.classList.toggle('is-selected', b.dataset.id === this.selected?.id);
  }

  /** What an achievement is for and whether (and when) it was earned; with none, how to find out. */
  private describe(a: Achievement | null): void {
    if (!a) {
      this.info.innerHTML = `<div class="ach__hint">${L('Point at a picture (or tap it) to see what it is for.', 'Наведите на значок (или нажмите на него), чтобы узнать, за что он.')}</div>`;
      return;
    }
    const at = earnedAchievements()[a.id];
    const when =
      at === undefined
        ? L('Not earned yet', 'Ещё не получено')
        : L(`Earned ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, `Получено ${new Date(at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}`);
    this.info.innerHTML = '<div class="ach__top"><span class="ach__name"></span><span class="ach__when"></span></div><div class="ach__text"></div>';
    this.info.querySelector('.ach__name')!.textContent = a.name;
    this.info.querySelector('.ach__text')!.textContent = a.text;
    this.info.querySelector('.ach__when')!.textContent = when;
    this.info.classList.toggle('is-earned', at !== undefined);
  }

  private say(text: string): void {
    this.status.textContent = text;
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
    this.say(L(`Saved to ${name}. Keep the file: it brings them back.`, `Сохранено в файл ${name}. Не теряйте его: по нему достижения можно вернуть.`));
  }

  /** Adds the achievements from a saved file. */
  private load(text: string): void {
    const result = importAchievements(text);
    if (!result) this.say(L("That isn't a Cowolution achievements file.", 'Это не файл с достижениями «Пластилиновой коровы».'));
    else if (result.added === 0) this.say(L('Nothing new in the file: you have all of these here already.', 'Новых достижений в файле нет: все они уже здесь.'));
    else this.say(RU ? `Загружено: ${count(result.added, '', '', 'новое достижение', 'новых достижения', 'новых достижений')}.` : `Loaded ${result.added} new achievement${result.added === 1 ? '' : 's'}.`);
    this.render();
  }
}
