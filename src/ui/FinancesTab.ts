import { monthOfDay } from '../calendar';
import { L } from '../lang';
import { MONEY_CATEGORIES, type Ledger, type MoneyCategory } from '../finances';

export interface FinancesOptions {
  readonly ledger: Ledger;
  /** Today's day number (1 = the first day). */
  today(): number;
  /** Names of a bookkeeping month (see monthOfDay): short for the chart ("Apr"), long for the table ("April, Year 1"). */
  monthLabel(month: number): { short: string; long: string };
}

const CHART_W = 580;
const CHART_H = 190;
const PAD = { left: 46, right: 8, top: 10, bottom: 22 };

/**
 * Notebook tab "Finances": coins in and out, month by month. Each source of
 * income or spending can be switched on or off, to see how the farm does with
 * or without it (e.g. "do milk sales pay for the hay?").
 */
export class FinancesTab {
  readonly el: HTMLElement;
  private readonly shown = new Set<MoneyCategory>(MONEY_CATEGORIES.map((c) => c.key));
  private range = 12;
  private readonly chips: HTMLElement;
  private readonly summary: HTMLElement;
  private readonly chart: HTMLElement;
  private readonly table: HTMLElement;

  constructor(private readonly opts: FinancesOptions) {
    this.el = document.createElement('div');
    this.el.className = 'notebook__finances';
    this.el.innerHTML = `
      <div class="fin__bar">
        <span class="fin__chips"></span>
      </div>
      <div class="fin__bar fin__bar--small">
        <button type="button" data-all>${L('All', 'Все')}</button>
        <button type="button" data-none>${L('None', 'Ничего')}</button>
        <label>${L('Show', 'Показать')} <select data-range>
          <option value="6">${L('last 6 months', 'последние 6 месяцев')}</option>
          <option value="12" selected>${L('last 12 months', 'последние 12 месяцев')}</option>
          <option value="24">${L('last 24 months', 'последние 24 месяца')}</option>
        </select></label>
        <span class="fin__summary"></span>
      </div>
      <div class="fin__chart"></div>
      <div class="fin__table"></div>`;
    this.chips = this.el.querySelector('.fin__chips')!;
    this.summary = this.el.querySelector('.fin__summary')!;
    this.chart = this.el.querySelector('.fin__chart')!;
    this.table = this.el.querySelector('.fin__table')!;
    this.chips.innerHTML = MONEY_CATEGORIES.map(
      (c) =>
        `<label class="fin__chip" title="${L(`Count ${c.label.toLowerCase()} in the totals and the chart`, `Учитывать «${c.label}» в итогах и на графике`)}">` +
        `<input type="checkbox" data-cat="${c.key}" checked /><i style="background:${c.color}"></i>${c.label}</label>`,
    ).join('');
    this.chips.addEventListener('change', (e) => {
      const box = e.target as HTMLInputElement;
      const key = box.dataset.cat as MoneyCategory;
      if (box.checked) this.shown.add(key);
      else this.shown.delete(key);
      this.render();
    });
    this.el.querySelector('[data-all]')!.addEventListener('click', () => this.setAll(true));
    this.el.querySelector('[data-none]')!.addEventListener('click', () => this.setAll(false));
    this.el.querySelector<HTMLSelectElement>('[data-range]')!.addEventListener('change', (e) => {
      this.range = Number((e.target as HTMLSelectElement).value);
      this.render();
    });
  }

  private setAll(on: boolean): void {
    for (const c of MONEY_CATEGORIES) {
      if (on) this.shown.add(c.key);
      else this.shown.delete(c.key);
    }
    this.chips.querySelectorAll<HTMLInputElement>('[data-cat]').forEach((b) => (b.checked = on));
    this.render();
  }

  render(): void {
    const ledger = this.opts.ledger;
    const now = monthOfDay(this.opts.today());
    const first = Math.max(1, now - this.range + 1);
    const months = Array.from({ length: now - first + 1 }, (_, i) => first + i);
    const cats = MONEY_CATEGORIES.filter((c) => this.shown.has(c.key));

    // Per month: income (positive amounts) and spending (negative), from the categories switched on.
    const rows = months.map((w) => {
      const parts = cats.map((c) => ({ c, v: ledger.amount(w, c.key) })).filter((p) => p.v !== 0);
      const income = parts.filter((p) => p.v > 0).reduce((t, p) => t + p.v, 0);
      const spending = parts.filter((p) => p.v < 0).reduce((t, p) => t + p.v, 0);
      return { w, parts, income, spending, net: income + spending };
    });

    // Summary: last full month, and the average over the full months shown.
    const full = rows.filter((r) => r.w < now);
    const last = full[full.length - 1];
    const avg = full.length ? full.reduce((t, r) => t + r.net, 0) / full.length : null;
    const current = rows[rows.length - 1];
    this.summary.innerHTML =
      `${L('This month so far', 'В этом месяце пока')} <b class="${cls(current.net)}">${signed(current.net)}</b>` +
      (last ? ` · ${L('last month', 'прошлый месяц')} <b class="${cls(last.net)}">${signed(last.net)}</b>` : '') +
      (avg !== null ? ` · ${L('average', 'в среднем')} <b class="${cls(avg)}">${signed(Math.round(avg))}</b>${L('/month', '/мес.')}` : '');

    this.chart.innerHTML = cats.length ? this.chartSvg(rows, now) : `<p class="notebook__empty">${L('Tick at least one source above.', 'Отметьте выше хотя бы одну статью.')}</p>`;

    const breakdown = (r: (typeof rows)[number]) =>
      r.parts.length ? r.parts.map((p) => `${p.c.label}: ${signed(p.v)}`).join('\n') : L('Nothing', 'Ничего');
    this.table.innerHTML = `
      <table class="workers__table fin__rows">
        <thead><tr><th>${L('Month', 'Месяц')}</th><th>${L('Income', 'Доход')}</th><th>${L('Spending', 'Расход')}</th><th>${L('Net', 'Итог')}</th></tr></thead>
        <tbody>${[...rows]
          .reverse()
          .map(
            (r) => `<tr title="${breakdown(r)}"><td class="workers__cow">${this.opts.monthLabel(r.w).long}${r.w === now ? L(' (so far)', ' (пока)') : ''}</td>
              <td class="fin__pos">${r.income ? `+${r.income}` : '0'}</td>
              <td class="fin__neg">${r.spending ? `−${-r.spending}` : '0'}</td><td class="${cls(r.net)}"><b>${signed(r.net)}</b></td></tr>`,
          )
          .join('')}</tbody>
      </table>
      <p class="fin__hint">${L('Hover a month (bar or row) to see each source. Untick a source to see how the farm does without it.', 'Наведите на месяц (столбец или строку), чтобы увидеть каждую статью. Снимите галочку, чтобы увидеть, как ферма живёт без неё.')}</p>`;
  }

  private chartSvg(rows: { w: number; parts: { c: (typeof MONEY_CATEGORIES)[number]; v: number }[]; income: number; spending: number; net: number }[], now: number): string {
    const hi = Math.max(10, ...rows.map((r) => r.income));
    const lo = Math.min(-10, ...rows.map((r) => r.spending));
    const iw = CHART_W - PAD.left - PAD.right;
    const ih = CHART_H - PAD.top - PAD.bottom;
    const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * ih;
    const slot = iw / Math.max(rows.length, 1);
    const bw = Math.min(40, slot * 0.7);
    let s = '';
    // Grid: zero line plus a few round levels.
    const step = niceStep((hi - lo) / 4);
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      s += `<line x1="${PAD.left}" x2="${CHART_W - PAD.right}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'fin__zero' : 'fin__grid'}"/>`;
      s += `<text x="${PAD.left - 4}" y="${y(v) + 3}" text-anchor="end" class="fin__tick">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}</text>`;
    }
    const netPts: string[] = [];
    let dots = '';
    rows.forEach((r, i) => {
      const cx = PAD.left + slot * (i + 0.5);
      const x = cx - bw / 2;
      let up = 0;
      let down = 0;
      for (const p of r.parts) {
        const [a, b] = p.v > 0 ? [up, (up += p.v)] : [down, (down += p.v)];
        const top = y(Math.max(a, b));
        const h = Math.abs(y(a) - y(b));
        s += `<rect x="${x}" y="${top}" width="${bw}" height="${Math.max(h, 0.5)}" fill="${p.c.color}"${r.w === now ? ' fill-opacity="0.55"' : ''}><title>${this.opts.monthLabel(r.w).long} · ${p.c.label}: ${signed(p.v)}</title></rect>`;
      }
      netPts.push(`${cx},${y(r.net)}`);
      dots += `<circle cx="${cx}" cy="${y(r.net)}" r="3.5" class="fin__net"><title>${this.opts.monthLabel(r.w).long}: ${L('net', 'итог')} ${signed(r.net)}</title></circle>`;
      s += `<text x="${cx}" y="${CHART_H - 6}" text-anchor="middle" class="fin__tick">${this.opts.monthLabel(r.w).short}</text>`;
    });
    if (netPts.length > 1) s += `<polyline points="${netPts.join(' ')}" class="fin__netline"/>`;
    s += dots;
    return `<svg width="${CHART_W}" height="${CHART_H}" class="fin__svg">${s}</svg>`;
  }
}

function signed(v: number): string {
  return v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0';
}

function cls(v: number): string {
  return v > 0 ? 'fin__pos' : v < 0 ? 'fin__neg' : '';
}

/** A round grid step (1, 2, 5 × 10ⁿ) near `raw`. */
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
