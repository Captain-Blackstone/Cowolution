import Phaser from 'phaser';
import { currentDesign } from '../art';

/**
 * The clay lettering: the white words of the game written in the user's clay letters (a bitmap font made by
 * mockups/clay/tools/make_font.py: capitals and digits from the user's pictures, small letters drawn as capitals).
 * In the painted design (or before the font is loaded) the same words are plain text, as before.
 */
export const CLAY_FONT = 'clay-font';

/** A white word on the field or a board: clay letters, or plain text. Both can be setText / setOrigin / moved alike. */
export type ClayText = Phaser.GameObjects.BitmapText | Phaser.GameObjects.Text;

export function hasClayFont(scene: Phaser.Scene): boolean {
  return currentDesign() === 'clay' && scene.cache.bitmapFont.exists(CLAY_FONT);
}

/**
 * Writes `text` at (x, y), `size` px (about the size the plain font had). `plain` is the style used when there is no
 * clay font. Multi-line text is centred.
 */
export function clayText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  plain: Phaser.Types.GameObjects.Text.TextStyle,
): ClayText {
  if (!hasClayFont(scene)) return scene.add.text(x, y, text, plain);
  // the clay capitals stand as tall as the plain font's capitals at about 1.15x the size
  return scene.add.bitmapText(x, y, CLAY_FONT, text, Math.round(size * 1.15)).setCenterAlign();
}

// ---- the same letters in the windows (HTML): each character a little picture cut from the font's atlas

/** The white words in the windows that are written in clay (titles on felt, the open tab, the felt buttons). */
const CLAY_DOM = [
  '.notebook__title', '.seqres__title', '.help__title', '.statswin__title', '.seq-dialog__title',
  '.notebook__tabs button.is-active', '.help__tab.is-active', '.seqres__views button.is-active',
  '.news button.news__primary', '.office__hirerow button', '.publish__button', '.statswin__header button.is-main', '.seq-dialog__go',
  // the tutorial's Next and its last card's buttons (like the windows' main buttons)
  '.tutorial__next', '.tutorial__end button',
  '.tutorial__chip', '.tutorial__back', '.tut-sim__go', '.tut-inh__btn',
  // the hotkey letters on the animal card's buttons, like the top bar's
  '.animal-card kbd',
  // the championship's title (on a felt strip, like the windows' titles)
  'body:not(.design-painted) .sd__title',
  // the main menu's achievements corner: its buttons, and the name on the big card
  '.ach-corner__button', '.ach-card__name',
].join(', ');

interface Glyph { x: number; y: number; width: number; height: number; xOffset: number; yOffset: number; xAdvance: number }

/**
 * Keeps the windows' white words in clay letters: whenever one of them appears or changes (or stops being, like a tab
 * that is no longer open), its text is redrawn as clay letters (or put back as text). Call once, after the font loaded.
 */
let domStarted = false;
export function startClayDom(scene: Phaser.Scene): void {
  if (domStarted || !hasClayFont(scene) || typeof MutationObserver === 'undefined') return;
  domStarted = true;
  const font = scene.cache.bitmapFont.get(CLAY_FONT) as { data: { size: number; lineHeight: number; chars: Record<number, Glyph> } };
  const tex = scene.textures.get(CLAY_FONT).getSourceImage() as HTMLImageElement;
  const { size, lineHeight, chars } = font.data;
  const url = `${import.meta.env.BASE_URL ?? '/'}art/clay-font.png`;

  const draw = (el: HTMLElement) => {
    const text = el.dataset.clayText ?? el.textContent ?? '';
    const px = parseFloat(getComputedStyle(el).fontSize) * 1.15;
    const k = px / size;
    el.dataset.clayText = text;
    el.setAttribute('aria-label', text);
    el.replaceChildren(
      ...[...text].map((ch) => {
        const g = chars[ch.charCodeAt(0)];
        const span = document.createElement('span');
        span.setAttribute('aria-hidden', 'true');
        if (!g || !g.width) {
          span.style.cssText = `display:inline-block;width:${((g?.xAdvance ?? size / 4) * k).toFixed(1)}px`;
          return span;
        }
        span.style.cssText = [
          'display:inline-block', 'vertical-align:middle',
          `width:${(g.width * k).toFixed(1)}px`, `height:${(g.height * k).toFixed(1)}px`,
          `margin:${((lineHeight - g.height) * k * 0.5).toFixed(1)}px ${((g.xAdvance - g.width - g.xOffset) * k).toFixed(1)}px 0 ${(g.xOffset * k).toFixed(1)}px`,
          `background:url('${url}') ${(-g.x * k).toFixed(1)}px ${(-g.y * k).toFixed(1)}px / ${(tex.width * k).toFixed(1)}px ${(tex.height * k).toFixed(1)}px no-repeat`,
        ].join(';');
        return span;
      }),
    );
  };
  const undraw = (el: HTMLElement) => {
    if (el.dataset.clayText === undefined) return;
    const text = el.dataset.clayText;
    delete el.dataset.clayText;
    el.removeAttribute('aria-label');
    el.textContent = text;
  };
  let busy = false;
  const scan = () => {
    if (busy) return;
    busy = true;
    for (const el of document.querySelectorAll<HTMLElement>(CLAY_DOM)) {
      // redrawn when new, or when the game changed its words (its text no longer the clay letters' spans)
      if (el.dataset.clayText === undefined || el.querySelector(':scope > :not([aria-hidden])') || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) {
        if (el.dataset.clayText !== undefined && el.textContent) delete el.dataset.clayText;
        draw(el);
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>('[data-clay-text]')) if (!el.matches(CLAY_DOM)) undraw(el);
    busy = false;
  };
  // One scan for each burst of changes (the observer hands them over together), then forget the changes the scan itself
  // made (the letters it drew): they would otherwise start a second, useless scan right away.
  const observer = new MutationObserver(() => {
    scan();
    observer.takeRecords();
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  scan();
}

/**
 * The clay design's hover notes in the windows: instead of the browser's own grey box, a brown felt label with cream
 * words (like the top bar's notes). An element's `title` is moved to `data-tip` while the pointer is on it, so the
 * browser's box doesn't show too.
 */
let tipsStarted = false;
export function startClayTips(): void {
  if (tipsStarted || currentDesign() !== 'clay' || typeof document === 'undefined') return;
  tipsStarted = true;
  const tip = document.createElement('div');
  tip.className = 'clay-tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  let owner: HTMLElement | null = null;
  const place = (e: MouseEvent) => {
    const pad = 12;
    const r = tip.getBoundingClientRect();
    let x = e.clientX + 14;
    let y = e.clientY + 18;
    if (x + r.width > window.innerWidth - pad) x = window.innerWidth - pad - r.width;
    if (y + r.height > window.innerHeight - pad) y = e.clientY - r.height - 10;
    tip.style.left = `${Math.max(pad, x)}px`;
    tip.style.top = `${Math.max(pad, y)}px`;
  };
  const hide = () => {
    if (owner && owner.dataset.tip !== undefined) {
      owner.setAttribute('title', owner.dataset.tip);
      delete owner.dataset.tip;
    }
    owner = null;
    tip.hidden = true;
  };
  document.addEventListener('mouseover', (e) => {
    // (the element being hovered has its title moved to data-tip: moving over its children keeps the note)
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[title], [data-tip]');
    if (el === owner) return;
    hide();
    if (!el || !el.getAttribute('title')) return;
    owner = el;
    el.dataset.tip = el.getAttribute('title')!;
    el.removeAttribute('title');
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    place(e);
  });
  document.addEventListener('mousemove', (e) => {
    if (!owner) return;
    if (!owner.isConnected || !owner.contains(e.target as Node)) return hide();
    place(e);
  });
  document.addEventListener('mousedown', hide, true);
}
