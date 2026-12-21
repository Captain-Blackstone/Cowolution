import type { CoatColor } from '../genetics/traits';
import type { Sex } from '../objects/Animal';
import { L } from '../lang';

/** An animal that appears in the breeding history. */
export interface PedigreeAnimal {
  readonly id: number;
  /** Name without the "†" mark. */
  readonly name: string;
  readonly sex: Sex;
  readonly coat: CoatColor;
  /** Sold, slaughtered or dead. */
  readonly gone: boolean;
}

/** One crossing, as the breeding history knows it. */
export interface PedigreeCrossing {
  readonly mother: number;
  readonly father: number;
  readonly calf: number | null;
  readonly outcome: 'born' | 'expecting' | 'stillborn';
  readonly stillbornSex?: Sex;
  /** "Daisy × Ferdinand → ♂ Bambi". */
  readonly text: string;
}

export interface BreedingHistory {
  readonly animals: ReadonlyMap<number, PedigreeAnimal>;
  readonly crossings: readonly PedigreeCrossing[];
}

/**
 * The part of the history about one animal's close family: the animal, its parents, its calves (and its
 * pregnancies and stillbirths), and its siblings and half-siblings (calves of either parent that were born) —
 * with the crossings that made them. The other parent of one of its own calves comes back in `others` (drawn
 * faded); the other parent of a half-sibling in `hidden` (left out: the half-sibling hangs from the shared parent).
 */
export function relativesOf(
  history: BreedingHistory,
  id: number,
): { history: BreedingHistory; others: ReadonlySet<number>; hidden: ReadonlySet<number> } {
  const { crossings, animals } = history;
  const birth = crossings.find((c) => c.calf === id);
  const parents = birth ? [birth.mother, birth.father] : [];
  const own = (c: PedigreeCrossing) => c.mother === id || c.father === id;
  // Of the parents' other crossings only real calves count: a pregnancy or a stillbirth isn't a sibling.
  const sibling = (c: PedigreeCrossing) =>
    c === birth || ((parents.includes(c.mother) || parents.includes(c.father)) && c.calf !== null && animals.has(c.calf));
  const kept = crossings.filter((c) => own(c) || sibling(c));
  const family = new Set<number>([id, ...parents]);
  for (const c of kept) if (c.calf !== null) family.add(c.calf);
  const others = new Set<number>();
  const hidden = new Set<number>();
  for (const c of kept) for (const p of [c.mother, c.father]) if (!family.has(p)) (own(c) ? others : hidden).add(p);
  for (const p of others) hidden.delete(p);
  return { history: { animals, crossings: kept }, others, hidden };
}

/** What the tree is focused on: an animal whose relatives alone are shown, those drawn faded and those left out. */
export interface PedigreeFocus {
  readonly id: number;
  readonly others: ReadonlySet<number>;
  /** Animals not drawn (the other parent of a half-sibling); their calves hang from the parent shown. */
  readonly hidden?: ReadonlySet<number>;
}

/** A picture of an animal's coat as a data URL (cached by the caller). */
export type Portrait = (coat: CoatColor, sex: Sex) => string;

const NODE_W = 116;
const NODE_H = 48;
/** Where an animal's name starts in its box (right of the portrait), and how wide it may be. */
const NAME_X = 54;
const NAME_W = NODE_W - NAME_X - 5;
/** The smallest the name's type gets to fit (then it is cut short with "…"). */
const MIN_NAME_PX = 10;
const H_GAP = 22;
const ROW_H = 112;
const PAD = 16;

interface Node {
  readonly key: string;
  readonly animal?: PedigreeAnimal;
  /** For placeholder nodes (no living calf): the crossing it stands for. */
  readonly crossing?: number;
  gen: number;
  x: number;
  y: number;
}

/**
 * Draws the breeding history as a family tree: one row per generation, every
 * pair of parents joined at a small knot with lines down to their calves.
 * Animals bought at the market sit just above their first calf. Clicking a
 * node or a knot calls `onSelect` with the crossings to show; clicking an animal
 * also calls `onFocus` with it (to show only its relatives), and a right-click
 * anywhere calls `onFocus(null)` (everyone again). With `focus`, that animal
 * starts selected and the `others` are drawn faded.
 */
export function renderPedigree(
  history: BreedingHistory,
  portrait: Portrait,
  onSelect: (texts: string[]) => void,
  onFocus: (id: number | null) => void = () => {},
  focus: PedigreeFocus | null = null,
): SVGSVGElement {
  const { animals, crossings } = history;
  const nodes = new Map<string, Node>();
  const animalKey = (id: number) => `a${id}`;
  const childKey = (c: PedigreeCrossing, i: number) => (c.calf !== null && animals.has(c.calf) ? animalKey(c.calf) : `p${i}`);

  // Every animal in a crossing, plus a placeholder for each crossing without a calf.
  crossings.forEach((c, i) => {
    for (const id of [c.mother, c.father, c.calf]) {
      const a = id === null || focus?.hidden?.has(id) ? undefined : animals.get(id);
      if (a && !nodes.has(animalKey(a.id))) nodes.set(animalKey(a.id), { key: animalKey(a.id), animal: a, gen: 0, x: 0, y: 0 });
    }
    const key = childKey(c, i);
    if (!nodes.has(key)) nodes.set(key, { key, crossing: i, gen: 0, x: 0, y: 0 });
  });

  // Parents of each child node.
  const parentsOf = new Map<string, string[]>();
  // (only those drawn: with a focus, a half-sibling's other parent is left out)
  const drawn = (c: PedigreeCrossing) => [animalKey(c.mother), animalKey(c.father)].filter((k) => nodes.has(k));
  crossings.forEach((c, i) => parentsOf.set(childKey(c, i), drawn(c)));

  // Generations: calves one row below their lower parent; founders start at 0 …
  const genOf = (key: string, seen = new Set<string>()): number => {
    const parents = parentsOf.get(key);
    if (!parents?.length || seen.has(key)) return 0;
    seen.add(key);
    return 1 + Math.max(...parents.map((p) => genOf(p, seen)));
  };
  for (const n of nodes.values()) n.gen = genOf(n.key);
  // … then move down to just above their earliest calf (keeps lines short).
  for (const n of nodes.values()) {
    if (parentsOf.has(n.key)) continue;
    const calfGens = [...parentsOf].filter(([, ps]) => ps.includes(n.key)).map(([child]) => nodes.get(child)!.gen);
    if (calfGens.length) n.gen = Math.max(0, Math.min(...calfGens) - 1);
  }

  // Order each row so that relatives sit close together (a few barycenter sweeps).
  const rows: Node[][] = [];
  for (const n of nodes.values()) (rows[n.gen] ??= []).push(n);
  for (let r = 0; r < rows.length; r++) rows[r] ??= [];
  const index = new Map<string, number>();
  const reindex = () => rows.forEach((row) => row.forEach((n, i) => index.set(n.key, i - (row.length - 1) / 2)));
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  const mates = (key: string) =>
    crossings
      .flatMap((c) => (animalKey(c.mother) === key ? [animalKey(c.father)] : animalKey(c.father) === key ? [animalKey(c.mother)] : []))
      .filter((k) => nodes.has(k));
  const children = (key: string) => [...parentsOf].filter(([, ps]) => ps.includes(key)).map(([child]) => child);
  const sortRow = (row: Node[], keyOf: (n: Node) => number | null) => {
    const keys = new Map(row.map((n) => [n.key, keyOf(n) ?? index.get(n.key)!]));
    row.sort((a, b) => keys.get(a.key)! - keys.get(b.key)!);
  };
  reindex();
  for (let sweep = 0; sweep < 4; sweep++) {
    for (let r = 1; r < rows.length; r++) {
      sortRow(rows[r], (n) => mean((parentsOf.get(n.key) ?? mates(n.key)).map((k) => index.get(k)!)));
      reindex();
    }
    for (let r = rows.length - 2; r >= 0; r--) {
      sortRow(rows[r], (n) => mean(children(n.key).map((k) => index.get(k)!)));
      reindex();
    }
  }

  // Positions: rows centered on the widest one.
  const widest = Math.max(...rows.map((r) => r.length), 1);
  const width = PAD * 2 + widest * NODE_W + (widest - 1) * H_GAP;
  const height = PAD * 2 + rows.length * ROW_H - (ROW_H - NODE_H);
  rows.forEach((row, r) => {
    const rowWidth = row.length * NODE_W + (row.length - 1) * H_GAP;
    row.forEach((n, i) => {
      n.x = (width - rowWidth) / 2 + i * (NODE_W + H_GAP);
      n.y = PAD + r * ROW_H;
    });
  });

  // Families: one knot per pair of parents, shared by all their calves.
  // (a half-sibling whose other parent is left out hangs from the one parent drawn)
  const families = new Map<string, { parents: Node[]; kids: { node: Node; crossing: number }[] }>();
  crossings.forEach((c, i) => {
    const key = `${c.mother}-${c.father}`;
    const fam = families.get(key) ?? { parents: drawn(c).map((k) => nodes.get(k)!), kids: [] };
    fam.kids.push({ node: nodes.get(childKey(c, i))!, crossing: i });
    families.set(key, fam);
  });

  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('class', 'pedigree');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
  const cx = (n: Node) => n.x + NODE_W / 2;

  // Knots under the same row get different heights, so their lines don't merge.
  const famList = [...families.values()].map((fam) => ({
    fam,
    lowY: Math.max(...fam.parents.map((p) => p.y)) + NODE_H,
    ux: fam.parents.reduce((s, p) => s + cx(p), 0) / fam.parents.length,
    uy: 0,
  }));
  const byRow = new Map<number, typeof famList>();
  for (const f of famList) byRow.set(f.lowY, [...(byRow.get(f.lowY) ?? []), f]);
  for (const group of byRow.values()) {
    group.sort((a, b) => a.ux - b.ux);
    const step = Math.min(9, 36 / Math.max(1, group.length - 1));
    group.forEach((f, i) => (f.uy = f.lowY + 12 + i * step));
  }

  let html = '';
  for (const { fam, ux, uy } of famList) {
    let paths = '';
    for (const p of fam.parents) {
      const py = p.y + NODE_H;
      paths += `<path d="M${cx(p)},${py} C${cx(p)},${uy} ${cx(p)},${uy} ${ux},${uy}"/>`;
    }
    for (const { node } of fam.kids) {
      const my = (uy + node.y) / 2;
      paths += `<path d="M${ux},${uy} C${ux},${my} ${cx(node)},${my} ${cx(node)},${node.y}"/>`;
    }
    const ids = fam.kids.map((k) => k.crossing).join(',');
    html += `<g class="pedigree__family" data-crossings="${ids}">${paths}<circle cx="${ux}" cy="${uy}" r="5"/></g>`;
  }

  for (const n of nodes.values()) {
    const a = n.animal;
    if (a) {
      const sexCls = a.sex === 'female' ? 'is-female' : 'is-male';
      const symbol = a.sex === 'female' ? '♀' : '♂';
      const cls = `${a.gone ? ' is-gone' : ''}${focus?.others.has(a.id) ? ' is-other' : ''}${focus?.id === a.id ? ' is-selected is-focus' : ''}`;
      const note = focus?.others.has(a.id) ? L(' — the other parent of one of its calves', ' — второй родитель одного из её/его телят') : '';
      html += `<g class="pedigree__node ${sexCls}${cls}" data-node="${n.key}" data-x="${n.x}" data-y="${n.y}" data-name="${esc(a.name)}" transform="translate(${n.x},${n.y})">
        <title>${esc(a.name)}${a.gone ? L(' (gone)', ' (выбыл)') : ''}${note}</title>
        <rect width="${NODE_W}" height="${NODE_H}" rx="8"/>
        <image href="${portrait(a.coat, a.sex)}" x="4" y="7" width="46" height="33"/>
        <text x="${NAME_X}" y="20" class="pedigree__name">${esc(a.name)}</text>
        <text x="54" y="38" class="pedigree__sub">${symbol}${a.gone ? ' †' : ''}</text>
      </g>`;
    } else {
      const c = crossings[n.crossing!];
      const label =
        c.outcome === 'expecting'
          ? L('expecting…', 'ожидается…')
          : c.outcome === 'stillborn'
            ? `${c.stillbornSex === 'female' ? '♀' : '♂'} ${L('stillborn', 'выкидыш')}`
            : L('no calf', 'нет телёнка');
      html += `<g class="pedigree__node is-placeholder is-${c.outcome}" data-node="${n.key}" transform="translate(${n.x},${n.y})">
        <rect width="${NODE_W}" height="${NODE_H}" rx="8"/>
        <text x="${NODE_W / 2}" y="${NODE_H / 2 + 5}" text-anchor="middle" class="pedigree__name">${label}</text>
      </g>`;
    }
  }
  svg.innerHTML = html;

  // Clicks: a knot shows all crossings of that pair; a node shows its own birth and its calves.
  svg.addEventListener('click', (e) => {
    const target = e.target as Element;
    svg.querySelectorAll('.is-selected').forEach((el) => el.classList.remove('is-selected'));
    const family = target.closest('.pedigree__family');
    if (family) {
      family.classList.add('is-selected');
      onSelect(family.getAttribute('data-crossings')!.split(',').map((i) => crossings[Number(i)].text));
      return;
    }
    const nodeEl = target.closest('.pedigree__node');
    if (!nodeEl) return;
    nodeEl.classList.add('is-selected');
    const key = nodeEl.getAttribute('data-node')!;
    const node = nodes.get(key)!;
    if (node.crossing !== undefined && !node.animal) {
      onSelect([crossings[node.crossing].text]);
      return;
    }
    const a = node.animal!;
    onSelect(animalTexts(history, a));
    onFocus(a.id);
  });
  // Right-click: everyone again.
  svg.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    onFocus(null);
  });
  return svg;
}

/** What the details strip shows for an animal: how it was born, then its own crossings. */
export function animalTexts(history: BreedingHistory, a: PedigreeAnimal): string[] {
  const birth = history.crossings.find((c) => c.calf === a.id);
  const own = history.crossings.filter((c) => c.mother === a.id || c.father === a.id);
  const texts = [birth ? birth.text : L(`${a.name}: bought — no recorded parents.`, `${a.name}: куплен(а) — родители не записаны.`)];
  if (own.length) texts.push(...own.map((c) => c.text.split('\n')[0]));
  return texts;
}

/**
 * Makes every animal's name fit its box (Russian names are wider: "Корова №66"). Call once the tree is in the page: it
 * measures with the font the page gives it. Every unnamed animal's kind stays on top and its number moves down next
 * to ♀/♂ ("Корова" over "♀ №66"); any name still too wide gets smaller type (down to MIN_NAME_PX), then is cut short
 * with "…". The full name is always in the box's tooltip.
 */
export function fitPedigreeNames(svg: SVGSVGElement): void {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  for (const node of svg.querySelectorAll<SVGGElement>('.pedigree__node[data-name]')) {
    const nameEl = node.querySelector<SVGTextElement>('.pedigree__name');
    const subEl = node.querySelector<SVGTextElement>('.pedigree__sub');
    if (!nameEl || !subEl) continue;
    const full = node.dataset.name ?? '';
    const style = getComputedStyle(nameEl);
    const size = parseFloat(style.fontSize) || 13;
    const width = (text: string, px: number) => {
      ctx.font = `${style.fontStyle} ${style.fontWeight} ${px}px ${style.fontFamily}`;
      return ctx.measureText(text).width;
    };
    // every unnamed animal alike, whether or not its name would fit: the kind on top, the number below
    const parts = /^(.+) ([№#]\s?\d+)$/.exec(full);
    let line = full;
    if (parts) {
      line = parts[1];
      nameEl.textContent = line;
      const symbol = node.classList.contains('is-female') ? '♀' : '♂';
      subEl.textContent = `${symbol} ${parts[2]}${node.classList.contains('is-gone') ? ' †' : ''}`;
    }
    if (width(line, size) <= NAME_W) continue;
    let px = size;
    while (px > MIN_NAME_PX && width(line, px) > NAME_W) px -= 0.5;
    if (px !== size) nameEl.style.fontSize = `${px}px`;
    while (line.length > 1 && width(line, px) > NAME_W) line = `${line.endsWith('…') ? line.slice(0, -2) : line.slice(0, -1)}…`;
    nameEl.textContent = line;
  }
}
