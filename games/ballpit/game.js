// BALL PIT (R7) — based on the old ball pit room, with the slide and steps removed. The back wall, and the side
// walls around the pit, are full of round target holes with coloured rings; a pink barrier runs the full width of the room, and the area between
// it and the target wall is the ball pit. Players stand in front of the barrier, grab balls and throw them
// at the holes. Two games, picked on the outside screen:
//   Green Light — holes light green or red. Green scores; red scores nothing (easy) or loses points (hard).
//   Simon Says  — a voice calls a ring colour. "Simon says pink!" = pink holes score. "Pink!" on its own =
//                 hitting pink loses points. Hard is faster calls and less time.
import { GameShell, THREE, C, DISPLAY, MONO, rr, fit, fmtNum, Surface } from '../../core/shell.js';

const COLS = { orange: '#ff8a1e', yellow: '#ffd23f', white: '#f2f2f2', pink: '#ff4fa3' };
const GREEN = '#3ddc84', RED = '#ff3b3b';
// target holes: [wall, u along the wall (m, as Room3D measures it), v height (m), r radius (m)]
// back wall, plus the parts of both side walls that are inside the ball pit
const HOLES = [
  ['back', 0.4, 2.05, 0.14], ['back', 0.95, 2.1, 0.1], ['back', 1.6, 2.0, 0.2], ['back', 2.3, 2.12, 0.12], ['back', 2.95, 2.02, 0.16], ['back', 3.45, 2.12, 0.1],
  ['back', 0.7, 1.6, 0.12], ['back', 1.25, 1.62, 0.09], ['back', 2.0, 1.58, 0.1], ['back', 2.65, 1.6, 0.18], ['back', 3.3, 1.6, 0.1],
  ['back', 0.45, 1.2, 0.1], ['back', 1.1, 1.18, 0.15], ['back', 1.85, 1.2, 0.13], ['back', 2.45, 1.22, 0.09], ['back', 3.15, 1.18, 0.13],
  ['left', 3.0, 1.9, 0.12], ['left', 3.6, 1.4, 0.1], ['left', 4.2, 2.0, 0.14], ['left', 4.72, 1.35, 0.1],
  ['right', 0.28, 1.35, 0.1], ['right', 0.8, 2.0, 0.14], ['right', 1.4, 1.4, 0.1], ['right', 2.0, 1.9, 0.12],
];
const MODES = [
  { id: 'lights', label: 'Green Light', blurb: 'Throw at the holes lit green. Red holes don\'t count.' },
  { id: 'simon', label: 'Simon Says', blurb: 'Only hit the colour Simon says. No "Simon says"? Don\'t throw!' },
];
const SCHEMA = [
  { key: 'lgLength', label: 'Green Light time limit', type: 'number', min: 30, max: 600, step: 10, unit: 's', default: 180, group: 'Game' },
  { key: 'ssLength', label: 'Simon Says time limit', type: 'number', min: 30, max: 600, step: 10, unit: 's', default: 180, preset: true, group: 'Game' },
  { key: 'resultHold', label: 'Final score shown outside for', type: 'number', min: 3, max: 30, step: 1, unit: 's', default: 8, group: 'Game' },
  { key: 'missChance', label: 'Sim: chance a throw misses', type: 'number', min: 0, max: 0.9, step: 0.01, default: 0.15, group: 'Game', help: 'Demo only, so not every click scores.' },
  { key: 'pts', label: 'Points per scoring ball', type: 'number', min: 0, max: 1000, step: 10, default: 100, group: 'Scoring' },
  { key: 'penalty', label: 'Points lost for a wrong ball', type: 'number', min: 0, max: 1000, step: 10, default: 100, group: 'Scoring' },
  // Green Light
  { key: 'lgPenalty', label: 'Red holes lose points', type: 'bool', default: false, preset: true, group: 'Green Light' },
  { key: 'lgGreen', label: 'Share of holes lit green', type: 'number', min: 0.1, max: 0.9, step: 0.05, default: 0.5, preset: true, group: 'Green Light' },
  { key: 'lgSwap', label: 'Lights change every', type: 'number', min: 1, max: 20, step: 0.5, unit: 's', default: 5, preset: true, group: 'Green Light' },
  // Simon Says
  { key: 'ssEvery', label: 'New call every', type: 'number', min: 1.5, max: 20, step: 0.5, unit: 's', default: 6, preset: true, group: 'Simon Says' },
  { key: 'ssSimon', label: 'Share of calls with "Simon says"', type: 'number', min: 0.2, max: 1, step: 0.05, default: 0.7, group: 'Simon Says' },
];
const PRESETS = {
  easy: { lgPenalty: false, lgGreen: 0.5, lgSwap: 5, ssLength: 180, ssEvery: 6 },
  hard: { lgPenalty: true, lgGreen: 0.4, lgSwap: 3.5, ssLength: 150, ssEvery: 3.5 },
};
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

class BallPitGame {
  constructor() { this.phase = 'off'; this.time = 0; this.score = 0; this.balls = []; this.fx = []; this.call = null; }

  setup(shell) {
    this.shell = shell; const room = this.room = shell.room, { w, d, h } = room.spec, scene = room.scene;
    const hw = w / 2, hd = d / 2;
    shell.setInputs([]);
    shell.setLegend([['#ff4fa3', 'Pink barrier · full width'], ['#ffd23f', 'Ball pit'], ['#3ddc84', 'Target holes · lights']]);
    const lines = (arr, color, opacity = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity })); scene.add(l); return l; };

    // ---- ball pit: from the target wall to a full-width pink barrier ----
    const pitD = this.pitD = 2.3, barZ = this.barZ = -hd + pitD;
    const bar = room.wireMesh(new THREE.BoxGeometry(w - 0.02, 0.75, 0.12), new THREE.Color(0xff4fa3), { fillOpacity: 0.4 }); bar.position.set(0, 0.375, barZ); scene.add(bar);
    room.label('PINK BARRIER', new THREE.Vector3(0, 0.85, barZ + 0.08), { color: '#ff4fa3', size: 0.07 });
    const pitFloor = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, pitD), new THREE.MeshBasicMaterial({ color: 0xe8b070, transparent: true, opacity: 0.35 })); pitFloor.rotation.x = -Math.PI / 2; pitFloor.position.set(0, 0.003, -hd + pitD / 2); scene.add(pitFloor);
    const N = 700, ballGeo = new THREE.SphereGeometry(0.035, 8, 6), inst = new THREE.InstancedMesh(ballGeo, new THREE.MeshBasicMaterial(), N), mtx = new THREE.Matrix4(), col = new THREE.Color();
    const pal = [0xff8a1e, 0xffd23f, 0xf2f2f2, 0xff4fa3, 0x8a4fff, 0x3fc6ff];
    for (let i = 0; i < N; i++) { mtx.setPosition((Math.random() - 0.5) * (w - 0.12), 0.04 + Math.random() * 0.32, -hd + 0.06 + Math.random() * (pitD - 0.14)); inst.setMatrixAt(i, mtx); inst.setColorAt(i, col.set(pick(pal))); }
    scene.add(inst);
    room.label('BALL PIT', new THREE.Vector3(-hw + 0.5, 0.55, -hd + 1.6), { color: '#ffd23f', size: 0.08 });
    // play area in front of the barrier (yellow/orange soft floor)
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, d - pitD - 0.12), new THREE.MeshBasicMaterial({ color: 0xe8a23a, transparent: true, opacity: 0.18 })); front.rotation.x = -Math.PI / 2; front.position.set(0, 0.003, barZ + 0.06 + (d - pitD - 0.12) / 2); scene.add(front);
    // cloud trim on the target wall, and the egg bumps on the right-hand wall (from the old room)
    const cl = []; for (let u = 0; u < w; u += 0.3) for (let k = 0; k < 8; k++) { const a0 = Math.PI * k / 8, a1 = Math.PI * (k + 1) / 8, p0 = room.wallPose('back', u + 0.15 - Math.cos(a0) * 0.15, 2.4 + Math.sin(a0) * 0.1, 0.01).pos, p1 = room.wallPose('back', u + 0.15 - Math.cos(a1) * 0.15, 2.4 + Math.sin(a1) * 0.1, 0.01).pos; cl.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z); }
    lines(cl, 0xdddddd, 0.7);
    // bubble features on both side walls in the play area (none over the pit, which has holes instead)
    for (const sx of [-1, 1]) for (let k = 0; k < 16; k++) {
      const r = 0.05 + Math.random() * 0.13, egg = room.wireMesh(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Color(pick(pal)), { fillOpacity: 0.35 });
      egg.rotation.z = sx * Math.PI / 2; egg.position.set(sx * (hw - 0.01), 0.35 + Math.random() * 1.95, barZ + 0.25 + Math.random() * (hd - barZ - 0.35)); scene.add(egg);
    }

    // ---- target holes ----
    const cols = Object.keys(COLS), order = shuffle(HOLES.map((_, i) => cols[i % 4]));
    this.holes = HOLES.map(([wall, u, v, r], i) => {
      const pose = room.wallPose(wall, u, v, 0.02), p = pose.pos, colour = order[i];
      const nrm = new THREE.Vector3(Math.sin(pose.rotY), 0, Math.cos(pose.rotY)), tan = new THREE.Vector3(Math.cos(pose.rotY), 0, -Math.sin(pose.rotY));
      const add = (mesh, off) => { mesh.position.copy(p).addScaledVector(nrm, off); mesh.rotation.y = pose.rotY; scene.add(mesh); return mesh; };
      add(new THREE.Mesh(new THREE.RingGeometry(r, r * 1.45, 32), new THREE.MeshBasicMaterial({ color: COLS[colour], side: THREE.DoubleSide })), 0);
      const hole = add(new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: 0x050505 })), 0.001);
      const lamp = add(new THREE.Mesh(new THREE.RingGeometry(r * 1.45, r * 1.85, 32), new THREE.MeshBasicMaterial({ color: GREEN, side: THREE.DoubleSide })), 0.002);
      room.clickable(hole, 'hole' + i, `Hole ${i + 1} (${colour} ring, ${wall} wall): click to throw a ball`);
      // position in the unfolded side-panel view: left wall (pit part) | back wall | right wall (pit part)
      const vx = wall === 'left' ? u - (d - this.pitD) : wall === 'back' ? this.pitD + u : this.pitD + w + u;
      return { i, wall, u, v, r, vx, colour, pos: p, nrm, tan, lamp, green: true, flash: 0 };
    });

    // side panel: face-on target wall + the Simon caller
    const cv = document.createElement('canvas'); cv.width = 1680; cv.height = 380;
    this.view = new Surface({ canvas: cv, ctx: cv.getContext('2d'), update() {} });
    shell.addPanel(this.view, 'Target holes', 'unfolded: left wall (pit) · back wall · right wall (pit) · click a hole to throw', { clickable: true });
    room.onFrame((dt) => this._animate(dt));
  }

  clockLength(mode, s) { return mode === 'simon' ? s.ssLength : s.lgLength; }
  begin(run) {
    this.mode = run.mode; this.phase = 'play'; this.score = 0; this.time = 0; this.balls = []; this.fx = []; this.call = null;
    this.good = 0; this.bad = 0; this.throws = 0;
    this.shell.startClock(this.clockLength(this.mode, run.settings));
    if (this.mode === 'lights') { this.swapT = 0; this._relight(); } else { this.callT = 1.5; }
  }
  _relight() {
    const s = this.shell.settings, n = Math.max(1, Math.round(this.holes.length * s.lgGreen));
    const g = new Set(shuffle(this.holes.map(H => H.i)).slice(0, n));
    this.holes.forEach(H => { H.green = g.has(H.i); });
    this.swapT = s.lgSwap; this.shell.beep(520, 0.05, 'triangle', 0.05);
  }
  _newCall() {
    const s = this.shell.settings, colour = pick(Object.keys(COLS).filter(c => !this.call || c !== this.call.colour || Math.random() < 0.3));
    const simon = Math.random() < s.ssSimon;
    this.call = { colour, simon, t: this.time, n: (this.call ? this.call.n : 0) + 1 };
    const text = (simon ? 'Simon says ' : '') + colour + '!';
    this.callT = s.ssEvery;
    this.shell.beep(880, 0.06, 'square', 0.06);
    try { if (!this.shell.muted && window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.speak(u); } } catch { }
  }
  pick(id) { const m = /^hole(\d+)$/.exec(id); if (m) this.throwAt(+m[1]); }
  throwAt(i) {
    if (this.phase !== 'play' || this.shell.state !== 'inroom') { if (this.shell.state !== 'inroom') this.shell.flash('Balls do nothing until a team is in the room'); return; }
    this.shell.unlockAudio(); this.throws++;
    const H = this.holes[i], miss = Math.random() < (this.shell.settings.missChance ?? 0.15);
    const start = new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.3, this.barZ + 0.7);
    const end = H.pos.clone().addScaledVector(H.nrm, 0.05).addScaledVector(H.tan, miss ? (Math.random() < 0.5 ? -1 : 1) * (H.r + 0.08) : 0).add(new THREE.Vector3(0, miss ? 0.05 : 0, 0));
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: pick(Object.values(COLS)) })); m.position.copy(start); this.room.scene.add(m);
    this.balls.push({ m, start, end, t: 0, dur: 0.55, H, miss });
    this.shell.beep(240, 0.04, 'triangle', 0.06);
  }
  _land(B) {
    const H = B.H, s = this.shell.settings;
    if (B.miss) { this.fx.push({ i: H.i, text: 'MISS', col: '#999', t: 0.8 }); this.shell.beep(200, 0.04, 'square', 0.04); return; }
    let delta = 0, msg = '';
    if (this.mode === 'lights') { if (H.green) delta = s.pts; else if (s.lgPenalty) delta = -s.penalty; else msg = 'RED: NO SCORE'; }
    else if (this.call && H.colour === this.call.colour) { if (this.call.simon) delta = s.pts; else { delta = -s.penalty; msg = "SIMON DIDN'T SAY!"; } }
    else msg = this.call ? 'WRONG COLOUR' : 'WAIT FOR SIMON';
    this.score += delta; if (delta > 0) this.good++; if (delta < 0) this.bad++;
    H.flash = 0.5;
    this.fx.push({ i: H.i, text: delta ? (delta > 0 ? '+' : '−') + Math.abs(delta) : msg, col: delta > 0 ? GREEN : delta < 0 ? RED : '#bbb', t: 1.0 });
    if (delta > 0) { this.shell.beep(988, 0.07, 'square', 0.08); setTimeout(() => this.shell.beep(1319, 0.08, 'square', 0.07), 70); }
    else if (delta < 0) this.shell.beep(130, 0.3, 'sawtooth', 0.09);
    else this.shell.beep(330, 0.05, 'triangle', 0.04);
  }
  _animate(dt) {
    for (const B of this.balls) {
      B.t += dt; const k = Math.min(1, B.t / B.dur);
      B.m.position.lerpVectors(B.start, B.end, k); B.m.position.y += Math.sin(k * Math.PI) * 0.45;
      if (k >= 1 && !B.done) { B.done = true; this._land(B); B.drop = 0; }
      if (B.done) { B.drop += dt; B.m.position.y -= B.drop * 1.5; if (B.miss) B.m.position.addScaledVector(B.H.nrm, dt * 0.6); if (B.drop > 0.6) B.gone = true; }
    }
    for (const B of this.balls.filter(b => b.gone)) this.room.scene.remove(B.m);
    this.balls = this.balls.filter(b => !b.gone);
    const on = this.phase === 'play' && this.shell.state === 'inroom', t = performance.now() / 1000;
    for (const H of this.holes) {
      let c;
      if (!on) c = new THREE.Color(COLS[H.colour]).multiplyScalar(0.25 + 0.2 * Math.sin(t * 2 + H.i));
      else if (this.mode === 'lights') c = new THREE.Color(H.green ? GREEN : RED);
      else c = new THREE.Color(COLS[H.colour]).multiplyScalar(this.call && this.call.colour === H.colour ? 1 : 0.45);
      if (H.flash > 0) c.lerp(new THREE.Color(0xffffff), Math.min(1, H.flash * 2));
      H.lamp.material.color.copy(c);
    }
  }
  tick(dt) {
    this.time += dt; this.fx = this.fx.filter(f => (f.t -= dt) > 0); this.holes.forEach(H => H.flash = Math.max(0, H.flash - dt));
    if (this.phase !== 'play') return;
    if (this.mode === 'lights') { this.swapT -= dt; if (this.swapT <= 0) this._relight(); }
    else { this.callT -= dt; if (this.callT <= 0) this._newCall(); }
  }
  onTimeUp() {
    this.phase = 'over';
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.shell.beep(f, 0.18, 'square', 0.1), i * 120));
    this.shell.finish({ score: this.score, line: `${this.good} scored${this.bad ? ` · ${this.bad} wrong` : ''} · ${this.throws} balls thrown` });
  }
  reset() { this.phase = 'off'; this.call = null; }

  // ---------- face-on view ----------
  draw() {
    const S = this.view, ctx = S.begin(), W = 1680, H = 380, span = this.pitD * 2 + this.room.spec.w, sx = W / span, on = this.phase === 'play' && this.shell.state === 'inroom';
    ctx.fillStyle = '#2a6f8f'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#245f7a'; ctx.fillRect(0, 0, this.pitD * sx, H); ctx.fillRect((this.pitD + this.room.spec.w) * sx, 0, this.pitD * sx, H);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; for (const x of [this.pitD * sx, (this.pitD + this.room.spec.w) * sx]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    [['LEFT WALL', this.pitD / 2], ['BACK WALL', this.pitD + this.room.spec.w / 2], ['RIGHT WALL', this.pitD * 1.5 + this.room.spec.w]].forEach(([t, m]) => fit(ctx, t, m * sx, H - 12, 300, 18, { color: 'rgba(255,255,255,.6)', align: 'center', family: MONO }));
    const yOf = (v) => H - 30 - (v - 0.95) * 225;
    for (const Hh of this.holes) {
      const x = Hh.vx * sx, y = yOf(Hh.v), r = Hh.r * sx;
      const lamp = !on ? 'rgba(0,0,0,.25)' : this.mode === 'lights' ? (Hh.green ? GREEN : RED) : (this.call && this.call.colour === Hh.colour ? COLS[Hh.colour] : 'rgba(0,0,0,.25)');
      ctx.beginPath(); ctx.arc(x, y, r * 1.7, 0, Math.PI * 2); ctx.fillStyle = lamp; ctx.shadowColor = lamp; ctx.shadowBlur = on ? 20 : 0; ctx.fill(); ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(x, y, r * 1.45, 0, Math.PI * 2); ctx.fillStyle = COLS[Hh.colour]; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#050505'; ctx.fill();
      if (Hh.flash > 0) { ctx.globalAlpha = Math.min(1, Hh.flash * 2); ctx.beginPath(); ctx.arc(x, y, r * 1.7, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.globalAlpha = 1; }
      S.hit(x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4, () => this.throwAt(Hh.i));
    }
    for (const f of this.fx) { const Hh = this.holes[f.i]; fit(ctx, f.text, Hh.vx * sx, yOf(Hh.v) - Hh.r * sx * 1.8 - (1 - f.t) * 30, 300, 34, { color: f.col, align: 'center' }); }
    if (on && this.mode === 'simon' && this.call) {
      rr(ctx, W / 2 - 280, 6, 560, 50, 12); ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fill();
      fit(ctx, `📢 "${this.call.simon ? 'Simon says ' : ''}${this.call.colour}!"`, W / 2, 44, 540, 34, { color: COLS[this.call.colour], align: 'center' });
    }
  }
  scoreboard() {
    if (this.phase === 'off') return { score: 0 };
    if (this.mode === 'simon') return { score: this.score, sub: this.call ? `${this.call.simon ? 'SIMON SAYS ' : ''}${this.call.colour.toUpperCase()}` : 'LISTEN…', footer: `${this.good} scored · ${this.bad} wrong` };
    return { score: this.score, sub: `${this.holes.filter(H => H.green).length} GREEN HOLES`, footer: `${this.good} scored${this.bad ? ` · ${this.bad} wrong` : ''}` };
  }
  adminInfo() {
    const rows = [['Game', this.mode ? MODES.find(m => m.id === this.mode).label : '—'], ['Phase', this.phase], ['Score', fmtNum(this.score)], ['Thrown / scored / wrong', `${this.throws || 0} / ${this.good || 0} / ${this.bad || 0}`]];
    if (this.mode === 'simon' && this.call) rows.push(['Current call', `${this.call.simon ? 'Simon says ' : '(no Simon) '}${this.call.colour}`], ['Next call in', this.callT.toFixed(1) + 's']);
    if (this.mode === 'lights' && this.phase === 'play') rows.push(['Next change in', this.swapT.toFixed(1) + 's']);
    rows.push(['Hole colours', this.holes.map(H => H.colour[0].toUpperCase()).join(' ')]);
    return rows;
  }
  adminActions() {
    return [
      { label: 'Throw at a scoring hole (demo)', fn: () => { const ok = this.holes.filter(H => this.mode === 'lights' ? H.green : this.call && this.call.simon && H.colour === this.call.colour); if (ok.length) this.throwAt(pick(ok).i); } },
      { label: 'Throw at a random hole (demo)', fn: () => this.throwAt(Math.floor(Math.random() * this.holes.length)) },
      { label: 'Next call / change lights now', fn: () => { if (this.phase !== 'play') return; if (this.mode === 'simon') this._newCall(); else this._relight(); } },
    ];
  }
}

const shell = new GameShell({
  id: 'ballpit', title: 'Ball Pit', roomId: 'R7',
  schema: SCHEMA, presets: PRESETS, modes: MODES,
  instructions: [
    'Grab balls from the pit and throw them at the holes.',
    'Stay behind the pink wall!',
    'Green Light: only green holes score.',
    'Simon Says: only hit what Simon says.',
  ],
  blurbs: {
    lights: { easy: 'Red holes just don\'t score.', hard: 'Red holes lose points, and the lights change faster.' },
    simon: { easy: 'A new call every 6 seconds. 3 minutes.', hard: 'Faster calls, and only 2½ minutes.' },
  },
  footnote: 'Click a hole in the room or on the unfolded target-holes view to throw a ball. About 1 in 7 sim throws miss (admin setting).',
  game: new BallPitGame(),
});
shell.start();
window.__shell = shell;
