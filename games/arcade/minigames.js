// Six tiny two-button arcade games for the Abandoned Arcade machines.
// Each factory returns { id, name, btn:[A label, B label], step(dt, speed), press(b), draw(ctx, W, H) }
// and reports through cb.point() (scored) and cb.crash() (hit something / missed).
// Screens are 480 x 360; the top 40px is left for the HUD drawn by game.js.

const W = 480, H = 360, TOP = 40;
const px = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

// 1 · ROAD HOPPER (Frogger-ish): A hop forward, B hop back. Reach the top = 1 point.
function hopper(cb) {
  const rowH = 45, rows = 7, fx = W / 2; // row 0 = goal, rows 1-5 = road, row 6 = start
  const lanes = [1, 2, 3, 4, 5].map(r => {
    const dir = r % 2 ? 1 : -1, v = rnd(55, 95) * dir, len = r === 3 ? 110 : rnd(60, 80), gap = rnd(150, 210);
    const cars = []; for (let x = rnd(0, gap); x < W + gap; x += len + gap) cars.push(x);
    return { r, v, len, gap, cars, col: pickOne(['#ff5a5a', '#ffd23f', '#3fa7ff', '#c77dff', '#ff9f43']) };
  });
  let row = 6, squash = 0;
  const y = (r) => TOP + r * rowH;
  return {
    id: 'hopper', name: 'ROAD HOPPER', btn: ['HOP ▲', 'BACK ▼'],
    step(dt, sp) {
      if (squash > 0) { squash -= dt; if (squash <= 0) row = 6; }
      const span = W + 260;
      for (const L of lanes) {
        L.cars = L.cars.map(x => { x += L.v * sp * dt; if (x > W + 130) x -= span; if (x < -130 - L.len) x += span; return x; });
        if (squash <= 0 && row === L.r && L.cars.some(x => fx + 14 > x && fx - 14 < x + L.len)) { squash = 0.6; cb.crash(); }
      }
    },
    press(b) { if (squash > 0) return; if (b === 0) { row--; if (row === 0) { cb.point(); row = 6; } } else row = Math.min(6, row + 1); },
    draw(ctx) {
      px(ctx, '#123a12', 0, y(0), W, rowH); px(ctx, '#2b2b2b', 0, y(1), W, rowH * 5); px(ctx, '#1d3f5e', 0, y(6), W, rowH);
      for (let r = 2; r <= 5; r++) for (let x = 10; x < W; x += 50) px(ctx, '#bbbb55', x, y(r) - 2, 24, 4);
      for (let x = 20; x < W; x += 80) px(ctx, '#3c8c3c', x, y(0) + 8, 40, rowH - 16);
      for (const L of lanes) for (const x of L.cars) {
        px(ctx, L.col, x, y(L.r) + 9, L.len, rowH - 18); px(ctx, '#111', x + 8, y(L.r) + 5, 14, 6); px(ctx, '#111', x + L.len - 22, y(L.r) + 5, 14, 6);
        px(ctx, '#111', x + 8, y(L.r) + rowH - 11, 14, 6); px(ctx, '#111', x + L.len - 22, y(L.r) + rowH - 11, 14, 6);
      }
      const fy = y(row) + rowH / 2;
      if (squash > 0) { px(ctx, '#7cff6b', fx - 18, fy - 4, 36, 8); px(ctx, '#ff3b3b', fx - 6, fy - 2, 12, 4); }
      else { px(ctx, '#7cff6b', fx - 14, fy - 12, 28, 24); px(ctx, '#fff', fx - 10, fy - 14, 7, 7); px(ctx, '#fff', fx + 3, fy - 14, 7, 7); px(ctx, '#000', fx - 8, fy - 12, 3, 3); px(ctx, '#000', fx + 5, fy - 12, 3, 3); px(ctx, '#3fbf35', fx - 18, fy + 6, 8, 8); px(ctx, '#3fbf35', fx + 10, fy + 6, 8, 8); }
    },
  };
}

// 2 · EGG CATCH (Game & Watch style): A left, B right. Catch the falling egg = 1 point; drop it = miss.
function eggs(cb) {
  const cols = [110, 240, 370]; let pos = 1, items = [], timer = 0.6, splat = [];
  return {
    id: 'eggs', name: 'EGG CATCH', btn: ['◀ LEFT', 'RIGHT ▶'],
    step(dt, sp) {
      timer -= dt; if (timer <= 0) { items.push({ c: Math.floor(Math.random() * 3), y: TOP + 20 }); timer = rnd(1.1, 1.6) / sp; }
      for (const it of items) it.y += 85 * sp * dt;
      for (const it of items.filter(i => i.y >= 300)) {
        if (it.c === pos) cb.point(); else { cb.crash(); splat.push({ c: it.c, t: 0.8 }); }
        it.dead = true;
      }
      items = items.filter(i => !i.dead); splat = splat.filter(s => (s.t -= dt) > 0);
    },
    press(b) { pos = Math.max(0, Math.min(2, pos + (b === 0 ? -1 : 1))); },
    draw(ctx) {
      px(ctx, '#1a1426', 0, TOP, W, H - TOP); px(ctx, '#6b4a2b', 0, TOP + 8, W, 10);
      cols.forEach(x => { px(ctx, '#8b5a2b', x - 30, TOP + 18, 60, 6); px(ctx, '#f2f2f2', x - 14, TOP + 2, 28, 16); px(ctx, '#ffcc33', x + 12, TOP + 6, 8, 4); });
      for (const it of items) { const x = cols[it.c]; px(ctx, '#fff8e1', x - 9, it.y - 12, 18, 24); px(ctx, '#fff8e1', x - 12, it.y - 6, 24, 14); }
      for (const s of splat) { const x = cols[s.c]; px(ctx, '#fff8e1', x - 26, 330, 52, 8); px(ctx, '#ffcc33', x - 8, 326, 16, 10); }
      px(ctx, '#3a2a1a', 0, 340, W, 20);
      const x = cols[pos]; px(ctx, '#c8913c', x - 34, 300, 68, 26); px(ctx, '#9a6a24', x - 34, 300, 68, 6); for (let k = -26; k < 34; k += 12) px(ctx, '#9a6a24', x + k, 306, 4, 20);
    },
  };
}

// 3 · COIN RACER: A left lane, B right lane. Grab coins = 1 point; hit a cone = crash.
function racer(cb) {
  const lanes = [140, 240, 340]; let lane = 1, things = [], timer = 0.5, spin = 0, road = 0;
  return {
    id: 'racer', name: 'COIN RACER', btn: ['◀ LEFT', 'RIGHT ▶'],
    step(dt, sp) {
      road = (road + 220 * sp * dt) % 40;
      if (spin > 0) spin -= dt;
      timer -= dt; if (timer <= 0) { things.push({ l: Math.floor(Math.random() * 3), y: TOP, coin: Math.random() < 0.6 }); timer = rnd(0.7, 1.0) / sp; }
      for (const t of things) {
        t.y += 150 * sp * dt;
        if (!t.hit && t.l === lane && t.y > 280 && t.y < 330) { t.hit = true; if (t.coin) cb.point(); else if (spin <= 0) { spin = 0.7; cb.crash(); } }
      }
      things = things.filter(t => t.y < H + 20 && !(t.hit && t.coin));
    },
    press(b) { if (spin > 0) return; lane = Math.max(0, Math.min(2, lane + (b === 0 ? -1 : 1))); },
    draw(ctx) {
      px(ctx, '#1f5b1f', 0, TOP, W, H - TOP); px(ctx, '#333', 90, TOP, 300, H - TOP);
      for (const x of [190, 290]) for (let y = TOP - 40 + road; y < H; y += 40) px(ctx, '#ddd', x - 2, y, 4, 20);
      for (const t of things) {
        const x = lanes[t.l];
        if (t.coin) { px(ctx, '#ffd23f', x - 12, t.y - 12, 24, 24); px(ctx, '#b8860b', x - 3, t.y - 8, 6, 16); }
        else { px(ctx, '#ff7a1a', x - 6, t.y - 18, 12, 30); px(ctx, '#ff7a1a', x - 16, t.y + 10, 32, 8); px(ctx, '#fff', x - 6, t.y - 6, 12, 5); }
      }
      const x = lanes[lane], wob = spin > 0 ? Math.sin(spin * 40) * 10 : 0;
      px(ctx, '#3fa7ff', x - 18 + wob, 285, 36, 52); px(ctx, '#9fd4ff', x - 12 + wob, 295, 24, 12);
      px(ctx, '#111', x - 24 + wob, 290, 6, 14); px(ctx, '#111', x + 18 + wob, 290, 6, 14); px(ctx, '#111', x - 24 + wob, 318, 6, 14); px(ctx, '#111', x + 18 + wob, 318, 6, 14);
    },
  };
}

// 4 · BARREL RUN: A jump (over barrels), B duck (under bats). Each obstacle cleared = 1 point.
function runner(cb) {
  const gx = 100, ground = 310; let jumpT = 0, duckT = 0, stumble = 0, obs = [], timer = 1.0, scroll = 0;
  return {
    id: 'runner', name: 'BARREL RUN', btn: ['JUMP ▲', 'DUCK ▼'],
    step(dt, sp) {
      scroll = (scroll + 160 * sp * dt) % 60;
      jumpT = Math.max(0, jumpT - dt); duckT = Math.max(0, duckT - dt); stumble = Math.max(0, stumble - dt);
      timer -= dt; if (timer <= 0) { obs.push({ x: W + 20, bat: Math.random() < 0.4 }); timer = rnd(1.3, 2.0) / sp; }
      const air = jumpT > 0 ? Math.sin((1 - jumpT / 0.65) * Math.PI) * 80 : 0;
      for (const o of obs) {
        o.x -= 160 * sp * dt;
        if (!o.done && o.x < gx + 18 && o.x > gx - 18) {
          const hit = o.bat ? duckT <= 0 : air < 30;
          if (hit && stumble <= 0) { o.done = true; stumble = 0.6; cb.crash(); }
        }
        if (!o.done && o.x < gx - 30) { o.done = true; cb.point(); }
      }
      obs = obs.filter(o => o.x > -40);
      this._air = air;
    },
    press(b) { if (stumble > 0) return; if (b === 0 && jumpT <= 0) { jumpT = 0.65; duckT = 0; } if (b === 1 && jumpT <= 0) duckT = 0.6; },
    draw(ctx) {
      px(ctx, '#140f24', 0, TOP, W, H - TOP);
      for (let x = -scroll; x < W; x += 60) px(ctx, '#2a2050', x, 120, 30, 160);
      px(ctx, '#c0392b', 0, ground + 12, W, 8); for (let x = -scroll; x < W; x += 30) px(ctx, '#7b241c', x, ground + 12, 4, 8);
      for (const o of obs) {
        if (o.bat) { px(ctx, '#b27cff', o.x - 18, ground - 66, 36, 8); px(ctx, '#b27cff', o.x - 6, ground - 72, 12, 18); }
        else { px(ctx, '#a0522d', o.x - 14, ground - 16, 28, 28); px(ctx, '#5c2e12', o.x - 14, ground - 8, 28, 4); px(ctx, '#5c2e12', o.x - 14, ground + 4, 28, 4); }
      }
      const air = this._air || 0, ducking = duckT > 0, hgt = ducking ? 22 : 40, y = ground + 12 - hgt - air, flash = stumble > 0 && Math.floor(stumble * 20) % 2;
      if (!flash) { px(ctx, '#ffdd57', gx - 10, y, 20, hgt); px(ctx, '#ff5a5a', gx - 12, y, 24, 8); px(ctx, '#000', gx + 2, y + 10, 4, 4); }
    },
  };
}

// 5 · BRICK BREAK: A move paddle left, B move right. Each brick = 1 point; ball lost = miss.
function bricks(cb) {
  const slots = [60, 150, 240, 330, 420], pw = 96; let slot = 2, padX = 240, ball, bricksArr;
  const resetBall = () => { ball = { x: padX, y: 290, vx: (Math.random() < 0.5 ? -1 : 1) * 110, vy: -170, wait: 0.6 }; };
  const resetBricks = () => { bricksArr = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) bricksArr.push({ x: 8 + c * 58.5, y: TOP + 20 + r * 24, col: ['#ff5a5a', '#ffd23f', '#3fa7ff'][r] }); };
  resetBall(); resetBricks();
  return {
    id: 'bricks', name: 'BRICK BREAK', btn: ['◀ LEFT', 'RIGHT ▶'],
    step(dt, sp) {
      padX += (slots[slot] - padX) * Math.min(1, dt * 14);
      if (ball.wait > 0) { ball.wait -= dt; ball.x = padX; return; }
      const k = sp * dt; ball.x += ball.vx * k; ball.y += ball.vy * k;
      if (ball.x < 8) { ball.x = 8; ball.vx *= -1; } if (ball.x > W - 8) { ball.x = W - 8; ball.vx *= -1; }
      if (ball.y < TOP + 6) { ball.y = TOP + 6; ball.vy *= -1; }
      if (ball.vy > 0 && ball.y > 300 && ball.y < 316 && Math.abs(ball.x - padX) < pw / 2 + 6) { ball.vy = -Math.abs(ball.vy); ball.vx = (ball.x - padX) * 4 || 60; }
      for (const b of bricksArr) if (!b.gone && ball.x > b.x && ball.x < b.x + 54 && ball.y > b.y && ball.y < b.y + 20) { b.gone = true; ball.vy *= -1; cb.point(); break; }
      if (bricksArr.every(b => b.gone)) resetBricks();
      if (ball.y > H) { cb.crash(); resetBall(); }
    },
    press(b) { slot = Math.max(0, Math.min(4, slot + (b === 0 ? -1 : 1))); },
    draw(ctx) {
      px(ctx, '#05051a', 0, TOP, W, H - TOP);
      for (const b of bricksArr) if (!b.gone) { px(ctx, b.col, b.x, b.y, 54, 20); px(ctx, 'rgba(255,255,255,.3)', b.x, b.y, 54, 4); }
      px(ctx, '#e0e0ff', padX - pw / 2, 306, pw, 12); px(ctx, '#fff', ball.x - 6, ball.y - 6, 12, 12);
    },
  };
}

// 6 · SNAKE: A turn left, B turn right. Each apple = 1 point; crash = miss (snake resets).
function snake(cb) {
  const cs = 30, gw = 16, gh = 10, oy = TOP + 10; let body, dir, food, acc, flash = 0;
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const placeFood = () => { do { food = [Math.floor(Math.random() * gw), Math.floor(Math.random() * gh)]; } while (body.some(([x, y]) => x === food[0] && y === food[1])); };
  const reset = () => { body = [[6, 5], [5, 5], [4, 5]]; dir = 0; acc = -0.5; placeFood(); };
  reset();
  return {
    id: 'snake', name: 'SNAKE', btn: ['↺ LEFT', 'RIGHT ↻'],
    step(dt, sp) {
      flash = Math.max(0, flash - dt); acc += dt;
      const every = 0.26 / sp; if (acc < every) return; acc -= every;
      const [hx, hy] = body[0], n = [hx + DIRS[dir][0], hy + DIRS[dir][1]];
      if (n[0] < 0 || n[1] < 0 || n[0] >= gw || n[1] >= gh || body.some(([x, y]) => x === n[0] && y === n[1])) { flash = 0.6; cb.crash(); reset(); return; }
      body.unshift(n);
      if (n[0] === food[0] && n[1] === food[1]) { cb.point(); placeFood(); } else body.pop();
    },
    press(b) { dir = (dir + (b === 0 ? 3 : 1)) % 4; },
    draw(ctx) {
      px(ctx, '#071a07', 0, TOP, W, H - TOP); ctx.strokeStyle = flash > 0 ? '#ff3b3b' : '#2e7d32'; ctx.lineWidth = 3; ctx.strokeRect(1.5, oy - 1.5, gw * cs - 3, gh * cs + 3);
      px(ctx, '#ff3b3b', food[0] * cs + 6, oy + food[1] * cs + 6, cs - 12, cs - 12); px(ctx, '#4caf50', food[0] * cs + 13, oy + food[1] * cs + 2, 4, 6);
      body.forEach(([x, y], i) => px(ctx, i ? '#7cff6b' : '#c6ff9e', x * cs + 2, oy + y * cs + 2, cs - 4, cs - 4));
    },
  };
}

export const MINIGAMES = { hopper, eggs, racer, runner, bricks, snake };
export const MINIGAME_IDS = Object.keys(MINIGAMES);
