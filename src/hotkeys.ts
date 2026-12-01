import { L } from './lang';

/**
 * The tool and window hotkeys. In Russian they are the first letters of the Russian names (рынок, сено, нож, изгородь,
 * ежедневник, газета; переименовать); the game listens to the key where that letter sits on a Russian keyboard (Р is on H, С on C…),
 * so they work whichever keyboard layout is switched on. `key` is the Phaser key name (the physical key), `label` the
 * letter shown on the buttons and in the help.
 */
export interface Hotkey {
  readonly key: string;
  readonly label: string;
}

const EN = {
  market: { key: 'M', label: 'M' },
  food: { key: 'F', label: 'F' },
  slaughter: { key: 'X', label: 'X' },
  fence: { key: 'B', label: 'B' },
  notebook: { key: 'N', label: 'N' },
  news: { key: 'P', label: 'P' },
  rename: { key: 'R', label: 'R' },
  // on the animal card: to the breeding corral, sequence (they win over the keys above while the card is open)
  corral: { key: 'B', label: 'B' },
  sequence: { key: 'S', label: 'S' },
};

const RU: typeof EN = {
  market: { key: 'H', label: 'Р' },
  food: { key: 'C', label: 'С' },
  slaughter: { key: 'Y', label: 'Н' },
  fence: { key: 'B', label: 'И' },
  notebook: { key: 'T', label: 'Е' },
  news: { key: 'U', label: 'Г' },
  rename: { key: 'G', label: 'П' },
  // З for загон (the key the fence used to have)
  corral: { key: 'P', label: 'З' },
  sequence: { key: 'C', label: 'С' },
};

export const HOTKEYS: Readonly<Record<keyof typeof EN, Hotkey>> = L(EN, RU);
