import { effectOptions } from '../guesses';

/**
 * Fills a base's effect dropdown with the choices for what its locus affects
 * (black/brown/red, solid/patches, ++ … −−, …), keeping `value` selected.
 * Disabled when the locus affects nothing or isn't decided yet.
 */
export function fillEffectSelect(select: HTMLSelectElement, affects: string, value: string): void {
  const options = effectOptions(affects);
  const key = options.map((o) => o.value).join('|');
  if (select.dataset.options !== key) {
    select.dataset.options = key;
    select.innerHTML = options.length
      ? options.map((o) => `<option value="${o.value}">${o.label}</option>`).join('')
      : '<option value="">–</option>';
  }
  select.disabled = options.length === 0;
  if (select.value !== value) select.value = value;
}

/** Locks a position's "affects" dropdown where what it affects is known (the B.Sc. level); unlocks it otherwise. */
export function lockIfKnown(select: HTMLSelectElement, known: boolean): void {
  select.disabled = known;
}
