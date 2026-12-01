/**
 * DEBUG ONLY — loaded by the dev server, never included in production builds.
 *  - Click an animal to see its hidden genotype, locus roles and phenotype.
 *  - Keys 1 / 2 / 3 set game speed to ×1 / ×10 / ×50 (to test pregnancy and growth).
 *  - The console shows the seed and the full genetic architecture.
 */
import Phaser from 'phaser';
import { DAY_MS, GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH, STARVATION_MS } from '../config';
import type { GeneticArchitecture } from '../genetics/architecture';
import { NUM_LOCI } from '../genetics/genome';
import { TRAITS } from '../genetics/traits';
import { Animal } from '../objects/Animal';
import { ANIMAL_ADDED, ANIMAL_REMOVED, type GameScene } from '../scenes/GameScene';

const PAD = 12;
const COL = 3; // characters per locus column
const SPEEDS = { ONE: 1, TWO: 10, THREE: 50 } as const;

export class DebugTools {
  private readonly panel: GenotypePanel;
  private readonly speedText: Phaser.GameObjects.Text;

  constructor(scene: GameScene, arch: GeneticArchitecture, seed: number) {
    const panel = (this.panel = new GenotypePanel(scene, arch, seed));

    const attach = (a: Animal) => a.on('tap', () => (panel.selected === a ? panel.hide() : panel.show(a)));
    scene.herd.forEach(attach);
    scene.events.on(ANIMAL_ADDED, attach);
    scene.events.on(ANIMAL_REMOVED, (a: Animal) => panel.selected === a && panel.hide());
    scene.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!over.some((o) => o instanceof Animal)) panel.hide();
    });

    this.speedText = scene.add
      .text(GAME_WIDTH - 8, GAME_HEIGHT - 6, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#ffffff',
        backgroundColor: '#00000088',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(1, 1)
      .setDepth(HUD_DEPTH + 5);
    // Extra-fast speeds for testing (the top-bar buttons go up to ×8).
    for (const [key, s] of Object.entries(SPEEDS)) scene.input.keyboard?.on(`keydown-${key}`, () => scene.setGameSpeed(s));
    // Cheat for testing: M = +1,000,000 coins (works while paused too).
    scene.input.keyboard?.on('keydown-C', () => scene.addCoins(1_000_000));
    // E: start a yearly event now · J: jump 30 days ahead (to test rent and events).
    scene.input.keyboard?.on('keydown-E', () => scene.debugStartEvent());
    scene.input.keyboard?.on('keydown-J', () => scene.debugSkipDays(30));
    // G: preview the championship show (win → loss → final lost; nothing changes in the game).
    scene.input.keyboard?.on('keydown-G', () => scene.debugShowdown());
    // W: wake the rooster on the lab's roof
    scene.input.keyboard?.on('keydown-W', () => scene.debugWakeRooster());
    this.speedText.setText('DEBUG 1/2/3: speed ×1/×10/×50 · C: +1M coins · E: event now · J: +30 days · G: championship preview · W: wake rooster');

    console.info(`[debug] genetics seed ${seed} — reload with ?seed=${seed} to reproduce`);
    console.table(
      arch.loci.map((l, i) => ({
        locus: i + 1,
        trait: l.trait ?? 'neutral',
        ...Object.fromEntries(Object.entries(l.effects).map(([b, e]) => [b, Number(e.toFixed(2))])),
      })),
    );
  }

  update(): void {
    this.panel.update();
  }
}

/** Shows one animal's genotype and phenotype. */
class GenotypePanel {
  private readonly container: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly text: Phaser.GameObjects.Text;
  private readonly marker: Phaser.GameObjects.Ellipse;
  private animal: Animal | null = null;
  private lastRefresh = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly arch: GeneticArchitecture,
    private readonly seed: number,
  ) {
    this.bg = scene.add.rectangle(0, 0, 10, 10, 0x101820, 0.88).setOrigin(0).setStrokeStyle(2, 0xffd34d);
    this.text = scene.add.text(PAD, PAD, '', {
      fontFamily: 'Consolas, "DejaVu Sans Mono", monospace',
      fontSize: '13px',
      color: '#e8f0ff',
      lineSpacing: 3,
    });
    this.container = scene.add.container(12, 0, [this.bg, this.text]).setDepth(HUD_DEPTH + 5).setVisible(false);
    this.marker = scene.add.ellipse(0, 0, 56, 18).setStrokeStyle(3, 0xffd34d).setVisible(false);
  }

  get selected(): Animal | null {
    return this.animal;
  }

  show(a: Animal): void {
    this.animal = a;
    this.marker.setVisible(true);
    this.container.setVisible(true);
    this.refresh();
    this.update();
  }

  hide(): void {
    this.animal = null;
    this.container.setVisible(false);
    this.marker.setVisible(false);
  }

  update(): void {
    const a = this.animal;
    if (!a) return;
    this.marker
      .setPosition(a.x, a.y - 2)
      .setDepth(a.depth - 1)
      .setSize(a.displayWidth * 0.95, a.displayWidth * 0.3);
    // Countdowns change, so refresh the text a few times a second.
    if (performance.now() - this.lastRefresh > 250) this.refresh();
  }

  private refresh(): void {
    if (!this.animal) return;
    this.lastRefresh = performance.now();
    this.text.setText(this.describe(this.animal));
    this.bg.setSize(this.text.width + PAD * 2, this.text.height + PAD * 2);
    this.container.setY(GAME_HEIGHT - 12 - this.bg.height);
  }

  private describe(a: Animal): string {
    const col = (s: string | number) => String(s).padStart(COL);
    const loci = [...Array(NUM_LOCI).keys()];
    const [c1, c2] = a.genotype;
    const ROLE_TAG: Record<string, string> = { 'coat-pigment': 'Cp', 'coat-spotting': 'Cs', 'coat-white': 'Cw', lethal: 'L', neutral: '·' };
    const abbr = (i: number) => {
      const l = this.arch.loci[i];
      return l.role === 'additive' ? (TRAITS.find((t) => t.id === l.trait)?.abbr ?? '?') : ROLE_TAG[l.role];
    };
    const mendel = (role: string, label: string) =>
      this.arch.loci
        .flatMap((l, i) => (l.role === role ? [i] : []))
        .map((i) => `${label}${role === 'lethal' ? ` (${i + 1})` : ''} ${this.arch.allelesAt(i, a.genotype).join('/')}`)
        .join(' · ');
    const mmss = (ms: number) => {
      const s = Math.max(0, Math.ceil(ms / 1000));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };

    const status: string[] = [
      a.sex,
      `age ${a.ageDays}/${Math.floor(a.lifespanMs / DAY_MS)} d${a.dyingProgress !== null ? ' (DYING)' : ''}`,
      `satiety ${Math.round(a.satiety)}%${a.isEating ? ' (eating)' : ''}`,
    ];
    if (a.hungerState === 'starving') status.push(`STARVING, dies in ${mmss(a.starvationProgress >= 1 ? 0 : (1 - a.starvationProgress) * STARVATION_MS)}`);
    if (!a.isAdult) status.push(`calf, adult in ${mmss(a.growthRemainingMs)}`);
    if (a.pregnancy) status.push(`pregnant by #${a.pregnancy.sire.id}, due in ${mmss(a.pregnancy.remainingMs)}`);
    if (a.area === 'corral') status.push('in corral');
    const parents = a.parents
      ? `mother #${a.parents.mother} (chr 1) × father #${a.parents.father} (chr 2)`
      : 'founder';
    const mutations = !a.parents
      ? '–'
      : a.parents.mutations.length === 0
        ? 'none'
        : a.parents.mutations.map((m) => `chr ${m.chromosome + 1} locus ${m.locus + 1} ${m.from}→${m.to}`).join(', ');

    const lines = [
      `DEBUG  ${a.kindLabel}${a.nickname ? ` "${a.nickname}"` : ''}   seed ${this.seed}`,
      status.join(' · '),
      `Parents: ${parents}`,
      `Mutations: ${mutations}`,
      '',
      'Locus ' + loci.map((i) => col(i + 1)).join(''),
      'Chr 1 ' + c1.map(col).join(''),
      'Chr 2 ' + c2.map(col).join(''),
      'Trait ' + loci.map((i) => col(abbr(i))).join(''),
      '      Cp/Cs/Cw=coat pigment/spotting/white  L=lethal  ' +
        TRAITS.filter((t) => t.kind === 'quantitative').map((t) => `${t.abbr}=${t.short.toLowerCase()}`).join(' ') +
        '  ·=neutral',
      'Alleles: ' +
        [mendel('coat-pigment', 'pigment'), mendel('coat-spotting', 'spotting'), mendel('coat-white', 'white'), mendel('lethal', 'lethal')].join(
          ' · ',
        ),
      '',
    ];

    for (const t of TRAITS) {
      if (t.kind === 'mendelian') {
        lines.push(`${(t.label + ':').padEnd(15)}${String(a.phenotype[t.id]).padEnd(36)}(Mendelian)`);
        continue;
      }
      const score = this.arch.score(t.id, a.genotype);
      const z = this.arch.zScore(t.id, score);
      const value = a.phenotype[t.id];
      let shown =
        t.id === 'milkInterval'
          ? `every ${(a.phenotype.milkInterval / 1000).toFixed(0)} s`
          : typeof value === 'number'
            ? `${Math.abs(value) < 10 ? value.toFixed(2) : Math.round(value)}${t.kind === 'quantitative' ? ' ' + t.unit : ''}`
            : String(value);
      if (t.id.startsWith('milk') && a.sex === 'male') shown += ' (bull: not expressed)';
      // Genetic value: what the genes alone give (average environment).
      const g = this.arch.express(a.genotype)[t.id] as number;
      const gShown = t.id === 'milkInterval' ? `${(g / 1000).toFixed(0)} s` : Math.abs(g) < 10 ? g.toFixed(2) : String(Math.round(g));
      lines.push(`${(t.label + ':').padEnd(15)}${shown.padEnd(36)}genetic ${gShown.padStart(6)}  score ${score.toFixed(2).padStart(6)} (z ${z >= 0 ? '+' : ''}${z.toFixed(1)}, best +${this.arch.bestZ(t.id).toFixed(1)})`);
    }
    return lines.join('\n');
  }
}
