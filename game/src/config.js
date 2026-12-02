// LUMEN DRIFT — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. A salvage skiff drifts through a neon asteroid field, shooting void shards
// for score and scooping the salvage cores they drop. Waves get denser and faster.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 15,
  accel: 1500,
  maxSpeed: 430,
  drag: 0.86, // velocity kept per second while coasting (applied as pow(drag, dt*60))
  fireInterval: 0.17,
  rapidInterval: 0.09,
  bulletSpeed: 760,
  bulletRadius: 4,
  invulnerable: 2.0,
  respawnX: 640,
  respawnY: 615,
};

export const LIVES = 3;

/** Enemy kinds: drifter (slow hexagon), darter (fast homing dart), splitter (tough, breaks in two). */
export const ENEMY = {
  drifter: { radius: 19, hp: 1, speed: 95, score: 50, turn: 0 },
  darter: { radius: 13, hp: 1, speed: 215, score: 100, turn: 2.4 },
  splitter: { radius: 27, hp: 3, speed: 72, score: 150, turn: 0 },
  mini: { radius: 10, hp: 1, speed: 260, score: 25, turn: 3.2 },
};

/** Wave n fields 4 + 2n shards; the mix shifts from drifters toward darters and splitters. */
export const WAVE = {
  baseCount: 4,
  perWave: 2,
  spawnInterval: 0.7,
  spawnIntervalMin: 0.28,
  speedPerWave: 9,
  maxSpeedBonus: 120,
  clearBonus: 250,
};

export const COMBO = {
  window: 2.5, // seconds without a kill before the combo chain breaks
  maxMultiplier: 8,
};

export const PICKUP = {
  radius: 13,
  dropChance: 0.14,
  life: 9, // seconds before a pickup fades
  rapidSeconds: 8,
  spreadSeconds: 8,
  coreScore: 250,
};

export const POOL = { bullets: 128, enemies: 64, particles: 256, pickups: 16, stars: 110, rocks: 14 };

export const PALETTE = {
  backdrop: '#070a18',
  space: '#0b1026',
  nebulaA: '#141b3d',
  nebulaB: '#1d1440',
  rock: '#2b3352',
  rockEdge: '#4a5578',
  player: '#7fe7ff',
  playerCore: '#eafcff',
  bullet: '#ffe066',
  drifter: '#ff7a59',
  darter: '#ff4d6d',
  splitter: '#c77dff',
  mini: '#e0aaff',
  core: '#ffd166',
  shield: '#5eead4',
  rapid: '#f472b6',
  spread: '#a3e635',
  panel: '#12172e',
  panelEdge: '#2c3760',
  text: '#eef1f5',
  muted: '#93a0c2',
  danger: '#ff5d5d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-drift.best';
