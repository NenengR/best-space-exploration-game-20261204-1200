// The renderer: one canvas, a fixed 1280x720 logical field scaled to the window. It paints
// the nebula and starfield, the planets and sites, the ship with its thrust flame and drift
// trail, the scan pulse, and the HUD the cover must show at a glance: fuel gauge, ore, data
// and credits, mission progress, the discovery log, and a minimap.
import { COLORS, FIELD, FUEL, PLANETS_TO_SURVEY } from './config.js';
import { surveyedCount } from './map.js';
import { formatTime } from './scan.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale);
    canvas.height = Math.round(FIELD.height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  function circle(x, y, radius, fill) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawBackground(state) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, COLORS.spaceTop);
    gradient.addColorStop(1, COLORS.spaceBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of state.map.nebulae) {
      const glow = ctx.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius);
      glow.addColorStop(0, nebula.color);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    for (const star of state.map.stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(state.time * 1.5 + star.twinkle);
      ctx.globalAlpha = twinkle * (0.5 + star.layer * 0.2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawStorm(state) {
    const storm = state.map.storm;
    const pulse = 0.5 + 0.3 * Math.sin(state.time * 2);
    ctx.save();
    ctx.globalAlpha = 0.16 + 0.08 * pulse;
    circle(storm.x, storm.y, storm.radius, '#b04a6a');
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#d66a8a';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(storm.x, storm.y, storm.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.fillStyle = '#e58aa8';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ION STORM', storm.x, storm.y - storm.radius - 8);
  }

  function drawPlanet(planet, state) {
    const glow = ctx.createRadialGradient(planet.x, planet.y, planet.radius * 0.4, planet.x, planet.y, planet.radius * 1.35);
    glow.addColorStop(0, planet.color);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = glow;
    ctx.fillRect(planet.x - planet.radius * 1.4, planet.y - planet.radius * 1.4, planet.radius * 2.8, planet.radius * 2.8);
    ctx.globalAlpha = 1;
    const body = ctx.createRadialGradient(
      planet.x - planet.radius * 0.35, planet.y - planet.radius * 0.35, planet.radius * 0.1,
      planet.x, planet.y, planet.radius,
    );
    body.addColorStop(0, planet.color);
    body.addColorStop(1, planet.dark);
    circle(planet.x, planet.y, planet.radius, body);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    for (const crater of planet.craters) {
      ctx.beginPath();
      ctx.arc(planet.x + crater.dx, planet.y + crater.dy, crater.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (planet.ring) {
      ctx.save();
      ctx.translate(planet.x, planet.y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(230, 220, 180, 0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, planet.radius * 1.7, planet.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(planet.name.toUpperCase(), planet.x, planet.y + planet.radius + 20);
    if (planet.surveyed) {
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('SURVEYED', planet.x, planet.y + planet.radius + 38);
    } else if (planet.progress > 0) {
      ctx.fillStyle = COLORS.accent;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(`${Math.round(planet.progress * 100)}%`, planet.x, planet.y + planet.radius + 38);
    }
  }

  function drawStation(state) {
    const station = state.map.station;
    ctx.strokeStyle = '#cfd8ea';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(station.x, station.y, station.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(station.x, station.y, station.radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    circle(station.x, station.y, 5, '#ffd166');
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOME STATION', station.x, station.y + station.radius + 20);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('refuel here', station.x, station.y + station.radius + 36);
  }

  function drawSites(state) {
    for (const rock of state.map.ice) {
      if (rock.mined) continue;
      ctx.fillStyle = '#bfe6f5';
      ctx.beginPath();
      ctx.moveTo(rock.x, rock.y - rock.radius);
      ctx.lineTo(rock.x + rock.radius * 0.9, rock.y + rock.radius * 0.6);
      ctx.lineTo(rock.x - rock.radius * 0.9, rock.y + rock.radius * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ICE', rock.x, rock.y + rock.radius + 16);
    }
    const derelict = state.map.derelict;
    if (!derelict.found) {
      ctx.save();
      ctx.translate(derelict.x, derelict.y);
      ctx.rotate(0.5);
      ctx.fillStyle = '#9aa7bd';
      ctx.fillRect(-16, -6, 32, 12);
      ctx.fillStyle = '#5b6a84';
      ctx.fillRect(6, -10, 10, 20);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DERELICT', derelict.x, derelict.y + 30);
    }
    for (const anomaly of state.map.anomalies) {
      if (anomaly.found) continue;
      const pulse = 0.6 + 0.4 * Math.sin(state.time * 3 + anomaly.x);
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#ff8fd1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(anomaly.x, anomaly.y, anomaly.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ff8fd1';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', anomaly.x, anomaly.y + 7);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('ANOMALY', anomaly.x, anomaly.y + anomaly.radius + 20);
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#7fb2ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let index = 0; index < ship.trail.length; index += 1) {
      const point = ship.trail[index];
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 14 + Math.random() * 8;
      ctx.fillStyle = COLORS.flame;
      ctx.beginPath();
      ctx.moveTo(-13, -6);
      ctx.lineTo(-13 - flicker, 0);
      ctx.lineTo(-13, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = COLORS.ship;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff7a4d';
    ctx.beginPath();
    ctx.arc(2, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (state.scanPulse) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - state.scanPulse.radius / 180);
      ctx.strokeStyle = '#7cf5d3';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.scanPulse.x, state.scanPulse.y, state.scanPulse.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (state.waypoint) {
      ctx.save();
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(state.waypoint.x, state.waypoint.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  function drawHud(state, screen) {
    const surveyed = surveyedCount(state);
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(FIELD.width, 64);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STARFALL SURVEY', 16, 27);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`Mission: survey ${PLANETS_TO_SURVEY} planets`, 16, 48);
    // Fuel gauge.
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('FUEL', 300, 27);
    ctx.fillStyle = '#16233f';
    ctx.fillRect(300, 34, 220, 16);
    const fuelWidth = (220 * state.fuel) / FUEL.max;
    ctx.fillStyle = state.fuel < 25 ? COLORS.fuelLow : COLORS.fuelGood;
    ctx.fillRect(300, 34, fuelWidth, 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`${Math.round(state.fuel)}`, 528, 47);
    // Resources.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`ORE ${state.ore}`, 590, 27);
    ctx.fillText(`DATA ${state.data}`, 700, 27);
    ctx.fillText(`CREDITS ${state.credits}`, 820, 27);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`TIME ${formatTime(state.time)}`, 590, 48);
    ctx.fillText(`SHIELDS ${Math.round(state.shields)}%`, 700, 48);
    // Mission progress.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`PLANETS ${surveyed}/${PLANETS_TO_SURVEY}`, 1264, 27);
    ctx.fillStyle = COLORS.accent;
    for (let index = 0; index < PLANETS_TO_SURVEY; index += 1) {
      ctx.beginPath();
      ctx.arc(1180 + index * 20, 44, 6, 0, Math.PI * 2);
      ctx.fillStyle = index < surveyed ? COLORS.accent : '#2a3a5c';
      ctx.fill();
    }
    // Discovery log panel, right side.
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(1000, 76, 264, 196);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.strokeRect(1000, 76, 264, 196);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DISCOVERY LOG', 1012, 98);
    ctx.fillStyle = COLORS.text;
    ctx.font = '13px system-ui, sans-serif';
    const entries = state.log.length === 0
      ? ['No discoveries yet.', 'Fly to a planet and', 'press E to scan it.']
      : state.log.map((entry) => entry.text);
    let y = 120;
    for (const entry of entries) {
      const lines = wrapLines(entry, 240).slice(0, 2);
      for (const line of lines) {
        if (y > 258) break;
        ctx.fillText(line, 1012, y);
        y += 17;
      }
      y += 5;
      if (y > 258) break;
    }
    // Minimap, bottom right.
    const mapScale = 0.11;
    const mapWidth = FIELD.width * mapScale;
    const mapHeight = FIELD.height * mapScale;
    const mapX = FIELD.width - mapWidth - 16;
    const mapY = FIELD.height - mapHeight - 16;
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(mapX - 6, mapY - 24, mapWidth + 12, mapHeight + 30);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.strokeRect(mapX - 6, mapY - 24, mapWidth + 12, mapHeight + 30);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STAR CHART', mapX - 2, mapY - 10);
    ctx.fillStyle = '#0a1226';
    ctx.fillRect(mapX, mapY, mapWidth, mapHeight);
    const dot = (x, y, radius, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(mapX + x * mapScale, mapY + y * mapScale, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const planet of state.map.planets) dot(planet.x, planet.y, planet.surveyed ? 4 : 3, planet.surveyed ? '#4ade80' : planet.color);
    if (!state.map.hidden.hidden) dot(state.map.hidden.x, state.map.hidden.y, 3, state.map.hidden.color);
    dot(state.map.station.x, state.map.station.y, 3, '#ffd166');
    dot(state.ship.x, state.ship.y, 4, '#ffffff');
    // Controls hint, bottom left.
    ctx.fillStyle = COLORS.dim;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD / arrows: fly   E: scan   Click: waypoint   P: pause', 16, FIELD.height - 16);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(3, 6, 16, 0.72)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10);
      ctx.fillStyle = COLORS.dim;
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText('Press P to keep flying', FIELD.width / 2, FIELD.height / 2 + 28);
    }
  }

  function wrapLines(text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const trial = line === '' ? word : `${line} ${word}`;
      if (ctx.measureText(trial).width > maxWidth && line !== '') {
        lines.push(line);
        line = word;
      } else {
        line = trial;
      }
    }
    lines.push(line);
    return lines;
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const panelX = 340;
    const panelY = 150;
    const panelWidth = 600;
    const panelHeight = 400;
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(panelX, panelY, panelWidth, panelHeight);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('A SPACE EXPLORATION GAME', FIELD.width / 2, panelY + 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText('STARFALL', FIELD.width / 2, panelY + 110);
    ctx.fillText('SURVEY', FIELD.width / 2, panelY + 172);
    ctx.fillStyle = COLORS.text;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Chart 5 planets before the fuel runs out.', FIELD.width / 2, panelY + 214);
    ctx.fillText('Thrust burns fuel. Coasting is free. Refuel at the', FIELD.width / 2, panelY + 240);
    ctx.fillText('station and ice asteroids. Scan what you find.', FIELD.width / 2, panelY + 266);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press ENTER to launch', FIELD.width / 2, panelY + 316);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('WASD or arrows to fly, E to scan, click to mark a waypoint, P to pause', FIELD.width / 2, panelY + 352);
    ctx.fillText('Seeded star map: every seed is a new survey.', FIELD.width / 2, panelY + 376);
  }

  function drawOver(state) {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const panelX = 380;
    const panelY = 170;
    const panelWidth = 520;
    const panelHeight = 380;
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(panelX, panelY, panelWidth, panelHeight);
    const complete = state.outcome === 'complete';
    ctx.fillStyle = complete ? '#4ade80' : COLORS.fuelLow;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(complete ? 'STAR CHART COMPLETE' : 'OUT OF FUEL', FIELD.width / 2, panelY + 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px system-ui, sans-serif';
    const rows = [
      `Planets surveyed: ${surveyedCount(state)} / ${PLANETS_TO_SURVEY}`,
      `Ore collected: ${state.ore}`,
      `Data gathered: ${state.data}`,
      `Credits earned: ${state.credits}`,
      `Scans fired: ${state.stats.scans}`,
      `Discoveries: ${state.stats.discoveries}`,
      `Mission time: ${formatTime(state.time)}`,
    ];
    let y = panelY + 104;
    for (const row of rows) {
      ctx.fillText(row, FIELD.width / 2, y);
      y += 30;
    }
    ctx.fillStyle = COLORS.dim;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Press ENTER to survey again', FIELD.width / 2, panelY + 344);
  }

  function draw(state, screen) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    drawBackground(state);
    drawStorm(state);
    for (const planet of state.map.planets) drawPlanet(planet, state);
    if (!state.map.hidden.hidden) drawPlanet(state.map.hidden, state);
    drawStation(state);
    drawSites(state);
    drawShip(state);
    drawHud(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state);
    if (screen === SCREEN_OVER) drawOver(state);
  }

  return { draw, fit };
}
