// The survey ship: Newtonian drift on a top-down map. Thrust pushes along the nose and
// burns fuel (the caller owns fuel); turning is free; a light drag keeps coasting honest.
// The trail records recent positions so the renderer can draw the drift path.
import { FIELD, SHIP } from './config.js';

export function createShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    trail: [],
  };
}

/** One fixed step of ship physics. `input` is { thrust, turn } with turn -1, 0 or 1. */
export function stepShip(ship, input, dt) {
  ship.angle += input.turn * SHIP.turnRate * dt;
  ship.thrusting = input.thrust;
  if (input.thrust) {
    ship.vx += Math.cos(ship.angle) * SHIP.accel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.accel * dt;
  }
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The map edge is a soft wall: bounce back with half the speed, no damage.
  if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > FIELD.width - SHIP.radius) { ship.x = FIELD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > FIELD.height - SHIP.radius) { ship.y = FIELD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.5; }
  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 42) ship.trail.shift();
}
