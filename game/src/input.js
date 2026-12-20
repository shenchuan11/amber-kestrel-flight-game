// input.js — keyboard and mouse flight controls.
//   W/S or ↑/↓ pitch · A/D or ←/→ bank · Shift/Ctrl or wheel throttle
//   G gear · F flaps · Space brake · C camera · P pause · R restart · M mute
// Dragging with the mouse also steers: sideways banks, up/down pitches.

export function createInput(canvas, actions) {
  const keys = new Set();
  const input = {
    keys,
    pitch: 0,
    bank: 0,
    throttleRate: 0,
    braking: false,
    invertPitch: false,
    mouseSteer: null,
  };

  const flightKeys = new Set([
    'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ',
    'w', 'a', 's', 'd', 'shift', 'control',
  ]);

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (flightKeys.has(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === 'g') actions.toggleGear();
    else if (key === 'f') actions.toggleFlaps();
    else if (key === 'c') actions.toggleCamera();
    else if (key === 'p' || key === 'escape') actions.togglePause();
    else if (key === 'r') actions.restart();
    else if (key === 'm') actions.toggleMute();
    else if (key === 'i') {
      input.invertPitch = !input.invertPitch;
      actions.note(input.invertPitch ? 'Pitch inverted (pull back to climb)' : 'Pitch normal (W climbs)');
    } else if (key === 'enter') actions.confirm();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    actions.nudgeThrottle(event.deltaY < 0 ? 0.07 : -0.07);
  }, { passive: false });

  let dragStart = null;
  canvas.addEventListener('pointerdown', (event) => {
    dragStart = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragStart) return;
    const dx = (event.clientX - dragStart.x) / 190;
    const dy = (dragStart.y - event.clientY) / 190;
    input.mouseSteer = {
      bank: Math.max(-1, Math.min(1, dx)),
      pitch: Math.max(-1, Math.min(1, dy)),
    };
  });
  const endDrag = () => {
    dragStart = null;
    input.mouseSteer = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  /** Fold the currently held keys (and mouse drag) into one control sample. */
  input.sample = () => {
    let pitch = 0;
    let bank = 0;
    if (keys.has('w') || keys.has('arrowup')) pitch += 1;
    if (keys.has('s') || keys.has('arrowdown')) pitch -= 1;
    if (keys.has('a') || keys.has('arrowleft')) bank -= 1;
    if (keys.has('d') || keys.has('arrowright')) bank += 1;
    if (input.mouseSteer) {
      pitch += input.mouseSteer.pitch;
      bank += input.mouseSteer.bank;
    }
    input.pitch = Math.max(-1, Math.min(1, pitch)) * (input.invertPitch ? -1 : 1);
    input.bank = Math.max(-1, Math.min(1, bank));
    input.throttleRate =
      (keys.has('shift') || keys.has('pageup') ? 0.55 : 0) +
      (keys.has('control') || keys.has('pagedown') ? -0.55 : 0);
    input.braking = keys.has(' ') || keys.has('b');
    return input;
  };

  return input;
}
