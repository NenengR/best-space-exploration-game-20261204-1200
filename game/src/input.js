// Keyboard and mouse input. WASD or arrows fly the ship (W/up thrusts, A/D or left/right
// turn), E or Space scans, P pauses, Enter confirms. A mouse click marks a waypoint on the
// map. Keys are tracked by code so layouts do not matter.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_SCAN = 'scan';

const THRUST_KEYS = new Set(['KeyW', 'ArrowUp']);
const TURN_LEFT_KEYS = new Set(['KeyA', 'ArrowLeft']);
const TURN_RIGHT_KEYS = new Set(['KeyD', 'ArrowRight']);
const SCAN_KEYS = new Set(['KeyE', 'Space']);
const CONFIRM_KEYS = new Set(['Enter', 'NumpadEnter']);

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let waypoint = null;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!down.has(event.code)) pressed.add(event.code);
    down.add(event.code);
  }
  function onKeyUp(event) {
    down.delete(event.code);
  }
  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    waypoint = {
      x: Math.round((event.clientX - rect.left) * scaleX),
      y: Math.round((event.clientY - rect.top) * scaleY),
    };
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  function has(keys) {
    for (const key of keys) if (down.has(key)) return true;
    return false;
  }
  function wasPressed(keys) {
    for (const key of keys) if (pressed.has(key)) return true;
    return false;
  }

  return {
    /** The ship controls for this frame: thrust, turn (-1, 0, 1), scan held. */
    controls() {
      return {
        thrust: has(THRUST_KEYS),
        turn: (has(TURN_LEFT_KEYS) ? -1 : 0) + (has(TURN_RIGHT_KEYS) ? 1 : 0),
        scan: has(SCAN_KEYS),
      };
    },
    /** True once for a key pressed since the last call; consumes the press. */
    action(name) {
      const keys = name === ACTION_CONFIRM ? CONFIRM_KEYS : name === ACTION_PAUSE ? new Set(['KeyP']) : SCAN_KEYS;
      const hit = wasPressed(keys);
      if (hit) for (const key of keys) pressed.delete(key);
      return hit;
    },
    /** A waypoint set by a mouse click since the last call, or null. Consumed on read. */
    takeWaypoint() {
      const point = waypoint;
      waypoint = null;
      return point;
    },
    /** Clear one-frame presses after the frame is handled. */
    endFrame() {
      pressed.clear();
    },
  };
}
