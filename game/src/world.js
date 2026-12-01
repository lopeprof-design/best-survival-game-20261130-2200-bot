// Emberwood's world: the clearing, the day/night clock, gathering, building,
// wolves, hunger and health. Every rule the player feels lives here; the
// renderer only paints this state and main.js only feeds it input.
import {
  WORLD, STEP, DAY_SECONDS, PHASE, PLAYER, WOLF, COSTS, FOOD,
  FIRE, WALL_HP, TORCH_SECONDS, NODES, NIGHTS_TO_WIN,
} from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_HURT = 4;
export const EVENT_WOLF_DOWN = 8;
export const EVENT_EAT = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_DAY = 128;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(rng) {
  const world = {
    rng,
    state: null,
    reset,
    step,
    setClock,
    setDay,
    setRain,
    summonWolfAt,
    lightLevel,
    phaseName,
    isNight,
    nearestFire,
    canAfford,
    tryBuild,
    tryCook,
    tryEat,
    tryRefuel,
  };

  function freshState() {
    return {
      day: 1,
      clock: 0.08,
      time: 0,
      player: {
        x: WORLD.width / 2, y: WORLD.height / 2,
        hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
        facing: -Math.PI / 2, swingT: 0, swingCd: 0,
        torchT: 0, lastHurtAt: -99,
        inv: { wood: 0, stone: 0, berries: 0, fiber: 0, roasted: 0 },
      },
      nodes: [],
      structures: [],
      wolves: [],
      particles: [],
      floats: [],
      toasts: [],
      rain: false,
      wolfSpawnT: 0,
      wolvesSpawnedTonight: 0,
      over: false,
      won: false,
      stats: { gathered: 0, built: 0, wolvesRepelled: 0, nightsSurvived: 0 },
    };
  }

  function scatterNodes(state) {
    const r = world.rng;
    const clear = (x, y) => dist(x, y, WORLD.width / 2, WORLD.height / 2) > 130;
    const place = (kind, count, margin) => {
      for (let i = 0; i < count; i += 1) {
        const x = r.range(margin, WORLD.width - margin);
        const y = r.range(margin, WORLD.height - margin);
        if (!clear(x, y)) continue;
        state.nodes.push({
          kind, x, y,
          hp: NODES[kind].hits, maxHp: NODES[kind].hits,
          berries: kind === 'bush' ? 1 : 0, regrowT: 0,
          variant: r.int(0, 2), sway: r.range(0, TAU),
        });
      }
    };
    place('tree', 42, 60);
    place('rock', 18, 60);
    place('bush', 15, 60);
    place('grass', 34, 50);
    // Ground speckles and flowers the renderer paints; fixed at reset so the
    // world always looks the same for one seed.
    state.speckles = [];
    for (let i = 0; i < 420; i += 1) {
      state.speckles.push({ x: r.range(0, WORLD.width), y: r.range(0, WORLD.height), s: r.range(1, 3), c: r.int(0, 2) });
    }
    state.flowers = [];
    for (let i = 0; i < 26; i += 1) {
      state.flowers.push({ x: r.range(40, WORLD.width - 40), y: r.range(40, WORLD.height - 40), c: r.pick(['#e86a8a', '#f2d06b', '#c9a7ff']) });
    }
  }

  function reset() {
    world.state = freshState();
    scatterNodes(world.state);
    return world.state;
  }

  /** Shot scenes only: put the clock at a fraction of the day. */
  function setClock(fraction) {
    world.state.clock = fraction;
  }

  function setDay(day) {
    world.state.day = day;
  }

  function setRain(on) {
    world.state.rain = on;
  }

  /** Shot scenes only: place a wolf at a chosen spot (still the real wolf). */
  function summonWolfAt(x, y) {
    world.state.wolves.push({
      x, y, hp: WOLF.hp, biteCd: 0, state: 'chase',
      growlT: 0, phase: world.rng.range(0, TAU),
    });
    world.state.wolvesSpawnedTonight += 1;
  }

  function phaseName() {
    const c = world.state.clock;
    if (c < PHASE.DAWN_END || c >= PHASE.NIGHT_END) return 'dawn';
    if (c < PHASE.DAY_END) return 'day';
    if (c < PHASE.DUSK_END) return 'dusk';
    return 'night';
  }

  function isNight() {
    return phaseName() === 'night';
  }

  /** 1.0 at noon, ~0.22 in the dead of night; the renderer lights by this. */
  function lightLevel() {
    const c = world.state.clock;
    if (c < PHASE.DAWN_END) return 0.35 + 0.65 * (c / PHASE.DAWN_END);
    if (c < PHASE.DAY_END) return 1;
    if (c < PHASE.DUSK_END) return 1 - 0.75 * ((c - PHASE.DAY_END) / (PHASE.DUSK_END - PHASE.DAY_END));
    if (c < PHASE.NIGHT_END) return 0.25;
    return 0.25 + 0.75 * ((c - PHASE.NIGHT_END) / (1 - PHASE.NIGHT_END));
  }

  function addFloat(state, x, y, text, color) {
    state.floats.push({ x, y, text, color: color ?? '#fff', life: 1.2 });
  }

  function addToast(state, text) {
    state.toasts.push({ text, life: 3.2 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function nearestFire(state, x, y) {
    let best = null;
    let bestD = Infinity;
    for (const s of state.structures) {
      if (s.kind !== 'fire' || s.fuel <= 0) continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best === null ? null : { fire: best, d: bestD };
  }

  function canAfford(state, cost) {
    const inv = state.player.inv;
    return Object.entries(cost).every(([k, v]) => (inv[k] ?? 0) >= v);
  }

  function pay(state, cost) {
    for (const [k, v] of Object.entries(cost)) state.player.inv[k] -= v;
  }

  function freeSpot(state, x, y, radius) {
    if (x < 50 || y < 50 || x > WORLD.width - 50 || y > WORLD.height - 50) return false;
    for (const n of state.nodes) if (dist(x, y, n.x, n.y) < radius + 26) return false;
    for (const s of state.structures) if (dist(x, y, s.x, s.y) < radius + 34) return false;
    return true;
  }

  /** Build at the player's feet: 'fire' | 'wall' | 'torch'. Returns an event mask. */
  function tryBuild(state, kind) {
    const p = state.player;
    if (kind === 'torch') {
      if (!canAfford(state, COSTS.torch)) return 0;
      pay(state, COSTS.torch);
      p.torchT = TORCH_SECONDS;
      addFloat(state, p.x, p.y - 26, 'Torch lit', '#ffd27a');
      return EVENT_BUILD;
    }
    const cost = COSTS[kind];
    if (!cost || !canAfford(state, cost)) return 0;
    const angle = p.facing;
    const bx = p.x + Math.cos(angle) * 46;
    const by = p.y + Math.sin(angle) * 46;
    if (!freeSpot(state, bx, by, kind === 'fire' ? 30 : 22)) {
      addToast(state, 'No room to build here');
      return 0;
    }
    pay(state, cost);
    if (kind === 'fire') {
      state.structures.push({ kind: 'fire', x: bx, y: by, fuel: FIRE.fuelSeconds });
      addToast(state, 'Campfire built — its light keeps wolves away');
    } else {
      state.structures.push({ kind: 'wall', x: bx, y: by, hp: WALL_HP });
      addToast(state, 'Spike wall raised');
    }
    state.stats.built += 1;
    burst(state, bx, by, '#d8b25c', 10);
    return EVENT_BUILD;
  }

  /** Turn 2 berries into 1 roasted berry, standing by a burning fire. */
  function tryCook(state) {
    const p = state.player;
    const near = nearestFire(state, p.x, p.y);
    if (!near || near.d > 130) {
      addToast(state, 'Cook at a campfire');
      return 0;
    }
    if (!canAfford(state, COSTS.roast)) {
      addToast(state, 'Need 2 berries to roast');
      return 0;
    }
    pay(state, COSTS.roast);
    p.inv.roasted += 1;
    addFloat(state, p.x, p.y - 26, '+1 Roasted berry', '#ff9d5c');
    return EVENT_EAT | EVENT_BUILD;
  }

  function tryEat(state, kind) {
    const p = state.player;
    if (kind === 'berry') {
      if (p.inv.berries < 1) return 0;
      p.inv.berries -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berryHunger);
      p.hp = Math.min(PLAYER.maxHp, p.hp + FOOD.berryHp);
    } else {
      if (p.inv.roasted < 1) return 0;
      p.inv.roasted -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.roastedHunger);
      p.hp = Math.min(PLAYER.maxHp, p.hp + FOOD.roastedHp);
    }
    addFloat(state, p.x, p.y - 26, kind === 'berry' ? '+22 food' : '+45 food', '#ffb347');
    return EVENT_EAT;
  }

  function tryRefuel(state) {
    const p = state.player;
    const near = nearestFire(state, p.x, p.y);
    if (!near || near.d > 130) return 0;
    if (p.inv.wood < FIRE.refuelWood) {
      addToast(state, 'Need 2 wood to feed the fire');
      return 0;
    }
    p.inv.wood -= FIRE.refuelWood;
    near.fire.fuel += FIRE.refuelSeconds;
    addFloat(state, near.fire.x, near.fire.y - 30, 'Fire fed', '#ffb347');
    return EVENT_BUILD;
  }

  function burst(state, x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = world.rng.range(0, TAU);
      const sp = world.rng.range(30, 110);
      state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: world.rng.range(0.3, 0.7), color, size: world.rng.range(2, 4) });
    }
  }

  function swingAt(state) {
    const p = state.player;
    if (p.swingCd > 0) return 0;
    p.swingCd = PLAYER.swingCooldown;
    p.swingT = 0.22;
    const ax = p.x + Math.cos(p.facing) * 44;
    const ay = p.y + Math.sin(p.facing) * 44;
    let events = 0;
    // Wolves first: a swing that lands drives one off.
    for (const w of state.wolves) {
      if (w.hp > 0 && dist(ax, ay, w.x, w.y) < 52) {
        w.hp -= PLAYER.axeDamage;
        const a = Math.atan2(w.y - p.y, w.x - p.x);
        w.x += Math.cos(a) * 26;
        w.y += Math.sin(a) * 26;
        burst(state, w.x, w.y, '#cfd6e4', 8);
        if (w.hp <= 0) {
          state.stats.wolvesRepelled += 1;
          addFloat(state, w.x, w.y - 20, 'Wolf driven off!', '#9fd0ff');
          addToast(state, 'Wolf driven off!');
          events |= EVENT_WOLF_DOWN;
        }
        return events;
      }
    }
    // Then the nearest gatherable node in reach.
    let best = null;
    let bestD = Infinity;
    for (const n of state.nodes) {
      const d = dist(ax, ay, n.x, n.y);
      if (d < PLAYER.swingReach && d < bestD) { bestD = d; best = n; }
    }
    if (best) {
      const kind = best.kind;
      if (kind === 'bush' && best.berries === 0) return events;
      best.hp -= 1;
      const gain = NODES[kind].yield;
      for (const [k, v] of Object.entries(gain)) {
        p.inv[k] = (p.inv[k] ?? 0) + v;
        addFloat(state, best.x, best.y - 24, `+${v} ${k}`, '#ffe9a8');
      }
      state.stats.gathered += 1;
      burst(state, best.x, best.y, kind === 'tree' ? '#7fb069' : kind === 'rock' ? '#9aa3ad' : '#e86a8a', 6);
      if (kind === 'bush') {
        best.berries = 0;
        best.regrowT = NODES.bush.regrowSeconds;
        best.hp = NODES.bush.hits;
      } else if (best.hp <= 0) {
        state.nodes.splice(state.nodes.indexOf(best), 1);
      }
      events |= EVENT_GATHER;
    }
    return events;
  }

  function spawnWolf(state) {
    const r = world.rng;
    const side = r.int(0, 3);
    let x = 0;
    let y = 0;
    if (side === 0) { x = r.range(60, WORLD.width - 60); y = 60; }
    if (side === 1) { x = r.range(60, WORLD.width - 60); y = WORLD.height - 60; }
    if (side === 2) { x = 60; y = r.range(60, WORLD.height - 60); }
    if (side === 3) { x = WORLD.width - 60; y = r.range(60, WORLD.height - 60); }
    state.wolves.push({
      x, y, hp: WOLF.hp, biteCd: 0, state: 'chase',
      growlT: r.range(0, 2), phase: r.range(0, TAU),
    });
    state.wolvesSpawnedTonight += 1;
    addToast(state, 'A wolf howls in the dark…');
  }

  function stepWolves(state, dt) {
    const p = state.player;
    for (const w of state.wolves) {
      if (w.hp <= 0) continue;
      w.biteCd = Math.max(0, w.biteCd - dt);
      w.growlT -= dt;
      const dPlayer = dist(w.x, w.y, p.x, p.y);
      const near = nearestFire(state, w.x, w.y);
      const fireClose = near !== null && near.d < WOLF.fireKeepOut;
      let tx = p.x;
      let ty = p.y;
      let speed = WOLF.speed;
      if (w.hp < WOLF.fleeBelowHp) {
        w.state = 'flee';
        tx = WORLD.width / 2 + (w.x - WORLD.width / 2) * 4;
        ty = WORLD.height / 2 + (w.y - WORLD.height / 2) * 4;
        speed = WOLF.speed * 1.25;
      } else if (fireClose && dPlayer > 120) {
        // Circle the firelight, waiting for the player to step out.
        w.state = 'stalk';
        const f = near.fire;
        const a = Math.atan2(w.y - f.y, w.x - f.x) + dt * 0.35;
        tx = f.x + Math.cos(a) * (WOLF.fireKeepOut + 12);
        ty = f.y + Math.sin(a) * (WOLF.fireKeepOut + 12);
        speed = WOLF.speed * 0.55;
      } else {
        w.state = 'chase';
      }
      // A wall in the way gets chewed instead of walked through.
      let blocked = false;
      for (const s of state.structures) {
        if (s.kind !== 'wall') continue;
        const d = dist(w.x, w.y, s.x, s.y);
        if (d < 44) {
          blocked = true;
          if (w.biteCd <= 0) {
            w.biteCd = WOLF.biteCooldown;
            s.hp -= 10;
            burst(state, s.x, s.y, '#b08954', 5);
            if (s.hp <= 0) {
              state.structures.splice(state.structures.indexOf(s), 1);
              addToast(state, 'A spike wall was smashed!');
            }
          }
        }
      }
      if (!blocked) {
        const a = Math.atan2(ty - w.y, tx - w.x);
        w.x += Math.cos(a) * speed * dt;
        w.y += Math.sin(a) * speed * dt;
      }
      w.x = clamp(w.x, 20, WORLD.width - 20);
      w.y = clamp(w.y, 20, WORLD.height - 20);
      if (w.state === 'chase' && dPlayer < 30 && w.biteCd <= 0) {
        w.biteCd = WOLF.biteCooldown;
        p.hp -= WOLF.biteDamage;
        p.lastHurtAt = state.time;
        const a = Math.atan2(p.y - w.y, p.x - w.x);
        p.x += Math.cos(a) * 14;
        p.y += Math.sin(a) * 14;
        burst(state, p.x, p.y, '#e05252', 8);
      }
      if (w.state === 'flee' && (w.x < 40 || w.x > WORLD.width - 40 || w.y < 40 || w.y > WORLD.height - 40)) {
        w.hp = 0;
      }
    }
    state.wolves = state.wolves.filter((w) => w.hp > 0);
  }

  function step(state, dt, cmd) {
    if (state.over || state.won) return 0;
    let events = 0;
    state.time += dt;
    const p = state.player;

    // Clock and days.
    const prevClock = state.clock;
    state.clock += dt / DAY_SECONDS;
    if (state.clock >= 1) {
      state.clock -= 1;
      state.day += 1;
      state.stats.nightsSurvived += 1;
      state.wolvesSpawnedTonight = 0;
      // A new dawn: berries grow back, fresh nodes sprout, maybe rain.
      for (const n of state.nodes) if (n.kind === 'bush') n.berries = 1;
      const r = world.rng;
      if (state.nodes.filter((n) => n.kind === 'tree').length < 30) {
        for (let i = 0; i < 4; i += 1) {
          state.nodes.push({ kind: 'tree', x: r.range(60, WORLD.width - 60), y: r.range(60, WORLD.height - 60), hp: 3, maxHp: 3, berries: 0, regrowT: 0, variant: r.int(0, 2), sway: r.range(0, TAU) });
        }
      }
      state.rain = r.next() < 0.3;
      if (state.day > NIGHTS_TO_WIN) {
        state.won = true;
        return EVENT_WIN;
      }
      addToast(state, state.day === 2 ? 'Day 2 — you survived the night!' : `Day ${state.day} — ${NIGHTS_TO_WIN - state.day + 1} night${NIGHTS_TO_WIN - state.day + 1 === 1 ? '' : 's'} to go`);
      events |= EVENT_DAY;
    }
    if (prevClock < PHASE.DUSK_END && state.clock >= PHASE.DUSK_END && !state.won) {
      addToast(state, 'Night falls — stay by the fire');
    }

    // Hunger and health.
    p.hunger = Math.max(0, p.hunger - (PLAYER.maxHunger / PLAYER.hungerSeconds) * dt);
    if (p.hunger <= 0) p.hp -= 2 * dt;
    else if (p.hunger > 55 && p.hp < PLAYER.maxHp && state.time - p.lastHurtAt > 5) p.hp = Math.min(PLAYER.maxHp, p.hp + 1.2 * dt);
    if (p.torchT > 0) p.torchT -= dt;

    // Movement.
    const mx = cmd.moveX ?? 0;
    const my = cmd.moveY ?? 0;
    const len = Math.hypot(mx, my);
    if (len > 0.01) {
      p.x += (mx / len) * PLAYER.speed * dt;
      p.y += (my / len) * PLAYER.speed * dt;
      p.facing = Math.atan2(my, mx);
    }
    // Mouse aim overrides facing when the pointer is out.
    if (cmd.aimX !== undefined && cmd.aimY !== undefined) {
      const dx = cmd.aimX - p.x;
      const dy = cmd.aimY - p.y;
      if (Math.hypot(dx, dy) > 24) p.facing = Math.atan2(dy, dx);
    }
    p.x = clamp(p.x, 24, WORLD.width - 24);
    p.y = clamp(p.y, 24, WORLD.height - 24);
    // Soft collision with nodes and structures.
    for (const n of state.nodes) {
      const d = dist(p.x, p.y, n.x, n.y);
      const min = n.kind === 'tree' ? 30 : n.kind === 'rock' ? 30 : 20;
      if (d < min && d > 0.01) {
        p.x += ((p.x - n.x) / d) * (min - d);
        p.y += ((p.y - n.y) / d) * (min - d);
      }
    }
    for (const s of state.structures) {
      const d = dist(p.x, p.y, s.x, s.y);
      const min = s.kind === 'fire' ? 34 : 30;
      if (d < min && d > 0.01) {
        p.x += ((p.x - s.x) / d) * (min - d);
        p.y += ((p.y - s.y) / d) * (min - d);
      }
    }

    p.swingCd = Math.max(0, p.swingCd - dt);
    p.swingT = Math.max(0, p.swingT - dt);
    if (cmd.swing) events |= swingAt(state);
    if (cmd.build) events |= tryBuild(state, cmd.build);
    if (cmd.cook) events |= tryCook(state);
    if (cmd.eat) events |= tryEat(state, cmd.eat);
    if (cmd.refuel) events |= tryRefuel(state);

    // Fire fuel burns down; rain hurries it.
    for (const s of state.structures) {
      if (s.kind === 'fire' && s.fuel > 0) {
        s.fuel -= dt * (state.rain ? 1.6 : 1);
        if (world.rng.next() < dt * 6) {
          state.particles.push({ x: s.x + world.rng.range(-8, 8), y: s.y - 10, vx: world.rng.range(-6, 6), vy: world.rng.range(-34, -18), life: world.rng.range(0.5, 1.1), color: '#8a8f9e', size: world.rng.range(2, 4) });
        }
      }
    }
    // Bushes regrow their berries.
    for (const n of state.nodes) {
      if (n.kind === 'bush' && n.berries === 0) {
        n.regrowT -= dt;
        if (n.regrowT <= 0) { n.berries = 1; n.hp = NODES.bush.hits; }
      }
    }

    // Wolves arrive after dark.
    if (isNight() && !state.won) {
      const want = Math.min(2 + state.day, 6);
      state.wolfSpawnT -= dt;
      if (state.wolvesSpawnedTonight < want && state.wolfSpawnT <= 0) {
        state.wolfSpawnT = 7;
        spawnWolf(state);
      }
      stepWolves(state, dt);
    } else {
      // Daytime: any lingering wolf slinks away.
      for (const w of state.wolves) w.hp = Math.min(w.hp, WOLF.fleeBelowHp - 1);
      stepWolves(state, dt);
    }

    // Particles and floating text fade.
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floats) {
      f.y -= 26 * dt;
      f.life -= dt;
    }
    state.floats = state.floats.filter((f) => f.life > 0);
    for (const t of state.toasts) t.life -= dt;
    state.toasts = state.toasts.filter((t) => t.life > 0);

    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return world;
}
