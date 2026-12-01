// Emberwood's renderer: one canvas, painted every frame. The world is drawn in
// world space under a camera that follows the player, then a night overlay
// with holes punched for firelight, then the HUD in screen space.
import { WORLD, PLAYER, PHASE, NIGHTS_TO_WIN } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  const camera = { x: 0, y: 0 };
  let viewW = 1280;
  let viewH = 720;

  function resize(w, h) {
    viewW = w;
    viewH = h;
    canvas.width = w;
    canvas.height = h;
    lightCanvas.width = w;
    lightCanvas.height = h;
  }

  function updateCamera(state) {
    const p = state.player;
    camera.x = clamp(p.x - viewW / 2, 0, Math.max(0, WORLD.width - viewW));
    camera.y = clamp(p.y - viewH / 2, 0, Math.max(0, WORLD.height - viewH));
  }

  function toScreen(x, y) {
    return { x: x - camera.x, y: y - camera.y };
  }

  function phaseLabel(state) {
    const c = state.clock;
    if (c < PHASE.DAWN_END || c >= PHASE.NIGHT_END) return 'Dawn';
    if (c < PHASE.DAY_END) return 'Day';
    if (c < PHASE.DUSK_END) return 'Dusk';
    return 'Night';
  }

  function drawGround(state, light) {
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    const top = light > 0.8 ? '#6da24f' : light > 0.5 ? '#5d8f47' : '#3c5a33';
    const bottom = light > 0.8 ? '#557f3e' : light > 0.5 ? '#476f38' : '#2c4426';
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
    // Ground speckles.
    for (const s of state.speckles) {
      const p = toScreen(s.x, s.y);
      if (p.x < -4 || p.x > viewW + 4 || p.y < -4 || p.y > viewH + 4) continue;
      ctx.fillStyle = s.c === 0 ? 'rgba(0,0,0,0.10)' : s.c === 1 ? 'rgba(255,255,220,0.07)' : 'rgba(30,60,20,0.16)';
      ctx.fillRect(p.x, p.y, s.s, s.s);
    }
    // Flowers.
    for (const f of state.flowers) {
      const p = toScreen(f.x, f.y);
      if (p.x < -4 || p.x > viewW + 4 || p.y < -4 || p.y > viewH + 4) continue;
      ctx.fillStyle = f.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, TAU);
      ctx.fill();
    }
  }

  function drawNode(state, n, time) {
    const p = toScreen(n.x, n.y);
    if (p.x < -90 || p.x > viewW + 90 || p.y < -90 || p.y > viewH + 90) return;
    const sway = Math.sin(time * 0.9 + n.sway) * 2;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (n.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.20)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 22, 7, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(-4, -6, 8, 22);
      if (n.variant === 0) {
        // Pine.
        ctx.fillStyle = '#2e6b34';
        for (let i = 0; i < 3; i += 1) {
          const w = 34 - i * 9;
          const y = -6 - i * 16;
          ctx.beginPath();
          ctx.moveTo(-w / 2 + sway * 0.3, y + 14);
          ctx.lineTo(sway * 0.3, y - 8);
          ctx.lineTo(w / 2 + sway * 0.3, y + 14);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // Oak.
        ctx.fillStyle = '#3f7d3a';
        ctx.beginPath();
        ctx.arc(-12 + sway, -20, 15, 0, TAU);
        ctx.arc(12 + sway, -20, 15, 0, TAU);
        ctx.arc(0 + sway, -34, 17, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#548c46';
        ctx.beginPath();
        ctx.arc(-6 + sway, -26, 10, 0, TAU);
        ctx.arc(8 + sway, -24, 9, 0, TAU);
        ctx.fill();
      }
      // Hits left show as a pale ring.
      if (n.hp < n.maxHp) {
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -14, 26, -Math.PI / 2, -Math.PI / 2 + TAU * (n.hp / n.maxHp));
        ctx.stroke();
      }
    } else if (n.kind === 'rock') {
      ctx.fillStyle = 'rgba(0,0,0,0.20)';
      ctx.beginPath();
      ctx.ellipse(0, 10, 20, 6, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8d97a3';
      ctx.beginPath();
      ctx.moveTo(-18, 10);
      ctx.lineTo(-12, -12);
      ctx.lineTo(4, -18);
      ctx.lineTo(18, -4);
      ctx.lineTo(14, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#aab3bd';
      ctx.beginPath();
      ctx.moveTo(-12, -12);
      ctx.lineTo(4, -18);
      ctx.lineTo(10, -8);
      ctx.lineTo(-4, -4);
      ctx.closePath();
      ctx.fill();
      if (n.hp < n.maxHp) {
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -2, 24, -Math.PI / 2, -Math.PI / 2 + TAU * (n.hp / n.maxHp));
        ctx.stroke();
      }
    } else if (n.kind === 'bush') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 8, 18, 5, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2c5e2e';
      ctx.beginPath();
      ctx.arc(-9, 0, 10, 0, TAU);
      ctx.arc(9, 0, 10, 0, TAU);
      ctx.arc(0, -8, 11, 0, TAU);
      ctx.fill();
      if (n.berries > 0) {
        ctx.fillStyle = '#e05252';
        for (const [bx, by] of [[-10, -4], [8, -10], [2, 2], [12, 2]]) {
          ctx.beginPath();
          ctx.arc(bx, by, 3, 0, TAU);
          ctx.fill();
        }
      }
    } else {
      // Grass tuft.
      ctx.strokeStyle = '#7fae56';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [gx, gy, tx2, ty2] of [[-6, 6, -9, -8], [0, 6, 0, -11], [6, 6, 9, -8]]) {
        ctx.moveTo(gx, gy);
        ctx.lineTo(tx2 + sway * 0.4, ty2);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStructure(state, s, time) {
    const p = toScreen(s.x, s.y);
    if (p.x < -260 || p.x > viewW + 260 || p.y < -260 || p.y > viewH + 260) return;
    if (s.kind === 'wall') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = 'rgba(0,0,0,0.20)';
      ctx.beginPath();
      ctx.ellipse(0, 12, 26, 6, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(-24, -14, 48, 8);
      ctx.fillStyle = '#a97a48';
      ctx.fillRect(-24, -5, 48, 8);
      ctx.fillStyle = '#6b4a2b';
      for (let i = -18; i <= 18; i += 12) {
        ctx.beginPath();
        ctx.moveTo(i, -16);
        ctx.lineTo(i + 4, -16);
        ctx.lineTo(i + 2, 4);
        ctx.lineTo(i - 2, 4);
        ctx.closePath();
        ctx.fill();
      }
      if (s.hp < 60) {
        ctx.strokeStyle = 'rgba(40,20,5,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, -14);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-12, 4);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    // Campfire.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 26, 7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7d838d';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 18, Math.sin(a) * 8 + 4, 5, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#5d4126';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, 8);
    ctx.lineTo(12, -2);
    ctx.moveTo(12, 8);
    ctx.lineTo(-12, -2);
    ctx.stroke();
    if (s.fuel > 0) {
      const flick = Math.sin(time * 11 + s.x) * 0.5 + Math.sin(time * 23 + s.y) * 0.5;
      const h = 26 + flick * 3;
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.moveTo(-11, 6);
      ctx.quadraticCurveTo(-13, -h * 0.55, 0, -h);
      ctx.quadraticCurveTo(13, -h * 0.55, 11, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.quadraticCurveTo(-7, -h * 0.4, 0, -h * 0.62);
      ctx.quadraticCurveTo(7, -h * 0.4, 6, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWolf(state, w, time) {
    const p = toScreen(w.x, w.y);
    if (p.x < -60 || p.x > viewW + 60 || p.y < -60 || p.y > viewH + 60) return;
    const pl = state.player;
    const angle = w.state === 'flee'
      ? Math.atan2(w.y - pl.y, w.x - pl.x)
      : Math.atan2(pl.y - w.y, pl.x - w.x);
    const bob = Math.sin(time * 10 + w.phase) * 1.5;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.4);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 20, 6, 0, 0, TAU);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = '#5b6068';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.quadraticCurveTo(-28, -4 + bob, -30, 4 + bob);
    ctx.stroke();
    // Body and head.
    ctx.fillStyle = '#6d727b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 11, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(18, 0, 9, 0, TAU);
    ctx.fill();
    // Ears and snout.
    ctx.fillStyle = '#565b63';
    ctx.beginPath();
    ctx.moveTo(14, -8);
    ctx.lineTo(17, -16);
    ctx.lineTo(21, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8d939c';
    ctx.beginPath();
    ctx.ellipse(26, 2, 6, 4, 0, 0, TAU);
    ctx.fill();
    // Eyes glow at night.
    ctx.fillStyle = '#ff5340';
    ctx.beginPath();
    ctx.arc(20, -3, 1.8, 0, TAU);
    ctx.arc(20, 3, 1.8, 0, TAU);
    ctx.fill();
    // Health ticks.
    if (w.hp < 68) {
      ctx.rotate(-angle);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-16, -26, 32, 4);
      ctx.fillStyle = '#e05252';
      ctx.fillRect(-16, -26, 32 * (w.hp / 68), 4);
    }
    ctx.restore();
  }

  function drawPlayer(state, time) {
    const p = state.player;
    const s = toScreen(p.x, p.y);
    const swing = p.swingT > 0 ? Math.sin((0.22 - p.swingT) / 0.22 * Math.PI) : 0;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 13, 15, 5, 0, 0, TAU);
    ctx.fill();
    // Axe, raised while swinging.
    ctx.save();
    ctx.rotate(p.facing + (swing > 0 ? -1.1 * swing : -0.5));
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(24, 0);
    ctx.stroke();
    ctx.fillStyle = '#b9c1cb';
    ctx.beginPath();
    ctx.moveTo(22, -6);
    ctx.lineTo(30, 0);
    ctx.lineTo(22, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Body: teal tunic, hood, backpack.
    ctx.fillStyle = '#2e7f7a';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#8a6238';
    ctx.beginPath();
    ctx.arc(-4, -2, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#6b4a2b';
    ctx.beginPath();
    ctx.arc(0, -4, 10, Math.PI * 0.95, Math.PI * 2.05);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath();
    ctx.arc(4, -2, 6, 0, TAU);
    ctx.fill();
    // Torch flame in the off hand.
    if (p.torchT > 0) {
      const flick = Math.sin(time * 13) * 2;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.quadraticCurveTo(-16, -18 + flick, -10, -24 + flick);
      ctx.quadraticCurveTo(-4, -16 + flick, -8, -6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Low-health pulse.
    if (p.hp < 30) {
      ctx.strokeStyle = `rgba(224,82,82,${0.35 + 0.25 * Math.sin(time * 6)})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, viewW - 6, viewH - 6);
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      const p = toScreen(pt.x, pt.y);
      ctx.globalAlpha = clamp(pt.life, 0, 1) * 0.8;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pt.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      const p = toScreen(f.x, f.y);
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, p.x, p.y);
      ctx.fillText(f.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawLighting(state, light) {
    const darkness = (1 - light) * 0.62;
    if (darkness <= 0.01) return;
    lightCtx.clearRect(0, 0, viewW, viewH);
    lightCtx.fillStyle = `rgba(6,10,34,${darkness.toFixed(3)})`;
    lightCtx.fillRect(0, 0, viewW, viewH);
    lightCtx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, strength) => {
      const g = lightCtx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(x, y, r, 0, TAU);
      lightCtx.fill();
    };
    for (const s of state.structures) {
      if (s.kind === 'fire' && s.fuel > 0) {
        const p = toScreen(s.x, s.y);
        hole(p.x, p.y, 235, 0.92);
      }
    }
    const p = state.player;
    const ps = toScreen(p.x, p.y);
    hole(ps.x, ps.y, p.torchT > 0 ? 150 : 85, 0.75);
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // Dusk warmth.
    const c = state.clock;
    if (c >= 0.55 && c < 0.65) {
      ctx.fillStyle = 'rgba(255,120,40,0.07)';
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  function drawRain(state, time) {
    if (!state.rain) return;
    ctx.strokeStyle = 'rgba(180,200,230,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 70; i += 1) {
      const x = ((i * 173 + time * 420) % (viewW + 40)) - 20;
      const y = ((i * 97 + time * 640) % (viewH + 40)) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 14);
    }
    ctx.stroke();
  }

  function drawIcon(kind, x, y) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'wood') {
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(-8, -3, 16, 6);
      ctx.fillStyle = '#c9a06a';
      ctx.beginPath();
      ctx.arc(8, 0, 3.5, 0, TAU);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath();
      ctx.moveTo(-7, 5);
      ctx.lineTo(-4, -6);
      ctx.lineTo(5, -6);
      ctx.lineTo(8, 4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'berries') {
      ctx.fillStyle = '#e05252';
      for (const [bx, by] of [[-4, -2], [4, -3], [0, 4]]) {
        ctx.beginPath();
        ctx.arc(bx, by, 3.4, 0, TAU);
        ctx.fill();
      }
    } else if (kind === 'fiber') {
      ctx.strokeStyle = '#7fae56';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.lineTo(-8, -6);
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -8);
      ctx.moveTo(6, 6);
      ctx.lineTo(8, -6);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#c07a3e';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8a5230';
      ctx.fillRect(-2, -8, 4, 6);
    }
    ctx.restore();
  }

  function drawHud(state, light) {
    const p = state.player;
    const panel = 'rgba(10,16,12,0.55)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Top-left: day, phase and the sun/moon dial.
    ctx.fillStyle = panel;
    roundRect(12, 12, 250, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(`Day ${state.day} — ${phaseLabel(state)}`, 24, 34);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#ffd27a';
    ctx.fillText(state.rain ? 'Rain' : (state.clock < 0.65 ? 'Clear sky' : 'Wolves hunt tonight'), 24, 56);
    ctx.fillText(`${NIGHTS_TO_WIN - state.day + 1} night${NIGHTS_TO_WIN - state.day + 1 === 1 ? '' : 's'} to survive`, 24, 72);
    // Sun/moon dial.
    const dialX = 228;
    const dialY = 40;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 16, Math.PI, 0);
    ctx.stroke();
    const ang = Math.PI + state.clock * Math.PI;
    const ox = dialX + Math.cos(ang) * 16;
    const oy = dialY - Math.sin(ang) * 16;
    ctx.fillStyle = light > 0.6 ? '#ffd23e' : '#e8ecf5';
    ctx.beginPath();
    ctx.arc(ox, oy, 7, 0, TAU);
    ctx.fill();
    // Health and hunger bars.
    bar(12, 84, 250, 16, p.hp / 100, '#e05252', `HP ${Math.ceil(p.hp)}`);
    bar(12, 104, 250, 16, p.hunger / 100, '#f08a2e', `Food ${Math.ceil(p.hunger)}`);
    // Toasts, centre-top.
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px system-ui, sans-serif';
    state.toasts.forEach((t, i) => {
      ctx.globalAlpha = clamp(t.life, 0, 1);
      ctx.fillStyle = 'rgba(10,16,12,0.6)';
      const w = ctx.measureText(t.text).width + 24;
      roundRect(viewW / 2 - w / 2, 14 + i * 30, w, 24, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(t.text, viewW / 2, 31 + i * 30);
    });
    ctx.globalAlpha = 1;
    // Bottom hotbar: inventory, then the build keys.
    const inv = p.inv;
    const slots = [
      ['wood', inv.wood], ['stone', inv.stone], ['berries', inv.berries],
      ['fiber', inv.fiber], ['roasted', inv.roasted],
    ];
    const slotW = 74;
    const totalW = slots.length * slotW + (slots.length - 1) * 8;
    const x0 = (viewW - totalW) / 2;
    const y0 = viewH - 58;
    slots.forEach(([kind, count], i) => {
      const x = x0 + i * (slotW + 8);
      ctx.fillStyle = panel;
      roundRect(x, y0, slotW, 40, 8);
      ctx.fill();
      drawIcon(kind, x + 16, y0 + 20);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(count), x + 30, y0 + 26);
    });
    ctx.textAlign = 'center';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText('1 Campfire (3 wood, 2 stone)   2 Spike wall (4 wood)   3 Torch (1 wood, 1 fiber)   4 Roast berries (2)   Q eat berry   E eat roasted   F feed fire', viewW / 2, viewH - 8);
    // Torch timer.
    if (p.torchT > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd27a';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(`Torch ${Math.ceil(p.torchT)}s`, viewW - 16, 30);
    }
    // Wolves nearby.
    if (state.wolves.length > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ff6b5e';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(`${state.wolves.length} ${state.wolves.length === 1 ? 'wolf' : 'wolves'} nearby — stay by the fire`, viewW - 16, 54);
    }
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0.01) {
      roundRect(x + 2, y + 2, Math.max(6, (w - 4) * clamp(frac, 0, 1)), h - 4, (h - 4) / 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 8, y + h - 4.5);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawScreen(state, screen, best, light) {
    ctx.textAlign = 'center';
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(8,14,10,0.72)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = '#ffd27a';
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.fillText('EMBERWOOD', viewW / 2, viewH / 2 - 110);
      ctx.fillStyle = '#fff';
      ctx.font = '28px system-ui, sans-serif';
      ctx.fillText('Survive the Night', viewW / 2, viewH / 2 - 66);
      ctx.font = '17px system-ui, sans-serif';
      ctx.fillStyle = '#dfe8d8';
      const lines = [
        'You are Ash, a forager alone in the wild. Gather wood, stone, berries and fiber.',
        'Build a campfire before dark — its light is the only thing wolves fear.',
        'Raise spike walls, roast berries at the fire, and live through 3 nights.',
        '',
        'WASD / arrows to move · Click to swing the axe · 1 campfire · 2 wall · 3 torch · 4 roast',
        'Q eat a berry · E eat a roasted berry · F feed the fire · P pause',
      ];
      lines.forEach((line, i) => ctx.fillText(line, viewW / 2, viewH / 2 - 20 + i * 26));
      ctx.fillStyle = '#ffd27a';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('Click or press Space to start', viewW / 2, viewH / 2 + 150);
      if (best > 0) {
        ctx.fillStyle = '#fff';
        ctx.font = '15px system-ui, sans-serif';
        ctx.fillText(`Best so far: survived ${best} night${best === 1 ? '' : 's'}`, viewW / 2, viewH / 2 + 182);
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8,14,10,0.6)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.fillText('Paused', viewW / 2, viewH / 2);
      ctx.font = '17px system-ui, sans-serif';
      ctx.fillText('Press P to keep playing', viewW / 2, viewH / 2 + 36);
      return;
    }
    if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      const win = screen === SCREEN_WIN;
      ctx.fillStyle = win ? 'rgba(20,32,16,0.78)' : 'rgba(20,8,8,0.78)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = win ? '#ffd27a' : '#ff6b5e';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText(win ? 'You survived!' : 'The wild wins this time', viewW / 2, viewH / 2 - 80);
      ctx.fillStyle = '#fff';
      ctx.font = '18px system-ui, sans-serif';
      const s = state.stats;
      const lines = [
        win ? `Three nights by the fire — dawn breaks on Day ${state.day}.` : `You fell on Day ${state.day}, ${phaseLabel(state)}.`,
        `Gathered ${s.gathered} times · Built ${s.built} things · Drove off ${s.wolvesRepelled} wolves`,
      ];
      lines.forEach((line, i) => ctx.fillText(line, viewW / 2, viewH / 2 - 30 + i * 28));
      ctx.fillStyle = '#ffd27a';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('Press R or click to play again', viewW / 2, viewH / 2 + 44);
    }
  }

  function draw(state, screen, best, light) {
    updateCamera(state);
    const time = state.time;
    drawGround(state, light);
    const drawables = [];
    for (const n of state.nodes) drawables.push({ y: n.y, f: () => drawNode(state, n, time) });
    for (const s of state.structures) drawables.push({ y: s.y, f: () => drawStructure(state, s, time) });
    for (const w of state.wolves) drawables.push({ y: w.y, f: () => drawWolf(state, w, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.f();
    drawPlayer(state, time);
    drawParticles(state);
    drawLighting(state, light);
    drawRain(state, time);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, light);
    if (screen !== SCREEN_PLAY) drawScreen(state, screen, best, light);
  }

  return { draw, resize };
}
