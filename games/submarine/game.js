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
  { id: 'lights', label: 'Lights Out', blurb: 'Turn every circle into a cross, as fast as you can.' },
];

const SCHEMA = [
  { key: 'gameLength', label: 'Time limit (all games)', type: 'number', min: 30, max: 600, step: 10, unit: 's', default: 180, group: 'Game', help: 'Depth Charge also ends when the lives run out; Lights Out ends when the wall is cleared.' },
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
  { key: 'loSpeedMax', label: 'Speed bonus (instant clear)', type: 'number', min: 0, max: 20000, step: 100, default: 5000, group: 'Lights Out', help: 'Slides to zero at the time limit.' },
  { key: 'loPtsCross', label: 'Points per cross if time runs out', type: 'number', min: 0, max: 500, step: 5, default: 20, group: 'Lights Out' },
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
    shell.setLegend([['#3fc6ff', 'Target wall · 9 × 3 X/O lights'], ['#b08a5a', 'Ball-return ramp · barrier'], ['#6b8f6b', 'Hull ribs · portholes']]);
    const lines = (arr, color, opacity = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity })); scene.add(l); return l; };

    // ---- target wall: three 3x3 light grids on the back wall ----
    const panelW = 3.36, panelH = panelW * PH / PW;
    this.panel = new Surface(room.addScreen({ wall: 'back', u: w / 2, v: 1.5, width: panelW, height: panelH, px: [PW, PH], frameColor: 0x8a6a4a, label: 'TARGET WALL · 9 × 3 X/O LIGHTS' }));
    shell.clickableScreen(this.panel, 'target', 'Target wall: click a light to throw at it');
    // ramp + barrier in front of the wall that returns the balls
    const ramp = room.wireMesh(new THREE.BoxGeometry(w - 0.1, 0.06, 0.9), new THREE.Color(0xb08a5a), { fillOpacity: 0.25 }); ramp.rotation.x = -0.35; ramp.position.set(0, 0.32, -hd + 0.5); scene.add(ramp);
    const barrier = room.wireMesh(new THREE.BoxGeometry(w - 0.1, 0.45, 0.04), new THREE.Color(0xb08a5a), { fillOpacity: 0.3 }); barrier.position.set(0, 0.22, -hd + 0.98); scene.add(barrier);
    room.label('BALL RETURN', new THREE.Vector3(0, 0.55, -hd + 1.0), { color: '#b08a5a', size: 0.07 });
    // throw line on the floor
    lines([-hw + 0.1, 0.006, -hd + 2.6, hw - 0.1, 0.006, -hd + 2.6], 0xffb547, 0.9);
    room.label('THROW LINE', new THREE.Vector3(0, 0.03, -hd + 2.75), { color: '#ffb547', size: 0.07, flat: true });
    // hull ribs (arches) across the room, rivets, portholes
    for (let z = -hd + 0.4; z < hd; z += 0.8) {
      const a = []; const N = 18;
      for (let k = 0; k < N; k++) { const t0 = Math.PI * k / N, t1 = Math.PI * (k + 1) / N; a.push(-Math.cos(t0) * hw, 1.9 + Math.sin(t0) * 0.75, z, -Math.cos(t1) * hw, 1.9 + Math.sin(t1) * 0.75, z); }
      a.push(-hw, 0, z, -hw, 1.9, z, hw, 0, z, hw, 1.9, z);
      lines(a, 0x6b8f6b, 0.65);
    }
    for (const sx of [-1, 1]) for (const z of [-0.6, 0.9]) {
      const p = []; for (let k = 0; k < 20; k++) { const t0 = Math.PI * 2 * k / 20, t1 = Math.PI * 2 * (k + 1) / 20; p.push(sx * (hw - 0.01), 1.5 + Math.sin(t0) * 0.18, z + Math.cos(t0) * 0.18, sx * (hw - 0.01), 1.5 + Math.sin(t1) * 0.18, z + Math.cos(t1) * 0.18); }
      lines(p, 0xc0c8d0, 0.9);
    }
    // bunker lamps
    for (const z of [-1.2, 0.8]) { const lamp = room.wireMesh(new THREE.CylinderGeometry(0.12, 0.1, 0.12, 12), new THREE.Color(0xffd27a), { fillOpacity: 0.4 }); lamp.position.set(0, h - 0.06, z); scene.add(lamp); }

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
    if (this.mode === 'lights') { const n = this.lo.filter(x => !x).length; this.score += n * this.shell.settings.loPtsCross; this._end(`Time up · ${n} of 27 lights out`); return; }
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
          ch.gone = true; this.lives--; this.fx.push({ kind: 'boom', c: ch.c, t: 0.9 }); this.shell.beep(70, 0.5, 'sawtooth', 0.15);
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
  _loStart() { this.lo = Array(COLS * ROWS).fill(true); this.relightT = this.shell.settings.loRelight; this.loStart = this.time; }
  _loHit(c, r) {
    const k = r * COLS + c; if (!this.lo[k]) return;
    this.lo[k] = false; this.shell.beep(990, 0.05, 'square', 0.07);
    if (this.lo.every(x => !x)) {
      const s = this.shell.settings, secs = this.time - this.loStart, frac = Math.max(0, 1 - secs / s.gameLength);
      const pts = s.loBase + Math.round(s.loSpeedMax * frac);
      this.score += pts; this.loTime = secs;
      this._end(`Wall cleared in ${fmtTime(secs)}`);
    }
  }
  _loTick(dt) {
    const s = this.shell.settings; if (!(s.loRelight > 0)) return;
    this.relightT -= dt;
    if (this.relightT <= 0) {
      this.relightT = s.loRelight;
      const off = this.lo.map((v, k) => v ? null : k).filter(k => k !== null);
      if (off.length) { const k = pick(off); this.lo[k] = true; this.fx.push({ kind: 'relit', c: k % COLS, r: Math.floor(k / COLS), t: 0.6 }); this.shell.beep(330, 0.12, 'triangle', 0.06); }
    }
  }

  // ---------- target wall drawing ----------
  draw() {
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
    return { score: this.score, sub: 'LIGHTS OUT', footer: `${left} lights left · ${fmtTime(this.time - (this.loStart || 0))}` };
  }
  adminInfo() {
    const rows = [['Game', this.mode ? MODES.find(m => m.id === this.mode).label : '—'], ['Phase', this.phase], ['Score', fmtNum(this.score)], ['Throws', this.throws || 0]];
    if (this.phase === 'off') return rows;
    if (this.mode === 'xo') rows.push(['Sub', this.shell.settings.xoSmart ? 'smart' : 'random'], ['Lines / sub wins / draws', `${this.lines} / ${this.subWins} / ${this.draws}`]);
    if (this.mode === 'depth') rows.push(['Lives', this.lives], ['Charges on the wall', this.charges.filter(c => !c.dead).length], ['Speed', this._dcSpeed().toFixed(2) + '×']);
    if (this.mode === 'lights') rows.push(['Lights left', this.lo.filter(Boolean).length], ['Relight every', this.shell.settings.loRelight ? this.shell.settings.loRelight + 's' : 'never']);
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
    lights: { easy: 'Crosses stay crosses.', hard: 'Lights flick back on as you go.' },
  },
  footnote: 'Click a light on the target wall (in the room or in the side panel) to throw a ball at it.',
  game: new SubmarineGame(),
});
shell.start();
window.__shell = shell;
