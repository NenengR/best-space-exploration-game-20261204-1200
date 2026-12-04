// Boot and the one loop: input is read every frame, the game advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the star map. ?shot=start|play|scan|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createGame, stepGame, EVENT_DISCOVERY, EVENT_OVER, EVENT_REFUEL, EVENT_SCAN } from './map.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createGame(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function announce(text) {
  status.textContent = text;
}

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audioUnlock = () => audio.unlock();
  window.addEventListener('keydown', audioUnlock);
  canvas.addEventListener('pointerdown', audioUnlock);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const waypoint = input.takeWaypoint();
    if (waypoint) state.waypoint = waypoint;
    if (input.action(ACTION_PAUSE) && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Survey resumed.');
    }
    if (screen === SCREEN_TITLE && input.action(ACTION_CONFIRM)) {
      screen = SCREEN_PLAY;
      announce('Survey launched. Fly to a planet and press E to scan it.');
    } else if (screen === SCREEN_OVER && input.action(ACTION_CONFIRM)) {
      const fresh = createGame(seed);
      Object.assign(state, fresh);
      screen = SCREEN_TITLE;
      announce('New survey ready. Press Enter to launch.');
    }
    if (screen === SCREEN_PLAY) {
      const controls = input.controls();
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const events = stepGame(state, { thrust: controls.thrust, turn: controls.turn, scan: controls.scan }, STEP);
        if (events & EVENT_SCAN) audio.scanPing();
        if (events & EVENT_DISCOVERY) audio.discoveryChime();
        if (events & EVENT_REFUEL) audio.refuelBlip();
        if (events & EVENT_OVER) {
          screen = SCREEN_OVER;
          announce(state.outcome === 'complete' ? 'Star chart complete.' : 'Out of fuel. The survey ends here.');
        }
      }
      audio.setThrust(controls.thrust && state.fuel > 0);
    } else {
      audio.setThrust(false);
    }
    renderer.draw(state, screen);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
