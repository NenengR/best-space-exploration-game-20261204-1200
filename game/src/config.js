// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
// Starfall Survey: survey 5 planets before the fuel runs out.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many planets complete the star chart. */
export const PLANETS_TO_SURVEY = 5;

/** Ship physics: thrust along the nose, gentle drag so coasting is free but not endless. */
export const SHIP = {
  radius: 13,
  accel: 230,
  turnRate: 4.2,
  maxSpeed: 260,
  drag: 0.12,
};

/** Fuel: a full tank, what thrust costs, what refuel gives back. */
export const FUEL = {
  max: 100,
  start: 100,
  burnPerSecond: 5,
  stationRate: 30,
  iceBonus: 15,
  derelictBonus: 30,
};

/** Scanning: range beyond a body's edge, pulses needed to survey one planet, cooldown. */
export const SCAN = {
  extraRange: 100,
  pulsesPerPlanet: 5,
  cooldown: 1.0,
  pulseSpeed: 420,
  pulseMaxRadius: 170,
};

/** Rewards: what a surveyed planet, a mined ice asteroid and a derelict pay. */
export const REWARD = {
  planetData: 12,
  planetCredits: 25,
  iceOre: 12,
  anomalyData: 8,
  derelictCredits: 10,
};

/** Storm: the ion storm drains shields while the ship is inside it. */
export const STORM = { drainPerSecond: 9, regenPerSecond: 4 };

/** Colours for the deep-space palette. */
export const COLORS = {
  spaceTop: '#070b1d',
  spaceBottom: '#03040a',
  panel: 'rgba(8, 16, 36, 0.82)',
  panelEdge: '#2e4a7a',
  text: '#dfe9ff',
  dim: '#8fa3c8',
  accent: '#ffcf5c',
  fuelGood: '#4ade80',
  fuelLow: '#f87171',
  ship: '#f4f6ff',
  flame: '#ffb347',
};
