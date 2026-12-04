// The star map and the game rules. One seeded map: five planets to survey, a home station,
// ice asteroids to mine for ore and fuel, a derelict that pays fuel, two anomalies (one hides
// a sixth world), and an ion storm that drains shields. Discoveries change the next move:
// the derelict refills the tank, the anomaly reveals the hidden planet.
import { FIELD, FUEL, PLANETS_TO_SURVEY, REWARD, SCAN, STORM } from './config.js';
import { createRandom } from './random.js';
import { createShip, stepShip } from './ship.js';
import { applyScan, addLog } from './scan.js';

export const EVENT_SCAN = 1;
export const EVENT_DISCOVERY = 2;
export const EVENT_SURVEYED = 4;
export const EVENT_OVER = 8;
export const EVENT_REFUEL = 16;

const PLANET_DEFS = [
  { name: 'Veyla', color: '#3ec8a8', dark: '#14624f', radius: 46, ring: false, note: 'teal ocean world, storm bands' },
  { name: 'Kessar', color: '#e07840', dark: '#7a3413', radius: 40, ring: true, note: 'rust desert world, thin ring' },
  { name: 'Iomund', color: '#7cc4f5', dark: '#2c5a86', radius: 52, ring: false, note: 'ice world, frozen seas' },
  { name: 'Tarnis', color: '#b78cf0', dark: '#5a3a8c', radius: 38, ring: false, note: 'violet gas giant, violet bands' },
  { name: 'Ostrova', color: '#8fd45a', dark: '#3f6d24', radius: 44, ring: true, note: 'green garden world, wide ring' },
];
const HIDDEN_PLANET = { name: 'Nerith', color: '#ffd166', dark: '#8a6414', radius: 34, ring: false, note: 'hidden gold world, found by anomaly' };

/** Fixed planet spots, spread across the map so routing is a real decision. */
const PLANET_SPOTS = [
  { x: 300, y: 210 },
  { x: 640, y: 150 },
  { x: 980, y: 240 },
  { x: 420, y: 520 },
  { x: 900, y: 540 },
];

/** Build the star map for a seed: background stars, nebulae, planets, sites, storm. */
export function createStarMap(random) {
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    for (let index = 0; index < 70; index += 1) {
      stars.push({
        x: random.range(0, FIELD.width),
        y: random.range(0, FIELD.height),
        size: random.range(0.6, 1.4 + layer * 0.7),
        twinkle: random.range(0, Math.PI * 2),
        layer,
      });
    }
  }
  const nebulae = [
    { x: 220, y: 130, radius: 260, color: 'rgba(88, 60, 160, 0.20)' },
    { x: 1020, y: 560, radius: 300, color: 'rgba(20, 110, 130, 0.18)' },
    { x: 700, y: 420, radius: 220, color: 'rgba(160, 60, 90, 0.12)' },
  ];
  const planets = PLANET_DEFS.map((def, index) => {
    const spot = PLANET_SPOTS[index];
    const craters = [];
    for (let c = 0; c < 7; c += 1) {
      craters.push({ dx: random.range(-0.55, 0.55) * def.radius, dy: random.range(-0.55, 0.55) * def.radius, r: random.range(3, 9) });
    }
    return { ...def, x: spot.x, y: spot.y, craters, surveyed: false, progress: 0 };
  });
  const hidden = { ...HIDDEN_PLANET, x: 1140, y: 310, craters: [], surveyed: false, progress: 0, hidden: true };
  return {
    stars,
    nebulae,
    planets,
    hidden,
    station: { x: 150, y: 600, radius: 26 },
    ice: [
      { x: 180, y: 380, radius: 18, mined: false },
      { x: 1120, y: 420, radius: 20, mined: false },
    ],
    derelict: { x: 760, y: 330, radius: 16, found: false },
    anomalies: [
      { x: 560, y: 330, radius: 14, found: false, reveals: true },
      { x: 880, y: 105, radius: 14, found: false, reveals: false },
    ],
    storm: { x: 640, y: 380, radius: 95 },
  };
}

/** A fresh game for a seed. */
export function createGame(seed) {
  const random = createRandom(seed);
  const map = createStarMap(random);
  return {
    seed,
    time: 0,
    fuel: FUEL.start,
    shields: 100,
    ore: 0,
    data: 0,
    credits: 0,
    ship: createShip(map.station.x + 70, map.station.y - 40),
    map,
    log: [],
    scanPulse: null,
    scanCooldown: 0,
    status: 'title',
    outcome: null,
    stranded: 0,
    waypoint: null,
    stats: { scans: 0, discoveries: 0, refuels: 0 },
    docked: false,
    stormWarned: false,
  };
}

/** How many planets are fully surveyed, hidden world included once revealed. */
export function surveyedCount(state) {
  let count = 0;
  for (const planet of state.map.planets) if (planet.surveyed) count += 1;
  if (!state.map.hidden.hidden && state.map.hidden.surveyed) count += 1;
  return count;
}

/** The nearest scannable body within range of the ship, or null. */
export function scanTarget(state) {
  const ship = state.ship;
  const bodies = [...state.map.planets, ...(state.map.hidden.hidden ? [] : [state.map.hidden])];
  let best = null;
  let bestDistance = Infinity;
  for (const planet of bodies) {
    if (planet.surveyed) continue;
    const distance = Math.hypot(planet.x - ship.x, planet.y - ship.y) - planet.radius;
    if (distance < SCAN.extraRange && distance < bestDistance) {
      best = { kind: 'planet', body: planet, distance };
      bestDistance = distance;
    }
  }
  for (const rock of state.map.ice) {
    if (rock.mined) continue;
    const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y) - rock.radius;
    if (distance < SCAN.extraRange && distance < bestDistance) {
      best = { kind: 'ice', body: rock, distance };
      bestDistance = distance;
    }
  }
  const derelict = state.map.derelict;
  if (!derelict.found) {
    const distance = Math.hypot(derelict.x - ship.x, derelict.y - ship.y) - derelict.radius;
    if (distance < SCAN.extraRange && distance < bestDistance) {
      best = { kind: 'derelict', body: derelict, distance };
      bestDistance = distance;
    }
  }
  for (const anomaly of state.map.anomalies) {
    if (anomaly.found) continue;
    const distance = Math.hypot(anomaly.x - ship.x, anomaly.y - ship.y) - anomaly.radius;
    if (distance < SCAN.extraRange && distance < bestDistance) {
      best = { kind: 'anomaly', body: anomaly, distance };
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Advance the game one fixed step. `input` is { thrust, turn, scan } where turn is -1, 0 or 1.
 * Returns a bitmask of EVENT_* flags.
 */
export function stepGame(state, input, dt) {
  let events = 0;
  state.time += dt;
  state.scanCooldown = Math.max(0, state.scanCooldown - dt);
  if (state.scanPulse) {
    state.scanPulse.age += dt;
    state.scanPulse.radius += SCAN.pulseSpeed * dt;
    if (state.scanPulse.radius > SCAN.pulseMaxRadius) state.scanPulse = null;
  }

  const thrusting = input.thrust && state.fuel > 0;
  stepShip(state.ship, { thrust: thrusting, turn: input.turn }, dt);
  if (thrusting) state.fuel = Math.max(0, state.fuel - FUEL.burnPerSecond * dt);

  // The home station refuels a docked ship, free of charge.
  const station = state.map.station;
  const docked = Math.hypot(station.x - state.ship.x, station.y - state.ship.y) < station.radius + 70;
  if (docked) {
    if (!state.docked) {
      addLog(state, 'Docked at home station, tanks refilling.');
      state.stats.refuels += 1;
      events |= EVENT_REFUEL;
    }
    state.fuel = Math.min(FUEL.max, state.fuel + FUEL.stationRate * dt);
  }
  state.docked = docked;

  // The ion storm drains shields; they recover slowly in clear space.
  const storm = state.map.storm;
  if (Math.hypot(storm.x - state.ship.x, storm.y - state.ship.y) < storm.radius) {
    state.shields = Math.max(0, state.shields - STORM.drainPerSecond * dt);
    if (!state.stormWarned) {
      addLog(state, 'Warning: ion storm draining shields.');
      state.stormWarned = true;
    }
  } else {
    state.shields = Math.min(100, state.shields + STORM.regenPerSecond * dt);
    state.stormWarned = false;
  }

  if (input.scan && state.scanCooldown <= 0) {
    state.scanCooldown = SCAN.cooldown;
    state.stats.scans += 1;
    state.scanPulse = { x: state.ship.x, y: state.ship.y, radius: 10, age: 0 };
    events |= EVENT_SCAN;
    events |= applyScan(state);
  }

  // Out of fuel and barely drifting: the mission ends stranded.
  const speed = Math.hypot(state.ship.vx, state.ship.vy);
  if (state.fuel <= 0 && speed < 25 && !docked) {
    state.stranded += dt;
    if (state.stranded > 3) {
      state.status = 'over';
      state.outcome = 'fuel';
      addLog(state, 'Out of fuel. The survey ends here.');
      events |= EVENT_OVER;
    }
  } else {
    state.stranded = 0;
  }

  if (surveyedCount(state) >= PLANETS_TO_SURVEY) {
    state.status = 'over';
    state.outcome = 'complete';
    state.credits += 50;
    addLog(state, 'Star chart complete. All 5 planets surveyed.');
    events |= EVENT_OVER;
  }
  return events;
}

/** The reward totals the end screen shows. */
export function finalTally(state) {
  return {
    planets: surveyedCount(state),
    ore: state.ore,
    data: state.data,
    credits: state.credits,
    scans: state.stats.scans,
    discoveries: state.stats.discoveries,
    time: state.time,
  };
}

export { REWARD };
