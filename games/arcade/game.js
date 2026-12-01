// ABANDONED ARCADE (R2) — six upright arcade machines, 3 on each side wall, each with a screen
// and 2 buttons. Two games, picked on the outside screen:
//   Sound Match — today's game: each screen shows two pictures (left = button A, right = button B);
//                 a sound plays and the team presses the button under the matching picture. Faster = more points; it speeds up.
//   Mini Arcade — the future version: live machines run tiny two-button games. Reach the target on a
//                 machine and it switches off and another one lights up, faster each time.
import { GameShell, THREE, C, DISPLAY, MONO, rr, fit, fmtNum, Surface } from '../../core/shell.js';
import { MINIGAMES, MINIGAME_IDS } from './minigames.js';

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const SW = 480, SH = 360;
const NEON = ['#ff3fa4', '#3fe0ff', '#ffe03f', '#7cff6b', '#c77dff', '#ff9f43'];

const MODES = [
  { id: 'sound', label: 'Sound Match', blurb: 'Hear a sound, find its picture, press that side\'s button.' },
  { id: 'mini', label: 'Mini Arcade', blurb: 'Play every live machine. Hit the target, then run to the next one.' },
];

const CHARS = [
  { id: 'ghost', e: '👻', name: 'GHOST' }, { id: 'alien', e: '👾', name: 'ALIEN' }, { id: 'rocket', e: '🚀', name: 'ROCKET' },
  { id: 'frog', e: '🐸', name: 'FROG' }, { id: 'car', e: '🏎️', name: 'RACE CAR' }, { id: 'coin', e: '🪙', name: 'COIN' },
  { id: 'bomb', e: '💣', name: 'BOMB' }, { id: 'duck', e: '🦆', name: 'DUCK' }, { id: 'zap', e: '⚡', name: 'ZAPPER' },
  { id: 'cat', e: '🐱', name: 'CAT' }, { id: 'dog', e: '🐶', name: 'DOG' }, { id: 'cow', e: '🐮', name: 'COW' },
  { id: 'bell', e: '🔔', name: 'BELL' }, { id: 'phone', e: '☎️', name: 'PHONE' },
];

const SCHEMA = [
  { key: 'gameLength', label: 'Time limit', type: 'number', min: 30, max: 600, step: 10, unit: 's', default: 180, group: 'Game' },
  { key: 'resultHold', label: 'Final score shown outside for', type: 'number', min: 3, max: 30, step: 1, unit: 's', default: 8, group: 'Game' },
  { key: 'teamSize', label: 'Team size', type: 'number', min: 2, max: 6, step: 1, default: 4, group: 'Game', help: 'Staff set this. Mini Arcade turns on this many machines at once.' },
  // Sound Match
  { key: 'sPtsBase', label: 'Sound Match: points per correct hit', type: 'number', min: 0, max: 1000, step: 10, default: 100, group: 'Sound Match' },
  { key: 'sPtsSpeed', label: 'Sound Match: speed bonus (instant hit)', type: 'number', min: 0, max: 1000, step: 10, default: 150, group: 'Sound Match', help: 'Slides to zero across the answer window.' },
  { key: 'sWindowStart', label: 'Answer window, first sound', type: 'number', min: 1, max: 15, step: 0.5, unit: 's', default: 6, preset: true, group: 'Sound Match' },
  { key: 'sWindowMin', label: 'Answer window, fastest', type: 'number', min: 0.5, max: 10, step: 0.5, unit: 's', default: 2.5, preset: true, group: 'Sound Match' },
  { key: 'sDecay', label: 'Window shrink per sound', type: 'number', min: 0.8, max: 1, step: 0.01, unit: '×', default: 0.95, preset: true, group: 'Sound Match' },
  { key: 'sShuffle', label: 'Shuffle the pictures every', type: 'number', min: 0, max: 20, step: 1, unit: 'sounds', default: 0, preset: true, group: 'Sound Match', help: '0 = pictures never move. The screens can swap characters between machines so teams can\'t just memorise.' },
  // Mini Arcade
  { key: 'mPts', label: 'Mini Arcade: points per in-game point', type: 'number', min: 0, max: 500, step: 5, default: 20, group: 'Mini Arcade' },
  { key: 'mBonus', label: 'Mini Arcade: bonus for completing a machine', type: 'number', min: 0, max: 2000, step: 10, default: 150, group: 'Mini Arcade' },
  { key: 'mTargetStart', label: 'Target per machine, at start', type: 'number', min: 1, max: 30, step: 1, default: 5, preset: true, group: 'Mini Arcade' },
  { key: 'mTargetMin', label: 'Target per machine, lowest', type: 'number', min: 1, max: 30, step: 1, default: 3, preset: true, group: 'Mini Arcade', help: 'Drops by 1 every 3 machines completed, so the team swaps machines more often.' },
  { key: 'mSpeedStart', label: 'Game speed at start', type: 'number', min: 0.4, max: 3, step: 0.05, unit: '×', default: 0.85, preset: true, group: 'Mini Arcade' },
  { key: 'mSpeedStep', label: 'Speed-up per machine completed', type: 'number', min: 0, max: 0.5, step: 0.01, unit: '×', default: 0.06, preset: true, group: 'Mini Arcade' },
  { key: 'mCrashCost', label: 'Crash costs a point of progress', type: 'bool', default: false, preset: true, group: 'Mini Arcade' },
];
const PRESETS = {
  easy: { sWindowStart: 6, sWindowMin: 2.5, sDecay: 0.95, sShuffle: 0, mTargetStart: 5, mTargetMin: 3, mSpeedStart: 0.85, mSpeedStep: 0.06, mCrashCost: false },
  hard: { sWindowStart: 4, sWindowMin: 1.5, sDecay: 0.93, sShuffle: 4, mTargetStart: 7, mTargetMin: 4, mSpeedStart: 1.05, mSpeedStep: 0.08, mCrashCost: true },
};
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

class ArcadeGame {
  constructor() { this.phase = 'off'; this.time = 0; this.score = 0; }

  setup(shell) {
    this.shell = shell; const room = this.room = shell.room, { w, d, h } = room.spec, scene = room.scene;
    const hw = w / 2, hd = d / 2;
    shell.setLegend([['#ff3fa4', 'Arcade machines · screens + 2 buttons each'], ['#3fe0ff', 'Graffiti · neon'], ['#8a6a4a', 'Boarded windows · counter']]);
    const lines = (arr, color, opacity = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity })); scene.add(l); return l; };

    // ---- dressing (from the Canberra install plan): cracked tiles, rafters, boarded windows, graffiti, counter ----
    const tiles = []; for (let x = -hw; x <= hw + 1e-6; x += 0.5) tiles.push(x, 0.004, -hd, x, 0.004, hd); for (let z = -hd; z <= hd + 1e-6; z += 0.5) tiles.push(-hw, 0.004, z, hw, 0.004, z);
    lines(tiles, 0x7a7a7a, 0.35);
    const cracks = []; for (let k = 0; k < 14; k++) { let x = (Math.random() - 0.5) * w * 0.9, z = (Math.random() - 0.5) * d * 0.9; for (let s = 0; s < 4; s++) { const nx = x + (Math.random() - 0.5) * 0.35, nz = z + (Math.random() - 0.5) * 0.35; cracks.push(x, 0.006, z, nx, 0.006, nz); x = nx; z = nz; } }
    lines(cracks, 0x444444, 0.9);
    const raft = []; for (let z = -hd + 0.5; z < hd; z += 1.0) { raft.push(-hw, h - 0.25, z, 0, h - 0.05, z, 0, h - 0.05, z, hw, h - 0.25, z, -hw, h - 0.25, z, hw, h - 0.25, z, -hw * 0.5, h - 0.25, z, -hw * 0.5, h - 0.15, z, hw * 0.5, h - 0.25, z, hw * 0.5, h - 0.15, z); }
    lines(raft, 0xb0a080, 0.8);
    for (const wx of [-0.95, 0.95]) {
      const z = -hd + 0.015, a = []; a.push(wx - 0.4, 1.3, z, wx + 0.4, 1.3, z, wx - 0.4, 2.1, z, wx + 0.4, 2.1, z, wx - 0.4, 1.3, z, wx - 0.4, 2.1, z, wx + 0.4, 1.3, z, wx + 0.4, 2.1, z);
      lines(a, 0x9fb7c8, 0.7);
      for (const [y0, y1] of [[1.45, 1.95], [1.9, 1.5], [1.7, 1.75]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.02), new THREE.MeshBasicMaterial({ color: 0x8a6a4a })); b.position.set(wx, (y0 + y1) / 2, z + 0.02); b.rotation.z = Math.atan2(y1 - y0, 0.8); scene.add(b); }
    }
    // graffiti scribbles on the walls (neon polylines)
    const tag = (wall, u0, v0, col) => { const pts = []; let u = u0, v = v0; for (let s = 0; s < 18; s++) { const nu = u + 0.05 + Math.random() * 0.06, nv = v0 + (Math.random() - 0.5) * 0.4; const p0 = room.wallPose(wall, u, v, 0.006).pos, p1 = room.wallPose(wall, nu, nv, 0.006).pos; pts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z); u = nu; v = nv; } lines(pts, col, 0.75); };
    tag('back', 0.1, 0.6, 0x3fe0ff); tag('back', 2.3, 0.7, 0xff3fa4); tag('left', 0.3, 2.15, 0x7cff6b); tag('left', 2.6, 2.2, 0xffe03f); tag('right', 0.4, 2.2, 0xff3fa4); tag('right', 2.8, 2.15, 0x3fe0ff); tag('front', 0.1, 0.55, 0xc77dff);
    room.label('ARCADE', new THREE.Vector3(0, 2.3, -hd + 0.05), { color: '#ff3fa4', size: 0.22, flat: true });
    // counter with cash register, back wall centre
    const counter = room.wireMesh(new THREE.BoxGeometry(1.1, 1.0, 0.55), new THREE.Color(0x8a6a4a), { fillOpacity: 0.25 }); counter.position.set(0, 0.5, -hd + 0.4); scene.add(counter);
    const till = room.wireMesh(new THREE.BoxGeometry(0.4, 0.22, 0.32), new THREE.Color(0xc8c8c8), { fillOpacity: 0.3 }); till.position.set(0.15, 1.11, -hd + 0.4); scene.add(till);

    // ---- six machines: 1-3 left wall (back to front), 4-6 right wall (back to front) ----
    const zs = [-1.7, -0.55, 0.6];
    this.machines = [];
    for (let i = 0; i < 6; i++) {
      const left = i < 3, z = zs[i % 3], wall = left ? 'left' : 'right', u = left ? hd - z : hd + z;
      this.machines.push(this._buildMachine(i, wall, u, left ? -hw : hw, z, left ? Math.PI / 2 : -Math.PI / 2));
    }
    const inputs = [];
    const keys = [['1', '2'], ['3', '4'], ['5', '6'], ['q', 'w'], ['e', 'r'], ['t', 'y']];
    this.machines.forEach((M, i) => { inputs.push({ id: `m${i}a`, label: `${i + 1} A`, key: keys[i][0], color: '#ff5a5a' }, { id: `m${i}b`, label: `${i + 1} B`, key: keys[i][1], color: '#3fa7ff' }); });
    shell.setInputs(inputs);

    const sc = shell.addCard('Arcade screens', '1–3 left wall · 4–6 right wall');
    sc.style.cssText = 'display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px';
    this.machines.forEach(M => { M.screen.canvas.className = 'screen'; sc.appendChild(M.screen.canvas); });
    room.onFrame(() => this._lights());
  }

  _buildMachine(i, wall, u, wx, z, rot) {
    const room = this.room, scene = room.scene, col = new THREE.Color(NEON[i]);
    const g = new THREE.Group(); g.position.set(wx, 0, z); g.rotation.y = rot; scene.add(g);
    const add = (geo, color, x, y, zz, fill = 0.22) => { const m = room.wireMesh(geo, color, { fillOpacity: fill }); m.position.set(x, y, zz); g.add(m); return m; };
    add(new THREE.BoxGeometry(0.66, 0.95, 0.62), new THREE.Color(0x2a2a3a), 0, 0.475, 0.31, 0.5);
    add(new THREE.BoxGeometry(0.66, 0.08, 0.3), new THREE.Color(0x2a2a3a), 0, 0.99, 0.62, 0.5);
    add(new THREE.BoxGeometry(0.66, 0.85, 0.45), new THREE.Color(0x2a2a3a), 0, 1.375, 0.225, 0.5);
    add(new THREE.BoxGeometry(0.66, 0.26, 0.5), col, 0, 1.93, 0.25, 0.35);
    for (const sx of [-0.335, 0.335]) add(new THREE.BoxGeometry(0.02, 1.95, 0.64), col, sx, 1.0, 0.32, 0.08);
    const btns = [0, 1].map(b => {
      const mat = new THREE.MeshBasicMaterial({ color: b ? 0x3fa7ff : 0xff5a5a });
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16), mat); m.position.set(b ? 0.12 : -0.12, 1.05, 0.64); g.add(m);
      room.clickable(m, `m${i}${b ? 'b' : 'a'}`, `Machine ${i + 1} · button ${b ? 'B' : 'A'}`);
      return m;
    });
    const screen = new Surface(room.addScreen({ wall, u, v: 1.4, width: 0.5, height: 0.375, px: [SW, SH], frameColor: NEON[i], label: `MACHINE ${i + 1}`, inset: 0.455 }));
    return { i, g, btns, screen, char: null, state: 'off', game: null, gameId: null, lastGame: null, pts: 0, target: 0, flash: 0, flashCol: null, started: false };
  }

  _lights() {
    const t = performance.now() / 1000;
    for (const M of this.machines) {
      const on = this.phase !== 'off' && (this.mode === 'sound' || M.state === 'live' || M.state === 'ready');
      const pulse = M.state === 'ready' ? 0.55 + 0.45 * Math.sin(t * 10) : 1;
      M.btns.forEach((b, k) => b.material.color.set(k ? 0x3fa7ff : 0xff5a5a).multiplyScalar(on ? pulse : 0.18));
    }
    if (this.shell.state === 'inroom') this.shell.setLit(this.machines.filter(M => this.mode === 'sound' || M.state === 'live' || M.state === 'ready').flatMap(M => [`m${M.i}a`, `m${M.i}b`]));
    else this.shell.setLit([]);
  }

  // ---------- flow ----------
  begin(run) {
    this.run = run; this.mode = run.mode; this.phase = 'play'; this.score = 0; this.time = 0;
    this.shell.startClock(run.settings.gameLength);
    if (this.mode === 'sound') this._soundStart(); else this._miniStart();
  }
  press(id) {
    const m = /^m(\d)([ab])$/.exec(id); if (!m || this.phase !== 'play') return;
    const M = this.machines[+m[1]], b = m[2] === 'a' ? 0 : 1;
    if (this.mode === 'sound') this._soundPress(M, b); else this._miniPress(M, b);
  }
  tick(dt) {
    this.time += dt;
    for (const M of this.machines) { M.flash = Math.max(0, M.flash - dt); if (M.sideFlash) M.sideFlash = M.sideFlash.map(f => Math.max(0, f - dt)); }
    if (this.phase !== 'play') return;
    if (this.mode === 'sound') this._soundTick(dt); else this._miniTick(dt);
  }
  onTimeUp() {
    this.phase = 'over';
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.shell.beep(f, 0.18, 'square', 0.1), i * 120));
    const line = this.mode === 'sound' ? `${this.hits} of ${this.sounds} sounds matched` : `${this.completed} machine${this.completed === 1 ? '' : 's'} completed`;
    this.shell.finish({ score: this.score, line });
  }
  reset() { this.phase = 'off'; this.machines.forEach(M => { M.state = 'off'; M.game = null; M.chars = null; }); }

  // ---------- Sound Match ----------
  _soundStart() {
    this.sounds = 0; this.hits = 0; this.cur = null; this.gap = 1.2;
    const chars = shuffle(CHARS).slice(0, 12); // two pictures per screen: left = button A, right = button B
    this.machines.forEach((M, k) => { M.chars = [chars[k * 2], chars[k * 2 + 1]]; M.state = 'live'; M.sideFlash = [0, 0]; });
  }
  _soundTick(dt) {
    const s = this.shell.settings;
    if (!this.cur) {
      this.gap -= dt; if (this.gap > 0) return;
      if (s.sShuffle > 0 && this.sounds > 0 && this.sounds % s.sShuffle === 0 && !this._shuffledAt?.[this.sounds]) {
        (this._shuffledAt = this._shuffledAt || {})[this.sounds] = true;
        const cs = shuffle(this.machines.flatMap(M => M.chars)); this.machines.forEach((M, k) => { M.chars = [cs[k * 2], cs[k * 2 + 1]]; });
        this._static = 0.6; this.gap = 0.9; this._noise(0.5, 0.06); return;
      }
      const opts = this.machines.flatMap(M => [0, 1].map(side => ({ M, side }))).filter(o => !this.last || o.M.chars[o.side] !== this.last);
      const o = pick(opts), win = Math.max(s.sWindowMin, s.sWindowStart * Math.pow(s.sDecay, this.sounds));
      this.cur = { target: o.M, side: o.side, char: o.M.chars[o.side], t: 0, win }; this.last = this.cur.char; this.sounds++;
      this._playSound(this.cur.char.id);
      return;
    }
    this.cur.t += dt;
    if (this.cur.t >= this.cur.win) { this._sideFlash(this.cur.target, this.cur.side, '#ffb547'); this._endSound(false); }
  }
  _sideFlash(M, side, col) { M.sideFlash[side] = 0.8; M.sideCol = M.sideCol || []; M.sideCol[side] = col; }
  _soundPress(M, b) {
    if (!this.cur) return;
    const s = this.shell.settings;
    if (M === this.cur.target && b === this.cur.side) {
      const pts = s.sPtsBase + Math.round(s.sPtsSpeed * Math.max(0, 1 - this.cur.t / this.cur.win));
      this.score += pts; this.hits++; this._sideFlash(M, b, '#5fd38d'); M.gain = pts;
      [1046, 1568].forEach((f, k) => setTimeout(() => this.shell.beep(f, 0.08, 'square', 0.08), k * 70));
      this._endSound(true);
    } else {
      this._sideFlash(M, b, '#ff3b3b'); this._sideFlash(this.cur.target, this.cur.side, '#ffb547');
      this.shell.beep(140, 0.3, 'sawtooth', 0.1); this._endSound(false);
    }
  }
  _endSound() { this.cur = null; this.gap = 0.9; }

  // little synth for the character sounds
  _ac() { return this.shell.unlockAudio(); }
  _tone(type, f0, f1, t0, dur, vol = 0.12) {
    const ac = this._ac(); if (!ac) return; const T = ac.currentTime + t0;
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), T + dur);
    g.gain.setValueAtTime(vol, T); g.gain.exponentialRampToValueAtTime(0.0001, T + dur);
    o.connect(g).connect(this.shell.master); o.start(T); o.stop(T + dur + 0.02);
  }
  _noise(dur, vol = 0.15, f0 = 3000, f1 = 3000, t0 = 0) {
    const ac = this._ac(); if (!ac) return; const T = ac.currentTime + t0;
    if (!this._nbuf) { this._nbuf = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate); const d = this._nbuf.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; }
    const src = ac.createBufferSource(); src.buffer = this._nbuf; const f = ac.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, T); f.frequency.exponentialRampToValueAtTime(f1, T + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(vol, T); g.gain.exponentialRampToValueAtTime(0.0001, T + dur);
    src.connect(f).connect(g).connect(this.shell.master); src.start(T); src.stop(T + dur + 0.02);
  }
  _playSound(id) {
    switch (id) {
      case 'ghost': this._tone('sine', 300, 650, 0, 0.45, 0.15); this._tone('sine', 650, 260, 0.45, 0.5, 0.15); break;
      case 'alien': for (let k = 0; k < 8; k++) this._tone('square', [523, 659, 784, 1046][k % 4], [523, 659, 784, 1046][k % 4], k * 0.07, 0.06, 0.08); break;
      case 'rocket': this._noise(0.9, 0.2, 300, 6000); break;
      case 'frog': this._tone('square', 220, 120, 0, 0.12, 0.12); this._tone('square', 260, 110, 0.2, 0.16, 0.12); break;
      case 'car': this._tone('sawtooth', 70, 260, 0, 0.8, 0.1); this._tone('sawtooth', 72, 262, 0, 0.8, 0.06); break;
      case 'coin': this._tone('square', 988, 988, 0, 0.08, 0.1); this._tone('square', 1319, 1319, 0.08, 0.35, 0.1); break;
      case 'bomb': this._tone('sine', 900, 200, 0, 0.5, 0.08); this._noise(0.8, 0.3, 1200, 60, 0.5); break;
      case 'duck': this._tone('sawtooth', 620, 380, 0, 0.14, 0.12); this._tone('sawtooth', 620, 380, 0.22, 0.14, 0.12); break;
      case 'zap': for (let k = 0; k < 3; k++) this._tone('square', 1800, 180, k * 0.15, 0.12, 0.08); break;
      case 'cat': this._tone('triangle', 500, 950, 0, 0.25, 0.14); this._tone('triangle', 950, 550, 0.25, 0.35, 0.14); break;
      case 'dog': this._tone('sawtooth', 380, 180, 0, 0.12, 0.14); this._noise(0.1, 0.08, 1500, 400); this._tone('sawtooth', 380, 180, 0.22, 0.12, 0.14); this._noise(0.1, 0.08, 1500, 400, 0.22); break;
      case 'cow': this._tone('sawtooth', 150, 105, 0, 1.0, 0.12); this._tone('square', 75, 52, 0, 1.0, 0.05); break;
      case 'bell': this._tone('sine', 1320, 1320, 0, 1.2, 0.15); this._tone('sine', 2640, 2640, 0, 0.6, 0.05); break;
      case 'phone': for (let k = 0; k < 2; k++) for (let j = 0; j < 8; j++) this._tone('square', j % 2 ? 480 : 440, j % 2 ? 480 : 440, k * 0.55 + j * 0.05, 0.05, 0.06); break;
    }
  }

  // ---------- Mini Arcade ----------
  _speed() { const s = this.shell.settings; return Math.min(2.5, s.mSpeedStart + s.mSpeedStep * this.completed); }
  _target() { const s = this.shell.settings; return Math.max(Math.min(s.mTargetMin, s.mTargetStart), s.mTargetStart - Math.floor(this.completed / 3)); }
  _miniStart() {
    this.completed = 0;
    const n = Math.min(6, this.shell.settings.teamSize);
    const on = shuffle([0, 1, 2, 3, 4, 5]).slice(0, n);
    this.machines.forEach(M => { M.state = 'off'; M.game = null; M.lastGame = null; });
    on.forEach(k => this._turnOn(this.machines[k]));
  }
  _turnOn(M) {
    const running = this.machines.filter(x => x.game).map(x => x.gameId);
    let choices = MINIGAME_IDS.filter(id => id !== M.lastGame && !running.includes(id));
    if (!choices.length) choices = MINIGAME_IDS.filter(id => id !== M.lastGame);
    const id = pick(choices);
    M.gameId = id; M.lastGame = id; M.pts = 0; M.target = this._target(); M.state = 'ready'; M.started = false;
    M.game = MINIGAMES[id]({
      point: () => { if (M.state !== 'live') return; M.pts++; this.score += this.shell.settings.mPts; this.shell.beep(880, 0.05, 'square', 0.05); if (M.pts >= M.target) this._complete(M); },
      crash: () => { if (M.state !== 'live') return; if (this.shell.settings.mCrashCost) M.pts = Math.max(0, M.pts - 1); M.flash = 0.4; M.flashCol = '#ff3b3b'; this.shell.beep(110, 0.18, 'sawtooth', 0.07); },
    });
    this.shell.beep(660, 0.06, 'square', 0.06);
  }
  _complete(M) {
    this.completed++; this.score += this.shell.settings.mBonus; M.state = 'done'; M.doneT = 1.6; M.gain = this.shell.settings.mBonus;
    [784, 988, 1319, 1568].forEach((f, k) => setTimeout(() => this.shell.beep(f, 0.1, 'square', 0.08), k * 70));
  }
  _miniPress(M, b) {
    if (M.state === 'ready') { M.state = 'live'; M.started = true; this.shell.beep(1046, 0.05, 'square', 0.06); return; }
    if (M.state === 'live') M.game.press(b);
  }
  _miniTick(dt) {
    const sp = this._speed();
    for (const M of this.machines) {
      if (M.state === 'live') M.game.step(dt, sp);
      else if (M.state === 'done') {
        M.doneT -= dt;
        if (M.doneT <= 0) {
          const off = this.machines.filter(x => x.state === 'off' && x !== M);
          M.game = null;
          if (off.length) { M.state = 'off'; this._turnOn(pick(off)); } // run to another machine
          else this._turnOn(M); // every machine is taken (team of 6): load a new game here
        }
      }
    }
  }

  // ---------- screens ----------
  draw() { this.machines.forEach(M => this._drawMachine(M)); }
  _drawMachine(M) {
    const S = M.screen, ctx = S.begin(), W = SW, H = SH, t = this.time, inRoom = this.shell.state === 'inroom' && this.phase !== 'off';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (!inRoom) { this._attract(ctx, M, t); return this._scan(ctx, S); }
    if (this.mode === 'sound') {
      if (this._static > 0) { this._staticFx(ctx, W, H); this._static -= 0.05; return this._scan(ctx, S); }
      ctx.fillStyle = '#0b0b18'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = NEON[M.i]; ctx.fillRect(W / 2 - 2, 20, 4, H - 40);
      M.chars.forEach((ch, side) => {
        const cx = side ? W * 0.75 : W * 0.25, bc = side ? '#3fa7ff' : '#ff5a5a';
        ctx.font = `130px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ch.e, cx, 140);
        fit(ctx, ch.name, cx, 260, W / 2 - 30, 32, { color: '#eee', align: 'center', family: MONO });
        ctx.beginPath(); ctx.arc(cx, 310, 22, 0, Math.PI * 2); ctx.fillStyle = bc; ctx.fill();
        fit(ctx, side ? 'B' : 'A', cx, 319, 30, 26, { color: '#fff', align: 'center', family: MONO });
        if (this.cur && M === this.cur.target && side === this.cur.side && this.shell.adminOpen) { ctx.strokeStyle = 'rgba(255,181,71,.7)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 4; ctx.strokeRect(side ? W / 2 + 8 : 8, 8, W / 2 - 16, H - 16); ctx.setLineDash([]); }
        const f = M.sideFlash[side];
        if (f > 0) {
          const x0 = side ? W / 2 : 0; ctx.globalAlpha = Math.min(1, f * 1.5) * 0.5; ctx.fillStyle = M.sideCol[side]; ctx.fillRect(x0, 0, W / 2, H); ctx.globalAlpha = 1;
          if (M.sideCol[side] === '#5fd38d') fit(ctx, `+${M.gain}`, cx, 70, W / 2, 48, { color: '#fff', align: 'center', family: MONO });
          if (M.sideCol[side] === '#ff3b3b') fit(ctx, '✗', cx, 80, W / 2, 70, { color: '#fff', align: 'center' });
        }
      });
    } else {
      if (M.state === 'off') { this._staticFx(ctx, W, H, 0.35); rr(ctx, 70, 140, W - 140, 80, 6); ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.fill(); fit(ctx, 'OUT OF ORDER', W / 2, 192, W - 160, 40, { color: '#777', align: 'center', family: MONO }); return this._scan(ctx, S); }
      M.game.draw(ctx, W, H);
      // HUD: game name + progress to the target
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 40);
      fit(ctx, M.game.name, 12, 28, 230, 22, { color: NEON[M.i], family: MONO });
      for (let k = 0; k < M.target; k++) { const x = W - 14 - (M.target - k) * 24; ctx.fillStyle = k < M.pts ? NEON[M.i] : '#333'; ctx.fillRect(x, 12, 18, 18); }
      if (M.state === 'ready') {
        const blink = Math.floor(t * 3) % 2;
        ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(0, 40, W, H - 40);
        fit(ctx, 'PLAY ME!', W / 2, 150, W - 40, 64, { color: blink ? '#fff' : NEON[M.i], align: 'center', family: MONO });
        fit(ctx, `Score ${M.target} to clear this machine`, W / 2, 200, W - 40, 22, { color: '#ccc', align: 'center', family: MONO, weight: 500 });
        fit(ctx, `A = ${M.game.btn[0]}    B = ${M.game.btn[1]}`, W / 2, 250, W - 40, 24, { color: '#ffe03f', align: 'center', family: MONO });
        fit(ctx, 'PRESS ANY BUTTON', W / 2, 310, W - 40, 22, { color: blink ? '#7cff6b' : '#2c5', align: 'center', family: MONO });
      }
      if (M.state === 'done') {
        ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(0, 40, W, H - 40);
        fit(ctx, 'CLEARED!', W / 2, 170, W - 40, 70, { color: '#7cff6b', align: 'center', family: MONO });
        fit(ctx, `+${M.gain} BONUS`, W / 2, 225, W - 40, 30, { color: '#ffe03f', align: 'center', family: MONO });
        const off = this.machines.some(x => x.state === 'off' && x !== M);
        fit(ctx, off ? 'FIND THE NEXT MACHINE →' : 'NEW GAME LOADING…', W / 2, 290, W - 40, 24, { color: '#fff', align: 'center', family: MONO });
      }
    }
    if (M.flash > 0) {
      ctx.globalAlpha = Math.min(1, M.flash * 1.5) * 0.45; ctx.fillStyle = M.flashCol; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    }
    this._scan(ctx, S);
  }
  _attract(ctx, M, t) {
    const W = SW, H = SH; ctx.fillStyle = '#05050f'; ctx.fillRect(0, 0, W, H);
    for (let k = 0; k < 30; k++) { const x = (k * 97 + t * 40 * (1 + (k % 3))) % W, y = (k * 53) % H; ctx.fillStyle = '#334'; ctx.fillRect(x, y, 3, 3); }
    fit(ctx, `MACHINE ${M.i + 1}`, W / 2, 150, W - 40, 56, { color: NEON[M.i], align: 'center', family: MONO });
    if (Math.floor(t * 2) % 2) fit(ctx, 'INSERT COIN', W / 2, 220, W - 40, 30, { color: '#fff', align: 'center', family: MONO });
  }
  _staticFx(ctx, W, H, a = 1) {
    for (let k = 0; k < 500; k++) { const v = Math.floor(Math.random() * 200 * a); ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(Math.random() * W, Math.random() * H, 6, 3); }
  }
  _scan(ctx, S) { ctx.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < SH; y += 4) ctx.fillRect(0, y, SW, 2); S.commit(); }

  scoreboard() {
    if (this.phase === 'off') return { score: 0 };
    if (this.mode === 'sound') return { score: this.score, sub: `SOUND ${this.sounds || 0}`, footer: `${this.hits} matched` };
    const live = this.machines.filter(M => M.state === 'live' || M.state === 'ready').length;
    return { score: this.score, sub: `LEVEL ${this.completed + 1}`, footer: `${this.completed} cleared · ${live} live · speed ${this._speed().toFixed(2)}×` };
  }
  adminInfo() {
    const rows = [['Game', this.mode ? (this.mode === 'sound' ? 'Sound Match' : 'Mini Arcade') : '—'], ['Phase', this.phase], ['Score', fmtNum(this.score)]];
    if (this.mode === 'sound' && this.phase !== 'off') {
      rows.push(['Now playing', this.cur ? `${this.cur.char.name} → machine ${this.cur.target.i + 1}, button ${this.cur.side ? 'B' : 'A'} (${(this.cur.win - this.cur.t).toFixed(1)}s left)` : '—']);
      this.machines.forEach(M => rows.push([`Machine ${M.i + 1}`, M.chars ? `A ${M.chars[0].name} · B ${M.chars[1].name}` : '—']));
    }
    if (this.mode === 'mini' && this.phase !== 'off') {
      rows.push(['Team size', this.shell.settings.teamSize], ['Target now', this._target()]);
      this.machines.forEach(M => rows.push([`Machine ${M.i + 1}`, M.state === 'off' ? 'off' : `${M.game ? M.game.name : ''} · ${M.state} · ${M.pts}/${M.target}`]));
    }
    return rows;
  }
  adminActions() {
    return [
      { label: 'Replay the sound (Sound Match)', fn: () => { if (this.cur) this._playSound(this.cur.char.id); } },
      { label: 'Hit the right button (demo)', fn: () => { if (this.mode === 'sound' && this.cur) this._soundPress(this.cur.target, this.cur.side); } },
      { label: 'Clear a live machine (demo)', fn: () => { if (this.mode !== 'mini') return; const M = this.machines.find(x => x.state === 'live' || x.state === 'ready'); if (M) { M.state = 'live'; M.pts = M.target - 1; M.game && this._complete(M); } } },
    ];
  }
}

const shell = new GameShell({
  id: 'arcade', title: 'Abandoned Arcade', roomId: 'R2',
  schema: SCHEMA, presets: PRESETS, modes: MODES,
  instructions: [
    'Six old arcade machines, each with a screen and 2 buttons.',
    'Sound Match: hear a sound, find its picture, hit that side\'s button.',
    'Mini Arcade: play the live machines and hit the target.',
    'Cleared machines switch off. Run to the next one!',
  ],
  blurbs: {
    sound: { easy: 'Pictures stay put. Plenty of time per sound.', hard: 'Less time, and the pictures shuffle between machines.' },
    mini: { easy: 'Small targets, gentle speed.', hard: 'Bigger targets, faster games, crashes cost progress.' },
  },
  footnote: 'Click a machine\'s red (A) or blue (B) button in the room, use the buttons below, or keys 1–6 (machines 1–3) and Q–Y (machines 4–6).',
  game: new ArcadeGame(),
});
shell.start();
window.__shell = shell;
