// Emberwood: Survive the Night — tuning constants. One job: every number the
// world, the renderer and the screenshot scenes agree on.
export const WORLD = { width: 1800, height: 1300 };

/** Fixed simulation step, seconds. */
export const STEP = 1 / 60;

/** One full day/night cycle, seconds of play. */
export const DAY_SECONDS = 150;

/** How many nights the player must survive to win. */
export const NIGHTS_TO_WIN = 3;

/** Clock fractions: dawn 0.00-0.06, day 0.06-0.55, dusk 0.55-0.65, night 0.65-0.94, dawn 0.94-1.00. */
export const PHASE = { DAWN_END: 0.06, DAY_END: 0.55, DUSK_END: 0.65, NIGHT_END: 0.94 };

export const PLAYER = {
  speed: 178,
  radius: 15,
  maxHp: 100,
  maxHunger: 100,
  /** Hunger drains from full to empty in this many seconds. */
  hungerSeconds: 300,
  /** Axe reach, pixels from the player's centre. */
  swingReach: 82,
  swingCooldown: 0.42,
  axeDamage: 34,
};

export const WOLF = {
  speed: 152,
  radius: 14,
  hp: 68,
  biteDamage: 8,
  biteCooldown: 1.0,
  /** A wolf will not come closer than this to a burning campfire. */
  fireKeepOut: 195,
  /** Below this health a wolf turns and runs. */
  fleeBelowHp: 25,
};

/** What each build costs, and what eating restores. */
export const COSTS = {
  fire: { wood: 3, stone: 2 },
  wall: { wood: 4 },
  torch: { wood: 1, fiber: 1 },
  roast: { berries: 2 },
};
export const FOOD = {
  berryHunger: 22,
  berryHp: 2,
  roastedHunger: 45,
  roastedHp: 6,
};

export const FIRE = {
  lightRadius: 235,
  /** Seconds a fresh campfire burns before it needs wood again. */
  fuelSeconds: 200,
  refuelWood: 2,
  refuelSeconds: 120,
};
export const WALL_HP = 60;
export const TORCH_SECONDS = 90;

/** Nodes: hits to empty one, and what each hit yields. */
export const NODES = {
  tree: { hits: 3, yield: { wood: 1 } },
  rock: { hits: 3, yield: { stone: 1 } },
  bush: { hits: 1, yield: { berries: 2 }, regrowSeconds: 50 },
  grass: { hits: 1, yield: { fiber: 2 } },
};

export const BEST_KEY = 'emberwood-best-days';
