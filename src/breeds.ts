import { L } from './lang';
import { HERITABILITY, type CoatColor, type Phenotype } from './genetics/traits';

/**
 * Real Russian (and Soviet) cattle breeds for the animals on the market. An animal's breed hints at what it is good
 * at: it is picked from its strongest traits (size, meat quality, milk rate, milk fat) as its GENES set them (with
 * average luck), so a "Yaroslavl" cow carries genes for rich milk and passes them on, and a "Kalmyk" bull genes for good
 * meat.
 */
type Strength = 'size' | 'meat' | 'milkRate' | 'milkFat';

interface Breed {
  readonly name: string;
  /** The name before a masculine noun (Russian: 'Холмогорский бык'; English: the same as name). */
  readonly male: string;
  /** What it is known for (shown under the name). */
  readonly known: string;
  /** The strengths it stands for: one, two (a dual-purpose breed), or none (an all-rounder). */
  readonly strengths: readonly Strength[];
  /** Its usual coats (preferred when the animal's coat matches; any coat can still get it). */
  readonly coats: readonly CoatColor[];
  /** A small, hardy breed (picked when the animal is small and nothing else stands out much). */
  readonly small?: boolean;
}

const BREEDS: readonly Breed[] = [
  { name: L('Kholmogory', 'Холмогорская'), male: L('Kholmogory', 'Холмогорский'), known: L('known for lots of milk', 'славится высокими надоями'), strengths: ['milkRate'], coats: ['black-white', 'white-black', 'black'] },
  { name: L('Black Pied', 'Чёрно-пёстрая'), male: L('Black Pied', 'Чёрно-пёстрый'), known: L('known for lots of milk', 'славится высокими надоями'), strengths: ['milkRate'], coats: ['black-white', 'white-black'] },
  { name: L('Red Steppe', 'Красная степная'), male: L('Red Steppe', 'Красный степной'), known: L('known for lots of milk', 'славится высокими надоями'), strengths: ['milkRate'], coats: ['red', 'red-white'] },
  { name: L('Yaroslavl', 'Ярославская'), male: L('Yaroslavl', 'Ярославский'), known: L('known for rich, fatty milk', 'славится жирным молоком'), strengths: ['milkFat'], coats: ['black', 'black-white'] },
  { name: L('Gorbatov Red', 'Красная горбатовская'), male: L('Gorbatov Red', 'Красный горбатовский'), known: L('known for rich, fatty milk', 'славится жирным молоком'), strengths: ['milkFat'], coats: ['red', 'red-white'] },
  { name: L('Tagil', 'Тагильская'), male: L('Tagil', 'Тагильский'), known: L('known for rich, fatty milk', 'славится жирным молоком'), strengths: ['milkFat'], coats: ['black-white', 'red-white', 'brown-white', 'white'] },
  { name: L('Russian Polled', 'Русская комолая'), male: L('Russian Polled', 'Русский комолый'), known: L('known for its size', 'славится большим весом тела'), strengths: ['size'], coats: ['black', 'brown'] },
  { name: L('Sychevka', 'Сычёвская'), male: L('Sychevka', 'Сычёвский'), known: L('known for its size', 'славится большим весом тела'), strengths: ['size'], coats: ['red-white', 'white', 'brown-white'] },
  { name: L('Kalmyk', 'Калмыцкая'), male: L('Kalmyk', 'Калмыцкий'), known: L('known for fine beef', 'славится отличной говядиной'), strengths: ['meat'], coats: ['red', 'red-white', 'brown'] },
  { name: L('Kazakh Whiteheaded', 'Казахская белоголовая'), male: L('Kazakh Whiteheaded', 'Казахский белоголовый'), known: L('known for fine beef', 'славится отличной говядиной'), strengths: ['meat'], coats: ['red-white', 'brown-white'] },
  { name: L('Istobensk', 'Истобенская'), male: L('Istobensk', 'Истобенский'), known: L('known for lots of rich milk', 'славится обильным жирным молоком'), strengths: ['milkRate', 'milkFat'], coats: ['black', 'red', 'black-white'] },
  { name: L('Kostroma', 'Костромская'), male: L('Kostroma', 'Костромской'), known: L('big, and gives lots of milk', 'большой вес тела и высокие надои'), strengths: ['milkRate', 'size'], coats: ['brown', 'brown-white'] },
  { name: L('Bestuzhev', 'Бестужевская'), male: L('Bestuzhev', 'Бестужевский'), known: L('rich milk and good beef', 'жирное молоко и хорошая говядина'), strengths: ['milkFat', 'meat'], coats: ['red', 'red-white', 'brown'] },
  { name: L('Kazakh Whiteheaded', 'Казахская белоголовая'), male: L('Kazakh Whiteheaded', 'Казахский белоголовый'), known: L('big, with fine beef', 'большой вес тела и отличная говядина'), strengths: ['size', 'meat'], coats: ['red-white', 'brown-white'] },
  { name: L('Yakut', 'Якутская'), male: L('Yakut', 'Якутский'), known: L('small and hardy, with rich milk', 'мелкая, выносливая, с жирным молоком'), strengths: ['milkFat'], coats: ['black-white', 'red-white', 'brown-white', 'black', 'white-black'], small: true },
  { name: L('Suksun', 'Суксунская'), male: L('Suksun', 'Суксунский'), known: L('a plain all-rounder', 'простая универсальная порода'), strengths: [], coats: ['red', 'brown'] },
  { name: L('Tambov Red', 'Тамбовская красная'), male: L('Tambov Red', 'Тамбовский красный'), known: L('a plain all-rounder', 'простая универсальная порода'), strengths: [], coats: ['red', 'red-white'] },
  { name: L('Pechora', 'Печорская'), male: L('Pechora', 'Печорский'), known: L('a plain all-rounder', 'простая универсальная порода'), strengths: [], coats: ['black', 'black-white', 'white', 'white-black'] },
];

/**
 * How many standard deviations above the starting herd's average a trait is (founders span about ±2.5). The values
 * come from the genes alone (average luck), which vary less than genes and luck together: each trait is spread back
 * out by its heritability, so a strong animal stands out by as much as it would with luck in.
 */
function scores(p: Phenotype): Record<Strength, number> {
  const h = (t: keyof typeof HERITABILITY) => 1 / Math.sqrt(HERITABILITY[t]);
  const side = (v: number, mid: number, lo: number, hi: number) => (v >= mid ? (v - mid) / (hi - mid) : (v - mid) / (mid - lo)) * 2.5;
  const rate = Math.log(60_000 / p.milkInterval); // faster milk (a shorter interval) is better
  return {
    milkRate: side(rate, 0, Math.log(60_000 / 120_000), Math.log(60_000 / 25_000)) * h('milkInterval'),
    milkFat: side(p.milkQuality, 30, 10, 50) * h('milkQuality'),
    size: side(p.bodySize, 1, 0.8, 1.15) * h('bodySize'),
    meat: side(p.meatQuality, 30, 10, 50) * h('meatQuality'),
  };
}

/** A trait this far above average counts as a strength. */
const STANDS_OUT = 0.6;

/**
 * The breed of an animal on the market, from `p`: its phenotype with average luck (express(genotype) with no
 * environment), so the breed tells about its genes. Prefers breeds of its coat; `seed` picks among equals.
 */
export function breedOf(p: Phenotype, seed: number): { name: string; male: string; known: string } {
  const s = scores(p);
  const ranked = (Object.keys(s) as Strength[]).sort((a, b) => s[b] - s[a]);
  const [first, second] = ranked;
  let fits: readonly Breed[];
  if (s[first] < STANDS_OUT) {
    // nothing stands out: a small hardy breed if it is small and its milk a little rich, else an all-rounder
    fits = s.size < -1 && s.milkFat > 0.3 ? BREEDS.filter((b) => b.small) : BREEDS.filter((b) => b.strengths.length === 0);
  } else {
    const dual = s[second] >= STANDS_OUT ? BREEDS.filter((b) => b.strengths.length === 2 && b.strengths.includes(first) && b.strengths.includes(second)) : [];
    fits = dual.length ? dual : BREEDS.filter((b) => b.strengths.length === 1 && b.strengths[0] === first && !b.small);
  }
  const ofCoat = fits.filter((b) => b.coats.includes(p.coatColor));
  const pool = ofCoat.length ? ofCoat : fits;
  const b = pool[Math.abs(seed) % pool.length];
  return { name: b.name, male: b.male, known: b.known };
}
