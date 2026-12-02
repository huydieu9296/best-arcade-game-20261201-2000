// The screenshot scenes behind ?shot=start|play|surge|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot, so
// the frame is what a short game really looks like and the same seed always gives the same
// frame. The pilot aims at the nearest shard, fires constantly, and steers away from the
// closest shard inside its danger radius; the end scene's pilot is careless (it flies at the
// nearest shard and never dodges), so it is caught out once the waves speed up.
import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const SURGE_SECONDS = 55;
const END_LIMIT_SECONDS = 600;
const DANGER_RADIUS = 150;

function nearestEnemy(state) {
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    if (!enemy.active) continue;
    const dx = enemy.x - state.player.x;
    const dy = enemy.y - state.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = enemy;
    }
  }
  return { enemy: best, dist: Math.sqrt(bestDist) };
}

function autopilot(state, careless) {
  const player = state.player;
  const { enemy, dist } = nearestEnemy(state);
  let steerX = 0;
  let steerY = 0;
  let aim = null;
  if (enemy !== null) {
    aim = { x: enemy.x, y: enemy.y };
    if (!careless && dist < DANGER_RADIUS) {
      // Flee: away from the shard, biased toward the centre so it does not hug a wall.
      const awayX = player.x - enemy.x;
      const awayY = player.y - enemy.y;
      const length = Math.hypot(awayX, awayY) || 1;
      steerX = awayX / length + (FIELD.width / 2 - player.x) / FIELD.width;
      steerY = awayY / length + (FIELD.height / 2 - player.y) / FIELD.height;
    } else if (careless) {
      // Charge straight at it.
      steerX = (enemy.x - player.x) / dist;
      steerY = (enemy.y - player.y) / dist;
    } else {
      // Drift toward the middle of the field while shooting.
      steerX = (FIELD.width / 2 - player.x) / FIELD.width;
      steerY = (FIELD.height / 2 - player.y) / FIELD.height;
    }
  }
  const length = Math.hypot(steerX, steerY);
  const steer = length > 1 ? { x: steerX / length, y: steerY / length } : { x: steerX, y: steerY };
  return { steer, aim, firing: enemy !== null };
}

function countActive(list) {
  let n = 0;
  for (const item of list) if (item.active) n += 1;
  return n;
}

/**
 * Set `world` to the named scene (start, play, surge or end; any other name is start) and
 * return the screen to draw over it and the best score to show. The surge scene fast-forwards
 * to wave 4 so the frame is crowded; the end scene plays until the skiff is destroyed. The
 * play and surge scenes stop mid-wave, while shards and bullets are still flying, so the
 * frame shows the game in action rather than a cleared field.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'surge' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { x: 0, y: 0 }, null, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'surge') {
    world.startWave(4);
    for (let index = 0; index < SURGE_SECONDS / STEP; index += 1) {
      const pilot = autopilot(world.state, false);
      world.step(STEP, pilot.steer, pilot.aim, pilot.firing, false);
      if (world.state.lives === 0) break;
      if (world.state.wave === 4 && world.state.kills >= 8 && countActive(world.state.enemies) >= 4 && countActive(world.state.bullets) >= 3) break;
    }
    return { screen: world.state.lives === 0 ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const careless = name === 'end';
  for (let index = 0; index < limit / STEP; index += 1) {
    const pilot = autopilot(world.state, careless);
    if (world.step(STEP, pilot.steer, pilot.aim, pilot.firing, false) & EVENT_OVER) break;
    if (!careless && world.state.wave >= 2 && countActive(world.state.enemies) >= 4 && countActive(world.state.bullets) >= 2) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
