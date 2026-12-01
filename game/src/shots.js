// The screenshot scenes behind ?shot=dawn|dusk|night|day2. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a small task autopilot (walk to the nearest node, swing, build at a spot,
// stand by the fire and swing at wolves), so the frame is what a short game
// really looks like and the same seed always gives the same frame.
import { WORLD, STEP } from './config.js';

const SCREEN_PLAY = 'play';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function runTasks(world, tasks) {
  const state = world.state;
  for (const task of tasks) {
    if (state.over || state.won) break;
    let steps = 0;
    const maxSteps = (task.maxSeconds ?? 60) * 60;
    for (;;) {
      const { cmd, done } = task(world, state);
      world.step(state, STEP, cmd);
      steps += 1;
      if (done || steps >= maxSteps || state.over || state.won) break;
    }
  }
}

/** A wolf close by is always the first job: swing at it. Null when all clear. */
function defendFirst(state) {
  const p = state.player;
  let wolf = null;
  let wolfD = Infinity;
  for (const w of state.wolves) {
    const d = dist(w.x, w.y, p.x, p.y);
    if (d < wolfD) { wolfD = d; wolf = w; }
  }
  if (wolf && wolfD < 90) return { aimX: wolf.x, aimY: wolf.y, swing: true };
  return null;
}

/**
 * A steering helper for one walk: straight at the target, but when the player
 * stops closing in (a trunk in the way) it sidesteps around the obstacle for a
 * moment, alternating sides.
 */
function makeMover() {
  let lastD = Infinity;
  let stuckSteps = 0;
  let stepCount = 0;
  let sidestepUntil = 0;
  let side = 1;
  return (state, tx, ty) => {
    const p = state.player;
    const d = dist(p.x, p.y, tx, ty);
    stepCount += 1;
    if (d < lastD - 0.5) {
      lastD = d;
      stuckSteps = 0;
    } else {
      stuckSteps += 1;
    }
    if (stuckSteps > 45) {
      sidestepUntil = stepCount + 55;
      side = -side;
      stuckSteps = 0;
    }
    let mx = (tx - p.x) / d;
    let my = (ty - p.y) / d;
    if (stepCount < sidestepUntil) {
      const px = -my * side;
      const py = mx * side;
      const len = Math.hypot(mx + px, my + py) || 1;
      mx = (mx + px) / len;
      my = (my + py) / len;
    }
    return { moveX: mx, moveY: my };
  };
}

/** Walk to the nearest node of `kind` and swing until `count` of `item` is gathered. */
function gatherTask(kind, item, count) {
  let start = null;
  const move = makeMover();
  const task = (world, state) => {
    const defend = defendFirst(state);
    if (defend) return { cmd: defend, done: false };
    const inv = state.player.inv;
    if (start === null) start = inv[item] ?? 0;
    if ((inv[item] ?? 0) >= start + count) return { cmd: {}, done: true };
    let best = null;
    let bestD = Infinity;
    for (const n of state.nodes) {
      if (n.kind !== kind) continue;
      if (kind === 'bush' && n.berries === 0) continue;
      const d = dist(n.x, n.y, state.player.x, state.player.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    if (!best) return { cmd: {}, done: true };
    const p = state.player;
    // Close enough that the axe can only land on this node, not a neighbour.
    if (bestD < 52) return { cmd: { aimX: best.x, aimY: best.y, swing: true }, done: false };
    const step = move(state, best.x, best.y);
    return { cmd: { ...step, aimX: best.x, aimY: best.y }, done: false };
  };
  task.maxSeconds = 45;
  return task;
}

/** Walk toward (tx, ty), face it, and build `kind` 46 px ahead of the player. */
function buildTask(kind, tx, ty) {
  const move = makeMover();
  const task = (world, state) => {
    const defend = defendFirst(state);
    if (defend) return { cmd: defend, done: false };
    const costs = { fire: { wood: 3, stone: 2 }, wall: { wood: 4 } };
    if (!world.canAfford(state, costs[kind])) return { cmd: {}, done: true };
    for (const s of state.structures) {
      if (s.kind === kind && dist(s.x, s.y, tx, ty) < 70) return { cmd: {}, done: true };
    }
    const p = state.player;
    const d = dist(p.x, p.y, tx, ty);
    if (d < 60) return { cmd: { aimX: tx, aimY: ty, build: kind }, done: false };
    const step = move(state, tx, ty);
    return { cmd: { ...step, aimX: tx, aimY: ty }, done: false };
  };
  task.maxSeconds = 25;
  return task;
}

function craftTask(kind) {
  let done = false;
  const move = makeMover();
  const task = (world, state) => {
    const defend = defendFirst(state);
    if (defend) return { cmd: defend, done: false };
    if (done) return { cmd: {}, done: true };
    if (kind === 'torch' && state.player.torchT > 0) return { cmd: {}, done: true };
    if (kind === 'roast' && state.player.inv.roasted > 0) return { cmd: {}, done: true };
    if (kind === 'torch' && !world.canAfford(state, { wood: 1, fiber: 1 })) return { cmd: {}, done: true };
    if (kind === 'roast' && !world.canAfford(state, { berries: 2 })) return { cmd: {}, done: true };
    if (kind === 'roast') {
      // Roasting happens at the fire: walk to it first.
      const near = world.nearestFire(state, state.player.x, state.player.y);
      if (!near || near.d > 120) {
        const fire = state.structures.find((s) => s.kind === 'fire');
        if (!fire) return { cmd: {}, done: true };
        const step = move(state, fire.x, fire.y);
        return { cmd: step, done: false };
      }
    }
    done = true;
    return { cmd: { build: kind === 'torch' ? 'torch' : undefined, cook: kind === 'roast' }, done: false };
  };
  task.maxSeconds = 20;
  return task;
}

function waitTask(seconds) {
  let elapsed = 0;
  const task = () => {
    elapsed += STEP;
    return { cmd: {}, done: elapsed >= seconds };
  };
  task.maxSeconds = seconds + 5;
  return task;
}

function waitClockTask(target) {
  const task = (world, state) => ({ cmd: {}, done: state.clock >= target });
  task.maxSeconds = 60;
  return task;
}

function setClockTask(fraction) {
  let done = false;
  const task = (world) => {
    if (!done) { world.setClock(fraction); done = true; }
    return { cmd: {}, done };
  };
  task.maxSeconds = 5;
  return task;
}

function setDayTask(day) {
  let done = false;
  const task = (world) => {
    if (!done) { world.setDay(day); done = true; }
    return { cmd: {}, done };
  };
  task.maxSeconds = 5;
  return task;
}

function setRainTask(on) {
  let done = false;
  const task = (world) => {
    if (!done) { world.setRain(on); done = true; }
    return { cmd: {}, done };
  };
  task.maxSeconds = 5;
  return task;
}

function summonTask(dx, dy) {
  let done = false;
  const task = (world, state) => {
    if (!done) {
      world.summonWolfAt(state.player.x + dx, state.player.y + dy);
      done = true;
    }
    return { cmd: {}, done };
  };
  task.maxSeconds = 5;
  return task;
}

/** Stand by the fire and swing at any wolf that comes close, for `seconds`. */
function fightTask(seconds) {
  let elapsed = 0;
  const move = makeMover();
  const task = (world, state) => {
    elapsed += STEP;
    const p = state.player;
    let wolf = null;
    let wolfD = Infinity;
    for (const w of state.wolves) {
      const d = dist(w.x, w.y, p.x, p.y);
      if (d < wolfD) { wolfD = d; wolf = w; }
    }
    if (wolf && wolfD < 95) {
      if (wolfD < 70) return { cmd: { aimX: wolf.x, aimY: wolf.y, swing: true }, done: elapsed >= seconds };
      const step = move(state, wolf.x, wolf.y);
      return { cmd: { ...step, aimX: wolf.x, aimY: wolf.y }, done: elapsed >= seconds };
    }
    const fire = state.structures.find((s) => s.kind === 'fire');
    if (fire) {
      const d = dist(p.x, p.y, fire.x + 60, fire.y + 40);
      if (d > 12) {
        const step = move(state, fire.x + 60, fire.y + 40);
        return { cmd: step, done: elapsed >= seconds };
      }
    }
    return { cmd: {}, done: elapsed >= seconds };
  };
  task.maxSeconds = seconds + 5;
  return task;
}

/**
 * Set `world` to the named scene (dawn, dusk, night or day2) and return the
 * screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  const cx = WORLD.width / 2;
  const cy = WORLD.height / 2;
  if (name === 'dusk') {
    runTasks(world, [
      gatherTask('tree', 'wood', 8),
      gatherTask('rock', 'stone', 4),
      gatherTask('grass', 'fiber', 2),
      buildTask('fire', cx + 80, cy + 30),
      buildTask('wall', cx - 10, cy - 60),
      gatherTask('bush', 'berries', 2),
      waitClockTask(0.585),
      waitTask(1),
    ]);
  } else if (name === 'night') {
    runTasks(world, [
      gatherTask('tree', 'wood', 8),
      gatherTask('rock', 'stone', 4),
      gatherTask('grass', 'fiber', 2),
      buildTask('fire', cx + 80, cy + 30),
      buildTask('wall', cx - 10, cy - 60),
      craftTask('torch'),
      setClockTask(0.7),
      summonTask(-260, -90),
      summonTask(280, 70),
      fightTask(7),
      summonTask(-240, 120),
      summonTask(250, -140),
      waitTask(1.5),
    ]);
  } else if (name === 'day2') {
    runTasks(world, [
      gatherTask('tree', 'wood', 8),
      gatherTask('rock', 'stone', 4),
      buildTask('fire', cx + 80, cy + 30),
      buildTask('wall', cx - 10, cy - 60),
      gatherTask('bush', 'berries', 4),
      craftTask('roast'),
      setDayTask(2),
      setRainTask(true),
      setClockTask(0.12),
      gatherTask('tree', 'wood', 3),
      waitTask(2),
    ]);
  } else {
    // dawn (the default): morning of day 1, fire lit, gathering under way.
    runTasks(world, [
      gatherTask('tree', 'wood', 4),
      gatherTask('rock', 'stone', 2),
      buildTask('fire', cx + 80, cy + 30),
      gatherTask('bush', 'berries', 2),
      waitTask(2),
    ]);
  }
  return { screen: SCREEN_PLAY };
}
