// Keyboard and mouse: movement is held state, everything else is a queued
// action main.js consumes once per frame.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_BUILD_FIRE = 8;
export const ACTION_BUILD_WALL = 16;
export const ACTION_TORCH = 32;
export const ACTION_COOK = 64;
export const ACTION_EAT_BERRY = 128;
export const ACTION_EAT_ROASTED = 256;
export const ACTION_REFUEL = 512;

const KEY_ACTIONS = {
  Space: ACTION_SWING,
  Digit1: ACTION_BUILD_FIRE,
  Digit2: ACTION_BUILD_WALL,
  Digit3: ACTION_TORCH,
  Digit4: ACTION_COOK,
  KeyQ: ACTION_EAT_BERRY,
  KeyE: ACTION_EAT_ROASTED,
  KeyF: ACTION_REFUEL,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  const mouse = { x: 0, y: 0 };

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    held.add(event.code);
    if (!event.repeat && KEY_ACTIONS[event.code] !== undefined) queued |= KEY_ACTIONS[event.code];
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    queued |= ACTION_SWING | ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  function direction() {
    let x = 0;
    let y = 0;
    if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
    if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
    if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
    if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
    return { x, y };
  }

  function takeActions() {
    const actions = queued;
    queued = 0;
    return actions;
  }

  return { direction, takeActions, mouse };
}
