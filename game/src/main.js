// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play,
// paused, game over and victory.
//
// ?seed=N fixes the world. ?shot=dawn|dusk|night|day2 (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HURT, EVENT_OVER, EVENT_WIN, EVENT_GATHER, EVENT_BUILD, EVENT_EAT } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SWING, ACTION_BUILD_FIRE, ACTION_BUILD_WALL, ACTION_TORCH, ACTION_COOK, ACTION_EAT_BERRY, ACTION_EAT_ROASTED, ACTION_REFUEL, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function fitCanvas() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0, world.lightLevel());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  /** Gameplay actions read this frame, spent by the next simulation step. */
  let pendingActions = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    pendingActions = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone, build a campfire before dark.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const nights = world.state.stats.nightsSurvived;
    if (nights > best) {
      best = nights;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.lose();
    announce(won
      ? `You survived ${nights} nights.`
      : `Game over on day ${world.state.day}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions !== 0) audio.unlock();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      audio.click();
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    // Gameplay actions are spent by the next step, not here.
    pendingActions |= actions & ~(ACTION_CONFIRM | ACTION_PAUSE);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen shows the world idling in the morning light.
      world.step(world.state, STEP, {});
      return;
    }
    const dir = input.direction();
    const aim = input.mouse;
    const p = world.state.player;
    // The mouse aims in world space: the camera follows the player, clamped
    // to the world like the renderer's.
    const camX = clamp(p.x - window.innerWidth / 2, 0, Math.max(0, WORLD.width - window.innerWidth));
    const camY = clamp(p.y - window.innerHeight / 2, 0, Math.max(0, WORLD.height - window.innerHeight));
    const actions = pendingActions;
    pendingActions = 0;
    const cmd = {
      moveX: dir.x,
      moveY: dir.y,
      aimX: camX + aim.x,
      aimY: camY + aim.y,
      swing: Boolean(actions & ACTION_SWING),
      build: actions & ACTION_BUILD_FIRE ? 'fire' : actions & ACTION_BUILD_WALL ? 'wall' : actions & ACTION_TORCH ? 'torch' : null,
      cook: Boolean(actions & ACTION_COOK),
      eat: actions & ACTION_EAT_BERRY ? 'berry' : actions & ACTION_EAT_ROASTED ? 'roasted' : null,
      refuel: Boolean(actions & ACTION_REFUEL),
    };
    const events = world.step(world.state, STEP, cmd);
    if (events & EVENT_HURT) {
      audio.hurt();
      announce('A wolf bit you!');
    }
    if (events & EVENT_GATHER) audio.pickup();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.lightLevel());
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwood. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
