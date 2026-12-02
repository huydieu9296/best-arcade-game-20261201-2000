// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Neon
// vector shapes on a starfield, canvas text for the HUD and the panels. Text that holds a
// number is rebuilt only when the number changes, so a frame allocates nothing.
import { COMBO, FIELD, FONT, LIVES, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 78 };
const SHIP_ICON = 16;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function polygon(context, x, y, radius, sides, rotation) {
  context.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE  ');
  const bestLabel = cachedLabel('BEST  ');
  const comboLabel = cachedLabel('COMBO x');
  const accuracyLabel = cachedLabel('ACCURACY  ');
  const killsLabel = cachedLabel('SHARDS DOWN  ');
  const waveReachedLabel = cachedLabel('WAVE REACHED  ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackground(state, time) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.space);
    gradient.addColorStop(1, PALETTE.backdrop);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Two soft nebulas, drawn as large translucent circles.
    context.globalAlpha = 0.5;
    context.fillStyle = PALETTE.nebulaA;
    context.beginPath();
    context.arc(300, 180, 260, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.nebulaB;
    context.beginPath();
    context.arc(1020, 560, 300, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    for (const star of state.stars) {
      context.globalAlpha = 0.45 + 0.4 * Math.sin(time * 1.6 + star.phase);
      context.fillStyle = PALETTE.text;
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    for (const rock of state.rocks) {
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.angle);
      polygon(context, 0, 0, rock.radius, rock.points, 0);
      context.fillStyle = PALETTE.rock;
      context.fill();
      context.strokeStyle = PALETTE.rockEdge;
      context.lineWidth = 2;
      context.stroke();
      context.restore();
    }
  }

  function drawShip(x, y, angle, scale, invulnerable, shield, time) {
    if (invulnerable > 0 && Math.floor(time * 12) % 2 === 0) return; // blink while invulnerable
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.scale(scale, scale);
    // Engine flame.
    context.fillStyle = '#ff9f43';
    context.beginPath();
    context.moveTo(-12, 5);
    context.lineTo(-20 - Math.random() * 5, 0);
    context.lineTo(-12, -5);
    context.closePath();
    context.fill();
    // Hull: a sleek dart.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-12, 11);
    context.lineTo(-6, 0);
    context.lineTo(-12, -11);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(4, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    if (shield) {
      context.strokeStyle = PALETTE.shield;
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(x, y, 24 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawEnemy(enemy, time) {
    const { x, y, radius } = enemy;
    context.save();
    context.translate(x, y);
    if (enemy.kind === 'drifter') {
      context.rotate(enemy.angle);
      polygon(context, 0, 0, radius, 6, 0);
      context.fillStyle = enemy.flash > 0 ? '#ffffff' : PALETTE.drifter;
      context.fill();
      context.fillStyle = '#7a1f0e';
      polygon(context, 0, 0, radius * 0.45, 6, 0);
      context.fill();
    } else if (enemy.kind === 'darter') {
      context.rotate(Math.atan2(enemy.vy, enemy.vx));
      context.fillStyle = enemy.flash > 0 ? '#ffffff' : PALETTE.darter;
      context.beginPath();
      context.moveTo(radius + 6, 0);
      context.lineTo(-radius, radius * 0.7);
      context.lineTo(-radius * 0.4, 0);
      context.lineTo(-radius, -radius * 0.7);
      context.closePath();
      context.fill();
    } else if (enemy.kind === 'splitter') {
      context.rotate(enemy.angle);
      polygon(context, 0, 0, radius, 6, 0);
      context.fillStyle = enemy.flash > 0 ? '#ffffff' : PALETTE.splitter;
      context.fill();
      context.strokeStyle = '#3b0a5e';
      context.lineWidth = 3;
      context.stroke();
      polygon(context, 0, 0, radius * 0.45, 3, time * 2);
      context.fillStyle = '#f3e8ff';
      context.fill();
      // Hit points as small pips above the shard.
      for (let i = 0; i < enemy.hp; i += 1) {
        context.fillStyle = PALETTE.splitter;
        context.fillRect(-10 + i * 11, -radius - 12, 8, 4);
      }
    } else { // mini
      context.rotate(enemy.angle);
      polygon(context, 0, 0, radius, 4, 0);
      context.fillStyle = enemy.flash > 0 ? '#ffffff' : PALETTE.mini;
      context.fill();
    }
    context.restore();
  }

  function drawPickup(pickup, time) {
    const bob = Math.sin(time * 4 + pickup.x) * 3;
    const blink = pickup.life < 3 ? (Math.floor(time * 6) % 2 === 0 ? 0.35 : 1) : 1;
    context.save();
    context.globalAlpha = blink;
    context.translate(pickup.x, pickup.y + bob);
    if (pickup.kind === 'core') {
      context.rotate(Math.PI / 4);
      context.fillStyle = PALETTE.core;
      context.fillRect(-8, -8, 16, 16);
      context.fillStyle = '#fff3c4';
      context.fillRect(-4, -4, 8, 8);
    } else if (pickup.kind === 'shield') {
      context.strokeStyle = PALETTE.shield;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(0, 0, 10, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = PALETTE.shield;
      context.beginPath();
      context.arc(0, 0, 4, 0, Math.PI * 2);
      context.fill();
    } else if (pickup.kind === 'rapid') {
      context.fillStyle = PALETTE.rapid;
      context.beginPath();
      context.moveTo(0, -10);
      context.lineTo(8, 8);
      context.lineTo(0, 3);
      context.lineTo(-8, 8);
      context.closePath();
      context.fill();
    } else { // spread
      context.fillStyle = PALETTE.spread;
      for (const dx of [-9, 0, 9]) {
        context.beginPath();
        context.arc(dx, 0, 4.5, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.restore();
  }

  function drawField(state, time) {
    drawBackground(state, time);
    for (const pickup of state.pickups) if (pickup.active) drawPickup(pickup, time);
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      context.fillStyle = PALETTE.bullet;
      context.beginPath();
      context.arc(bullet.x, bullet.y, 4, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff8d6';
      context.beginPath();
      context.arc(bullet.x, bullet.y, 2, 0, Math.PI * 2);
      context.fill();
    }
    for (const enemy of state.enemies) if (enemy.active) drawEnemy(enemy, time);
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
    const player = state.player;
    drawShip(player.x, player.y, player.angle, 1, player.invulnerable, player.shield, time);
  }

  function drawHud(state, screen, aim, time) {
    // A dim strip behind the top bar keeps the HUD readable when a shard drifts past it.
    context.fillStyle = 'rgba(7, 10, 24, 0.55)';
    context.fillRect(0, 0, FIELD.width, 64);
    context.textBaseline = 'top';
    // Score, big and centred at the top.
    text(scoreLabel(state.score), FIELD.width / 2, 14, 30, PALETTE.text, 'center', '700');
    // Wave number, top left.
    text(waveLabel(state.wave), 24, 18, 24, PALETTE.muted, 'left', '700');
    // Lives, top right: little skiffs, one per life.
    const firstShip = FIELD.width - 24 - LIVES * (SHIP_ICON + 10) + 10;
    text('LIVES', firstShip - 14, 18, 24, PALETTE.muted, 'right', '700');
    for (let life = 0; life < LIVES; life += 1) {
      if (life < state.lives) drawShip(firstShip + life * (SHIP_ICON + 10) + 8, 34, 0, 0.62, 0, false, time);
      else {
        context.strokeStyle = PALETTE.rockEdge;
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(firstShip + life * (SHIP_ICON + 10) + 8, 34, 7, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // Combo chain under the score.
    if (state.multiplier > 1) {
      text(comboLabel(state.multiplier), FIELD.width / 2, 50, 20, PALETTE.core, 'center', '700');
      const width = 120 * (state.comboTimer / COMBO.window);
      context.fillStyle = PALETTE.core;
      context.fillRect(FIELD.width / 2 - 60, 76, Math.max(0, width), 4);
    }
    // Active power-ups, bottom left.
    let powerY = FIELD.height - 30;
    context.textBaseline = 'alphabetic';
    if (state.player.shield) {
      text('SHIELD', 24, powerY, 16, PALETTE.shield, 'left', '700');
      powerY -= 22;
    }
    if (state.player.rapidTimer > 0) {
      text(`RAPID ${Math.ceil(state.player.rapidTimer)}s`, 24, powerY, 16, PALETTE.rapid, 'left', '700');
      powerY -= 22;
    }
    if (state.player.spreadTimer > 0) {
      text(`SPREAD ${Math.ceil(state.player.spreadTimer)}s`, 24, powerY, 16, PALETTE.spread, 'left', '700');
    }
    // Wave banner, centre screen, fading.
    if (state.banner !== '' && state.bannerTimer > 0 && screen === SCREEN_PLAY) {
      text(state.banner, FIELD.width / 2, 130, 34, PALETTE.text, 'center', '700');
    }
    // Crosshair at the mouse while playing.
    if (screen === SCREEN_PLAY && aim !== null) {
      context.strokeStyle = 'rgba(238,241,245,0.85)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(aim.x, aim.y, 11, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(aim.x - 16, aim.y);
      context.lineTo(aim.x - 6, aim.y);
      context.moveTo(aim.x + 6, aim.y);
      context.lineTo(aim.x + 16, aim.y);
      context.moveTo(aim.x, aim.y - 16);
      context.lineTo(aim.x, aim.y - 6);
      context.moveTo(aim.x, aim.y + 6);
      context.lineTo(aim.x, aim.y + 16);
      context.stroke();
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, PANEL.width - 2, height - 2);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.core, 'center', '700');
  }

  const TITLE_LINES = [
    'Blast the void shards. Chain kills for combo multipliers.',
    'Scoop salvage cores and power-ups: shield, rapid fire, spread shot.',
    'Move with WASD or arrows. Aim with the mouse. Hold click or Space to fire.',
    '',
  ];
  const PAUSED_LINES = ['The shards will wait for you.'];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, aim, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = state.shake * 10;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + sx * view.scale, view.y + sy * view.scale);
    drawField(state, time);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = bestLabel(best);
      drawPanel('LUMEN DRIFT', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHud(state, screen, aim, time);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      const accuracy = state.shotsFired > 0 ? Math.round((state.hits / state.shotsFired) * 100) : 0;
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = `${killsLabel(state.kills)}   ${accuracyLabel(accuracy)}%`;
      OVER_LINES[3] = waveReachedLabel(state.wave);
      drawPanel('GAME OVER', OVER_LINES, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
