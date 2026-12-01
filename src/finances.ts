import { monthOfDay } from './calendar';
import { L } from './lang';

/**
 * The farm's books: every coin earned or spent, with what it was for, so the
 * notebook's Finances tab can show how each month went.
 */
export type MoneyCategory =
  | 'milk'
  | 'meat'
  | 'events'
  | 'hay'
  | 'animals'
  | 'sequencing'
  | 'wages'
  | 'rent'
  | 'papers'
  | 'other';

export interface MoneyCategoryInfo {
  readonly key: MoneyCategory;
  readonly label: string;
  readonly color: string;
}

/** In the order shown: income first, then spending; "events" and "other" can go either way. */
export const MONEY_CATEGORIES: readonly MoneyCategoryInfo[] = [
  { key: 'milk', label: L('Milk sales', 'Продажа молока'), color: '#4675af' },
  { key: 'meat', label: L('Meat sales', 'Продажа мяса'), color: '#b35a4f' },
  { key: 'events', label: L('Events (prizes, fees)', 'События (призы, взносы)'), color: '#c89e51' },
  { key: 'hay', label: L('Hay', 'Сено'), color: '#598745' },
  { key: 'animals', label: L('Buying animals', 'Покупка животных'), color: '#c57797' },
  { key: 'sequencing', label: L('Sequencing', 'Секвенирование'), color: '#6d63ad' },
  { key: 'wages', label: L('Workers & analyst', 'Работники и аналитик'), color: '#c0754f' },
  { key: 'rent', label: L('Rent', 'Аренда'), color: '#379776' },
  { key: 'papers', label: L('Papers', 'Статьи'), color: '#a89e8c' },
  { key: 'other', label: L('Other', 'Прочее'), color: '#cdc4b2' },
];

/** Coins in and out, summed per calendar month (numbered from 1, see monthOfDay) and category. */
export class Ledger {
  /** month → category → net coins (income positive, spending negative). */
  private readonly months = new Map<number, Map<MoneyCategory, number>>();
  private readonly listeners: (() => void)[] = [];

  record(day: number, category: MoneyCategory, amount: number): void {
    if (!amount) return;
    const n = monthOfDay(day);
    let m = this.months.get(n);
    if (!m) this.months.set(n, (m = new Map()));
    m.set(category, (m.get(category) ?? 0) + amount);
    for (const l of this.listeners) l();
  }

  /** Net coins of one category in one month. */
  amount(month: number, category: MoneyCategory): number {
    return this.months.get(month)?.get(category) ?? 0;
  }

  /** Plain data for a saved game: [month, category, amount] triples. */
  export(): [number, MoneyCategory, number][] {
    return [...this.months].flatMap(([w, m]) => [...m].map(([c, v]) => [w, c, v] as [number, MoneyCategory, number]));
  }

  import(rows: readonly [number, MoneyCategory, number][]): void {
    this.months.clear();
    for (const [w, c, v] of rows) {
      let m = this.months.get(w);
      if (!m) this.months.set(w, (m = new Map()));
      m.set(c, v);
    }
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }
}
