/**
 * Keyboard handling shared by the HTML windows.
 *
 * The windows used to stop every key from reaching the game, to keep typing away from the hotkeys. But a click on
 * any button leaves the keyboard focus on it, so after that F, X, M, S, Space… stopped working until the player
 * clicked into some other HTML element (a click on the field doesn't move the focus: Phaser cancels it). Now only
 * keys typed into a text box, and Enter (which presses the focused button), stay in the window.
 */

const NOT_TEXT_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image']);

/** True for elements that take typed text (text boxes, text areas, drop-downs, editable text). */
export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !NOT_TEXT_INPUTS.has(target.type);
}

/** Whether a key pressed inside a window should stay there instead of reaching the game's hotkeys. */
export function keepKeyInWindow(e: KeyboardEvent): boolean {
  if (isTextEntry(e.target) || e.key === 'Enter') return true;
  // Space pauses the game; don't let it also press the button that has the focus.
  if (e.key === ' ') e.preventDefault();
  return false;
}

