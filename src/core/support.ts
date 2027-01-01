/** Returns why the game can't be played on this device, or null if it can. */
export function whyNot(): string | null {
  const hasMouse = matchMedia('(any-pointer: fine)').matches && 'requestPointerLock' in document.body;
  if (!hasMouse) return 'This game needs a PC with a mouse and keyboard.';
  if (!document.createElement('canvas').getContext('webgl2')) {
    return "This browser can't show 3D graphics. Try an up-to-date Chrome, Edge or Firefox, with hardware acceleration on.";
  }
  return null;
}
