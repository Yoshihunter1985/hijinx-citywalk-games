// First-person walk-through of the Hijinx corridors (both levels), built from the SK21 floor plan.
// Walk up to a room, click its outside panel to pick a game and difficulty, then click the door:
// the room's game opens in first-person mode and starts. Click the door inside to come back out
// (that resets the room). Corridor walls are solid; rooms are only entered through their doors.
import * as THREE from './vendor/three.module.min.js';
import { FirstPerson } from './fp.js';
import { ROOMS, ALLOCATION, MAP } from './venue.js';
import { C, DISPLAY, MONO, rr, fit, clear, fmtNum, Surface } from './draw.js';

const PX = 3.5 / 191;          // metres per floor-plan pixel (a 3.5 m room is 191 px wide)
const CELL = 0.1, H = 2.7, R = 0.25;
// walkable corridor areas on the plan (pixel rectangles [x0, y0, x1, y1])
// stairs and the real (passenger) lift sit where the plan draws them; both link the ground floor and level 2.
// stairs.rect is the stairwell (you walk into it from its south end); realLift is the lift door centre on its south wall.
const LEVELS = {
  Upper: { name: 'Level 2', corridors: [[52, 393, 1010, 478], [815, 282, 1015, 393], [845, 180, 905, 282]],
    stairs: { rect: [845, 180, 905, 282], dir: 'down' }, realLift: [971, 282] },
  // the mock lift sits at the south end of the east corridor; you step out of its rear doors into the corridor
  // (escape room left, ball pit ahead, stairs and lift off to the right)
  Ground: { name: 'Ground floor', corridors: [[91, 995, 712, 1137], [575, 1137, 727, 1521], [712, 1205, 915, 1290], [853, 1102, 913, 1205]],
    stairs: { rect: [853, 1102, 913, 1205], dir: 'up' }, realLift: [791, 1205],
    lift: { rect: [572, 1521, 703, 1663], path: 'games/elevator/index.html' } },
};
// which side of each room's outline its door wall is on (S = towards the bottom of the plan)
const DOOR_SIDE = { R1: 'S', R2: 'S', R3: 'S', R4: 'S', R5: 'S', R6: 'S', R7: 'S', R8: 'N', R9: 'N', R10: 'E' };

const params = new URLSearchParams(location.search);
const player = params.get('mode') === 'player';
const view = document.getElementById('view'), hud = document.getElementById('hud'), toastEl = document.getElementById('toast');
const toast = (m) => { toastEl.textContent = m; toastEl.style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.style.opacity = 0, 2400); };

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setClearColor(0x05080f);
view.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
const resize = () => { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
new ResizeObserver(resize).observe(view); resize();

let scene, grid, clickables, occluders, level, panels, stairWell;
const fp = new FirstPerson(camera, renderer.domElement, { canMove: (x, z) => canMove(x, z) });

function canMove(x, z) {
  if (!grid) return true;
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (!walk(x + Math.cos(a) * R, z + Math.sin(a) * R)) return false; }
  return walk(x, z);
}
function walk(x, z) { const i = Math.floor((x - grid.x0) / CELL), j = Math.floor((z - grid.z0) / CELL); return i >= 0 && j >= 0 && i < grid.nx && j < grid.nz && grid.cells[j * grid.nx + i]; }

function label(text, color, size) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d'), font = `700 64px ${DISPLAY}`;
  ctx.font = font; const tw = Math.ceil(ctx.measureText(text).width) + 24; c.width = tw; c.height = 84;
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, tw / 2, 44);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(size * tw / 84, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
}
// place an object flat on a wall: (x, z) on the wall line, facing out along the given side's normal
const NORMAL = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
function onWall(obj, x, z, y, side, out = 0.03) { const [nx, nz] = NORMAL[side]; obj.position.set(x + nx * out, y, z + nz * out); obj.rotation.y = Math.atan2(nx, nz); return obj; }

// ---------- build a level ----------
function build(name) {
  level = name; scene = new THREE.Scene(); clickables = []; occluders = []; panels = {};
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x202430, 1.1)); const dl = new THREE.DirectionalLight(0xffffff, 0.5); dl.position.set(3, 8, 2); scene.add(dl);
  const L = LEVELS[name], rects = L.corridors.map(r => r.map(v => v * PX));
  // occupancy grid of the walkable corridor
  const x0 = Math.min(...rects.map(r => r[0])) - 0.5, z0 = Math.min(...rects.map(r => r[1])) - 0.5, x1 = Math.max(...rects.map(r => r[2])) + 0.5, z1 = Math.max(...rects.map(r => r[3])) + 0.5;
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL), cells = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL; cells[j * nx + i] = rects.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3]) ? 1 : 0; }
  grid = { x0, z0, nx, nz, cells };
  const at = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && cells[j * nx + i];
  // floor + ceiling over the corridor
  const floorMat = new THREE.MeshLambertMaterial({ color: 0x2b2f3a }), ceilMat = new THREE.MeshBasicMaterial({ color: 0x1c2535, side: THREE.DoubleSide });
  const well = L.stairs.rect.map(v => v * PX);
  for (const r of rects) {
    const w = r[2] - r[0], d = r[3] - r[1], cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2;
    const isWell = r.every((v, k) => Math.abs(v - well[k]) < 1e-6);
    if (!(isWell && L.stairs.dir === 'down')) { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat); f.rotation.x = -Math.PI / 2; f.position.set(cx, 0, cz); scene.add(f); }
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat); c.rotation.x = Math.PI / 2; c.position.set(cx, H, cz); scene.add(c);
  }
  const gl = []; for (let i = 0; i <= nx; i += 5) for (let j = 0; j < nz; j++) if (at(i, j) || at(i - 1, j)) gl.push(x0 + i * CELL, 0.002, z0 + j * CELL, x0 + i * CELL, 0.002, z0 + (j + 1) * CELL);
  for (let j = 0; j <= nz; j += 5) for (let i = 0; i < nx; i++) if (at(i, j) || at(i, j - 1)) gl.push(x0 + i * CELL, 0.002, z0 + j * CELL, x0 + (i + 1) * CELL, 0.002, z0 + j * CELL);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3)); scene.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x3a4458 })));
  // solid walls wherever walkable meets not-walkable, merged into long runs
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x3a5072 }), edge = [];
  const wall = (ax, az, bx, bz, side) => {
    const len = Math.hypot(bx - ax, bz - az), m = new THREE.Mesh(new THREE.PlaneGeometry(len, H), wallMat);
    onWall(m, (ax + bx) / 2, (az + bz) / 2, H / 2, side, 0); scene.add(m); occluders.push(m);
    edge.push(ax, 0.01, az, bx, 0.01, bz, ax, H - 0.01, az, bx, H - 0.01, bz, ax, 1.0, az, bx, 1.0, bz);
  };
  for (const [di, dj, side] of [[0, -1, 'S'], [0, 1, 'N']]) for (let j = 0; j < nz; j++) { let s = -1; for (let i = 0; i <= nx; i++) { const on = at(i, j) && !at(i + di, j + dj); if (on && s < 0) s = i; if (!on && s >= 0) { const z = z0 + (j + (dj > 0 ? 1 : 0)) * CELL; wall(x0 + s * CELL, z, x0 + i * CELL, z, side); s = -1; } } }
  for (const [di, dj, side] of [[-1, 0, 'E'], [1, 0, 'W']]) for (let i = 0; i < nx; i++) { let s = -1; for (let j = 0; j <= nz; j++) { const on = at(i, j) && !at(i + di, j + dj); if (on && s < 0) s = j; if (!on && s >= 0) { const x = x0 + (i + (di > 0 ? 1 : 0)) * CELL; wall(x, z0 + s * CELL, x, z0 + j * CELL, side); s = -1; } } }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3)); scene.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x6fa8dc, transparent: true, opacity: 0.5 })));
  // ceiling lights
  for (const r of rects) for (let x = r[0] + 1; x < r[2]; x += 3) { const p = new THREE.PointLight(0xffe2b0, 0.6, 6, 1.5); p.position.set(x, H - 0.2, (r[1] + r[3]) / 2); scene.add(p); const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.15, 16), new THREE.MeshBasicMaterial({ color: 0xfff2d0 })); lamp.rotation.x = Math.PI / 2; lamp.position.set(x, H - 0.005, (r[1] + r[3]) / 2); scene.add(lamp); }

  // ---- room doors + outside panels ----
  for (const A of ALLOCATION) {
    const id = A.room, spec = ROOMS[id]; if (!spec || spec.level !== name || !DOOR_SIDE[id] || !MAP.rooms[id]) continue;
    const [rx0, ry0, rx1, ry1] = MAP.rooms[id].map(v => v * PX), side = DOOR_SIDE[id];
    // door centre on the wall line, from door.x (measured from the left, looking into the room)
    let dx, dz, along;   // along = unit vector to the corridor-side viewer's left
    if (side === 'S') { dx = rx0 + spec.door.x; dz = ry1; along = [-1, 0]; }
    if (side === 'N') { dx = rx1 - spec.door.x; dz = ry0; along = [1, 0]; }
    if (side === 'E') { dx = rx1; dz = ry1 - spec.door.x; along = [0, 1]; }
    const door = onWall(new THREE.Mesh(new THREE.BoxGeometry(spec.door.width, 2.04, 0.05), new THREE.MeshLambertMaterial({ color: 0x8a5a2b })), dx, dz, 1.02, side, 0.07);
    scene.add(door); clickables.push(door); door.userData = { kind: 'door', room: id, tip: `${id} door: click to go in` };
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(spec.door.width + 0.08, 2.1, 0.06)), new THREE.LineBasicMaterial({ color: 0xffb547 })); frame.position.copy(door.position); frame.rotation.copy(door.rotation); scene.add(frame);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a })); knob.position.copy(door.position).add(new THREE.Vector3(-along[0] * 0.35 + NORMAL[side][0] * 0.04, 0, -along[1] * 0.35 + NORMAL[side][1] * 0.04)); scene.add(knob);
    scene.add(onWall(label(`${id} · ${A.game.toUpperCase()}`, A.type === 'P' ? '#ff8a7a' : '#7ab8ff', 0.16), dx, dz, 2.25, side, 0.09));
    // outside panel beside the door (12" screen, drawn a little bigger so it reads in the demo)
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 450;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.225), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    const off = spec.door.width / 2 + 0.45;
    onWall(scr, dx + along[0] * off, dz + along[1] * off, 1.45, side, 0.07); scene.add(scr);
    const bez = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.44, 0.26)), new THREE.LineBasicMaterial({ color: 0xffb547 })); bez.position.copy(scr.position); bez.rotation.copy(scr.rotation); scene.add(bez);
    const P = panels[id] = { id, A, spec, S: new Surface({ canvas: cv, ctx: cv.getContext('2d'), texture: tex, mesh: scr, update() { tex.needsUpdate = true; } }), sel: { step: 'idle' }, door, side, dx, dz };
    scr.userData = { kind: 'panel', room: id, tip: `${id} outside screen: click to pick a game` }; clickables.push(scr);
    drawPanel(P);
  }
  // ---- stairs between levels (walk in, or click them) ----
  {
    const [sx0, sz0, sx1, sz1] = well, up = L.stairs.dir === 'up', N = 12, cx = (sx0 + sx1) / 2;
    for (let k = 0; k < N; k++) {   // steps run away from you as you enter from the south end
      const z = sz1 - (k + 0.5) * (sz1 - sz0) / N, y = up ? (k + 1) * 0.17 : -(k + 1) * 0.17;
      const st = new THREE.Mesh(new THREE.BoxGeometry(sx1 - sx0 - 0.04, 0.05, (sz1 - sz0) / N), new THREE.MeshLambertMaterial({ color: 0x55607a })); st.position.set(cx, y, z); scene.add(st);
      const nose = new THREE.LineSegments(new THREE.EdgesGeometry(st.geometry), new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.5 })); nose.position.copy(st.position); scene.add(nose);
    }
    if (!up) { const pit = new THREE.Mesh(new THREE.PlaneGeometry(sx1 - sx0, sz1 - sz0), new THREE.MeshBasicMaterial({ color: 0x05080f })); pit.rotation.x = -Math.PI / 2; pit.position.set(cx, -2.2, (sz0 + sz1) / 2); scene.add(pit); }
    const sign = label(up ? 'STAIRS ▲ LEVEL 2' : 'STAIRS ▼ GROUND FLOOR', '#ffd27a', 0.13);
    sign.position.set(cx, 2.35, sz1 + 0.02); scene.add(sign);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(sx1 - sx0, 2.4, sz1 - sz0), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(cx, 1.2, (sz0 + sz1) / 2); scene.add(hit);
    hit.userData = { kind: 'stairs', tip: up ? 'Stairs up to level 2 (walk in or click)' : 'Stairs down to the ground floor (walk in or click)' }; clickables.push(hit);
    stairWell = { x0: sx0, z0: sz0, x1: sx1, z1: sz1 };
  }
  // ---- the real lift: a marked door on each level ----
  {
    const [rx, rz] = L.realLift.map(v => v * PX), to = name === 'Upper' ? 'Ground floor' : 'Level 2';
    const g = new THREE.Group(); for (const sgn of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.1, 0.04), new THREE.MeshLambertMaterial({ color: 0x9aa4ae })); m.position.x = sgn * 0.25; g.add(m); }
    onWall(g, rx, rz, 1.05, 'S', 0.06); scene.add(g);
    const fr = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.1, 2.2, 0.06)), new THREE.LineBasicMaterial({ color: 0x9fd0ff })); onWall(fr, rx, rz, 1.1, 'S', 0.06); scene.add(fr);
    scene.add(onWall(label(`LIFT ▸ ${to.toUpperCase()}`, '#9fd0ff', 0.13), rx, rz, 2.4, 'S', 0.09));
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.15, 0.08), new THREE.MeshBasicMaterial({ visible: false })); onWall(hit, rx, rz, 1.07, 'S', 0.07); scene.add(hit);
    hit.userData = { kind: 'reallift', tip: `Lift: click to go to the ${to.toLowerCase()}` }; clickables.push(hit);
  }
  // ---- mock lift: for the demo it's called and entered from the corridor side (its rear doors) ----
  if (L.lift) {
    const [lx0, ly0, lx1] = L.lift.rect.map(v => v * PX), cx = (lx0 + lx1) / 2;
    const rear = new THREE.Group(); for (const sgn of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.1, 0.04), new THREE.MeshLambertMaterial({ color: 0xb8c2cc })); m.position.x = sgn * 0.275; m.userData.sgn = sgn; rear.add(m); }
    onWall(rear, cx, ly0, 1.05, 'N', 0.06); scene.add(rear);
    const rh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.15, 0.08), new THREE.MeshBasicMaterial({ visible: false })); onWall(rh, cx, ly0, 1.07, 'N', 0.07); scene.add(rh);
    rh.userData = { kind: 'lift', tip: 'Hijinx Lift: call it on the panel, then step in' }; clickables.push(rh);
    const fr = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.2, 2.2, 0.06)), new THREE.LineBasicMaterial({ color: 0xffb547 })); onWall(fr, cx, ly0, 1.1, 'N', 0.06); scene.add(fr);
    scene.add(onWall(label('HIJINX LIFT', '#ffb547', 0.16), cx, ly0, 2.4, 'N', 0.09));
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 450;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.225), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    onWall(scr, cx - 0.85, ly0, 1.35, 'N', 0.07); scene.add(scr);   // on the right as you face the doors from the corridor
    const bez = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.44, 0.26)), new THREE.LineBasicMaterial({ color: 0xffb547 })); bez.position.copy(scr.position); bez.rotation.copy(scr.rotation); scene.add(bez);
    const LP = panels.ELEV = { id: 'ELEV', S: new Surface({ canvas: cv, ctx: cv.getContext('2d'), texture: tex, mesh: scr, update() { tex.needsUpdate = true; } }), sel: { step: 'idle' }, doors: rear, open: 0, dx: cx, dz: ly0, side: 'N', lift: true, spec: { door: { width: 1.1 } } };
    scr.userData = { kind: 'panel', room: 'ELEV', tip: 'Lift call panel: pick a ride, then call the lift' }; clickables.push(scr);
    drawLiftPanel(LP);
  }
  drawHud();
}

// ---------- outside panels ----------
function drawPanel(P) {
  const S = P.S, ctx = S.begin(), W = 800, Hh = 450, A = P.A, sel = P.sel;
  clear(ctx); ctx.fillStyle = C.accent; ctx.fillRect(0, 0, W, 6);
  fit(ctx, A.game.toUpperCase(), 32, 64, W - 220, 46, { color: C.fg });
  fit(ctx, `ROOM ${P.id}`, W - 32, 60, 180, 22, { color: C.muted, align: 'right', weight: 500 });
  const btn = (x, y, w, h, text, col, fn, on) => { rr(ctx, x, y, w, h, 12); ctx.fillStyle = on ? col : 'rgba(255,255,255,.06)'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke(); fit(ctx, text, x + w / 2, y + h / 2 + 12, w - 24, 34, { color: on ? '#0a1220' : '#fff', align: 'center' }); S.hit(x, y, w, h, fn); };
  if (sel.step === 'idle') {
    let last = null; try { last = JSON.parse(localStorage.getItem(`hijinx:last:${P.id}`) || 'null'); } catch { }
    if (last) fit(ctx, `Last game: ${last.team} · ${fmtNum(last.score)}${last.mode ? ' · ' + last.mode : ''} · ${last.difficulty}`, 32, 112, W - 64, 22, { color: C.muted, weight: 500 });
    btn(140, 170, W - 280, 140, 'TAP CARD TO PLAY', C.accent, () => { P.sel = { step: A.modes ? 'mode' : 'diff' }; beep(1320); drawPanel(P); });
    fit(ctx, 'Pick a game here, then open the door', W / 2, 380, W - 80, 24, { color: C.muted, align: 'center', weight: 500 });
  } else if (sel.step === 'mode') {
    fit(ctx, 'PICK A GAME', 32, 120, 400, 26, { color: C.muted });
    const n = A.modes.length, gap = 16, bw = (W - 64 - gap * (n - 1)) / n;
    A.modes.forEach((m, i) => btn(32 + i * (bw + gap), 160, bw, 170, m.label, '#6fa8dc', () => { P.sel = { step: 'diff', mode: m }; beep(1100); drawPanel(P); }));
  } else if (sel.step === 'diff') {
    fit(ctx, sel.mode ? sel.mode.label.toUpperCase() + ' · PICK DIFFICULTY' : 'PICK DIFFICULTY', 32, 120, W - 64, 26, { color: C.muted });
    btn(40, 160, 340, 170, 'EASY', C.good, () => { P.sel = { ...sel, step: 'ready', diff: 'easy' }; beep(1320); drawPanel(P); });
    btn(420, 160, 340, 170, 'HARD', C.bad, () => { P.sel = { ...sel, step: 'ready', diff: 'hard' }; beep(1320); drawPanel(P); });
  } else {
    fit(ctx, `${sel.mode ? sel.mode.label + ' · ' : ''}${sel.diff.toUpperCase()}`, W / 2, 200, W - 80, 54, { color: sel.diff === 'hard' ? C.bad : C.good, align: 'center' });
    fit(ctx, 'READY · OPEN THE DOOR TO START', W / 2, 270, W - 80, 32, { color: C.fg, align: 'center' });
    btn(W / 2 - 120, 320, 240, 80, 'CHANGE', C.muted, () => { P.sel = { step: A.modes ? 'mode' : 'diff' }; drawPanel(P); });
  }
  S.commit();
}
const RIDES = [{ id: 'crack', label: 'Wall crack + cable snap' }, { id: 'rocket', label: 'Rocket out the roof' }];
function drawLiftPanel(P) {
  const S = P.S, ctx = S.begin(), W = 800, Hh = 450, sel = P.sel;
  clear(ctx); ctx.fillStyle = C.accent; ctx.fillRect(0, 0, W, 6);
  fit(ctx, 'HIJINX LIFT', 32, 64, W - 220, 46, { color: C.fg });
  fit(ctx, 'GROUND FLOOR', W - 32, 60, 200, 22, { color: C.muted, align: 'right', weight: 500 });
  const btn = (x, y, w, h, text, col, fn, on) => { rr(ctx, x, y, w, h, 12); ctx.fillStyle = on ? col : 'rgba(255,255,255,.06)'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke(); fit(ctx, text, x + w / 2, y + h / 2 + 12, w - 24, 30, { color: on ? '#0a1220' : '#fff', align: 'center' }); S.hit(x, y, w, h, fn); };
  if (sel.step !== 'called') {
    fit(ctx, 'PICK YOUR RIDE', 32, 120, 400, 26, { color: C.muted });
    RIDES.forEach((r, i) => btn(32 + i * 376, 150, 360, 130, r.label, '#6fa8dc', () => { P.sel = { step: 'ride', ride: r }; beep(1100); drawLiftPanel(P); }, sel.ride && sel.ride.id === r.id));
    btn(240, 310, 320, 110, '▲ CALL LIFT', sel.ride ? C.good : C.muted, () => { if (!P.sel.ride) { toast('Pick a ride first'); return; } P.sel = { ...P.sel, step: 'called' }; beep(988); setTimeout(() => beep(1319, 0.3), 140); drawLiftPanel(P); });
  } else {
    fit(ctx, P.sel.ride.label.toUpperCase(), W / 2, 200, W - 80, 44, { color: C.good, align: 'center' });
    fit(ctx, 'LIFT HERE · STEP IN', W / 2, 270, W - 80, 34, { color: C.fg, align: 'center' });
    btn(W / 2 - 120, 320, 240, 80, 'CHANGE', C.muted, () => { P.sel = { step: 'ride', ride: P.sel.ride }; drawLiftPanel(P); });
  }
  S.commit();
}
let ac = null;
function beep(f = 880, dur = 0.08) { try { ac = ac || new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.08, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur + 0.02); } catch { } }

// ---------- picking ----------
const ray = new THREE.Raycaster(), pv = new THREE.Vector2();
function under(e) {
  const r = renderer.domElement.getBoundingClientRect(); pv.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(pv, camera); ray.far = 6;
  const hs = ray.intersectObjects([...clickables, ...occluders], false);
  return hs.length && hs[0].object.userData.kind ? hs[0] : null;
}
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down) return; const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null; if (moved > 6) return;
  const h = under(e); if (!h) return; const u = h.object.userData;
  if (u.kind === 'panel') { const P = panels[u.room]; P.S.click(h.uv.x * 800, (1 - h.uv.y) * 450); }
  if (u.kind === 'door') {
    const P = panels[u.room];
    if (P.sel.step !== 'ready') { toast('Pick a game and difficulty on the screen beside the door first'); return; }
    const q = new URLSearchParams({ fp: '1', diff: P.sel.diff }); if (P.sel.mode) q.set('gmode', P.sel.mode.id); if (player) q.set('mode', 'player');
    location.href = `${P.A.path}?${q}`;
  }
  if (u.kind === 'stairs') changeLevel('stairs');
  if (u.kind === 'reallift') changeLevel('lift');
  if (u.kind === 'lift') {
    const P = panels.ELEV;
    if (P.sel.step !== 'called') { toast('Pick a ride and call the lift on the panel beside the doors'); return; }
    const q = new URLSearchParams({ fp: '1', sc: P.sel.ride.id }); if (player) q.set('mode', 'player');
    location.href = `${LEVELS.Ground.lift.path}?${q}`;
  }
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.buttons & 1) return; const h = under(e), tip = document.getElementById('tip');
  renderer.domElement.style.cursor = h ? 'pointer' : 'crosshair';
  if (h && h.object.userData.tip) { tip.textContent = h.object.userData.tip; tip.style.display = 'block'; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 10 + 'px'; } else tip.style.display = 'none';
});
// arrive on the other level at the foot/head of its stairs, or stepping out of its lift, facing out into the corridor
function changeLevel(by) {
  const to = level === 'Upper' ? 'Ground' : 'Upper'; build(to); const L = LEVELS[to];
  if (by === 'stairs') { const [x0, , x1, z1] = L.stairs.rect.map(v => v * PX); fp.place((x0 + x1) / 2, z1 + 0.6, Math.PI); }
  else { const [x, z] = L.realLift.map(v => v * PX); fp.place(x, z + 0.8, Math.PI); }
  placeSafe(); beep(660); toast(L.name);
}
// nudge the player onto walkable floor if a spawn point lands in a wall
function placeSafe() { if (canMove(fp.x, fp.z)) return; for (let r = 0.1; r < 3; r += 0.1) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = fp.x + Math.cos(a) * r, z = fp.z + Math.sin(a) * r; if (canMove(x, z)) { fp.place(x, z, fp.yaw); return; } } }

function drawHud() { hud.innerHTML = `<b>Hijinx CityWalk</b> · ${LEVELS[level].name}<br><span>At each room, click its screen to pick a game, then click the door · stairs and lift go between floors</span>`; }

// ---------- start ----------
const at = params.get('at');
if (at === 'ELEV') {
  build('Ground'); const [lx0, ly0, lx1] = LEVELS.Ground.lift.rect.map(v => v * PX);
  fp.place((lx0 + lx1) / 2, ly0 - 1.3, 0); placeSafe();       // stepped out of the rear doors: escape room left, ball pit ahead, stairs right
  toast('Welcome to Hijinx');
} else if (at && ROOMS[at] && DOOR_SIDE[at]) {
  build(ROOMS[at].level);
  const P = panels[at], [nx, nz] = NORMAL[P.side];
  const off = P.spec.door.width / 2 + 0.2, al = { S: [-1, 0], N: [1, 0], E: [0, 1] }[P.side];
  fp.place(P.dx + al[0] * off + nx * 1.3, P.dz + al[1] * off + nz * 1.3, Math.atan2(nx, nz));   // back in the corridor, facing the door and its screen
  placeSafe();
} else {
  build('Ground'); const [lx0, ly0, lx1] = LEVELS.Ground.lift.rect.map(v => v * PX);
  fp.place((lx0 + lx1) / 2, ly0 - 1.3, 0); placeSafe();     // the walk-through starts just out of the lift, next to the escape room
}
let last = performance.now();
(function loop(t) { const dt = Math.min(0.1, (t - last) / 1000); last = t; fp.update(dt);
  const LP = panels && panels.ELEV; if (LP) { const goal = LP.sel.step === 'called' ? 1 : 0; LP.open += (goal - LP.open) * Math.min(1, dt * 2.5); LP.doors.children.forEach(m => m.position.x = m.userData.sgn * (0.275 + LP.open * 0.5)); }
  if (stairWell && fp.x > stairWell.x0 && fp.x < stairWell.x1 && fp.z < (stairWell.z0 + stairWell.z1) / 2) changeLevel('stairs'); renderer.render(scene, camera); requestAnimationFrame(loop); })(last);
window.__walk = { fp, panels: () => panels, build, level: () => level, under: (x, y) => { const h = under({ clientX: x, clientY: y }); return h ? [h.object.userData.kind, h.uv && [h.uv.x, h.uv.y]] : null; } };
