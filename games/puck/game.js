// PUCK SLIDE (R3) — no render yet; laid out like Submarine. Players stand at a 1.2 m high table and slide
// ice-hockey pucks along it at a target wall with small archways cut out at the bottom. A puck through an
// archway scores, drops through a gap behind the wall onto a slide inside the table that runs
// the length of the throw area down into a full-width tray sunk into the players' end, so pucks can be grabbed anywhere.
// A light above each archway is green or red. Easy: all green, every archway scores. Hard: green scores,
// red takes points off, and the lights change (faster, with more red) as the game goes on.
import { GameShell, THREE, C, DISPLAY, MONO, rr, fit, fmtNum, Surface } from '../../core/shell.js';

const GREEN = '#3ddc84', RED = '#ff4d3d';

const SCHEMA = [
  { key: 'gameLength', label: 'Time limit', type: 'number', min: 30, max: 600, step: 10, unit: 's', default: 180, group: 'Game' },
  { key: 'resultHold', label: 'Final score shown outside for', type: 'number', min: 3, max: 30, step: 1, unit: 's', default: 8, group: 'Game' },
  { key: 'holes', label: 'Archways in the wall', type: 'number', min: 3, max: 11, step: 1, default: 7, group: 'Game', help: 'Reload after changing.' },
  { key: 'missChance', label: 'Sim: chance a puck clips the wall', type: 'number', min: 0, max: 0.9, step: 0.01, default: 0.12, group: 'Game', help: 'Demo only, so not every click scores.' },
  { key: 'ptsGreen', label: 'Points for a green archway', type: 'number', min: 0, max: 1000, step: 10, default: 100, group: 'Scoring' },
  { key: 'ptsRed', label: 'Points lost for a red archway', type: 'number', min: 0, max: 1000, step: 10, default: 100, group: 'Scoring' },
  // per difficulty
  { key: 'redStart', label: 'Red archways at the start', type: 'number', min: 0, max: 10, step: 1, default: 0, preset: true, group: 'Lights', help: 'Easy = 0: everything stays green.' },
  { key: 'redEnd', label: 'Red archways by the end', type: 'number', min: 0, max: 10, step: 1, default: 0, preset: true, group: 'Lights', help: 'Always leaves at least one green.' },
  { key: 'swapStart', label: 'Lights change every, at the start', type: 'number', min: 1, max: 30, step: 0.5, unit: 's', default: 6, preset: true, group: 'Lights' },
  { key: 'swapEnd', label: 'Lights change every, by the end', type: 'number', min: 0.5, max: 30, step: 0.5, unit: 's', default: 6, preset: true, group: 'Lights' },
];
const PRESETS = {
  easy: { redStart: 0, redEnd: 0, swapStart: 6, swapEnd: 6 },
  hard: { redStart: 2, redEnd: 4, swapStart: 6, swapEnd: 2.5 },
};
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

class PuckGame {
  constructor() { this.phase = 'off'; this.time = 0; this.score = 0; this.pucks = []; this.fx = []; }

  setup(shell) {
    this.shell = shell; const room = this.room = shell.room, { w, d, h } = room.spec, scene = room.scene;
    const hw = w / 2, hd = d / 2;
    shell.setInputs([]);
    shell.setLegend([['#3ddc84', 'Archway lights · green / red'], ['#b08a5a', 'Slide table (1.2 m) · kids\' step'], ['#6b8f6b', 'Target wall · puck return']]);
    const lines = (arr, color, opacity = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity })); scene.add(l); return l; };

    const N = this.N = Math.round(shell.settings.holes);
    const TH = this.TH = 1.2;                // table height
    const wallZ = this.wallZ = -hd + 0.13;   // target wall pushed back, with a gap behind it for pucks to drop
    const edgeZ = this.edgeZ = 0.35;         // players' edge of the table
    // ---- slide table ----
    // the slide surface stops short of the players' edge: a full-width return tray is sunk into the table there
    const trayD = 0.25, lipD = 0.03, trayZ0 = edgeZ - lipD - trayD, trayBottom = 0.8, sinkD = TH - trayBottom;
    const top = room.wireMesh(new THREE.BoxGeometry(w - 0.1, 0.05, trayZ0 - wallZ), new THREE.Color(0xb08a5a), { fillOpacity: 0.28 }); top.position.set(0, TH - 0.025, (trayZ0 + wallZ) / 2); scene.add(top);
    const lipM = room.wireMesh(new THREE.BoxGeometry(w - 0.1, 0.05, lipD), new THREE.Color(0xb08a5a), { fillOpacity: 0.4 }); lipM.position.set(0, TH - 0.025, edgeZ - lipD / 2); scene.add(lipM);
    const trayM = room.wireMesh(new THREE.BoxGeometry(w - 0.2, sinkD, trayD), new THREE.Color(0x3ddc84), { fillOpacity: 0.3 }); trayM.position.set(0, TH - sinkD / 2, trayZ0 + trayD / 2); scene.add(trayM);
    room.label('PUCK RETURN TRAY · full width', new THREE.Vector3(0, trayBottom + 0.01, trayZ0 + trayD / 2), { color: '#9fc0a0', size: 0.045, flat: true });
    this.trayZ = trayZ0 + trayD / 2; this.trayY = TH - sinkD + 0.015; this.startZ = trayZ0 - 0.15;
    const body = room.wireMesh(new THREE.BoxGeometry(w - 0.1, TH - 0.05, edgeZ + hd), new THREE.Color(0x8a6a4a), { fillOpacity: 0.1 }); body.position.set(0, (TH - 0.05) / 2, (edgeZ - hd) / 2); scene.add(body);
    const grain = []; for (let x = -hw + 0.3; x < hw; x += 0.3) grain.push(x, TH + 0.002, wallZ, x, TH + 0.002, edgeZ);
    lines(grain, 0xd8b98a, 0.25);
    for (const sx of [-1, 1]) { const rail = room.wireMesh(new THREE.BoxGeometry(0.05, 0.12, edgeZ - wallZ), new THREE.Color(0xb08a5a), { fillOpacity: 0.35 }); rail.position.set(sx * (hw - 0.075), TH + 0.06, (edgeZ + wallZ) / 2); scene.add(rail); }
    lines([-hw + 0.05, TH + 0.003, trayZ0 - 0.05, hw - 0.05, TH + 0.003, trayZ0 - 0.05], 0xffb547, 0.9);
    room.label('SLIDE FROM HERE', new THREE.Vector3(0, TH + 0.01, trayZ0 - 0.15), { color: '#ffb547', size: 0.06, flat: true });
    room.label('TABLE 1.2 m', new THREE.Vector3(-hw + 0.5, TH - 0.3, edgeZ + 0.02), { color: '#d8b98a', size: 0.06 });
    // kids' step along the right-hand end of the players' edge (right as you face the wall)
    const step = room.wireMesh(new THREE.BoxGeometry(0.9, 0.3, 0.4), new THREE.Color(0xffb547), { fillOpacity: 0.25 }); step.position.set(hw - 0.5, 0.15, edgeZ + 0.2); scene.add(step);
    room.label("KIDS' STEP", new THREE.Vector3(hw - 0.5, 0.42, edgeZ + 0.25), { color: '#ffb547', size: 0.06 });
    // ---- target wall with N small archways at table level, a light above each ----
    const wallH = h - TH, gap = (w - 0.1) / N, archW = Math.min(0.2, gap * 0.55), archH = 0.12;
    const wallMesh = room.wireMesh(new THREE.BoxGeometry(w - 0.1, wallH, 0.06), new THREE.Color(0x5f8a6a), { fillOpacity: 0.12 }); wallMesh.position.set(0, TH + wallH / 2, wallZ); scene.add(wallMesh);
    this.holes = [];
    for (let i = 0; i < N; i++) {
      const x = -hw + 0.05 + gap * (i + 0.5), z = wallZ + 0.035, a = [];
      a.push(x - archW / 2, TH, z, x - archW / 2, TH + archH - archW / 2, z, x + archW / 2, TH, z, x + archW / 2, TH + archH - archW / 2, z);
      for (let k = 0; k < 12; k++) { const t0 = Math.PI * k / 12, t1 = Math.PI * (k + 1) / 12, cy = TH + archH - archW / 2; a.push(x + Math.cos(t0) * archW / 2, cy + Math.sin(t0) * archW / 2, z, x + Math.cos(t1) * archW / 2, cy + Math.sin(t1) * archW / 2, z); }
      lines(a, 0xffffff, 0.9);
      const dark = new THREE.Mesh(new THREE.PlaneGeometry(archW, archH), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.8 })); dark.position.set(x, TH + archH / 2, z - 0.005); scene.add(dark);
      const hit = new THREE.Mesh(new THREE.PlaneGeometry(gap * 0.95, 0.5), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, TH + 0.25, z + 0.01); scene.add(hit);
      room.clickable(hit, 'hole' + i, `Archway ${i + 1}: click to slide a puck at it`);
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24), new THREE.MeshBasicMaterial({ color: GREEN })); lamp.position.set(x, TH + 0.3, z + 0.01); scene.add(lamp);
      const bezel = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.06, 24), new THREE.MeshBasicMaterial({ color: 0x333333 })); bezel.position.set(x, TH + 0.3, z + 0.012); scene.add(bezel);
      room.label(String(i + 1), new THREE.Vector3(x, TH + 0.42, z + 0.01), { color: '#9fc0a0', size: 0.05 });
      this.holes.push({ i, x, lamp, red: false, flash: 0 });
    }
    room.label('TARGET WALL', new THREE.Vector3(0, TH + 0.75, wallZ + 0.04), { color: '#9fc0a0', size: 0.09 });
    // puck return slide inside the table: pucks drop through the gap behind the wall onto a slide that runs
    // under the throw surface, the length of the throw area, down to the tray at the players' end
    const sz0 = -hd + 0.05, sy0 = TH - 0.15, sz1 = this.trayZ - 0.12, sy1 = 0.8;
    const slideLen = Math.hypot(sz1 - sz0, sy0 - sy1), slideAng = Math.atan2(sy0 - sy1, sz1 - sz0);
    const slideM = room.wireMesh(new THREE.BoxGeometry(w - 0.2, 0.03, slideLen), new THREE.Color(0x3ddc84), { fillOpacity: 0.18 }); slideM.rotation.x = slideAng; slideM.position.set(0, (sy0 + sy1) / 2, (sz0 + sz1) / 2); scene.add(slideM);
    room.label('PUCK RETURN SLIDE (inside the table)', new THREE.Vector3(0, (sy0 + sy1) / 2 + 0.06, (sz0 + sz1) / 2), { color: '#9fc0a0', size: 0.05 });
    const gapL = []; gapL.push(-hw + 0.05, TH + 0.002, -hd + 0.01, hw - 0.05, TH + 0.002, -hd + 0.01, -hw + 0.05, TH + 0.002, wallZ - 0.035, hw - 0.05, TH + 0.002, wallZ - 0.035);
    lines(gapL, 0x9fc0a0, 0.9); // drop gap behind the wall
    this.slide0 = new THREE.Vector3(0, sy0 + 0.03, sz0); this.slide1 = new THREE.Vector3(0, sy1 + 0.03, sz1);

    // side-panel: face-on view of the wall, click an archway to slide at it
    const cv = document.createElement('canvas'); cv.width = 1400; cv.height = 360;
    this.view = new Surface({ canvas: cv, ctx: cv.getContext('2d'), update() {} });
    shell.addPanel(this.view, 'Target wall', 'face-on · click an archway to slide a puck at it', { clickable: true });
    room.onFrame((dt) => this._animate(dt));
  }

  // ---------- flow ----------
  begin(run) {
    this.phase = 'play'; this.score = 0; this.time = 0; this.t0 = 0; this.pucks = []; this.fx = [];
    this.slides = 0; this.greens = 0; this.reds = 0; this.misses = 0;
    this.holes.forEach(H => { H.red = false; H.flash = 0; });
    this.swapT = 0; this._relight();
    this.shell.startClock(run.settings.gameLength);
  }
  _progress() { return Math.min(1, this.t0 / (this.shell.settings.gameLength || 180)); }
  _relight() {
    const s = this.shell.settings, p = this._progress();
    const nRed = Math.min(this.N - 1, Math.round(s.redStart + (s.redEnd - s.redStart) * p));
    const reds = new Set(shuffle([...Array(this.N).keys()]).slice(0, nRed));
    this.holes.forEach(H => { const was = H.red; H.red = reds.has(H.i); if (was !== H.red) H.flash = 0.4; });
    this.swapT = s.swapStart + (s.swapEnd - s.swapStart) * p;
    if (nRed > 0) this.shell.beep(520, 0.05, 'triangle', 0.05);
  }
  pick(id) {
    const m = /^hole(\d+)$/.exec(id); if (m) this.slide(+m[1]);
  }
  slide(i) {
    if (this.phase !== 'play' || this.shell.state !== 'inroom') { if (this.shell.state !== 'inroom') this.shell.flash('Pucks do nothing until a team is in the room'); return; }
    this.shell.unlockAudio(); this.slides++;
    // aim isn't perfect: a small chance to clip the wall next to the archway
    const H = this.holes[i], miss = Math.random() < (this.shell.settings.missChance ?? 0.12);
    const startX = Math.max(-this.room.spec.w / 2 + 0.2, Math.min(this.room.spec.w / 2 - 0.2, H.x + (Math.random() - 0.5) * 0.8));
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.025, 20), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    const ring = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: 0xffb547 })); mesh.add(ring);
    mesh.position.set(startX, this.TH + 0.013, this.startZ); this.room.scene.add(mesh);
    this.pucks.push({ mesh, i, miss, x0: startX, x1: H.x + (miss ? (Math.random() < 0.5 ? -1 : 1) * 0.14 : 0), t: 0, dur: 0.75, back: false });
    this.shell.beep(180, 0.05, 'triangle', 0.08);
  }
  _arrive(P) {
    const H = this.holes[P.i], s = this.shell.settings;
    if (P.miss) { this.misses++; P.back = true; P.t = 0; this.shell.beep(300, 0.04, 'square', 0.06); this.fx.push({ text: 'MISS', i: P.i, t: 0.8, col: '#999' }); return false; }
    if (H.red) { this.score -= s.ptsRed; this.reds++; this.fx.push({ text: `−${s.ptsRed}`, i: P.i, t: 0.9, col: RED }); this.shell.beep(130, 0.3, 'sawtooth', 0.09); }
    else { this.score += s.ptsGreen; this.greens++; this.fx.push({ text: `+${s.ptsGreen}`, i: P.i, t: 0.9, col: GREEN }); this.shell.beep(988, 0.07, 'square', 0.08); setTimeout(() => this.shell.beep(1319, 0.08, 'square', 0.07), 70); }
    H.flash = 0.5;
    return true;
  }
  _animate(dt) {
    for (const P of this.pucks) {
      P.t += dt;
      if (P.ret) { // drops behind the wall, rides the slide under the table, lands in the tray
        P.mesh.visible = true; const k = Math.min(1, P.t / 1.4);
        if (P.t < 1.4) P.mesh.position.set(P.x1, this.slide0.y + (this.slide1.y - this.slide0.y) * k, this.slide0.z + (this.slide1.z - this.slide0.z) * k);
        else P.mesh.position.set(P.x1, this.trayY, this.trayZ);
        if (P.t > 4) P.gone = true; continue;
      }
      if (!P.back) {
        const k = Math.min(1, P.t / P.dur), e = 1 - (1 - k) * (1 - k);
        P.mesh.position.x = P.x0 + (P.x1 - P.x0) * e; P.mesh.position.z = (this.startZ) + (this.wallZ - (this.startZ)) * e;
        if (k >= 1 && !P.done) { P.done = true; if (this._arrive(P)) { P.ret = true; P.t = 0; P.mesh.visible = false; } }
      } else {
        const k = Math.min(1, P.t / 1.0); P.mesh.position.z = this.wallZ + 0.6 * k; if (k >= 1) P.gone = true;
      }
    }
    for (const P of this.pucks.filter(p => p.gone)) this.room.scene.remove(P.mesh);
    this.pucks = this.pucks.filter(p => !p.gone);
    const t = performance.now() / 1000;
    for (const H of this.holes) {
      const on = this.phase === 'play' && this.shell.state === 'inroom';
      const col = new THREE.Color(H.red ? RED : GREEN); if (!on) col.multiplyScalar(0.3 + 0.2 * Math.sin(t * 2 + H.i));
      if (H.flash > 0) col.lerp(new THREE.Color(0xffffff), Math.min(1, H.flash * 2));
      H.lamp.material.color.copy(col);
    }
  }
  tick(dt) {
    this.time += dt; this.fx = this.fx.filter(f => (f.t -= dt) > 0); this.holes.forEach(H => H.flash = Math.max(0, H.flash - dt));
    if (this.phase !== 'play') return;
    this.t0 += dt; this.swapT -= dt;
    if (this.swapT <= 0) this._relight();
  }
  onTimeUp() {
    this.phase = 'over';
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.shell.beep(f, 0.18, 'square', 0.1), i * 120));
    this.shell.finish({ score: this.score, line: `${this.greens} green${this.reds ? ` · ${this.reds} red` : ''} · ${this.slides} pucks slid` });
  }
  reset() { this.phase = 'off'; this.holes.forEach(H => { H.red = false; }); }

  // ---------- face-on view ----------
  draw() {
    const S = this.view, ctx = S.begin(), W = 1400, Hh = 360, gap = W / this.N, active = this.phase === 'play' && this.shell.state === 'inroom';
    ctx.fillStyle = '#1b2620'; ctx.fillRect(0, 0, W, Hh);
    ctx.fillStyle = '#6b4a2b'; ctx.fillRect(0, 300, W, 60); // table top edge
    for (const H of this.holes) {
      const cx = gap * (H.i + 0.5);
      S.hit(gap * H.i, 0, gap, Hh, () => this.slide(H.i));
      // archway
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(cx - 55, 300); ctx.lineTo(cx - 55, 245); ctx.arc(cx, 245, 55, Math.PI, 0); ctx.lineTo(cx + 55, 300); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#cfd8d0'; ctx.lineWidth = 5; ctx.stroke();
      // light
      const col = H.red ? RED : GREEN;
      ctx.beginPath(); ctx.arc(cx, 110, 42, 0, Math.PI * 2); ctx.fillStyle = active ? col : 'rgba(80,90,85,.6)'; ctx.shadowColor = col; ctx.shadowBlur = active ? 30 : 0; ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = '#333'; ctx.lineWidth = 8; ctx.stroke();
      if (H.flash > 0) { ctx.globalAlpha = Math.min(1, H.flash * 2); ctx.beginPath(); ctx.arc(cx, 110, 50, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.globalAlpha = 1; }
      fit(ctx, String(H.i + 1), cx, 40, 60, 26, { color: '#9fc0a0', align: 'center', family: MONO });
    }
    for (const f of this.fx) fit(ctx, f.text, gap * (f.i + 0.5), 200 - (0.9 - f.t) * 50, gap, 46, { color: f.col, align: 'center' });
    for (const P of this.pucks) if (!P.back && !P.ret) { const k = Math.min(1, P.t / P.dur); ctx.globalAlpha = 0.4 + 0.6 * k; ctx.fillStyle = '#ffb547'; const px = (P.x1 + this.room.spec.w / 2) / this.room.spec.w * W; ctx.fillRect(px - 30, 290, 60, 10); ctx.globalAlpha = 1; }
  }

  scoreboard() {
    if (this.phase === 'off') return { score: 0 };
    const reds = this.holes.filter(H => H.red).length;
    return { score: this.score, sub: reds ? `${reds} RED · ${this.N - reds} GREEN` : 'ALL GREEN', footer: `${this.greens} green${this.reds ? ` · ${this.reds} red` : ''} · ${this.misses} missed` };
  }
  adminInfo() {
    return [['Phase', this.phase], ['Score', fmtNum(this.score)], ['Pucks slid', this.slides || 0], ['Green / red / missed', `${this.greens || 0} / ${this.reds || 0} / ${this.misses || 0}`],
      ['Lights', this.holes.map(H => H.red ? 'R' : 'G').join(' ')], ['Next change in', this.phase === 'play' ? this.swapT.toFixed(1) + 's' : '—']];
  }
  adminActions() {
    return [
      { label: 'Slide at a green archway (demo)', fn: () => { const g = this.holes.filter(H => !H.red); if (g.length) this.slide(g[Math.floor(Math.random() * g.length)].i); } },
      { label: 'Slide at a random archway (demo)', fn: () => this.slide(Math.floor(Math.random() * this.N)) },
      { label: 'Change the lights now', fn: () => { if (this.phase === 'play') this._relight(); } },
    ];
  }
}

const shell = new GameShell({
  id: 'puck', title: 'Puck Slide', roomId: 'R3',
  schema: SCHEMA, presets: PRESETS,
  instructions: [
    'Slide the pucks along the table at the wall.',
    'Get a puck through an archway to score.',
    'Green light = points. Red light = points off!',
    'The puck comes back to you. Keep sliding!',
  ],
  blurbs: { easy: 'Every archway is green: every puck through scores.', hard: 'Red archways take points off, and the lights keep changing.' },
  footnote: 'Click an archway in the room or on the face-on wall view to slide a puck at it. About 1 in 8 pucks clips the wall and misses (admin setting).',
  game: new PuckGame(),
});
shell.start();
window.__shell = shell;
