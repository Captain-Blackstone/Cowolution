import Phaser from 'phaser';
import { currentDesign } from '../art';
import { coatLabel } from '../genetics/coat';
import type { CoatColor } from '../genetics/traits';
import type { Sex } from '../objects/Animal';
import { qualityColor } from '../products';
import { cowTexture, textureDataUrl } from '../textures';
import { L } from '../lang';

/**
 * Pictures for the help pages: the game's own cow and item art (as <img> data URLs),
 * allele chips, and chromosome strips for the crossing diagrams. Everything is plain
 * HTML/SVG text, so the help pages stay simple template strings.
 */
export class HelpPictures {
  private readonly urls = new Map<string, string>();

  constructor(private readonly scene: Phaser.Scene) {}

  private url(key: string): string {
    let u = this.urls.get(key);
    if (!u) {
      u = textureDataUrl(this.scene, key);
      this.urls.set(key, u);
    }
    return u;
  }

  /** A cow (or bull) of this coat; `scale` 1 is an average animal. `cls` adds classes (e.g. "is-dead"). */
  cow(coat: CoatColor, opts: { sex?: Sex; scale?: number; cls?: string; title?: string } = {}): string {
    const sex = opts.sex ?? 'female';
    const w = Math.round(64 * (opts.scale ?? 1) * (sex === 'male' ? 1.1 : 1));
    // the description stays for screen readers (alt) but shows no hover note, unless a title is asked for
    const alt = `${sex === 'female' ? L('Cow', 'Корова') : L('Bull', 'Бык')}: ${coatLabel(coat)}`;
    const title = opts.title ? ` title="${opts.title}"` : '';
    return `<img class="hp-cow ${opts.cls ?? ''}" src="${this.url(cowTexture(this.scene, coat, sex))}" style="width:${w}px" alt="${opts.title ?? alt}"${title} />`;
  }

  /** One of the game's item icons ('milk', 'meat', …). */
  icon(key: string, width = 22): string {
    return `<img class="hp-icon" src="${this.url(this.pick(key))}" style="width:${width}px" alt="" />`;
  }

  private pick(key: string): string {
    return iconKey(this.scene, key);
  }

  /** A picture with a caption under it. */
  figure(picture: string, caption: string): string {
    return `<figure class="hp-fig">${picture}<figcaption>${caption}</figcaption></figure>`;
  }
}

/** The picture for an icon key: its clay version when there is one ('clay-cat-fat' for 'cat-fat'…), else the key
 *  itself; 'cat-meat' (the meat quality category) is the meat icon in the painted design. */
export function iconKey(scene: Phaser.Scene, key: string): string {
  const tex = scene.textures;
  if (tex.exists(`clay-${key}`)) return `clay-${key}`;
  if ((key === 'cat-meat' || key.startsWith('marbling-')) && !tex.exists(key)) return 'meat';
  if (key === 'judge-granny' && !tex.exists(key)) return 'judge-painter'; // no painted Granny Smith yet
  return key;
}

/** Allele chips: a small colored pill naming what an allele does. */
const ALLELES = {
  black: [L('black', 'чёрный'), '#2e2a28', '#faf6ed'],
  brown: [L('brown', 'бурый'), '#8a5a36', '#faf6ed'],
  red: [L('red', 'рыжий'), '#c0583a', '#faf6ed'],
  solid: [L('solid', 'сплошной'), '#cbc5b9', '#3e3632'],
  patches: [L('patches', 'пятнистый'), '#faf6ed', '#3e3632'],
  white: [L('white', 'белый'), '#ffffff', '#3e3632'],
  notWhite: [L('not white', 'не белый'), '#cbc5b9', '#3e3632'],
  normal: [L('normal', 'обычный'), '#cbc5b9', '#3e3632'],
  lethal: [L('lethal', 'леталь'), '#7a2e2a', '#faf6ed'],
};
export type AlleleId = keyof typeof ALLELES;

export function allele(id: AlleleId): string {
  const [label, bg, fg] = ALLELES[id];
  return `<span class="hp-allele" style="background:${bg};color:${fg}">${label}</span>`;
}

/** "chip + chip → picture": one genotype and what it looks like. */
export function genotypeRow(a: AlleleId, b: AlleleId, result: string, note = ''): string {
  return `<div class="hp-geno">${allele(a)}${allele(b)}<span class="hp-arrow">→</span>${result}${note ? `<span class="hp-note">${note}</span>` : ''}</div>`;
}

/** A chip with some text (e.g. a fat range) in the market's color for that quality. */
export function qualityChip(quality: number, text: string): string {
  return `<span class="hp-qchip" style="background:${qualityColor(quality)}">${text}</span>`;
}

// --- Chromosomes ----------------------------------------------------------------

/** Colors of the four parental chromosomes in the crossing diagrams. */
/** Bases inside a line of text ('A', or a genotype like 'AG'), each letter in its base's colour. */
export function baseText(letters: string): string {
  return [...letters].map((c) => `<span class="base base--${c}">${c}</span>`).join('');
}

export const CHROM = {
  // the painted palette: deep slate blue and terracotta for the two parents, each with a pale twin
  mother1: { fill: '#46668c', text: '#fff6e8' },
  mother2: { fill: '#c6d3e0', text: '#2a3e58' },
  father1: { fill: '#a9583b', text: '#fff6e8' },
  father2: { fill: '#ebcfba', text: '#5a2b17' },
} as const;
export type ChromColor = (typeof CHROM)[keyof typeof CHROM];

const BOX = 16;
/** Gives every strip's clip path its own id. */
let nextStripId = 0;
const BOX_H = 20;

export interface StripOptions {
  /** Show position numbers above the boxes. */
  numbers?: boolean;
  /** Draw a dashed cut line after this many positions. */
  cutAfter?: number;
  /** Highlight this position (0-based) as a new mutation. */
  mutated?: number;
  /** Highlight these positions (0-based) with a frame. */
  framed?: readonly number[];
  /** Draw faded (the chromosome not passed on). */
  faded?: boolean;
}

/**
 * One chromosome as a strip of boxes, one base per position. `colors[i]` says which parent
 * chromosome position i came from, so recombinant chromosomes show as two-colored strips.
 */
export function strip(bases: string, colors: readonly ChromColor[], o: StripOptions = {}): string {
  const top = o.numbers ? 13 : 2;
  const w = bases.length * BOX + 2;
  const h = top + BOX_H + 2;
  const parts: string[] = [];
  if (o.numbers) {
    for (let i = 0; i < bases.length; i++) {
      parts.push(`<text x="${1 + i * BOX + BOX / 2}" y="10" class="hp-num">${i + 1}</text>`);
    }
  }
  // The boxes are clipped to the strip's rounded ends, so the corner boxes don't poke out past the outline.
  const clip = `hp-strip-${nextStripId++}`;
  const boxes: string[] = [];
  for (let i = 0; i < bases.length; i++) {
    const c = colors[i];
    const x = 1 + i * BOX;
    const mutated = o.mutated === i;
    boxes.push(
      `<rect x="${x}" y="${top}" width="${BOX}" height="${BOX_H}" fill="${mutated ? '#d9a43c' : c.fill}" />`,
      `<rect x="${x}" y="${top}" width="${BOX}" height="${BOX_H}" fill="url(#${clip}-h)" />`,
      `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + BOX_H}" stroke="#f6f1e8" stroke-opacity="0.7" stroke-width="1" />`,
      `<text x="${x + BOX / 2}" y="${top + 14.5}" class="hp-base" fill="${mutated ? '#3a2a22' : c.text}">${bases[i]}</text>`,
    );
  }
  const shading =
    currentDesign() === 'clay'
      ? // clay: a rolled sausage of clay, lit from above (a highlight along the top, a shade along the bottom)
        `<linearGradient id="${clip}-h" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#fffaf0" stop-opacity="0.45" /><stop offset="0.3" stop-color="#fffaf0" stop-opacity="0.08" />` +
        `<stop offset="0.65" stop-color="#000000" stop-opacity="0" /><stop offset="1" stop-color="#2a140a" stop-opacity="0.38" /></linearGradient>`
      : // painted: a faint diagonal hatch over the boxes, like the rest of the painted art
        `<pattern id="${clip}-h" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">` +
        `<line x1="0" y1="0" x2="0" y2="4" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.2" /></pattern>`;
  parts.push(
    `<defs><clipPath id="${clip}"><rect x="1" y="${top}" width="${w - 2}" height="${BOX_H}" rx="${currentDesign() === 'clay' ? 9 : 6}" /></clipPath>${shading}</defs>`,
    `<g clip-path="url(#${clip})">${boxes.join('')}</g>`,
  );
  // Rounded ends, like a chromosome.
  parts.push(`<rect x="1" y="${top}" width="${w - 2}" height="${BOX_H}" rx="${currentDesign() === 'clay' ? 9 : 6}" fill="none" stroke="#5b3a28" stroke-width="1.6" />`);
  for (const i of o.framed ?? []) {
    parts.push(`<rect x="${1 + i * BOX}" y="${top - 1}" width="${BOX}" height="${BOX_H + 2}" fill="none" stroke="#3a2a22" stroke-width="2.5" />`);
  }
  if (o.mutated !== undefined) {
    parts.push(`<rect x="${1 + o.mutated * BOX}" y="${top - 1}" width="${BOX}" height="${BOX_H + 2}" fill="none" stroke="#a64232" stroke-width="2.5" />`);
  }
  if (o.cutAfter !== undefined) {
    const x = 1 + o.cutAfter * BOX;
    parts.push(`<line x1="${x}" y1="${top - 6}" x2="${x}" y2="${top + BOX_H + 6}" stroke="#a64232" stroke-width="2" stroke-dasharray="3 2" />`);
  }
  return `<svg class="hp-strip${o.faded ? ' is-faded' : ''}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>`;
}

/** The same color at every position. */
export function solid(color: ChromColor, n: number): ChromColor[] {
  return Array.from({ length: n }, () => color);
}

/** Positions before `cut` from `a`, the rest from `b` (bases and colors alike). */
export function splice(a: { bases: string; colors: readonly ChromColor[] }, b: { bases: string; colors: readonly ChromColor[] }, cut: number) {
  return {
    bases: a.bases.slice(0, cut) + b.bases.slice(cut),
    colors: [...a.colors.slice(0, cut), ...b.colors.slice(cut)],
  };
}
