import { gradeText } from '../meatGrade';
import { DAY_MS } from '../config';
import type { MonthStats } from '../herdStats';
import { fatText } from '../products';
import { L } from '../lang';

export interface StatsViewOptions {
  /** Every month written down, oldest first. */
  history(): readonly MonthStats[];
  /** The month in progress, as it stands now (null when the game is over and only finished months count). */
  current(): MonthStats | null;
  /** "Mar" and "March, Year 2" for a bookkeeping month. */
  monthLabel(month: number): { short: string; long: string };
}

/** One line on a chart. */
interface Series {
  /** Shown in the legend and readout when a chart has more than one line. */
  readonly name?: string;
  /** 'dots' draws the line dotted (the second line on a shared chart). */
  readonly style?: 'solid' | 'dots';
  readonly value: (m: MonthStats) => number | null;
}

/** One chart: how to read its lines from a month, and show the values. */
interface Stat {
  readonly key: string;
  readonly title: string;
  /** A note under the title, e.g. "lower is better". */
  readonly note?: string;
  readonly series: readonly Series[];
  readonly format: (v: number) => string;
}

const hours = (ms: number) => (ms / DAY_MS) * 24;
const interval = (h: number) => (h < 48 ? `${Math.round(h)} ${L('h', 'ч')}` : `${(h / 24).toFixed(1)} ${L('days', 'дн.')}`);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const milkInterval = (m: MonthStats) => (m.milkInterval === null ? null : hours(m.milkInterval));

const STATS: readonly Stat[] = [
  { key: 'fat', title: L('Milk fat', 'Жирность молока'), series: [{ value: (m) => m.fat }], format: fatText },
  { key: 'interval', title: L('Milks every', 'Доится раз в'), series: [{ value: milkInterval }], format: interval },
  {
    key: 'size',
    title: L('Size', 'Вес тела'),
   
    series: [
      { name: L('cows', 'коровы'), style: 'solid', value: (m) => m.sizeCows },
      { name: L('bulls', 'быки'), style: 'dots', value: (m) => m.sizeBulls },
    ],
    format: pct,
  },
  { key: 'meat', title: L('Meat class', 'Класс мяса'), series: [{ value: (m) => m.meatQuality }], format: (v) => gradeText(v) },
];

/**
 * A pencil look for the chart lines: the stroke wobbles a little (displaced by fine noise) and its graphite is
 * grainy (speckled with transparent holes), in grey.
 */
const PENCIL_DEFS =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  // two light passes: the line drawn twice, each wobbling differently and a hair apart, each faint
  '<filter id="stats-pencil" x="-5%" y="-20%" width="110%" height="140%">' +
  '<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="3" result="w1"/>' +
  '<feDisplacementMap in="SourceGraphic" in2="w1" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="d1"/>' +
  '<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="21" result="w2"/>' +
  '<feDisplacementMap in="SourceGraphic" in2="w2" scale="1.8" xChannelSelector="G" yChannelSelector="R" result="d2"/>' +
  '<feOffset in="d2" dx="0.5" dy="0.4" result="o2"/>' +
  '<feComponentTransfer in="d1" result="f1"><feFuncA type="linear" slope="0.6"/></feComponentTransfer>' +
  '<feComponentTransfer in="o2" result="f2"><feFuncA type="linear" slope="0.6"/></feComponentTransfer>' +
  '<feMerge><feMergeNode in="f1"/><feMergeNode in="f2"/></feMerge>' +
  '</filter></defs></svg>';

const W = 196;
const H = 74;
const PAD = { left: 30, right: 8, top: 6, bottom: 14 };

type Row = { m: MonthStats; now: boolean };
type Point = { i: number; v: number; now: boolean };

/**
 * The farm's monthly statistics: a small chart for each figure (the month in progress, if any, is the
 * last point, joined by a paler line), with a hover readout.
 * Size shows cows (solid) and bulls (dotted) on one chart. Used by the notebook's Farm stats tab and by
 * the end-of-game screen.
 */
export class StatsView {
  readonly el: HTMLElement;

  constructor(private readonly opts: StatsViewOptions) {
    this.el = document.createElement('div');
    this.el.className = 'stats';
    this.el.addEventListener('pointermove', (e) => this.hover(e));
    this.el.addEventListener('pointerleave', () => this.el.querySelectorAll('.stats__chart').forEach((c) => this.clearHover(c as HTMLElement)));
  }

  /** The months shown: those written down, then the one in progress. */
  private months(): Row[] {
    const rows = this.opts.history().map((m) => ({ m, now: false }));
    const current = this.opts.current();
    if (current) rows.push({ m: current, now: true });
    return rows;
  }

  render(): void {
    const rows = this.months();
    const charts = STATS.map((s) => this.chart(s, rows)).join('');
    this.el.innerHTML =
      `<div class="stats__grid">${charts}</div>` +
      PENCIL_DEFS;
  }

  /** One small line chart (one or two lines; with two, a legend names them). */
  private chart(s: Stat, rows: Row[]): string {
    const lines = s.series.map((ser) => {
      const points = rows.map((r, i) => ({ i, v: ser.value(r.m), now: r.now }));
      const known = points.filter((p): p is Point => p.v !== null);
      return { ser, points, known };
    });
    const multi = lines.length > 1;
    const latestOf = (known: Point[]) => (known.length ? s.format(known[known.length - 1].v) : '–');
    const legend = multi
      ? `<div class="stats__note stats__legend">` +
        lines.map((l) => `<span><svg width="18" height="6"><line class="stats__line is-${l.ser.style}" x1="2" x2="16" y1="3" y2="3"/></svg>${l.ser.name} ${esc(latestOf(l.known))}</span>`).join('') +
        `</div>`
      : '';
    const head = `<div class="stats__head"><b>${s.title}</b><span class="stats__latest">${multi ? '' : esc(latestOf(lines[0].known))}</span></div>`;
    const note = `${s.note ? `<div class="stats__note">${s.note}</div>` : ''}${legend}`;
    const all = lines.flatMap((l) => l.known);
    if (!all.length) return `<div class="stats__chart">${head}${note}<div class="stats__empty">${L('No data yet', 'Пока нет данных')}</div></div>`;

    let lo = Math.min(...all.map((p) => p.v));
    let hi = Math.max(...all.map((p) => p.v));
    if (hi - lo < 1e-9) [lo, hi] = [lo - (Math.abs(lo) * 0.1 || 1), hi + (Math.abs(hi) * 0.1 || 1)];
    // room on the left for the longer of the two value labels (about 5 px a character at 9 px), so they stay inside
    const left = Math.max(20, Math.ceil(Math.max(s.format(hi).length, s.format(lo).length) * 5.1) + 6);
    const n = Math.max(1, rows.length - 1);
    const x = (i: number) => left + (rows.length === 1 ? (W - left - PAD.right) / 2 : (i / n) * (W - left - PAD.right));
    const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);
    const path = (ps: { i: number; v: number }[]) => ps.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');

    const drawn = lines
      .map(({ ser, known }) => {
        const style = ser.style ?? 'solid';
        const done = known.filter((p) => !p.now);
        const solid = done.length > 1 ? `<path class="stats__line is-${style}" d="${path(done)}"/>` : '';
        const nowPoint = known.find((p) => p.now);
        const prev = done[done.length - 1];
        const paler = nowPoint && prev ? `<path class="stats__line is-${style} is-now" d="${path([prev, nowPoint])}"/>` : '';
        // A lone point gets a dot so it shows.
        const dots = known.length === 1 || (nowPoint && !prev) ? known.map((p) => `<circle class="stats__dot" cx="${x(p.i)}" cy="${y(p.v)}" r="3"/>`).join('') : '';
        return solid + paler + dots;
      })
      .join('');
    // year ticks: a mark where each farm year begins, labelled (every few years when there are many, so they don't crowd)
    const yearOf = (r: Row) => Number(/(?:Year|[Гг]од) (\d+)/.exec(this.opts.monthLabel(r.m.month).long)?.[1] ?? 0);
    const starts: { i: number; year: number }[] = [];
    rows.forEach((r, i) => {
      const yr = yearOf(r);
      if (i === 0 || yr !== yearOf(rows[i - 1])) starts.push({ i, year: yr });
    });
    const span = W - PAD.right - left;
    const step = Math.max(1, Math.ceil(starts.length / Math.max(1, Math.floor(span / 24))));
    const yearTicks = starts
      .map(({ i, year }, k) => {
        const tx = x(i);
        const mark = `<line class="stats__axis" x1="${tx}" x2="${tx}" y1="${H - PAD.bottom}" y2="${H - PAD.bottom + 3}"/>`;
        const label = (starts.length - 1 - k) % step === 0 && tx + 8 <= W ? `<text class="stats__tick" x="${tx}" y="${H - 2}" text-anchor="${i === 0 ? 'start' : 'middle'}">${L('Y', 'Г')}${year}</text>` : '';
        return mark + label;
      })
      .join('');
    const svg =
      `<svg class="stats__svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      `<line class="stats__axis" x1="${left}" x2="${W - PAD.right}" y1="${H - PAD.bottom}" y2="${H - PAD.bottom}"/>` +
      `<text class="stats__tick" x="${left - 4}" y="${y(hi) + 3}" text-anchor="end">${esc(s.format(hi))}</text>` +
      `<text class="stats__tick" x="${left - 4}" y="${y(lo) + 3}" text-anchor="end">${esc(s.format(lo))}</text>` +
      yearTicks +
      drawn +
      `<line class="stats__cross" y1="${PAD.top}" y2="${H - PAD.bottom}" x1="-10" x2="-10"/>` +
      lines.map(() => `<circle class="stats__hoverdot" r="4" cx="-10" cy="-10"/>`).join('') +
      `</svg>`;
    // what the hover layer needs: each month's position, each line's height and the readout
    const data = rows.map((r, i) => {
      const when = r.now ? `${this.opts.monthLabel(r.m.month).short} ${L('(so far)', '(пока)')}` : this.opts.monthLabel(r.m.month).long;
      const values = lines.map((l) => l.points[i].v);
      const read = lines
        .map((l, k) => `${multi ? `${l.ser.name} ` : ''}${values[k] === null ? L('no data', 'нет данных') : s.format(values[k]!)}`)
        .join(', ');
      return { x: x(i), ys: values.map((v) => (v === null ? null : y(v))), text: `${when}: ${read}` };
    });
    return `<div class="stats__chart" data-points='${esc(JSON.stringify(data))}'>${head}${note}${svg}<div class="stats__tip"></div></div>`;
  }

  /** Crosshair and readout at the month nearest the pointer. */
  private hover(e: PointerEvent): void {
    const chart = (e.target as Element).closest<HTMLElement>('.stats__chart');
    this.el.querySelectorAll<HTMLElement>('.stats__chart').forEach((c) => c !== chart && this.clearHover(c));
    const svg = chart?.querySelector<SVGSVGElement>('svg.stats__svg');
    if (!chart || !svg || !chart.dataset.points) return;
    const data = JSON.parse(chart.dataset.points) as { x: number; ys: (number | null)[]; text: string }[];
    const box = svg.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const near = data.reduce((best, d) => (Math.abs(d.x - px) < Math.abs(best.x - px) ? d : best), data[0]);
    const cross = svg.querySelector<SVGLineElement>('.stats__cross')!;
    cross.setAttribute('x1', String(near.x));
    cross.setAttribute('x2', String(near.x));
    svg.querySelectorAll<SVGCircleElement>('.stats__hoverdot').forEach((dot, k) => {
      const yv = near.ys[k];
      dot.setAttribute('cx', String(yv === null || yv === undefined ? -10 : near.x));
      dot.setAttribute('cy', String(yv ?? -10));
    });
    const tip = chart.querySelector<HTMLElement>('.stats__tip')!;
    tip.textContent = near.text;
    chart.classList.add('is-hover');
  }

  private clearHover(chart: HTMLElement): void {
    chart.querySelector('.stats__cross')?.setAttribute('x1', '-10');
    chart.querySelector('.stats__cross')?.setAttribute('x2', '-10');
    chart.querySelectorAll('.stats__hoverdot').forEach((d) => d.setAttribute('cx', '-10'));
    chart.classList.remove('is-hover');
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
