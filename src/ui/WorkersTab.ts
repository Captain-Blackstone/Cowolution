import Phaser from 'phaser';
import { ANALYST_SALARY, FEEDING_SALARY_EXTRA, FEEDING_UPGRADE_PRICE, MAX_WORKERS, RECORDS_SALARY_EXTRA, RECORDS_UPGRADE_PRICE, WORKER_SALARY } from '../config';
import { HOTKEYS } from '../hotkeys';
import { TOUCH } from '../touch';
import { L, plural } from '../lang';
import { MARKET_FONT, marketButton, type MarketPage, type PageArea } from './marketKit';

export interface WorkerInfo {
  readonly id: number;
  readonly name: string;
  readonly keepsRecords: boolean;
  /** Learned to feed (auto-feeding). */
  readonly feeds: boolean;
  /** Monthly pay. */
  readonly salary: number;
}

export interface WorkersTabOptions {
  workers(): readonly WorkerInfo[];
  /** e.g. "1 May (in 12 days)". */
  nextPayday(): string;
  /** Coins due now when hiring (the rest of this month's pay). */
  hiringCost(): number;
  onHire(): boolean;
  onTeachRecords(workerId: number): boolean;
  onTeachFeeding(workerId: number): boolean;
  onFire(workerId: number): void;
  /** The hired data analyst's name, or null. */
  analyst(): string | null;
  /** Coins due now when hiring the analyst (the rest of this month's pay). */
  analystHiringCost(): number;
  onHireAnalyst(): boolean;
  onFireAnalyst(): void;
}

/** One job on offer: icon, title, description, a Hire button and a note under it. */
export interface OfferCard {
  hire: Phaser.GameObjects.Text;
  fire: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
}

interface Row {
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  /** After the name of a collector taught to feed: how to mark her feeding spots. */
  feedHint: Phaser.GameObjects.Text;
  info: Phaser.GameObjects.Text;
  teach: Phaser.GameObjects.Text;
  /** Teach feeding (auto-feeding), under the record-keeping button. */
  teachFeed: Phaser.GameObjects.Text;
  fire: Phaser.GameObjects.Text;
  workerId: number | null;
}

/** Market page for hiring milk collectors (paid monthly) and upgrading them, and a data analyst. */
export class WorkersTab implements MarketPage {
  readonly layer: Phaser.GameObjects.Container;
  readonly hint = L('Salaries are paid on the 1st of every month. Workers you can\'t pay leave.', 'Зарплату платят 1-го числа каждого месяца. Кому не заплатите — уйдёт.');
  private readonly hire: Phaser.GameObjects.Text;
  private readonly hireNote: Phaser.GameObjects.Text;
  private readonly analystCard: OfferCard;
  private readonly rows: Row[] = [];
  private readonly payday: Phaser.GameObjects.Text;
  private readonly empty: Phaser.GameObjects.Text;

  /** The analyst's Hire button (for the tutorial's spotlight). */
  get analystHire(): Phaser.GameObjects.Text {
    return this.analystCard.hire;
  }

  /** The milk collector card's Hire button (for the tutorial). */
  get collectorHire(): Phaser.GameObjects.Text {
    return this.hire;
  }

  /** The first hired worker's Teach feeding button (for the tutorial). */
  get firstTeachFeed(): Phaser.GameObjects.Text {
    return this.rows[0].teachFeed;
  }

  constructor(
    scene: Phaser.Scene,
    area: PageArea,
    private readonly opts: WorkersTabOptions,
  ) {
    const items: Phaser.GameObjects.GameObject[] = [];
    const { x, y, width } = area;

    // The jobs on offer, side by side.
    const cardW = (width - 12) / 2;
    const collector = this.offerCard(
      scene,
      items,
      x,
      y + 4,
      cardW,
      L('Milk collector', 'Доярка'),
      L(
        `Walks around the pasture and collects milk cartons for you. ${WORKER_SALARY} coins a month. Can learn record keeping and feeding.`,
        `Обходит пастбище и собирает для вас молоко. ${WORKER_SALARY} ${plural(WORKER_SALARY, 'монета', 'монеты', 'монет')} в месяц. Может научиться вести записи и кормить коров.`,
      ),
      () => this.doHire(),
    );
    const analyst = this.offerCard(
      scene,
      items,
      x + cardW + 12,
      y + 4,
      cardW,
      L('Data analyst', 'Аналитик'),
      L(
        `Works in the analyst's office by the DNA lab: stillborn analysis and association plots. ${ANALYST_SALARY} coins a month. One is enough.`,
        `Работает в кабинете аналитика у ДНК-лаборатории: разбор выкидышей и графики ассоциаций. ${ANALYST_SALARY} ${plural(ANALYST_SALARY, 'монета', 'монеты', 'монет')} в месяц. Хватит одного.`,
      ),
      () => this.doHireAnalyst(),
      0xd4d3c9,
      () => this.doFireAnalyst(),
    );
    this.hire = collector.hire;
    this.hireNote = collector.note;
    this.analystCard = analyst;

    // Hired workers.
    const listY = y + 164;
    items.push(scene.add.text(x, listY, L('Your workers', 'Ваши работники'), { fontFamily: MARKET_FONT, fontSize: '16px', color: '#3e3632', fontStyle: 'bold' }));
    this.empty = scene.add.text(x + 4, listY + 30, L('Nobody hired yet.', 'Пока никого не наняли.'), { fontFamily: MARKET_FONT, fontSize: '14px', color: '#8b8069' });
    items.push(this.empty);
    for (let i = 0; i < MAX_WORKERS; i++) {
      const ry = listY + 26 + i * 58;
      const row: Row = {
        bg: scene.add.rectangle(x, ry, width, 52, 0xfaf6ed).setOrigin(0).setStrokeStyle(2, 0xcac4b9),
        icon: scene.add.image(x + 26, ry + 26, 'worker').setScale(1),
        name: scene.add.text(x + 50, ry + 7, '', { fontFamily: MARKET_FONT, fontSize: '16px', color: '#3e3733', fontStyle: 'bold' }),
        feedHint: scene.add.text(x + 50, ry + 10, '', { fontFamily: MARKET_FONT, fontSize: '12px', color: '#7a6450', fontStyle: 'italic' }),
        info: scene.add.text(x + 50, ry + 29, '', { fontFamily: MARKET_FONT, fontSize: '13px', color: '#514843' }),
        teach: marketButton(
          scene,
          x + width - 90,
          ry + 13,
          L(` Teach record keeping (${RECORDS_UPGRADE_PRICE}) `, ` Научить вести записи (${RECORDS_UPGRADE_PRICE}) `),
          () => this.doTeach(row),
          true,
        ).setOrigin(1, 0),
        teachFeed: marketButton(
          scene,
          x + width - 90,
          ry + 27,
          L(` Teach feeding (${FEEDING_UPGRADE_PRICE}) `, ` Научить кормить (${FEEDING_UPGRADE_PRICE}) `),
          () => this.doTeachFeeding(row),
          true,
        ).setOrigin(1, 0),
        fire: marketButton(scene, x + width - 12, ry + 13, L(' Fire ', ' Уволить '), () => row.workerId !== null && this.doFire(row)).setOrigin(1, 0),
        workerId: null,
      };
      // the two teach buttons one above the other, just left of Fire, with a gap (their labels' width differs between
      // languages); the info text wraps before them
      row.teach.setFontSize(12).setY(ry + 3).setX(row.fire.x - row.fire.displayWidth - 10);
      row.teachFeed.setFontSize(12).setY(ry + 27).setX(row.fire.x - row.fire.displayWidth - 10);
      row.info.setWordWrapWidth(row.teach.x - Math.max(row.teach.displayWidth, row.teachFeed.displayWidth) - 12 - (x + 50));
      this.rows.push(row);
      items.push(row.bg, row.icon, row.name, row.feedHint, row.info, row.teach, row.teachFeed, row.fire);
    }
    this.payday = scene.add.text(x, listY + 26 + MAX_WORKERS * 58 + 6, '', { fontFamily: MARKET_FONT, fontSize: '14px', color: '#3e3632' });
    items.push(this.payday);
    this.layer = scene.add.container(0, 0, items);
  }

  refresh(): void {
    const workers = this.opts.workers();
    const full = workers.length >= MAX_WORKERS;
    this.hire.setVisible(!full);
    const cost = this.opts.hiringCost();
    this.hireNote.setText(
      full
        ? L(`You have the maximum of ${MAX_WORKERS}.`, `У вас уже максимум: ${MAX_WORKERS}.`)
        : L(`Pay now for the rest of this month: ${cost} coins`, `Оплата сейчас за остаток месяца: ${cost} ${plural(cost, 'монета', 'монеты', 'монет')}`),
    );
    const analyst = this.opts.analyst();
    this.analystCard.hire.setVisible(!analyst);
    this.analystCard.fire.setVisible(!!analyst);
    this.analystCard.note.setText(
      analyst
        ? L(`${analyst} is hired ✓ · ${ANALYST_SALARY} coins/month`, `${analyst}: нанят ✓ · ${ANALYST_SALARY} монет/мес.`)
        : L(
            `Pay now for the rest of this month: ${this.opts.analystHiringCost()} coins`,
            `Оплата сейчас за остаток месяца: ${this.opts.analystHiringCost()} ${plural(this.opts.analystHiringCost(), 'монета', 'монеты', 'монет')}`,
          ),
    );
    this.empty.setVisible(workers.length === 0);
    this.rows.forEach((row, i) => {
      const w = workers[i];
      row.workerId = w?.id ?? null;
      for (const o of [row.bg, row.icon, row.name, row.info, row.fire]) o.setVisible(!!w);
      row.teach.setVisible(!!w && !w.keepsRecords);
      row.teachFeed.setVisible(!!w && !w.feeds);
      row.feedHint.setVisible(!!w && w.feeds);
      if (!w) return;
      row.name.setText(w.name);
      if (w.feeds) {
        // after her name, shrunk if needed to end before the buttons on the right
        row.feedHint
          .setText(L(
            TOUCH ? '— feeding spots: hay, then a long press on the pasture' : `— feeding spots: hay (${HOTKEYS.food.label}), then Shift+click the pasture`,
            TOUCH ? '— места кормёжки: сено, затем долгое нажатие на пастбище' : `— места кормёжки: сено (${HOTKEYS.food.label}), затем Shift+ЛКМ по пастбищу`,
          ))
          .setScale(1)
          .setX(row.name.x + row.name.width + 8);
        const right = (w.keepsRecords ? row.fire.x - row.fire.displayWidth : row.teach.x - row.teach.displayWidth) - 10;
        row.feedHint.setScale(Math.min(1, (right - row.feedHint.x) / Math.max(1, row.feedHint.width)));
      }
      const extras = [!w.keepsRecords ? L(`records +${RECORDS_SALARY_EXTRA}`, `записи +${RECORDS_SALARY_EXTRA}`) : '', !w.feeds ? L(`feeding +${FEEDING_SALARY_EXTRA}`, `кормление +${FEEDING_SALARY_EXTRA}`) : '']
        .filter(Boolean)
        .join(', ');
      row.info.setText(
        L(
          `Collects milk${w.keepsRecords ? ' · keeps records ✓' : ''}${w.feeds ? ' · feeds ✓' : ''} · ${w.salary} coins/month` + (extras ? ` (${extras})` : ''),
          `Собирает молоко${w.keepsRecords ? ' · ведёт записи ✓' : ''}${w.feeds ? ' · кормит ✓' : ''} · ${w.salary} монет/мес.` + (extras ? ` (${extras})` : ''),
        ),
      );
    });
    const total = workers.reduce((s, w) => s + w.salary, 0) + (analyst ? ANALYST_SALARY : 0);
    this.payday.setText(total
        ? L(
            `Next payday: ${this.opts.nextPayday()} · ${total} coins in total`,
            `Следующая выплата: ${this.opts.nextPayday()} · всего ${total} ${plural(total, 'монета', 'монеты', 'монет')}`,
          )
        : '');
  }

  private doHire(): void {
    this.refresh();
    if (!this.opts.onHire()) this.flash(this.hireNote, L('Not enough coins', 'Не хватает монет'));
    else this.refresh();
  }

  private doHireAnalyst(): void {
    this.refresh();
    if (!this.opts.onHireAnalyst()) this.flash(this.analystCard.note, L('Not enough coins', 'Не хватает монет'));
    else this.refresh();
  }

  private doFireAnalyst(): void {
    this.opts.onFireAnalyst();
    this.refresh();
  }

  private offerCard(
    scene: Phaser.Scene,
    items: Phaser.GameObjects.GameObject[],
    x: number,
    y: number,
    w: number,
    title: string,
    description: string,
    onHire: () => void,
    tint?: number,
    onFire?: () => void,
  ): OfferCard {
    const h = 150;
    // the analyst: their own painted picture when the art is loaded, else the worker tinted grey
    const analystArt = tint !== undefined && scene.textures.exists('worker-analyst');
    const icon = scene.add.image(x + 50, y + 54, analystArt ? 'worker-analyst' : 'worker').setScale(1.4);
    if (tint !== undefined && !analystArt) icon.setTint(tint);
    items.push(
      scene.add.rectangle(x, y, w, h, 0xfaf6ed).setOrigin(0).setStrokeStyle(2, 0xcac4b9),
      scene.add.rectangle(x + 12, y + 14, 76, 76, 0xfaf6ed).setOrigin(0),
      icon,
      scene.add.text(x + 100, y + 12, title, { fontFamily: MARKET_FONT, fontSize: '18px', color: '#3e3733', fontStyle: 'bold' }),
      scene.add.text(x + 100, y + 38, description, {
        fontFamily: MARKET_FONT,
        fontSize: '13px',
        color: '#514843',
        lineSpacing: 3,
        wordWrap: { width: w - 112 },
      }),
    );
    const hire = marketButton(scene, x + w - 12, y + h - 38, L(' Hire ', ' Нанять '), onHire, true).setOrigin(1, 0);
    const fire = marketButton(scene, x + w - 12, y + h - 38, L(' Fire ', ' Уволить '), () => onFire?.()).setOrigin(1, 0).setVisible(false);
    const note = scene.add.text(x + 12, y + h - 34, '', {
      fontFamily: MARKET_FONT,
      fontSize: '12px',
      color: '#514843',
      wordWrap: { width: w - 110 },
    });
    items.push(hire, fire, note);
    return { hire, fire, note };
  }

  private doTeach(row: Row): void {
    if (row.workerId === null) return;
    const ok = this.opts.onTeachRecords(row.workerId);
    this.refresh();
    if (!ok) this.flash(row.info, L('Not enough coins', 'Не хватает монет'));
  }

  private doTeachFeeding(row: Row): void {
    if (row.workerId === null) return;
    const ok = this.opts.onTeachFeeding(row.workerId);
    this.refresh();
    if (!ok) this.flash(row.info, L('Not enough coins', 'Не хватает монет'));
  }

  private doFire(row: Row): void {
    if (row.workerId !== null) this.opts.onFire(row.workerId);
    this.refresh();
  }

  /** Shows a red warning in place of a text for a moment. */
  private flash(text: Phaser.GameObjects.Text, message: string): void {
    text.setText(message).setColor('#b8422e');
    window.setTimeout(() => {
      text.setColor('#514843');
      this.refresh();
    }, 2000);
  }
}
