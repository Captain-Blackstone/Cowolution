/**
 * The game's language: Russian (the default) or English, chosen in the main menu and kept in the browser. Switching
 * reloads the page, so every text is picked once, when it is made: `L('Market', 'Рынок')`.
 * (The tutorial too.)
 */
export type Lang = 'ru' | 'en';

const KEY = 'clay-cow-lang';

function stored(): Lang {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'ru';
  } catch {
    return 'ru';
  }
}

export const LANG: Lang = stored();
export const RU = LANG === 'ru';

/** The English or the Russian text (or any value), for the current language. */
export function L<T>(en: T, ru: T): T {
  return RU ? ru : en;
}

/** Switches the language and reloads the game. */
export function switchLang(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // storage blocked: stays as it is
  }
  location.reload();
}

/** The Russian word form for a count: plural(5, 'корова', 'коровы', 'коров') → 'коров'. */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(Math.trunc(n));
  const t = a % 100;
  if (t >= 11 && t <= 14) return many;
  const u = a % 10;
  if (u === 1) return one;
  if (u >= 2 && u <= 4) return few;
  return many;
}

/** A count with its word in the current language: count(3, 'cow', 'cows', 'корова', 'коровы', 'коров') → '3 коровы'. */
export function count(n: number, enOne: string, enMany: string, ruOne: string, ruFew: string, ruMany: string): string {
  return `${n} ${RU ? plural(n, ruOne, ruFew, ruMany) : n === 1 ? enOne : enMany}`;
}

if (typeof document !== 'undefined') {
  document.documentElement.lang = LANG;
  document.title = L('Cowolution — a cow genetics and breeding game', 'Пластилиновая корова — игра про генетику и селекцию коров');
  // Russian: the handwriting is Neucha (Patrick Hand has no Cyrillic). Declared after Patrick Hand under the same
  // name, so every 'Patrick Hand' in the game's styles and canvases writes in Neucha.
  if (RU) {
    const base = import.meta.env.BASE_URL ?? '/';
    const style = document.createElement('style');
    style.textContent =
      `@font-face { font-family: 'Patrick Hand'; font-style: normal; font-weight: 400; font-display: swap; src: url('${base}fonts/Neucha-Cyrillic.woff2') format('woff2'); unicode-range: U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116; }\n` +
      `@font-face { font-family: 'Patrick Hand'; font-style: normal; font-weight: 400; font-display: swap; src: url('${base}fonts/Neucha-Latin.woff2') format('woff2'); unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }`;
    document.head.appendChild(style);
  }
}
