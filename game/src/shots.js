// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the real rules
// forward from a fresh game for a fixed number of steps, steered by a simple autopilot that
// flies to the nearest unsurveyed planet, scans in range, and refuels at the station or an
// ice asteroid when the tank runs low, so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER, scanTarget, stepGame, surveyedCount } from './map.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 14;
const SCAN_SECONDS = 30;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

/** Normalise an angle to [-PI, PI]. */
function angleDiff(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * The autopilot's steering for one step: head for `target`, brake inside it, scan in range.
 * `mode` is 'survey' (nearest unsurveyed planet) or 'anomaly' (nearest anomaly first, then
 * the planets, so the scan scene really decodes one). Returns { thrust, turn, scan }.
 */
function autopilot(state, mode = 'survey') {
  const ship = state.ship;
  let target = null;
  let targetRadius = 20;
  if (mode === 'anomaly') {
    const anomaly = state.map.anomalies.find((item) => !item.found);
    if (anomaly) {
      const found = scanTarget(state);
      if (found && found.kind === 'anomaly' && found.distance < 60) return { thrust: false, turn: 0, scan: true };
      target = anomaly;
      targetRadius = anomaly.radius;
    }
  }
  if (!target && state.fuel < 32) {
    const station = state.map.station;
    const ice = state.map.ice.find((rock) => !rock.mined);
    const stationDistance = Math.hypot(station.x - ship.x, station.y - ship.y);
    const iceDistance = ice ? Math.hypot(ice.x - ship.x, ice.y - ship.y) : Infinity;
    if (iceDistance < stationDistance && ice) {
      target = ice;
      targetRadius = ice.radius;
    } else {
      target = station;
      targetRadius = station.radius;
    }
  }
  if (!target) {
    const found = scanTarget(state);
    if (found && found.distance < 60) return { thrust: false, turn: 0, scan: true };
    let nearest = null;
    let nearestDistance = Infinity;
    const planets = [...state.map.planets, ...(state.map.hidden.hidden ? [] : [state.map.hidden])];
    for (const planet of planets) {
      if (planet.surveyed) continue;
      const distance = Math.hypot(planet.x - ship.x, planet.y - ship.y);
      if (distance < nearestDistance) {
        nearest = planet;
        nearestDistance = distance;
      }
    }
    target = nearest ?? state.map.station;
    targetRadius = target.radius ?? 20;
  }
  const distance = Math.hypot(target.x - ship.x, target.y - ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  // Arriving: brake against the velocity, then scan when a target is in range; if nothing
  // is in range yet, keep closing the gap instead of scanning empty space.
  const arrive = targetRadius + 90;
  if (distance < arrive + 40) {
    if (speed > 40) {
      const brakeAngle = Math.atan2(-ship.vy, -ship.vx);
      const diff = angleDiff(brakeAngle, ship.angle);
      return { thrust: Math.abs(diff) < 0.6, turn: diff > 0.15 ? 1 : diff < -0.15 ? -1 : 0, scan: false };
    }
    if (scanTarget(state)) return { thrust: false, turn: 0, scan: true };
  }
  const desired = Math.atan2(target.y - ship.y, target.x - ship.x);
  const diff = angleDiff(desired, ship.angle);
  const wantSpeed = Math.min(300, 80 + distance * 0.5);
  return {
    thrust: Math.abs(diff) < 0.7 && speed < wantSpeed,
    turn: diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0,
    scan: false,
  };
}

/** Run the game forward with the autopilot for `seconds`, or until the mission ends. */
function runFor(state, seconds, mode = 'survey') {
  const steps = Math.floor(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    const events = stepGame(state, autopilot(state, mode), SAMPLE);
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `state` to the named scene (start, play, scan or end; any other name is start) and
 * return the screen to draw over it.
 */
export function stageShot(name, state) {
  if (name === 'play') {
    runFor(state, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'scan') {
    // The autopilot decodes the nearest anomaly first, which reveals the hidden planet,
    // then keeps surveying, so the frame shows a live scan and a fresh log.
    runFor(state, SCAN_SECONDS, 'anomaly');
    return { screen: state.status === 'over' ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'end') {
    runFor(state, END_LIMIT_SECONDS);
    return { screen: state.status === 'over' ? SCREEN_OVER : SCREEN_PLAY };
  }
  // Start: the true title screen, the fresh state at launch: ship at the home station,
  // full tank, 0 of 5 planets, empty log. No simulation, this is what a player sees.
  return { screen: SCREEN_TITLE };
}

export { surveyedCount };
