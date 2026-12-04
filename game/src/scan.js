// Scanning and the discovery log. A scan pulse answers with what is in range: a planet
// gains survey progress, an anomaly reveals the hidden world, a derelict pays fuel, an ice
// asteroid pays ore and fuel. Every find is written to the log the HUD shows.
import { FUEL, REWARD, SCAN } from './config.js';
import { EVENT_DISCOVERY, EVENT_SURVEYED, scanTarget } from './map.js';

const MAX_LOG = 6;

/** Append a line to the discovery log, newest first, capped at MAX_LOG entries. A repeat of the line already on top is skipped, so a missed scan does not spam the log. */
export function addLog(state, text) {
  if (state.log.length > 0 && state.log[0].text === text) return;
  state.log.unshift({ time: state.time, text });
  if (state.log.length > MAX_LOG) state.log.length = MAX_LOG;
}

/** Format a game time as mm:ss. */
export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/**
 * Resolve one scan pulse against the nearest target in range. Returns EVENT_DISCOVERY and
 * EVENT_SURVEYED flags.
 */
export function applyScan(state) {
  let events = 0;
  const target = scanTarget(state);
  if (!target) {
    addLog(state, 'Scan: nothing in range. Move closer to a body.');
    return events;
  }
  if (target.kind === 'planet') {
    const planet = target.body;
    planet.progress += 1 / SCAN.pulsesPerPlanet;
    if (planet.progress >= 1 && !planet.surveyed) {
      planet.surveyed = true;
      planet.progress = 1;
      state.data += REWARD.planetData;
      state.credits += REWARD.planetCredits;
      state.stats.discoveries += 1;
      addLog(state, `Surveyed ${planet.name}: ${planet.note}. +${REWARD.planetData} data, +${REWARD.planetCredits} cr.`);
      events |= EVENT_SURVEYED;
    } else {
      // Log progress only at 40% and 80%, so five scan pulses do not flood the log.
      const pct = Math.round(planet.progress * 100);
      if (pct === 40 || pct === 80) addLog(state, `Scanning ${planet.name}... ${pct}% charted.`);
    }
    events |= EVENT_DISCOVERY;
    return events;
  }
  if (target.kind === 'ice') {
    target.body.mined = true;
    state.ore += REWARD.iceOre;
    state.fuel = Math.min(FUEL.max, state.fuel + FUEL.iceBonus);
    state.stats.discoveries += 1;
    addLog(state, `Mined ice asteroid: +${REWARD.iceOre} ore, +${FUEL.iceBonus} fuel.`);
    events |= EVENT_DISCOVERY;
    return events;
  }
  if (target.kind === 'derelict') {
    target.body.found = true;
    state.fuel = Math.min(FUEL.max, state.fuel + FUEL.derelictBonus);
    state.credits += REWARD.derelictCredits;
    state.stats.discoveries += 1;
    addLog(state, `Derelict freighter: siphoned +${FUEL.derelictBonus} fuel, +${REWARD.derelictCredits} cr.`);
    events |= EVENT_DISCOVERY;
    return events;
  }
  if (target.kind === 'anomaly') {
    target.body.found = true;
    state.data += REWARD.anomalyData;
    state.stats.discoveries += 1;
    if (target.body.reveals && state.map.hidden.hidden) {
      state.map.hidden.hidden = false;
      addLog(state, `Anomaly decoded: hidden planet Nerith revealed! +${REWARD.anomalyData} data.`);
    } else {
      addLog(state, `Anomaly logged: strange signal, +${REWARD.anomalyData} data.`);
    }
    events |= EVENT_DISCOVERY;
    return events;
  }
  return events;
}
