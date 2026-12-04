import { currentDesign } from '../art';

/**
 * The windows' dropdown lists: clicking a dropdown opens the game's own list (a cream clay card in the clay design, a
 * paper card in the painted one, in the dropdown's own font) instead of the browser's grey one, which can't be
 * styled (on a Mac it is always the system menu). The real <select> stays in charge — the list is built from its options
 * each time it opens, and picking an item sets its value and fires `change`, so the windows' code works unchanged
 * (the keyboard still works on the select itself).
 */
let started = false;
export function startClaySelects(): void {
  if (started || typeof document === 'undefined') return;
  started = true;
  const pop = document.createElement('div');
  pop.className = currentDesign() === 'painted' ? 'clay-pop is-painted' : 'clay-pop';
  pop.hidden = true;
  document.body.appendChild(pop);
  let owner: HTMLSelectElement | null = null;
  /** The item the arrow keys are on (-1: none). */
  let active = -1;

  const close = () => {
    active = -1;
    pop.hidden = true;
    pop.replaceChildren();
    owner = null;
  };

  const open = (sel: HTMLSelectElement) => {
    owner = sel;
    const r = sel.getBoundingClientRect();
    // the windows are scaled with the game: draw the list at the same scale as the dropdown
    const scale = sel.offsetHeight ? r.height / sel.offsetHeight : 1;
    const cs = getComputedStyle(sel);
    pop.style.fontFamily = cs.fontFamily;
    pop.style.fontSize = cs.fontSize;
    pop.style.minWidth = `${sel.offsetWidth}px`;
    pop.style.transform = `scale(${scale})`;
    pop.replaceChildren();
    for (const o of Array.from(sel.options)) {
      if (o.hidden) continue;
      const item = document.createElement('div');
      item.className = 'clay-pop__item';
      item.textContent = o.textContent;
      if (o.disabled) item.classList.add('is-disabled');
      if (o.selected) item.classList.add('is-current');
      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (o.disabled) return;
        if (sel.value !== o.value) {
          sel.value = o.value;
          sel.dispatchEvent(new Event('input', { bubbles: true }));
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        close();
      });
      pop.appendChild(item);
    }
    pop.hidden = false;
    // under the dropdown, or above it when there is no room below; never off the screen
    const h = pop.offsetHeight * scale;
    const w = pop.offsetWidth * scale;
    const below = r.bottom + 2;
    const y = below + h > window.innerHeight - 6 && r.top - h - 2 > 6 ? r.top - h - 2 : Math.min(below, window.innerHeight - 6 - h);
    pop.style.left = `${Math.max(6, Math.min(r.left, window.innerWidth - 6 - w))}px`;
    pop.style.top = `${Math.max(6, y)}px`;
    pop.querySelector<HTMLElement>('.is-current')?.scrollIntoView({ block: 'nearest' });
  };

  document.addEventListener(
    'mousedown',
    (e) => {
      const t = e.target as HTMLElement | null;
      if (t && pop.contains(t)) return;
      const sel = t?.closest('select') as HTMLSelectElement | null;
      if (!sel || sel.disabled || sel.multiple || e.button !== 0) return close();
      e.preventDefault(); // no browser list
      sel.focus({ preventScroll: true });
      if (owner === sel) close();
      else open(sel);
    },
    true,
  );
  // the keyboard: the keys that would open the browser's list open the clay one; while it is open, arrows move,
  // Enter or Space picks, Escape closes
  const items = () => Array.from(pop.querySelectorAll<HTMLElement>('.clay-pop__item'));
  const mark = (i: number) => {
    const all = items();
    active = Math.max(0, Math.min(all.length - 1, i));
    all.forEach((el, k) => el.classList.toggle('is-active', k === active));
    all[active]?.scrollIntoView({ block: 'nearest' });
  };
  // (on the window, capturing: before the game's own Escape handler, which would close the whole window)
  window.addEventListener(
    'keydown',
    (e) => {
      const sel = (e.target as HTMLElement | null)?.closest?.('select') as HTMLSelectElement | null;
      if (!owner) {
        const opens = e.key === ' ' || e.key === 'Enter' || e.key === 'F4' || (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp'));
        if (sel && !sel.disabled && !sel.multiple && opens) {
          e.preventDefault();
          e.stopPropagation();
          open(sel);
          mark(items().findIndex((el) => el.classList.contains('is-current')));
        }
        return;
      }
      e.stopPropagation();
      if (e.key === 'Escape' || e.key === 'Tab') {
        if (e.key === 'Escape') e.preventDefault();
        close();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        mark(active + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        items()[active]?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      } else e.preventDefault();
    },
    true,
  );
  window.addEventListener('resize', close);
  document.addEventListener('wheel', (e) => {
    if (owner && !pop.contains(e.target as Node)) close();
  }, true);
}
