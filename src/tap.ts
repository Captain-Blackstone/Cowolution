import Phaser from 'phaser';

/**
 * Calls `onTap` on a left press-and-release on `obj` without moving. The press
 * must start on the object itself: a release that follows a press elsewhere —
 * on a window's backdrop or an HTML screen — is not a tap.
 */
export function onTap(obj: Phaser.GameObjects.GameObject, onTap: () => void): void {
  let pressed = false;
  obj.on('pointerdown', (p: Phaser.Input.Pointer) => (pressed = p.leftButtonDown()));
  obj.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (pressed && p.leftButtonReleased() && p.getDistance() < 6) onTap();
    pressed = false;
  });
  // Released somewhere else: forget the press.
  const reset = () => (pressed = false);
  obj.scene.input.on('pointerup', reset);
  obj.once('destroy', () => obj.scene?.input.off('pointerup', reset));
}
