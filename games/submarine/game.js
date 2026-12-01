// SUBMARINE (R5) — a throwing room. The target wall at the back is a 9 x 3 grid of X/O lights,
// made of three 3 x 3 grids side by side, behind a ball-return ramp. Players throw balls at it.
// Three games, picked on the outside screen:
//   Noughts & Crosses — every hit plays a nought; the system replies with a cross on the same grid.
//   Depth Charge     — circles sink down the grid; hit them before they reach the bottom. 3 lives.
//   Lights Out       — turn every circle into a cross as fast as possible.
import { GameShell, THREE, C, DISPLAY, MONO, rr, fit, fmtNum, fmtTime, Surface } from '../../core/shell.js';

const COLS = 9, ROWS = 3, CELL = 200, GAP = 60, PW = 3 * 3 * CELL + 2 * GAP, PH = ROWS * CELL;
const BLUE = '#3fc6ff', RED = '#ff4d3d', AMBER = '#ffb547';
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const MODES = [
  { id: 'xo', label: 'Noughts & Crosses', blurb: 'Every hit is a nought. Beat the sub on all three grids.' },
  { id: 'depth', label: 'Depth Charge', blurb: 'Hit the sinking charges before they reach the bottom.' },
  { id: 'lights', label: 'Lights Out', blurb: 'Turn every circle into a cross, fast. Then do it again.' },
];

const SCHEMA = [
  { key: 'gameLength', label: 'Time limit (all games)', type: 'number', min: 30, max: 600, step: 10, unit: 's', default: 180, group: 'Game', help: 'Depth Charge also ends when the lives run out. Lights Out loads a fresh wall after each clear.' },
  { key: 'resultHold', label: 'Final score shown outside for', type: 'number', min: 3, max: 30, step: 1, unit: 's', default: 8, group: 'Game' },
  // Noughts & Crosses
  { key: 'xoPtsHit', label: 'N&C: points per nought', type: 'number', min: 0, max: 500, step: 5, default: 10, group: 'Noughts & Crosses' },
  { key: 'xoPtsLine', label: 'N&C: bonus for three in a row', type: 'number', min: 0, max: 2000, step: 10, default: 100, group: 'Noughts & Crosses' },
  { key: 'xoSmart', label: 'Smart sub (wins and blocks)', type: 'bool', default: false, preset: true, group: 'Noughts & Crosses', help: 'Off: the sub plays random crosses. On: it takes a win, blocks your line, then centre and corners.' },
  // Depth Charge
  { key: 'dcLives', label: 'Depth Charge: lives', type: 'number', min: 1, max: 9, step: 1, default: 3, group: 'Depth Charge' },
  { key: 'dcPts', label: 'Points per charge hit', type: 'number', min: 0, max: 1000, step: 10, default: 50, preset: true, group: 'Depth Charge' },
  { key: 'dcStep', label: 'Sink time per row, at start', type: 'number', min: 0.3, max: 6, step: 0.1, unit: 's', default: 2.4, preset: true, group: 'Depth Charge' },
  { key: 'dcSpawn', label: 'New charge every, at start', type: 'number', min: 0.3, max: 8, step: 0.1, unit: 's', default: 2.2, preset: true, group: 'Depth Charge' },
  { key: 'dcSpeedUp', label: 'Speed-up per charge hit', type: 'number', min: 0, max: 0.2, step: 0.005, unit: '×', default: 0.03, preset: true, group: 'Depth Charge', help: 'Capped at 3× the starting speed.' },
  // Lights Out
  { key: 'loBase', label: 'Lights Out: points for clearing', type: 'number', min: 0, max: 10000, step: 100, default: 1000, group: 'Lights Out' },
  { key: 'loSpeedMax', label: 'Speed bonus per wall (instant clear)', type: 'number', min: 0, max: 20000, step: 100, default: 2000, group: 'Lights Out' },
  { key: 'loSpeedTime', label: 'Speed bonus reaches zero at', type: 'number', min: 10, max: 600, step: 5, unit: 's', default: 60, group: 'Lights Out', help: 'Timed per wall: a fresh board loads after each clear.' },
  { key: 'loPtsCross', label: 'Points per cross on the last wall when time runs out', type: 'number', min: 0, max: 500, step: 5, default: 20, group: 'Lights Out' },
  { key: 'loRelight', label: 'A cross turns back to a circle every', type: 'number', min: 0, max: 20, step: 0.5, unit: 's', default: 0, preset: true, group: 'Lights Out', help: '0 = never. Keep it slower than the team can throw so the wall can still be cleared.' },
];
const PRESETS = {
  easy: { xoSmart: false, dcPts: 50, dcStep: 2.4, dcSpawn: 2.2, dcSpeedUp: 0.03, loRelight: 0 },
  hard: { xoSmart: true, dcPts: 100, dcStep: 1.7, dcSpawn: 1.5, dcSpeedUp: 0.045, loRelight: 2.5 },
};

const pick = (a) => a[Math.floor(Math.random() * a.length)];
// cell index helpers: column 0-8 across the wall, row 0-2 top to bottom; grid g = 0-2, local 0-8
const cellX = (c) => Math.floor(c / 3) * (3 * CELL + GAP) + (c % 3) * CELL;
const toGrid = (c, r) => ({ g: Math.floor(c / 3), k: r * 3 + (c % 3) });
const fromGrid = (g, k) => ({ c: g * 3 + (k % 3), r: Math.floor(k / 3) });

class SubmarineGame {
  constructor() { this.phase = 'off'; this.time = 0; this.score = 0; this.fx = []; }

  setup(shell) {
    this.shell = shell; const room = this.room = shell.room, { w, d, h } = room.spec, scene = room.scene;
    const hw = w / 2, hd = d / 2;
    shell.setInputs([]);
    shell.setLegend([['#3fc6ff', 'Target wall · 9 × 3 X/O lights'], ['#b08a5a', 'Waist-high ball return · 3 lanes'], ['#3b4a44', 'Hull frames · arch · portholes']]);
    const lines = (arr, color, opacity = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity })); scene.add(l); return l; };

    // ---- layout from the face-on render: a riveted bulkhead back wall with a triple-tube arch,
    // the 9 x 3 light grid inside the arch, a waist-high ball return below it split into 3 lanes,
    // a small porthole either side of the arch, and dark hull frames down the side walls ----
    const archHalf = 1.36, laneW = 2.6;
    const panelW = 2.5, panelH = panelW * PH / PW, gridV = 1.48;
    this.panel = new Surface(room.addScreen({ wall: 'back', u: w / 2, v: gridV, width: panelW, height: panelH, px: [PW, PH], frameColor: 0x8a6a4a, label: 'TARGET GRID · 9 × 3 X/O LIGHTS' }));
    shell.clickableScreen(this.panel, 'target', 'Target grid: click a light to throw at it');
    // riveted bulkhead panels on the back wall
    const bz = -hd + 0.006, riv = [];
    for (const y of [0.9, 1.95]) riv.push(-hw, y, bz, hw, y, bz);
    for (const x of [-hw + 0.35, hw - 0.35]) riv.push(x, 0, bz, x, h, bz);
    lines(riv, 0x9a7a4a, 0.6);
    const dots = []; for (let x = -hw + 0.1; x < hw; x += 0.12) for (const y of [0.92, 1.97]) dots.push(x, y, bz, x + 0.012, y, bz);
    lines(dots, 0xe0c890, 0.8);
    // triple-tube arch around the grid (straight legs from the floor, elliptical crown near the ceiling)
    const archTop = h - 0.1, spring = 1.85;
    [0, 0.08, 0.16].forEach((off, k) => {
      const ax = archHalf + off, ay = archTop - spring - 0.16 + off, pts = [];
      pts.push(new THREE.Vector3(-ax, 0.02, 0)); pts.push(new THREE.Vector3(-ax, spring, 0));
      for (let i = 1; i < 24; i++) { const t0 = Math.PI - Math.PI * i / 24; pts.push(new THREE.Vector3(Math.cos(t0) * ax, spring + Math.sin(t0) * ay, 0)); }
      pts.push(new THREE.Vector3(ax, spring, 0)); pts.push(new THREE.Vector3(ax, 0.02, 0));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 120, 0.022, 6, false), new THREE.MeshBasicMaterial({ color: k === 1 ? 0x3a3a3a : 0x2a2a2a }));
      tube.position.set(0, 0, -hd + 0.05); scene.add(tube);
      const rv = []; for (const q of pts) rv.push(q.x - 0.008, q.y, -hd + 0.08, q.x + 0.008, q.y, -hd + 0.08);
      lines(rv, 0xe0c890, 0.9);
    });
    // trough under the grid that feeds balls onto the ball return
    const trough = room.wireMesh(new THREE.CylinderGeometry(0.09, 0.09, laneW, 16, 1, true, 0, Math.PI), new THREE.Color(0xc8a060), { fillOpacity: 0.35 });
    trough.rotation.z = Math.PI / 2; trough.rotation.y = 0; trough.position.set(0, 1.07, -hd + 0.12); scene.add(trough);

    // waist-high ball return from the wall right out to the throw line, 3 lanes (one per grid)
    const L = 2.65, zThrow = -hd + L, yBack = 1.0, yFront = 0.9, slope = Math.atan2(yBack - yFront, L);
    const body = room.wireMesh(new THREE.BoxGeometry(laneW, yFront, L), new THREE.Color(0x8a6a4a), { fillOpacity: 0.16 }); body.position.set(0, yFront / 2, -hd + L / 2); scene.add(body);
    const ramp = room.wireMesh(new THREE.BoxGeometry(laneW, 0.04, Math.hypot(L, yBack - yFront)), new THREE.Color(0xb08a5a), { fillOpacity: 0.3 });
    ramp.rotation.x = slope; ramp.position.set(0, (yBack + yFront) / 2 + 0.02, -hd + L / 2); scene.add(ramp);
    const plate = []; for (let k = 1; k < 13; k++) { const z = -hd + k * L / 13, y = yBack - (yBack - yFront) * k / 13 + 0.05; plate.push(-laneW / 2, y, z, laneW / 2, y, z); }
    lines(plate, 0xd8b98a, 0.3);
    for (const x of [-laneW / 2, -laneW / 6, laneW / 6, laneW / 2]) { // side barriers + 2 lane dividers
      const edge = Math.abs(x) > laneW / 3;
      const bar = room.wireMesh(new THREE.BoxGeometry(0.04, edge ? 0.3 : 0.16, L), new THREE.Color(0xb08a5a), { fillOpacity: 0.3 });
      bar.position.set(x, (yBack + yFront) / 2 + (edge ? 0.15 : 0.08), -hd + L / 2); bar.rotation.x = slope; scene.add(bar);
    }
    // front face at the throw line: 3 riveted panels with 2 posts on angled feet
    const fz = zThrow + 0.005, face = [];
    [-laneW / 3, 0, laneW / 3].forEach(cx => {
      const x0 = cx - laneW / 6 + 0.06, x1 = cx + laneW / 6 - 0.06, y0 = 0.12, y1 = yFront - 0.1;
      face.push(x0, y0, fz, x1, y0, fz, x1, y0, fz, x1, y1, fz, x1, y1, fz, x0, y1, fz, x0, y1, fz, x0, y0, fz);
      for (let x = x0 + 0.04; x < x1; x += 0.07) face.push(x, y1 - 0.03, fz, x + 0.01, y1 - 0.03, fz, x, y0 + 0.03, fz, x + 0.01, y0 + 0.03, fz);
    });
    lines(face, 0xe0c890, 0.75);
    for (const x of [-laneW / 6, laneW / 6]) {
      const post = room.wireMesh(new THREE.BoxGeometry(0.05, yFront + 0.25, 0.05), new THREE.Color(0x777777), { fillOpacity: 0.5 }); post.position.set(x, (yFront + 0.25) / 2, zThrow + 0.04); scene.add(post);
      lines([x, 0.25, zThrow + 0.04, x - 0.18, 0.01, zThrow + 0.04, x, 0.25, zThrow + 0.04, x + 0.18, 0.01, zThrow + 0.04], 0x999999, 0.9);
    }
    const lip = room.wireMesh(new THREE.BoxGeometry(laneW, 0.1, 0.12), new THREE.Color(0xb08a5a), { fillOpacity: 0.4 }); lip.position.set(0, yFront + 0.06, zThrow - 0.06); scene.add(lip);
    room.label('BALL RETURN · 3 LANES', new THREE.Vector3(0, yFront + 0.25, -hd + 1.4), { color: '#d8b98a', size: 0.08, flat: true });
    // chequer-plate floor in 3 strips
    const fl = []; for (const x of [-laneW / 6, laneW / 6]) fl.push(x, 0.005, zThrow, x, 0.005, hd);
    lines(fl, 0x8a6a4a, 0.6);
    lines([-hw + 0.06, 0.006, zThrow + 0.3, hw - 0.06, 0.006, zThrow + 0.3], 0xffb547, 0.95);
    room.label('THROW LINE', new THREE.Vector3(0, 0.03, zThrow + 0.48), { color: '#ffb547', size: 0.07, flat: true });

    // hull frames: dark panelled legs flat on the side walls joined by a beam across the ceiling (3 frames)
    for (const z of [-0.9, 0.4, 1.7]) {
      for (const sx of [-1, 1]) { const leg = room.wireMesh(new THREE.BoxGeometry(0.08, h, 0.4), new THREE.Color(0x3b4a44), { fillOpacity: 0.14 }); leg.position.set(sx * (hw - 0.04), h / 2, z); scene.add(leg); lines([sx * (hw - 0.085), 0.9, z - 0.2, sx * (hw - 0.085), 0.9, z + 0.2, sx * (hw - 0.085), 1.8, z - 0.2, sx * (hw - 0.085), 1.8, z + 0.2], 0x8aa090, 0.7); }
      const beam = room.wireMesh(new THREE.BoxGeometry(w, 0.14, 0.4), new THREE.Color(0x3b4a44), { fillOpacity: 0.14 }); beam.position.set(0, h - 0.07, z); scene.add(beam);
    }

    // portholes: one either side of the arch on the back wall, looking out on one shared sea
    this.portholes = [];
    [-1, 1].forEach((sx, i) => {
      const x = sx * (hw - 0.27);
      const holder = new THREE.Group(); holder.position.set(x, 1.2, -hd + 0.015); scene.add(holder);
      const cv = document.createElement('canvas'); cv.width = cv.height = 512;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.14, 40), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); glass.position.z = 0.01; holder.add(glass);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 40), new THREE.MeshBasicMaterial({ color: 0xc0c4c8 })); ring.position.z = 0.02; holder.add(ring);
      for (let k = 0; k < 8; k++) { const an = k / 8 * Math.PI * 2, bolt = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), new THREE.MeshBasicMaterial({ color: 0x333333 })); bolt.position.set(Math.cos(an) * 0.16, Math.sin(an) * 0.16, 0.045); holder.add(bolt); }
      const S = new Surface({ canvas: cv, ctx: cv.getContext('2d'), texture: tex, mesh: glass, update() { tex.needsUpdate = true; } });
      S.z = x; S.dir = 1; S.side = 'back'; S.K = 512 / 0.28; S.n = i + 1; this.portholes.push(S); // facing the back wall, screen-right = +x
      room.label(`PORTHOLE ${S.n}`, new THREE.Vector3(x, 1.45, -hd + 0.05), { color: '#c0c4c8', size: 0.05 });
    });
    const pc = shell.addCard('Portholes', 'back wall, either side of the arch · one shared sea, things pass 1 then 2');
    pc.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:340px;margin:0 auto';
    this.portholes.forEach(S => { S.canvas.className = 'screen'; S.canvas.style.borderRadius = '50%'; pc.appendChild(S.canvas); });
    this._seaInit();

    this.addPanelCard();
  }
  addPanelCard() { this.shell.addPanel(this.panel, 'Target wall', 'click a light to throw · 3 grids of 3 × 3', { clickable: true }); }

  // ---------- flow ----------
  begin(run) {
    this.run = run; this.mode = run.mode; this.phase = 'play'; this.score = 0; this.time = 0; this.fx = []; this.throws = 0; this.hitsOn = 0;
    this.shell.startClock(run.settings.gameLength);
    if (this.mode === 'xo') this._xoStart(); else if (this.mode === 'depth') this._dcStart(); else this._loStart();
  }
  hit(c, r) {
    if (this.phase !== 'play' || this.shell.state !== 'inroom') { if (this.shell.state !== 'inroom') this.shell.flash('Throws do nothing until a team is in the room'); return; }
    this.shell.unlockAudio(); this.throws++;
    this.shell.beep(90, 0.08, 'sine', 0.2); // thud
    if (this.mode === 'xo') this._xoHit(c, r); else if (this.mode === 'depth') this._dcHit(c, r); else this._loHit(c, r);
  }
  tick(dt) {
    this.time += dt; this.fx = this.fx.filter(f => (f.t -= dt) > 0);
    if (this.phase !== 'play') return;
    if (this.mode === 'xo') this._xoTick(dt); else if (this.mode === 'depth') this._dcTick(dt); else this._loTick(dt);
  }
  onTimeUp() {
    if (this.phase !== 'play') return;
    if (this.mode === 'lights') { const n = this.loPause > 0 ? 0 : this.lo.filter(x => !x).length; this.score += n * this.shell.settings.loPtsCross; this._end(`${this.walls} wall${this.walls === 1 ? '' : 's'} cleared${n ? ` · ${n} lights out on the last` : ''}`); return; }
    this._end(this.mode === 'xo' ? `${this.lines} three-in-a-rows · ${this.noughts} noughts` : `${this.dcHits} charges hit · survived to the end`);
  }
  _end(line) {
    this.phase = 'over';
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.shell.beep(f, 0.18, 'square', 0.1), i * 120));
    this.shell.finish({ score: this.score, line });
  }
  reset() { this.phase = 'off'; this.fx = []; }
  _gain(n, c, r, col = '#fff') { this.score += n; this.fx.push({ kind: 'pts', text: `+${n}`, c, r, t: 0.9, col }); }

  // ---------- Noughts & Crosses ----------
  _xoStart() { this.grids = [0, 1, 2].map(() => ({ cells: Array(9).fill(null), lock: 0, pending: 0, line: null, result: null })); this.lines = 0; this.noughts = 0; this.subWins = 0; this.draws = 0; }
  _winLine(cells, who) { return LINES.find(L => L.every(k => cells[k] === who)) || null; }
  _xoHit(c, r) {
    const { g, k } = toGrid(c, r), G = this.grids[g], s = this.shell.settings;
    if (G.lock > 0 || G.pending > 0 || G.cells[k]) return;
    G.cells[k] = 'O'; this.noughts++; this._gain(s.xoPtsHit, c, r, BLUE); this.shell.beep(660, 0.07, 'square', 0.07);
    const L = this._winLine(G.cells, 'O');
    if (L) { G.line = L; G.result = 'win'; G.lock = 1.4; this.lines++; const m = fromGrid(g, L[1]); this._gain(s.xoPtsLine, m.c, m.r, AMBER); [784, 988, 1319].forEach((f, i) => setTimeout(() => this.shell.beep(f, 0.1, 'square', 0.09), i * 70)); return; }
    if (G.cells.every(Boolean)) { G.result = 'draw'; G.lock = 1.0; this.draws++; return; }
    G.pending = 0.25; // the sub answers almost instantly
  }
  _subMove(G) {
    const free = G.cells.map((v, k) => v ? null : k).filter(k => k !== null);
    if (!this.shell.settings.xoSmart) return pick(free);
    const tryLine = (who) => { for (const k of free) { G.cells[k] = who; const w = this._winLine(G.cells, who); G.cells[k] = null; if (w) return k; } return null; };
    let k = tryLine('X'); if (k !== null) return k;       // take a win
    k = tryLine('O'); if (k !== null) return k;           // block the team
    if (free.includes(4)) return 4;                       // centre
    const corners = [0, 2, 6, 8].filter(x => free.includes(x)); if (corners.length) return pick(corners);
    return pick(free);
  }
  _xoTick(dt) {
    for (const G of this.grids) {
      if (G.pending > 0) {
        G.pending -= dt;
        if (G.pending <= 0) {
          const k = this._subMove(G); G.cells[k] = 'X'; this.shell.beep(220, 0.09, 'square', 0.07);
          const L = this._winLine(G.cells, 'X');
          if (L) { G.line = L; G.result = 'lose'; G.lock = 1.4; this.subWins++; this.shell.beep(130, 0.35, 'sawtooth', 0.09); }
          else if (G.cells.every(Boolean)) { G.result = 'draw'; G.lock = 1.0; this.draws++; }
        }
      } else if (G.lock > 0) {
        G.lock -= dt;
        if (G.lock <= 0) { G.cells = Array(9).fill(null); G.line = null; G.result = null; }
      }
    }
  }

  // ---------- Depth Charge ----------
  _dcStart() { this.lives = this.shell.settings.dcLives; this.charges = []; this.dcHits = 0; this.spawnT = 0.5; }
  _dcSpeed() { const s = this.shell.settings; return Math.min(3, 1 + s.dcSpeedUp * this.dcHits); }
  _dcTick(dt) {
    const s = this.shell.settings, sp = this._dcSpeed();
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      const free = [...Array(COLS).keys()].filter(c => !this.charges.some(ch => ch.c === c && ch.r === 0 && !ch.dead));
      if (free.length) this.charges.push({ c: pick(free), r: 0, t: s.dcStep / sp });
      this.spawnT = s.dcSpawn / sp * (0.8 + Math.random() * 0.4);
    }
    for (const ch of this.charges) {
      if (ch.dead) { ch.dt -= dt; continue; }
      ch.t -= dt;
      if (ch.t <= 0) {
        ch.r++; ch.t = s.dcStep / sp;
        if (ch.r >= ROWS) {
          ch.gone = true; this.lives--; this.boomAt = this.time; this.fx.push({ kind: 'boom', c: ch.c, t: 0.9 }); this.shell.beep(70, 0.5, 'sawtooth', 0.15);
          if (this.lives <= 0) { this.charges = []; this._end(`${this.dcHits} charges hit · out of lives`); return; }
        }
      }
    }
    this.charges = this.charges.filter(ch => !ch.gone && !(ch.dead && ch.dt <= 0));
  }
  _dcHit(c, r) {
    const ch = this.charges.find(x => !x.dead && x.c === c && x.r === r); if (!ch) return;
    ch.dead = true; ch.dt = 0.45; this.dcHits++; this._gain(this.shell.settings.dcPts, c, r, RED);
    this.shell.beep(880, 0.06, 'square', 0.08); this.shell.beep(1320, 0.06, 'square', 0.05);
  }

  // ---------- Lights Out ----------
  _loStart() { this.walls = 0; this._loBoard(); }
  _loBoard() { this.lo = Array(COLS * ROWS).fill(true); this.relightT = this.shell.settings.loRelight; this.loStart = this.time; this.loPause = 0; }
  _loHit(c, r) {
    if (this.loPause > 0) return;
    const k = r * COLS + c; if (!this.lo[k]) return;
    this.lo[k] = false; this.shell.beep(990, 0.05, 'square', 0.07);
    if (this.lo.every(x => !x)) {
      const s = this.shell.settings, secs = this.time - this.loStart, frac = Math.max(0, 1 - secs / s.loSpeedTime);
      const pts = s.loBase + Math.round(s.loSpeedMax * frac);
      this.score += pts; this.walls++; this.loLast = { secs, pts }; this.loPause = 1.8;
      [784, 988, 1319, 1568].forEach((f, i) => setTimeout(() => this.shell.beep(f, 0.1, 'square', 0.09), i * 70));
    }
  }
  _loTick(dt) {
    if (this.loPause > 0) { this.loPause -= dt; if (this.loPause <= 0) this._loBoard(); return; }
    const s = this.shell.settings; if (!(s.loRelight > 0)) return;
    this.relightT -= dt;
    if (this.relightT <= 0) {
      this.relightT = s.loRelight;
      const off = this.lo.map((v, k) => v ? null : k).filter(k => k !== null);
      if (off.length) { const k = pick(off); this.lo[k] = true; this.fx.push({ kind: 'relit', c: k % COLS, r: Math.floor(k / COLS), t: 0.6 }); this.shell.beep(330, 0.12, 'triangle', 0.06); }
    }
  }

  // ---------- portholes: one shared sea outside the back wall ----------
  // Everything outside drifts left to right, so it passes porthole 1 first, then porthole 2 ~8 s later.
  _seaInit() {
    let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    this.sea = {};
    for (const side of ['back']) {
      const o = [];
      for (let k = 0; k < 30; k++) o.push({ kind: 'school', z: -6 + k * 0.4 + R() * 0.15, y: 120 + R() * 220, col: ['#ffd23f', '#ff9f43', '#7fe0ff', '#c6ff9e'][k % 4], n: 6 + Math.floor(R() * 6), seed: R() * 100, f: 1 });
      for (let k = 0; k < 6; k++) o.push({ kind: 'jelly', z: -5.5 + k * 2 + R(), y: 150 + R() * 150, seed: R() * 10, f: 0.8 });
      o.push({ kind: 'shark', z: R() * 12 - 6, y: 230, f: 1.25 });
      o.push({ kind: 'enemy', z: R() * 12 - 6, y: 170, f: 0.45 });
      for (let k = 0; k < 20; k++) o.push({ kind: 'kelp', z: -6 + k * 0.6 + R() * 0.3, h: 60 + R() * 110, seed: R() * 10, f: 1 });
      this.sea[side] = o;
    }
  }
  _drawPortholes() {
    const t = this.time, V = 0.4, LOOP = 12, W = 512, Rr = 256;
    const wrap = (z) => ((z + 6) % LOOP + LOOP) % LOOP - 6;
    const boom = this.boomAt != null ? Math.max(0, 1 - (t - this.boomAt) / 0.8) : 0;
    for (const S of this.portholes) {
      const K = S.K, ctx = S.ctx; ctx.clearRect(0, 0, W, W);
      ctx.save(); ctx.beginPath(); ctx.arc(Rr, Rr, Rr, 0, Math.PI * 2); ctx.clip();
      if (boom > 0) ctx.translate(Math.sin(t * 90) * 10 * boom, Math.cos(t * 70) * 6 * boom);
      const g = ctx.createLinearGradient(0, 0, 0, W); g.addColorStop(0, '#0d5a8a'); g.addColorStop(0.6, '#06304f'); g.addColorStop(1, '#021626'); ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, W + 40);
      // light rays from the surface
      ctx.fillStyle = 'rgba(160,220,255,.06)';
      for (let k = 0; k < 4; k++) { const x0 = ((k * 170 + t * 8 + S.z * 300) % 700) - 100; ctx.beginPath(); ctx.moveTo(x0, -10); ctx.lineTo(x0 + 60, -10); ctx.lineTo(x0 + 160, W); ctx.lineTo(x0 + 40, W); ctx.fill(); }
      const xOf = (o) => Rr + (wrap(o.z + V * o.f * t) - S.z) * S.dir * K * o.f;
      const objs = this.sea[S.side];
      for (const o of objs.filter(q => q.kind === 'enemy')) { const x = xOf(o); if (x < -300 || x > W + 300) continue; this._enemySub(ctx, x, o.y, S.dir); }
      for (const o of objs.filter(q => q.kind === 'jelly')) { const x = xOf(o), y = o.y + Math.sin(t * 1.3 + o.seed) * 25; if (x < -60 || x > W + 60) continue; this._jelly(ctx, x, y, t + o.seed); }
      for (const o of objs.filter(q => q.kind === 'school')) {
        const x = xOf(o); if (x < -200 || x > W + 200) continue;
        for (let k = 0; k < o.n; k++) { const fx = x + Math.sin(o.seed + k * 2.1) * 70, fy = o.y + Math.cos(o.seed + k * 1.7) * 40 + Math.sin(t * 3 + k) * 4; this._fish(ctx, fx, fy, 14, o.col, -S.dir); }
      }
      for (const o of objs.filter(q => q.kind === 'shark')) { const x = xOf(o); if (x < -200 || x > W + 200) continue; this._shark(ctx, x, o.y + Math.sin(t * 0.9) * 10, -S.dir); }
      // seabed + kelp, nearest layer
      ctx.fillStyle = '#2b2416'; ctx.beginPath(); ctx.moveTo(-20, W); for (let x = -20; x <= W + 20; x += 32) { const zz = S.z + (x - Rr) / K * S.dir - V * t; ctx.lineTo(x, 440 + Math.sin(zz * 4) * 14 + Math.sin(zz * 11) * 6); } ctx.lineTo(W + 20, W); ctx.fill();
      ctx.strokeStyle = '#2f8f4a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (const o of objs.filter(q => q.kind === 'kelp')) { const x = xOf(o); if (x < -40 || x > W + 40) continue; ctx.beginPath(); ctx.moveTo(x, 470); for (let k = 1; k <= 6; k++) ctx.lineTo(x + Math.sin(t * 1.5 + o.seed + k) * 8, 470 - o.h * k / 6); ctx.stroke(); }
      ctx.lineCap = 'butt';
      // bubbles rising past the glass (from the hull itself)
      ctx.strokeStyle = 'rgba(200,235,255,.55)'; ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) { const x = (i * 83 + S.n * 41) % W, y = W - ((t * (40 + i * 6) + i * 50) % (W + 40)); ctx.beginPath(); ctx.arc(x + Math.sin(t * 2 + i) * 6, y, 3 + i % 4 * 2, 0, Math.PI * 2); ctx.stroke(); }
      if (boom > 0) { ctx.fillStyle = `rgba(255,170,60,${0.55 * boom})`; ctx.fillRect(0, 0, W, W); }
      // glass vignette + highlight
      const vg = ctx.createRadialGradient(Rr, Rr, Rr * 0.6, Rr, Rr, Rr); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, W);
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(Rr, Rr, Rr * 0.78, Math.PI * 1.1, Math.PI * 1.4); ctx.stroke();
      ctx.restore();
      S.commit();
    }
  }
  _fish(ctx, x, y, s, col, dir) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.55, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - dir * s * 0.8, y); ctx.lineTo(x - dir * s * 1.6, y - s * 0.6); ctx.lineTo(x - dir * s * 1.6, y + s * 0.6); ctx.fill(); ctx.fillStyle = '#000'; ctx.fillRect(x + dir * s * 0.45 - 2, y - 3, 4, 4); }
  _shark(ctx, x, y, dir) { ctx.fillStyle = '#5b6b78'; ctx.beginPath(); ctx.ellipse(x, y, 110, 30, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - dir * 10, y - 26); ctx.lineTo(x - dir * 40, y - 70); ctx.lineTo(x - dir * 50, y - 22); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - dir * 95, y); ctx.lineTo(x - dir * 150, y - 45); ctx.lineTo(x - dir * 140, y + 40); ctx.fill(); ctx.fillStyle = '#c9d3da'; ctx.beginPath(); ctx.ellipse(x + dir * 10, y + 12, 80, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#000'; ctx.fillRect(x + dir * 80 - 3, y - 8, 6, 6); }
  _jelly(ctx, x, y, t) { ctx.fillStyle = 'rgba(255,140,220,.75)'; ctx.beginPath(); ctx.arc(x, y, 28, Math.PI, 0); ctx.fill(); ctx.strokeStyle = 'rgba(255,170,230,.7)'; ctx.lineWidth = 3; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + k * 10, y); for (let j = 1; j <= 5; j++) ctx.lineTo(x + k * 10 + Math.sin(t * 3 + j + k) * 5, y + j * 12); ctx.stroke(); } }
  _enemySub(ctx, x, y, dir) { ctx.fillStyle = 'rgba(10,25,40,.85)'; ctx.beginPath(); ctx.ellipse(x, y, 120, 22, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x - 20, y - 46, 40, 28); ctx.fillRect(x - 4, y - 66, 4, 22); ctx.beginPath(); ctx.moveTo(x - dir * 115, y); ctx.lineTo(x - dir * 140, y - 18); ctx.lineTo(x - dir * 140, y + 18); ctx.fill(); }

  // ---------- target wall drawing ----------
  draw() {
    this._drawPortholes();
    const S = this.panel, ctx = S.begin(), t = this.time, active = this.shell.state === 'inroom' && this.phase !== 'off';
    ctx.fillStyle = '#14100c'; ctx.fillRect(0, 0, PW, PH);
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const x = cellX(c), y = r * CELL;
      rr(ctx, x + 10, y + 10, CELL - 20, CELL - 20, 22); ctx.fillStyle = '#06080a'; ctx.fill(); ctx.strokeStyle = '#5a4a36'; ctx.lineWidth = 8; ctx.stroke();
      S.hit(x, y, CELL, CELL, () => this.hit(c, r));
      let mark = null, dim = false;
      if (!active) mark = ((c + r + Math.floor(t * 1.5)) % 4 === 0) ? 'O' : null, dim = true;
      else if (this.mode === 'xo') { const { g, k } = toGrid(c, r), G = this.grids[g]; mark = G.cells[k]; if (G.line && G.line.includes(k)) this._glow(ctx, x, y, G.result === 'win' ? BLUE : RED, t); }
      else if (this.mode === 'depth') { const ch = this.charges.find(q => q.c === c && q.r === r); if (ch) mark = ch.dead ? 'X' : 'O'; }
      else if (this.mode === 'lights') mark = this.lo[r * COLS + c] ? 'O' : 'X';
      if (mark === 'O') this._nought(ctx, x, y, dim);
      if (mark === 'X') this._cross(ctx, x, y, dim);
    }
    // grid overlays (N&C results)
    if (active && this.mode === 'xo') this.grids.forEach((G, g) => {
      if (!G.result || G.lock <= 0) return; const x = g * (3 * CELL + GAP);
      const txt = G.result === 'win' ? 'THREE IN A ROW!' : G.result === 'lose' ? 'THE SUB WINS' : 'DRAW';
      rr(ctx, x + 40, PH / 2 - 50, 3 * CELL - 80, 100, 14); ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.fill();
      fit(ctx, txt, x + 1.5 * CELL, PH / 2 + 18, 3 * CELL - 120, 52, { color: G.result === 'win' ? BLUE : G.result === 'lose' ? RED : '#ccc', align: 'center' });
    });
    if (active && this.mode === 'lights' && this.loPause > 0) {
      rr(ctx, PW / 2 - 520, PH / 2 - 90, 1040, 180, 18); ctx.fillStyle = 'rgba(0,0,0,.82)'; ctx.fill();
      fit(ctx, `WALL CLEARED IN ${fmtTime(this.loLast.secs)}!`, PW / 2, PH / 2 - 5, 980, 70, { color: BLUE, align: 'center' });
      fit(ctx, `+${fmtNum(this.loLast.pts)} · NEW WALL COMING`, PW / 2, PH / 2 + 55, 980, 40, { color: AMBER, align: 'center' });
    }
    for (const f of this.fx) {
      if (f.kind === 'pts') fit(ctx, f.text, cellX(f.c) + CELL / 2, f.r * CELL + 60 - (0.9 - f.t) * 60, CELL, 50, { color: f.col, align: 'center' });
      if (f.kind === 'boom') { ctx.globalAlpha = Math.min(1, f.t * 1.5); ctx.fillStyle = RED; ctx.fillRect(cellX(f.c), PH - 30, CELL, 30); ctx.globalAlpha = 1; }
      if (f.kind === 'relit') { ctx.strokeStyle = AMBER; ctx.lineWidth = 10; ctx.globalAlpha = Math.min(1, f.t * 2); ctx.strokeRect(cellX(f.c) + 6, f.r * CELL + 6, CELL - 12, CELL - 12); ctx.globalAlpha = 1; }
    }
    S.commit();
  }
  _nought(ctx, x, y, dim) { ctx.beginPath(); ctx.arc(x + CELL / 2, y + CELL / 2, CELL * 0.3, 0, Math.PI * 2); ctx.strokeStyle = dim ? 'rgba(63,198,255,.25)' : BLUE; ctx.lineWidth = 18; ctx.shadowColor = BLUE; ctx.shadowBlur = dim ? 0 : 24; ctx.stroke(); ctx.shadowBlur = 0; }
  _cross(ctx, x, y, dim) { const m = CELL * 0.27, cx = x + CELL / 2, cy = y + CELL / 2; ctx.strokeStyle = dim ? 'rgba(255,77,61,.25)' : RED; ctx.lineWidth = 20; ctx.lineCap = 'round'; ctx.shadowColor = RED; ctx.shadowBlur = dim ? 0 : 24; ctx.beginPath(); ctx.moveTo(cx - m, cy - m); ctx.lineTo(cx + m, cy + m); ctx.moveTo(cx + m, cy - m); ctx.lineTo(cx - m, cy + m); ctx.stroke(); ctx.shadowBlur = 0; ctx.lineCap = 'butt'; }
  _glow(ctx, x, y, col, t) { ctx.fillStyle = col; ctx.globalAlpha = 0.2 + 0.15 * Math.sin(t * 12); ctx.fillRect(x + 10, y + 10, CELL - 20, CELL - 20); ctx.globalAlpha = 1; }

  scoreboard() {
    if (this.phase === 'off') return { score: 0 };
    if (this.mode === 'xo') return { score: this.score, sub: 'NOUGHTS & CROSSES', footer: `${this.lines} lines · sub ${this.subWins} · draws ${this.draws}` };
    if (this.mode === 'depth') return { score: this.score, sub: `LIVES ${'●'.repeat(Math.max(0, this.lives))}${'○'.repeat(Math.max(0, this.shell.settings.dcLives - this.lives))}`, footer: `${this.dcHits} hit · speed ${this._dcSpeed().toFixed(2)}×` };
    const left = this.lo ? this.lo.filter(Boolean).length : 27;
    return { score: this.score, sub: `WALL ${(this.walls || 0) + 1}`, footer: `${this.walls || 0} cleared · ${left} lights left · ${fmtTime(this.time - (this.loStart || 0))}` };
  }
  adminInfo() {
    const rows = [['Game', this.mode ? MODES.find(m => m.id === this.mode).label : '—'], ['Phase', this.phase], ['Score', fmtNum(this.score)], ['Throws', this.throws || 0]];
    if (this.phase === 'off') return rows;
    if (this.mode === 'xo') rows.push(['Sub', this.shell.settings.xoSmart ? 'smart' : 'random'], ['Lines / sub wins / draws', `${this.lines} / ${this.subWins} / ${this.draws}`]);
    if (this.mode === 'depth') rows.push(['Lives', this.lives], ['Charges on the wall', this.charges.filter(c => !c.dead).length], ['Speed', this._dcSpeed().toFixed(2) + '×']);
    if (this.mode === 'lights') rows.push(['Walls cleared', this.walls], ['Lights left', this.lo.filter(Boolean).length], ['Relight every', this.shell.settings.loRelight ? this.shell.settings.loRelight + 's' : 'never']);
    return rows;
  }
  adminActions() {
    return [
      { label: 'Throw at a useful light (demo)', fn: () => this._demoThrow() },
      { label: 'Five quick throws (demo)', fn: () => { for (let k = 0; k < 5; k++) setTimeout(() => this._demoThrow(), k * 300); } },
    ];
  }
  _demoThrow() {
    if (this.phase !== 'play') return;
    if (this.mode === 'xo') { const g = this.grids.findIndex(G => !G.lock && !G.pending && G.cells.some(v => !v)); if (g < 0) return; const free = this.grids[g].cells.map((v, k) => v ? null : k).filter(k => k !== null); const { c, r } = fromGrid(g, pick(free)); this.hit(c, r); }
    else if (this.mode === 'depth') { const ch = this.charges.filter(x => !x.dead).sort((a, b) => b.r - a.r)[0]; if (ch) this.hit(ch.c, ch.r); }
    else { const on = this.lo.map((v, k) => v ? k : null).filter(k => k !== null); if (on.length) { const k = pick(on); this.hit(k % COLS, Math.floor(k / COLS)); } }
    this.shell.redrawAll();
  }
}

const shell = new GameShell({
  id: 'submarine', title: 'Submarine', roomId: 'R5',
  schema: SCHEMA, presets: PRESETS, modes: MODES,
  instructions: [
    'Throw balls at the target wall from behind the line.',
    'The wall is three 3 × 3 grids of X/O lights.',
    'Pick a game: Noughts & Crosses, Depth Charge or Lights Out.',
    'Balls roll back down the ramp. Keep throwing!',
  ],
  blurbs: {
    xo: { easy: 'The sub plays random crosses.', hard: 'The sub plays to win and blocks your lines.' },
    depth: { easy: 'Slow charges. 3 lives.', hard: 'Faster charges, double points. 3 lives.' },
    lights: { easy: 'Crosses stay crosses. Clear as many walls as you can.', hard: 'Lights flick back on as you go.' },
  },
  footnote: 'Click a light on the target wall (in the room or in the side panel) to throw a ball at it.',
  game: new SubmarineGame(),
});
shell.start();
window.__shell = shell;
