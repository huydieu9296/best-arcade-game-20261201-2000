// The game's rules and state, with no drawing and no browser in it: the skiff, its bullets,
// the waves of void shards, pickups, the combo chain and the score. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react (sounds, announcements)
// without the world knowing about screens or audio. Pools are allocated once, at boot.
import { COMBO, ENEMY, FIELD, LIVES, PICKUP, PLAYER, POOL, WAVE } from './config.js';
import { pick, range } from './random.js';

export const EVENT_SHOOT = 1;
export const EVENT_KILL = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_PICKUP = 16;
export const EVENT_WAVE = 32;

const PICKUP_KINDS = ['core', 'shield', 'rapid', 'spread'];

function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = {
    x: PLAYER.respawnX, y: PLAYER.respawnY, vx: 0, vy: 0,
    angle: -Math.PI / 2, fireTimer: 0, invulnerable: 0,
    shield: false, rapidTimer: 0, spreadTimer: 0,
  };
  const bullets = [];
  for (let i = 0; i < POOL.bullets; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) {
    enemies.push({ active: false, kind: 'drifter', x: 0, y: 0, vx: 0, vy: 0, hp: 1, radius: 10, score: 0, turn: 0, spin: 0, angle: 0, flash: 0 });
  }
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff' });
  }
  const pickups = [];
  for (let i = 0; i < POOL.pickups; i += 1) {
    pickups.push({ active: false, kind: 'core', x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }
  const stars = [];
  for (let i = 0; i < POOL.stars; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, size: range(random, 1, 2.4), phase: random() * Math.PI * 2 });
  }
  const rocks = [];
  for (let i = 0; i < POOL.rocks; i += 1) {
    rocks.push({
      x: random() * FIELD.width, y: random() * FIELD.height,
      vx: range(random, -14, 14), vy: range(random, -10, 10),
      radius: range(random, 26, 64), spin: range(random, -0.25, 0.25), angle: random() * Math.PI * 2,
      points: 7 + Math.floor(random() * 4),
    });
  }

  const state = {
    player, bullets, enemies, particles, pickups, stars, rocks,
    score: 0, lives: LIVES, wave: 1, combo: 0, comboTimer: 0, multiplier: 1,
    kills: 0, shotsFired: 0, hits: 0, elapsed: 0, shake: 0,
    spawnQueue: 0, spawnTimer: 0, betweenWaves: 0, banner: '', bannerTimer: 0, ambientTimer: 0,
  };

  function free(list) {
    for (let i = 0; i < list.length; i += 1) if (!list[i].active) return list[i];
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const v = range(random, speed * 0.3, speed);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = range(random, 0.3, 0.7);
      p.life = p.maxLife;
      p.size = range(random, 2, 4.5);
      p.color = color;
    }
  }

  function waveSize(n) {
    return WAVE.baseCount + WAVE.perWave * n;
  }

  function waveMix(n) {
    // Early waves are mostly drifters; darters appear from wave 2, splitters from wave 3.
    const bag = ['drifter', 'drifter', 'drifter'];
    if (n >= 2) bag.push('darter', 'darter');
    if (n >= 3) bag.push('splitter');
    if (n >= 4) bag.push('darter', 'splitter');
    if (n >= 6) bag.push('darter');
    return bag;
  }

  function startWave(n) {
    state.wave = n;
    state.spawnQueue = waveSize(n);
    state.spawnTimer = 0.4;
    state.betweenWaves = 0;
    state.banner = `WAVE ${n}`;
    state.bannerTimer = 2.0;
  }

  function spawnEnemy() {
    const enemy = free(enemies);
    if (enemy === null) return;
    const kind = pick(random, waveMix(state.wave));
    const spec = ENEMY[kind];
    // Enter from a random edge, at least 260px from the skiff.
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 12; tries += 1) {
      const edge = Math.floor(random() * 4);
      if (edge === 0) { x = random() * FIELD.width; y = -30; }
      else if (edge === 1) { x = FIELD.width + 30; y = random() * FIELD.height; }
      else if (edge === 2) { x = random() * FIELD.width; y = FIELD.height + 30; }
      else { x = -30; y = random() * FIELD.height; }
      if (distSq(x, y, player.x, player.y) > 260 * 260) break;
    }
    const aimX = FIELD.width / 2 + range(random, -260, 260);
    const aimY = FIELD.height / 2 + range(random, -180, 180);
    const angle = Math.atan2(aimY - y, aimX - x);
    const speed = Math.min(spec.speed + WAVE.speedPerWave * (state.wave - 1), spec.speed + WAVE.maxSpeedBonus);
    enemy.active = true;
    enemy.kind = kind;
    enemy.x = x;
    enemy.y = y;
    enemy.vx = Math.cos(angle) * speed;
    enemy.vy = Math.sin(angle) * speed;
    enemy.hp = spec.hp;
    enemy.radius = spec.radius;
    enemy.score = spec.score;
    enemy.turn = spec.turn;
    enemy.spin = range(random, -1.6, 1.6);
    enemy.angle = random() * Math.PI * 2;
    enemy.flash = 0;
  }

  function spawnMinis(x, y) {
    for (let i = 0; i < 2; i += 1) {
      const mini = free(enemies);
      if (mini === null) return;
      const spec = ENEMY.mini;
      const angle = random() * Math.PI * 2;
      mini.active = true;
      mini.kind = 'mini';
      mini.x = x;
      mini.y = y;
      mini.vx = Math.cos(angle) * spec.speed;
      mini.vy = Math.sin(angle) * spec.speed;
      mini.hp = spec.hp;
      mini.radius = spec.radius;
      mini.score = spec.score;
      mini.turn = spec.turn;
      mini.spin = range(random, -2, 2);
      mini.angle = random() * Math.PI * 2;
      mini.flash = 0;
    }
  }

  function dropPickup(x, y) {
    if (random() > PICKUP.dropChance) return;
    const pickup = free(pickups);
    if (pickup === null) return;
    pickup.active = true;
    pickup.kind = pick(random, PICKUP_KINDS);
    pickup.x = x;
    pickup.y = y;
    const angle = random() * Math.PI * 2;
    pickup.vx = Math.cos(angle) * 40;
    pickup.vy = Math.sin(angle) * 40;
    pickup.life = PICKUP.life;
  }

  function killEnemy(enemy, award) {
    enemy.active = false;
    const color = { drifter: '#ff7a59', darter: '#ff4d6d', splitter: '#c77dff', mini: '#e0aaff' }[enemy.kind];
    burst(enemy.x, enemy.y, color, enemy.kind === 'splitter' ? 22 : 14, 260);
    if (enemy.kind === 'splitter') spawnMinis(enemy.x, enemy.y);
    if (award) {
      state.kills += 1;
      state.combo += 1;
      state.comboTimer = COMBO.window;
      state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / 2));
      state.score += enemy.score * state.multiplier;
      dropPickup(enemy.x, enemy.y);
    }
  }

  function fireBullet(angle) {
    const bullet = free(bullets);
    if (bullet === null) return false;
    bullet.active = true;
    bullet.x = player.x + Math.cos(angle) * (PLAYER.radius + 8);
    bullet.y = player.y + Math.sin(angle) * (PLAYER.radius + 8);
    bullet.vx = Math.cos(angle) * PLAYER.bulletSpeed + player.vx * 0.4;
    bullet.vy = Math.sin(angle) * PLAYER.bulletSpeed + player.vy * 0.4;
    bullet.life = 1.1;
    state.shotsFired += 1;
    return true;
  }

  function reset() {
    player.x = PLAYER.respawnX;
    player.y = PLAYER.respawnY;
    player.vx = 0;
    player.vy = 0;
    player.angle = -Math.PI / 2;
    player.fireTimer = 0;
    player.invulnerable = 0;
    player.shield = false;
    player.rapidTimer = 0;
    player.spreadTimer = 0;
    for (const b of bullets) b.active = false;
    for (const e of enemies) e.active = false;
    for (const p of particles) p.active = false;
    for (const p of pickups) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.kills = 0;
    state.shotsFired = 0;
    state.hits = 0;
    state.elapsed = 0;
    state.shake = 0;
    state.betweenWaves = 0;
    state.banner = '';
    state.bannerTimer = 0;
    state.ambientTimer = 0;
    startWave(1);
  }

  /**
   * One fixed step. `steer` is {x, y} in [-1, 1], `aim` the mouse position in field
   * coordinates, `firing` whether the trigger is held. With `harmless` set (the title
   * screen's backdrop) shards drift but nothing touches the skiff and nothing scores.
   */
  function step(dt, steer, aim, firing, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }

    // Backdrop rocks drift and wrap; stars only twinkle (the renderer reads their phase).
    for (const rock of rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      const m = rock.radius + 20;
      if (rock.x < -m) rock.x = FIELD.width + m;
      else if (rock.x > FIELD.width + m) rock.x = -m;
      if (rock.y < -m) rock.y = FIELD.height + m;
      else if (rock.y > FIELD.height + m) rock.y = -m;
    }

    // The skiff: thrust, drag, clamp to the field, aim at the mouse, fire.
    const accel = PLAYER.accel * dt;
    player.vx += steer.x * accel;
    player.vy += steer.y * accel;
    const drag = PLAYER.drag ** (dt * 60);
    player.vx *= drag;
    player.vy *= drag;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > PLAYER.maxSpeed) {
      player.vx = (player.vx / speed) * PLAYER.maxSpeed;
      player.vy = (player.vy / speed) * PLAYER.maxSpeed;
    }
    player.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, player.y + player.vy * dt));
    if (aim !== null) player.angle = Math.atan2(aim.y - player.y, aim.x - player.x);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.rapidTimer > 0) player.rapidTimer = Math.max(0, player.rapidTimer - dt);
    if (player.spreadTimer > 0) player.spreadTimer = Math.max(0, player.spreadTimer - dt);
    if (speed > 120 && random() < 0.35) {
      const p = free(particles);
      if (p !== null) {
        p.active = true;
        p.x = player.x - Math.cos(player.angle) * PLAYER.radius;
        p.y = player.y - Math.sin(player.angle) * PLAYER.radius;
        p.vx = -player.vx * 0.15 + range(random, -20, 20);
        p.vy = -player.vy * 0.15 + range(random, -20, 20);
        p.maxLife = 0.3;
        p.life = 0.3;
        p.size = 2.5;
        p.color = '#7fe7ff';
      }
    }
    player.fireTimer -= dt;
    if (firing && !harmless && player.fireTimer <= 0) {
      const interval = player.rapidTimer > 0 ? PLAYER.rapidInterval : PLAYER.fireInterval;
      const spread = player.spreadTimer > 0;
      let fired = false;
      if (spread) {
        for (const offset of [-0.19, 0, 0.19]) fired = fireBullet(player.angle + offset) || fired;
      } else {
        fired = fireBullet(player.angle);
      }
      if (fired) {
        player.fireTimer = interval;
        events |= EVENT_SHOOT;
      }
    }

    // Waves: feed the spawn queue, then wait for the field to clear before the next wave.
    // On the title screen (harmless) a few shards drift through as a living backdrop.
    if (harmless) {
      state.ambientTimer -= dt;
      if (state.ambientTimer <= 0 && enemies.filter((e) => e.active).length < 5) {
        spawnEnemy();
        state.ambientTimer = 1.4;
      }
    }
    if (!harmless) {
      if (state.spawnQueue > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnEnemy();
          state.spawnQueue -= 1;
          state.spawnTimer = Math.max(WAVE.spawnIntervalMin, WAVE.spawnInterval * (0.94 ** (state.wave - 1)));
        }
      } else if (!enemies.some((e) => e.active)) {
        if (state.betweenWaves <= 0) {
          state.score += WAVE.clearBonus * state.wave;
          state.betweenWaves = 2.2;
          state.banner = `WAVE ${state.wave} CLEAR  +${WAVE.clearBonus * state.wave}`;
          state.bannerTimer = 2.2;
          events |= EVENT_WAVE;
        } else {
          state.betweenWaves -= dt;
          if (state.betweenWaves <= 0) startWave(state.wave + 1);
        }
      }
    }

    // Bullets fly and hit shards.
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
        continue;
      }
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const rr = enemy.radius + PLAYER.bulletRadius;
        if (distSq(bullet.x, bullet.y, enemy.x, enemy.y) > rr * rr) continue;
        bullet.active = false;
        state.hits += 1;
        enemy.hp -= 1;
        enemy.flash = 0.12;
        if (enemy.hp <= 0) {
          killEnemy(enemy, !harmless);
          events |= EVENT_KILL;
        }
        break;
      }
    }

    // Shards drift; darters and minis steer toward the skiff; all bounce off the walls.
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      if (enemy.flash > 0) enemy.flash = Math.max(0, enemy.flash - dt);
      enemy.angle += enemy.spin * dt;
      if (!harmless && enemy.turn > 0) {
        const want = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        const have = Math.atan2(enemy.vy, enemy.vx);
        let diff = want - have;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn = Math.max(-enemy.turn * dt, Math.min(enemy.turn * dt, diff));
        const newAngle = have + turn;
        const spd = Math.hypot(enemy.vx, enemy.vy);
        enemy.vx = Math.cos(newAngle) * spd;
        enemy.vy = Math.sin(newAngle) * spd;
      }
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      if (enemy.x < enemy.radius) { enemy.x = enemy.radius; enemy.vx = Math.abs(enemy.vx); }
      else if (enemy.x > FIELD.width - enemy.radius) { enemy.x = FIELD.width - enemy.radius; enemy.vx = -Math.abs(enemy.vx); }
      if (enemy.y < enemy.radius) { enemy.y = enemy.radius; enemy.vy = Math.abs(enemy.vy); }
      else if (enemy.y > FIELD.height - enemy.radius) { enemy.y = FIELD.height - enemy.radius; enemy.vy = -Math.abs(enemy.vy); }
    }

    // Pickups drift, fade, and get scooped.
    for (const pickup of pickups) {
      if (!pickup.active) continue;
      pickup.x += pickup.vx * dt;
      pickup.y += pickup.vy * dt;
      pickup.vx *= 0.98;
      pickup.vy *= 0.98;
      pickup.life -= dt;
      if (pickup.life <= 0) {
        pickup.active = false;
        continue;
      }
      if (harmless) continue;
      const rr = pickup.radius + PLAYER.radius;
      if (distSq(pickup.x, pickup.y, player.x, player.y) > rr * rr) continue;
      pickup.active = false;
      if (pickup.kind === 'core') state.score += PICKUP.coreScore * state.multiplier;
      else if (pickup.kind === 'shield') player.shield = true;
      else if (pickup.kind === 'rapid') player.rapidTimer = PICKUP.rapidSeconds;
      else if (pickup.kind === 'spread') player.spreadTimer = PICKUP.spreadSeconds;
      events |= EVENT_PICKUP;
    }

    // Particles fade.
    for (const p of particles) {
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }

    // A shard touching the skiff costs a life (or the shield), and the skiff respawns.
    if (!harmless && player.invulnerable === 0) {
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const rr = enemy.radius + PLAYER.radius - 2;
        if (distSq(enemy.x, enemy.y, player.x, player.y) > rr * rr) continue;
        if (player.shield) {
          player.shield = false;
          player.invulnerable = 1.2;
          killEnemy(enemy, true);
          state.shake = 0.35;
          events |= EVENT_KILL | EVENT_HIT;
        } else {
          killEnemy(enemy, false);
          state.lives -= 1;
          state.combo = 0;
          state.multiplier = 1;
          state.comboTimer = 0;
          state.shake = 0.5;
          burst(player.x, player.y, '#7fe7ff', 26, 320);
          events |= EVENT_HIT;
          if (state.lives <= 0) {
            events |= EVENT_OVER;
          } else {
            player.x = PLAYER.respawnX;
            player.y = PLAYER.respawnY;
            player.vx = 0;
            player.vy = 0;
            player.invulnerable = PLAYER.invulnerable;
          }
        }
        break;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, startWave };
}
