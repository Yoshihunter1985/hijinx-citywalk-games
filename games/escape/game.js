// ESCAPE ROOM · THE LODGE (R10) — based on the old Lodge room: green panelled study, fireplace with a
// screen above it, bookcase, animal portraits, wall phone, side table, brass buttons.
// Every game builds a new chain of 2–4 puzzle steps from four kinds of input:
//   DIAL     the wall phone (digits hidden in the portraits of the animals you're told to find)
//   MANTLE   RFID objects onto the 4 readers on the mantlepiece (exactly the right set)
//   SHELF    RFID books into the right carved slots on the bookcase
//   BUTTONS  the brass animal buttons pressed in the right order
// Clues come from the screen above the fireplace, the portrait screens or the phone. Finishing the last
// step makes the fireplace reveal the win. There's no manual reset: props stay where the last team left
// them, and each new chain is built so the next team has to move them.
import { GameShell, THREE, C, DISPLAY, MONO, rr, fit, wrap, fmtNum, fmtTime, Surface } from '../../core/shell.js';
import { OBJECTS, BOOKS, SLOTS, BUTTONS, ANIMALS, SCENES } from './content.js';

const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const GOLD = 0xd9a93a, GREEN = 0x1f5a48, WOOD = 0x6b3a1e;
const STORE = 'hijinx:escape:world';
const ROMAN = ['I', 'II', 'III', 'IV'];
const ACT_NAME = { dial: 'Phone', mantle: 'Mantlepiece', shelf: 'Bookcase', buttons: 'Brass buttons' };

const SCHEMA = [
  { key: 'gameLength', label: 'Time limit', type: 'number', min: 60, max: 900, step: 10, unit: 's', default: 210, preset: true, group: 'Game' },
  { key: 'resultHold', label: 'Final score shown outside for', type: 'number', min: 3, max: 30, step: 1, unit: 's', default: 8, group: 'Game' },
  { key: 'steps', label: 'Puzzle steps per game', type: 'number', min: 2, max: 4, step: 1, default: 3, group: 'Game', help: 'Each step uses a different input: phone, mantlepiece, bookcase or buttons.' },
  { key: 'mantleCount', label: 'Objects needed on the mantlepiece', type: 'number', min: 1, max: 4, step: 1, default: 3, group: 'Game' },
  { key: 'shelfCount', label: 'Books to shelve', type: 'number', min: 1, max: 6, step: 1, default: 3, group: 'Game' },
  { key: 'ptsEscape', label: 'Points for escaping', type: 'number', min: 0, max: 10000, step: 100, default: 1000, group: 'Scoring' },
  { key: 'ptsPerSec', label: 'Points per second left on escape', type: 'number', min: 0, max: 200, step: 1, default: 10, group: 'Scoring' },
  { key: 'ptsPerStep', label: 'Points per step solved (if time runs out)', type: 'number', min: 0, max: 2000, step: 50, default: 300, group: 'Scoring' },
];
const PRESETS = { easy: { gameLength: 210 }, hard: { gameLength: 180 } };

const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const listWords = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

class LodgeGame {
  constructor() { this.phase = 'off'; this.time = 0; this.score = 0; this.held = null; this.dialBuf = ''; this.phoneMsg = null; }

  // ---------- room ----------
  setup(shell) {
    this.shell = shell; const room = this.room = shell.room, { w, d, h } = room.spec, scene = room.scene;
    const hw = this.hw = w / 2, hd = this.hd = d / 2;
    shell.setInputs([]);
    shell.setLegend([['#d9a93a', 'Screens · portraits · brass'], ['#3ddc84', 'RFID readers + props'], ['#1f5a48', 'Green panelled Lodge']]);
    const lines = (arr, color, opacity = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity })); scene.add(l); return l; };
    const box = (sx, sy, sz, col, x, y, z, fill = 0.25) => { const m = room.wireMesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.Color(col), { fillOpacity: fill }); m.position.set(x, y, z); scene.add(m); return m; };

    // panelled walls, rug
    const pan = [];
    const panelWall = (wall, len) => { for (let u = 0.25; u < len - 0.2; u += 0.7) for (const [v0, v1] of [[0.15, 0.85], [1.0, 2.45]]) { const a = room.wallPose(wall, u, v0, 0.008).pos, b = room.wallPose(wall, u + 0.55, v0, 0.008).pos, c = room.wallPose(wall, u + 0.55, v1, 0.008).pos, e = room.wallPose(wall, u, v1, 0.008).pos; pan.push(a.x, a.y, a.z, b.x, b.y, b.z, b.x, b.y, b.z, c.x, c.y, c.z, c.x, c.y, c.z, e.x, e.y, e.z, e.x, e.y, e.z, a.x, a.y, a.z); } };
    panelWall('left', d); panelWall('right', d); panelWall('back', w); panelWall('front', w);
    lines(pan, 0x2f8a6a, 0.45);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), new THREE.MeshBasicMaterial({ color: 0x8a2a1e, transparent: true, opacity: 0.55 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, 0.2); scene.add(rug);
    lines([-0.7, 0.006, -0.9, 0.7, 0.006, -0.9, 0.7, 0.006, -0.9, 0.7, 0.006, 1.3, 0.7, 0.006, 1.3, -0.7, 0.006, 1.3, -0.7, 0.006, 1.3, -0.7, 0.006, -0.9], 0xe0b070, 0.8);

    // ---- fireplace on the back wall, 4 RFID readers on the mantle, instruction screen above ----
    const fz = -hd + 0.13;
    box(0.3, 1.1, 0.26, 0xe8e8e0, -0.55, 0.55, fz); box(0.3, 1.1, 0.26, 0xe8e8e0, 0.55, 0.55, fz); box(0.8, 0.25, 0.26, 0xe8e8e0, 0, 0.975, fz);
    box(1.6, 0.06, 0.34, 0xf2f2ea, 0, 1.13, -hd + 0.17, 0.4);
    box(1.5, 0.04, 0.4, GOLD, 0, 0.02, -hd + 0.45, 0.3); // hearth fender
    this.fire = new Surface(room.addScreen({ wall: 'back', u: w / 2, v: 0.42, width: 0.78, height: 0.62, px: [640, 510], frameColor: 0x222222, label: 'FIREPLACE SCREEN', inset: 0.03 }));
    this.instr = new Surface(room.addScreen({ wall: 'back', u: w / 2, v: 1.82, width: 0.84, height: 0.67, px: [800, 640], frameColor: GOLD, label: 'INSTRUCTION SCREEN' }));
    this.padPos = [-0.6, -0.2, 0.2, 0.6].map((x, i) => {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 24), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.6 })); pad.position.set(x, 1.166, -hd + 0.18); scene.add(pad);
      room.clickable(pad, 'pad' + i, `Mantle reader ${i + 1}: place an object here`);
      return new THREE.Vector3(x, 1.25, -hd + 0.18);
    });
    room.label('RFID READERS', new THREE.Vector3(0, 1.08, -hd + 0.36), { color: '#3ddc84', size: 0.045 });

    // ---- bookcase on the left wall near the door: 6 carved slots (2 shelves of 3) ----
    const bx = -hw + 0.18;
    box(0.35, 2.2, 1.1, WOOD, bx, 1.1, 0.9, 0.3);
    for (const y of [1.0, 1.4, 1.8]) box(0.33, 0.02, 1.06, WOOD, bx, y, 0.9, 0.4);
    this.slotPos = [];
    SLOTS.forEach((S, i) => {
      const row = Math.floor(i / 3), z = 0.57 + (i % 3) * 0.33, y = row ? 1.02 : 1.42;
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.3), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(bx, y + 0.18, z); scene.add(hit);
      room.clickable(hit, 'slot' + i, `Bookcase slot ${S.name} (${S.s})`);
      room.label(S.s, new THREE.Vector3(bx + 0.19, y + 0.33, z), { color: '#f2d27a', size: 0.07, rotY: Math.PI / 2 });
      this.slotPos.push(new THREE.Vector3(bx + 0.02, y + 0.13, z));
    });
    room.label('BOOKCASE · RFID SLOTS', new THREE.Vector3(bx + 0.2, 2.3, 0.9), { color: '#d9a93a', size: 0.06, rotY: Math.PI / 2 });

    // ---- side table on the right wall ----
    const tx = hw - 0.3;
    box(0.5, 0.04, 0.9, 0xa0662a, tx, 0.76, 0, 0.45);
    for (const [ox, oz] of [[-0.2, -0.4], [0.2, -0.4], [-0.2, 0.4], [0.2, 0.4]]) box(0.04, 0.74, 0.04, 0xa0662a, tx + ox, 0.37, oz, 0.5);
    const tableHit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.9), new THREE.MeshBasicMaterial({ visible: false })); tableHit.position.set(tx, 0.86, 0); scene.add(tableHit);
    room.clickable(tableHit, 'table', 'Side table: put down what you are holding');
    this.tablePos = (k) => new THREE.Vector3(tx - 0.12 + (k % 2) * 0.24, 0.86, -0.36 + Math.floor(k / 2) * 0.12);
    room.label('SIDE TABLE', new THREE.Vector3(tx - 0.26, 0.95, 0), { color: '#d9a93a', size: 0.05, rotY: -Math.PI / 2 });

    // ---- brass buttons on the right wall near the door ----
    box(0.04, 0.22, 0.75, GOLD, hw - 0.02, 1.1, 1.55, 0.35);
    this.btnMesh = BUTTONS.map((B, i) => {
      const z = 1.28 + i * 0.18, m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 20), new THREE.MeshBasicMaterial({ color: GOLD })); m.rotation.z = Math.PI / 2; m.position.set(hw - 0.05, 1.08, z); scene.add(m);
      room.clickable(m, 'btn' + i, `Brass button: ${B.name}`);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(B.e), transparent: true, depthWrite: false })); sp.scale.set(0.08, 0.08, 1); sp.position.set(hw - 0.06, 1.2, z); scene.add(sp);
      return m;
    });
    room.label('BRASS BUTTONS', new THREE.Vector3(hw - 0.05, 1.32, 1.55), { color: '#d9a93a', size: 0.05, rotY: -Math.PI / 2 });

    // ---- wall phone on the left wall ----
    const ph = box(0.08, 0.3, 0.2, 0xe8e8e0, -hw + 0.04, 1.3, -1.1, 0.5);
    room.clickable(ph, 'phone', 'Wall phone: use the keypad in the side panel');
    room.label('PHONE', new THREE.Vector3(-hw + 0.1, 1.55, -1.1), { color: '#e8e8e0', size: 0.05, rotY: Math.PI / 2 });

    // ---- 6 portrait screens ----
    const pics = [['left', hd + 1.8], ['left', hd + 0.4], ['right', hd - 1.8], ['right', hd - 0.6], ['right', hd + 0.7], ['front', 0.55]];
    this.pics = pics.map(([wall, u], i) => new Surface(room.addScreen({ wall, u, v: 1.62, width: 0.5, height: 0.62, px: [400, 500], frameColor: GOLD, label: `PORTRAIT ${i + 1}` })));
    // (left-wall u runs from the front, right-wall u from the back: these put 2 on the left, 3 on the right, 1 by the door)

    // ---- props (persist between games: no manual reset) ----
    this._loadWorld();
    this.objMesh = {}; this.bookMesh = {};
    for (const O of OBJECTS) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(O.e), transparent: true, depthWrite: false })); sp.scale.set(0.12, 0.12, 1); scene.add(sp);
      room.clickable(sp, 'obj:' + O.id, `${O.name} (RFID): click to pick up`); this.objMesh[O.id] = sp;
    }
    for (const B of BOOKS) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.06), new THREE.MeshBasicMaterial({ color: B.col })); scene.add(m);
      room.clickable(m, 'book:' + B.id, `${B.title} (RFID book): click to pick up`); this.bookMesh[B.id] = m;
    }
    this._layoutProps();

    // ---- side panel: screens + a control board for props, buttons and the phone ----
    shell.addPanel(this.instr, 'Instruction screen', 'above the fireplace');
    const pc = shell.addCard('Portrait screens', '6 around the room');
    pc.style.cssText = 'display:grid;grid-template-columns:repeat(6,1fr);gap:4px';
    this.pics.forEach(S => { S.canvas.className = 'screen'; pc.appendChild(S.canvas); });
    const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 760;
    this.board = new Surface({ canvas: cv, ctx: cv.getContext('2d'), update() {} });
    shell.addPanel(this.board, 'Lodge controls', 'pick up a prop, then click where it goes · phone keypad · buttons', { clickable: true });
    shell.addPanel(this.fire, 'Fireplace screen', 'reveals the win');
  }

  // ---------- persistent world ----------
  _loadWorld() {
    let wld = null; try { wld = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { }
    if (!wld || !wld.objs || !wld.books) wld = this._tidyWorld();
    this.world = wld;
  }
  _tidyWorld() { return { objs: Object.fromEntries(OBJECTS.map(o => [o.id, 'table'])), books: Object.fromEntries(BOOKS.map((b, i) => [b.id, 'slot' + i])) }; }
  _saveWorld() { try { localStorage.setItem(STORE, JSON.stringify(this.world)); } catch { } }
  _layoutProps() {
    let k = 0;
    for (const O of OBJECTS) {
      const loc = this.world.objs[O.id], m = this.objMesh[O.id];
      m.visible = loc !== 'hand';
      if (loc.startsWith('pad')) m.position.copy(this.padPos[+loc.slice(3)]);
      else if (loc === 'table') m.position.copy(this.tablePos(k++)).add(new THREE.Vector3(0, 0.05, 0));
    }
    for (const B of BOOKS) {
      const loc = this.world.books[B.id], m = this.bookMesh[B.id];
      m.visible = loc !== 'hand'; m.rotation.set(0, 0, 0);
      if (loc.startsWith('slot')) m.position.copy(this.slotPos[+loc.slice(4)]);
      else if (loc === 'table') { m.position.copy(this.tablePos(k++)); m.rotation.x = Math.PI / 2; m.position.y = 0.8; }
    }
  }
  _padContents() { return [0, 1, 2, 3].map(i => OBJECTS.find(O => this.world.objs[O.id] === 'pad' + i) || null); }
  _slotContents() { return SLOTS.map((_, i) => BOOKS.find(B => this.world.books[B.id] === 'slot' + i) || null); }

  // pick up / put down. Placing onto an occupied spot sends the old occupant to the side table.
  _pickUp(kind, id) {
    if (this.held) this._putDown('table');
    (kind === 'obj' ? this.world.objs : this.world.books)[id] = 'hand'; this.held = { kind, id };
    this.shell.beep(660, 0.04, 'triangle', 0.05); this._changed();
  }
  _putDown(where) {
    const H = this.held; if (!H) return;
    if (where.startsWith('pad') && H.kind !== 'obj') { this.shell.flash('Books go on the bookcase'); return; }
    if (where.startsWith('slot') && H.kind !== 'book') { this.shell.flash('Objects go on the mantlepiece readers'); return; }
    const map = H.kind === 'obj' ? this.world.objs : this.world.books;
    if (where !== 'table') for (const k in map) if (map[k] === where) map[k] = 'table';
    map[H.id] = where; this.held = null;
    this.shell.beep(where === 'table' ? 330 : 880, 0.05, 'square', 0.05); this._changed();
  }
  _changed() { this._saveWorld(); this._layoutProps(); this._check(); this.shell.redrawAll(); }
  _clickSpot(where) {
    if (this.held) return this._putDown(where);
    const map = where.startsWith('pad') ? this.world.objs : this.world.books;
    const id = Object.keys(map).find(k => map[k] === where);
    if (id) this._pickUp(where.startsWith('pad') ? 'obj' : 'book', id);
  }
  pick(id) {
    if (id.startsWith('obj:')) return this._pickUp('obj', id.slice(4));
    if (id.startsWith('book:')) return this._pickUp('book', id.slice(5));
    if (id.startsWith('pad') || id.startsWith('slot')) return this._clickSpot(id);
    if (id === 'table') return this._putDown('table');
    if (id.startsWith('btn')) return this.pressButton(+id.slice(3));
    if (id === 'phone') { if (this.shell.fpMode) this._phoneOverlay(true); else this.shell.flash('Use the keypad on the Lodge controls panel'); }
  }

  // first person: lifting the phone shows a keypad over the view
  _phoneOverlay(open) {
    if (!this.pad) {
      const el = this.pad = document.createElement('div'); el.className = 'fp-phone';
      el.innerHTML = `<div class="ph-disp" id="phdisp">—</div><div class="ph-keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'CALL'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div><div class="ph-msg" id="phmsg"></div><button class="ph-hang">Hang up</button>`;
      el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
        const k = b.dataset.k; this.shell.unlockAudio();
        if (k === '⌫') this.dialBuf = this.dialBuf.slice(0, -1);
        else if (k === 'CALL') { if (this.dialBuf) this.dial(this.dialBuf); this.dialBuf = ''; }
        else if (this.dialBuf.length < 6) { this.dialBuf += k; this.shell.beep(700 + (+k) * 40, 0.05, 'sine', 0.06); }
        this._padRefresh();
      });
      el.querySelector('.ph-hang').onclick = () => this._phoneOverlay(false);
      const st = document.createElement('style'); st.textContent = `.fp-phone{position:absolute;right:18px;top:50%;transform:translateY(-50%);width:250px;background:rgba(10,18,32,.95);border:1px solid #d9a93a;border-radius:8px;padding:12px;display:none;flex-direction:column;gap:8px;z-index:5}
.fp-phone .ph-disp{background:#000;color:#3ddc84;font-size:22px;text-align:center;padding:6px;border-radius:4px;letter-spacing:.2em}
.fp-phone .ph-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.fp-phone button{padding:10px 0;font-size:16px}
.fp-phone .ph-msg{font-size:12px;color:#e8dcc0;min-height:2em}`;
      document.head.appendChild(st); this.shell.dom.view.appendChild(el);
    }
    this.pad.style.display = open ? 'flex' : 'none'; this._padRefresh();
  }
  _padRefresh() { if (!this.pad) return; this.pad.querySelector('#phdisp').textContent = this.dialBuf || '—'; this.pad.querySelector('#phmsg').textContent = this.phoneMsg && this.time - this.phoneMsg.t < 14 ? '“' + this.phoneMsg.text + '”' : 'Dial 0 for a hint.'; }
  hudInfo() { const H = this.held; return H ? 'Holding: ' + (H.kind === 'obj' ? OBJECTS.find(o => o.id === H.id).name : BOOKS.find(b => b.id === H.id).title) + ' · click a reader, slot or the side table to put it down' : ''; }

  // ---------- the puzzle chain ----------
  _generate() {
    const s = this.shell.settings, n = Math.max(2, Math.min(4, s.steps));
    this.portraits = shuffle(ANIMALS).slice(0, 6).map(a => ({ ...a, digit: 1 + Math.floor(Math.random() * 9), scene: pick(SCENES) }));
    const acts = shuffle(['dial', 'mantle', 'shelf', 'buttons']).slice(0, n);
    this.stages = acts.map(act => this['_make_' + act]());
    // how each step's clue arrives: step 1 on the instruction screen; later steps from whatever the
    // previous step unlocked (the phone call, or the instruction screen + portraits changing)
    this.stages.forEach((st, k) => { st.from = k === 0 ? 'screen' : this.stages[k - 1].act === 'dial' ? 'phone' : 'screen'; });
    this.step = 0;
  }
  _make_dial() {
    const hunt = shuffle(this.portraits).slice(0, 3);
    const number = hunt.map(p => p.digit).join('');
    return { act: 'dial', via: 'pictures', answer: number, hunt, icons: hunt.map(p => p.e),
      text: `Find the ${listWords(hunt.map(p => p.name))} in the portraits. Read their hidden numbers in that order and dial the Lodge keeper.`,
      hint: 'Look closely: each portrait hides one small number. Use the animals in the order you were given them.' };
  }
  _make_mantle() {
    const n = Math.max(1, Math.min(4, this.shell.settings.mantleCount));
    const current = new Set(OBJECTS.filter(O => this.world.objs[O.id].startsWith('pad')).map(O => O.id));
    let set; for (let tries = 0; tries < 50; tries++) { set = shuffle(OBJECTS).slice(0, n); if (set.some(O => !current.has(O.id))) break; } // never already solved
    const via = pick(['list', 'riddle', 'pictures']);
    const text = via === 'list' ? `Bring the ${listWords(set.map(O => O.name))} to the mantlepiece. Only those: clear anything else off the readers.`
      : via === 'riddle' ? `Bring these to the mantlepiece, and nothing else: ${set.map(O => '"' + O.riddle + '"').join(', ')}.`
      : 'The portraits now show what the fire wants. Put exactly those on the mantlepiece readers.';
    return { act: 'mantle', via, answer: set.map(O => O.id), set, icons: via === 'list' ? set.map(O => O.e) : [], text,
      hint: 'Every reader must be either empty or holding one of the right objects. Take everything else off.' };
  }
  _make_shelf() {
    const n = Math.max(1, Math.min(6, this.shell.settings.shelfCount));
    let books, slots;
    for (let tries = 0; tries < 50; tries++) {
      books = shuffle(BOOKS).slice(0, n); slots = shuffle([0, 1, 2, 3, 4, 5]).slice(0, n);
      const already = books.filter((B, i) => this.world.books[B.id] === 'slot' + slots[i]).length;
      if (n - already >= Math.min(2, n)) break; // at least 2 books have to move
    }
    const via = pick(['text', 'pictures']);
    const pairs = books.map((B, i) => ({ book: B, slot: slots[i] }));
    const text = via === 'text' ? `Shelve the books: ${listWords(pairs.map(p => `${p.book.title} under the ${SLOTS[p.slot].name}`))}.`
      : 'Shelve the books exactly as the library portrait shows them.';
    return { act: 'shelf', via, pairs, answer: pairs.map(p => `${p.book.id}@${p.slot}`), icons: [], text,
      hint: 'The symbols are carved above each slot on the bookcase. Only the books named need to be in place.' };
  }
  _make_buttons() {
    const order = shuffle([0, 1, 2, 3]);
    const via = pick(['text', 'pictures']);
    const text = via === 'text' ? `Press the brass buttons: ${listWords(order.map(i => 'the ' + BUTTONS[i].name))}.`
      : 'Press the brass buttons in the order the animal portraits are numbered.';
    return { act: 'buttons', via, order, answer: order.map(i => BUTTONS[i].id), icons: via === 'text' ? order.map(i => BUTTONS[i].e) : [], text,
      hint: 'Four presses in a row. If one is wrong, start the order again.' };
  }
  get cur() { return this.stages && this.stages[this.step]; }

  _check() {
    const st = this.cur; if (this.phase !== 'play' || !st) return;
    if (st.act === 'mantle') {
      const on = this._padContents().filter(Boolean).map(O => O.id);
      if (on.length === st.answer.length && st.answer.every(id => on.includes(id))) this._solve();
    }
    if (st.act === 'shelf') { if (st.pairs.every(p => this.world.books[p.book.id] === 'slot' + p.slot)) this._solve(); }
  }
  pressButton(i) {
    this.btnMesh[i].scale.set(1, 0.4, 1); setTimeout(() => this.btnMesh[i].scale.set(1, 1, 1), 150);
    this.shell.beep(500 + i * 120, 0.06, 'square', 0.06);
    const st = this.cur; if (this.phase !== 'play' || !st || st.act !== 'buttons') return;
    this.btnSeq = (this.btnSeq || []).concat(i).slice(-4);
    if (this.btnSeq.every((b, j) => b === st.order[j])) { if (this.btnSeq.length === 4) this._solve(); }
    else { this.btnSeq = this.btnSeq[this.btnSeq.length - 1] === st.order[0] ? [st.order[0]] : []; this.shell.beep(140, 0.15, 'sawtooth', 0.06); }
  }
  // phone: dial 0 for a hint; the right number plays the next clue (or opens the fire, if it's the last step)
  dial(num) {
    this.shell.unlockAudio();
    if (this.phase !== 'play') return this._say('The line is dead. Wait for the game to start.');
    const st = this.cur;
    if (num === '0') return this._say('Lodge keeper here. A hint: ' + (st ? st.hint : 'you have done it all!'));
    if (st && st.act === 'dial' && num === st.answer) { this._solve(); return; }
    const old = this.stages.find((x, k) => k < this.step && x.act === 'dial' && x.answer === num);
    if (old && this.lastCall) return this._say(this.lastCall);
    this._say('The number you have dialled is not connected. Try again.', true);
  }
  _say(text, quiet) {
    this.phoneMsg = { text, t: this.time }; this._padRefresh && this._padRefresh();
    try { if (!this.shell.muted && window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 0.8; speechSynthesis.speak(u); } } catch { }
    if (quiet) this.shell.beep(420, 0.4, 'square', 0.04);
    this.shell.redrawAll();
  }
  _solve() {
    const st = this.cur; st.done = true; this.step++; this.btnSeq = [];
    [784, 988, 1319].forEach((f, i) => setTimeout(() => this.shell.beep(f, 0.09, 'square', 0.08), i * 70));
    const next = this.cur;
    if (!next) this._win();
    if (st.act === 'dial') {
      const msg = next ? `Well done. ${next.text}` : 'Well done. The fire knows you now. Look into the fireplace.';
      this.lastCall = msg; this._say(msg);
    }
    this.shell.redrawAll();
  }
  _win() {
    this.phase = 'won'; this.winAt = this.time;
    const s = this.shell.settings, left = Math.ceil(this.shell.clock.left);
    this.score = s.ptsEscape + left * s.ptsPerSec;
    [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => this.shell.beep(f, 0.2, 'square', 0.1), i * 120));
    setTimeout(() => this.shell.finish({ score: this.score, line: `Escaped with ${fmtTime(left)} to spare` }), 2500);
    this.shell.clock.running = false;
  }

  // ---------- flow ----------
  clockLength(mode, s) { return s.gameLength; }
  begin(run) {
    this.phase = 'play'; this.time = 0; this.score = 0; this.phoneMsg = null; this.lastCall = null; this.dialBuf = ''; this.btnSeq = []; this.winAt = null;
    this._loadWorld(); this._layoutProps(); this.held = null;
    this._generate();
    this.shell.startClock(run.settings.gameLength);
  }
  tick(dt) { this.time += dt; }
  onTimeUp() {
    if (this.phase !== 'play') return;
    this.phase = 'over';
    this.score = this.step * this.shell.settings.ptsPerStep;
    this.shell.beep(110, 0.8, 'sawtooth', 0.12);
    this.shell.finish({ score: this.score, line: `Trapped! ${this.step} of ${this.stages.length} steps solved` });
  }
  reset() { this.phase = 'off'; this.stages = null; this.held && this._putDown('table'); }

  // ---------- screens ----------
  draw() { this._drawInstr(); this._drawFire(); this._drawPics(); this._drawBoard(); }
  _frame(ctx, W, H) { ctx.fillStyle = '#0f1a14'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = '#d9a93a'; ctx.lineWidth = 12; ctx.strokeRect(6, 6, W - 12, H - 12); }
  _drawInstr() {
    const S = this.instr, ctx = S.begin(), W = 800, H = 640; this._frame(ctx, W, H);
    const st = this.cur, live = this.shell.state === 'inroom' && this.stages;
    if (!live) {
      fit(ctx, 'THE LODGE', W / 2, 260, W - 80, 96, { color: '#d9a93a', align: 'center' });
      wrap(ctx, 'Solve the Lodge\'s puzzles to escape before time runs out.', 70, 330, W - 140, 40, { size: 30, color: '#e8dcc0', align: 'left' });
      return S.commit();
    }
    if (this.phase === 'won') { fit(ctx, 'YOU ESCAPED!', W / 2, 300, W - 80, 90, { color: '#3ddc84', align: 'center' }); fit(ctx, 'Look into the fire…', W / 2, 380, W - 80, 40, { color: '#e8dcc0', align: 'center' }); return S.commit(); }
    if (this.phase === 'over' || !st) { fit(ctx, 'TIME\'S UP', W / 2, 300, W - 80, 90, { color: '#ff4d3d', align: 'center' }); return S.commit(); }
    fit(ctx, `STEP ${this.step + 1} OF ${this.stages.length}`, 50, 80, 400, 36, { color: '#d9a93a' });
    if (st.from === 'phone') {
      fit(ctx, 'The Lodge keeper has your next task.', 50, 200, W - 100, 44, { color: '#f4ead2' });
      const call = this.stages[this.step - 1].answer;
      wrap(ctx, `Missed it? Dial ${call} again to hear it. Dial 0 for a hint.`, 50, 270, W - 100, 40, { size: 30, color: '#c8bca0' });
      fit(ctx, '☎', W / 2, 500, 200, 160, { color: '#d9a93a', align: 'center' });
    } else {
      wrap(ctx, st.text, 50, 170, W - 100, 50, { size: 40, weight: 600, family: DISPLAY, color: '#f4ead2', maxLines: 6 });
      if (st.icons.length) { ctx.font = `84px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; st.icons.forEach((e, i) => ctx.fillText(e, W / 2 + (i - (st.icons.length - 1) / 2) * 120, 520)); }
      fit(ctx, 'Dial 0 for a hint', W - 50, H - 30, 300, 24, { color: '#8a8070', align: 'right', weight: 500 });
    }
    S.commit();
  }
  _drawFire() {
    const S = this.fire, ctx = S.begin(), W = 640, H = 510, t = this.time;
    ctx.fillStyle = '#0a0604'; ctx.fillRect(0, 0, W, H);
    if (this.phase === 'won') {
      const k = Math.min(1, (t - this.winAt) / 1.5);
      ctx.fillStyle = `rgba(255,200,80,${0.3 * k})`; ctx.fillRect(0, 0, W, H);
      ctx.font = `${120 + 40 * k}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🗝️', W / 2, 200);
      fit(ctx, 'ESCAPED!', W / 2, 400, W - 60, 80, { color: '#ffd27a', align: 'center' });
      return S.commit();
    }
    const glow = this.phase === 'over' ? 0.3 : 1;
    for (let i = 0; i < 14; i++) {
      const x = 80 + i * 36 + Math.sin(t * 3 + i) * 8, fh = (140 + 80 * Math.sin(t * 5 + i * 1.7)) * glow;
      const g = ctx.createLinearGradient(0, H - 80 - fh, 0, H - 60); g.addColorStop(0, 'rgba(255,220,120,0)'); g.addColorStop(0.4, 'rgba(255,140,40,.8)'); g.addColorStop(1, 'rgba(200,40,10,.9)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 26, H - 60); ctx.quadraticCurveTo(x - 10, H - 60 - fh * 0.6, x, H - 60 - fh); ctx.quadraticCurveTo(x + 10, H - 60 - fh * 0.6, x + 26, H - 60); ctx.fill();
    }
    ctx.fillStyle = '#3a2210'; for (let i = 0; i < 4; i++) { rr(ctx, 90 + i * 120, H - 70, 150, 34, 14); ctx.fill(); }
    S.commit();
  }
  _drawPics() {
    const st = this.cur, live = this.shell.state === 'inroom' && this.stages && this.phase === 'play';
    // what each portrait shows depends on the step in play
    const show = this.portraits ? this.portraits.map(p => ({ type: 'animal', p, digit: null })) : this.pics.map((_, i) => ({ type: 'animal', p: ANIMALS[i], digit: null }));
    if (live && st.act === 'dial') show.forEach(x => x.digit = x.p.digit);
    if (live && st.via === 'pictures' && st.act === 'mantle') { const spots = this._spots(st, st.set.length); st.set.forEach((O, k) => show[spots[k]] = { type: 'object', O }); }
    if (live && st.via === 'pictures' && st.act === 'shelf') { const [i] = this._spots(st, 1); show[i] = { type: 'library', st }; }
    if (live && st.via === 'pictures' && st.act === 'buttons') { const spots = this._spots(st, 4); st.order.forEach((b, k) => show[spots[k]] = { type: 'button', B: BUTTONS[b], n: k }); }
    this.pics.forEach((S, i) => this._drawPic(S, show[i], i));
  }
  _spots(st, n) { if (!st.spots) st.spots = shuffle([0, 1, 2, 3, 4, 5]).slice(0, n); return st.spots; }
  _drawPic(S, x, i) {
    const ctx = S.begin(), W = 400, H = 500;
    ctx.fillStyle = '#1a120a'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#c99a2e'; ctx.lineWidth = 18; ctx.strokeRect(9, 9, W - 18, H - 18);
    const g = ctx.createRadialGradient(W / 2, 200, 30, W / 2, 220, 260); g.addColorStop(0, '#5a4630'); g.addColorStop(1, (x.p && x.p.scene) || '#2b2018'); ctx.fillStyle = g; ctx.fillRect(18, 18, W - 36, H - 36);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (x.type === 'animal') {
      ctx.font = `200px ${EMOJI}`; ctx.fillText(x.p.e, W / 2, 210);
      ctx.font = `90px ${EMOJI}`; ctx.fillText('🎩', W / 2, 90);
      ctx.fillStyle = '#2b1a3a'; ctx.beginPath(); ctx.moveTo(W / 2 - 90, 380); ctx.quadraticCurveTo(W / 2, 330, W / 2 + 90, 380); ctx.lineTo(W / 2 + 110, 440); ctx.lineTo(W / 2 - 110, 440); ctx.fill();
      rr(ctx, 70, 445, W - 140, 36, 4); ctx.fillStyle = '#c99a2e'; ctx.fill(); fit(ctx, x.p.title, W / 2, 470, W - 160, 22, { color: '#2a1606', align: 'center' });
      if (x.digit != null) { const pos = [[60, 70], [W - 60, 70], [60, 400], [W - 60, 400], [W / 2 + 70, 300]][(i * 3 + x.digit) % 5]; ctx.globalAlpha = 0.55; fit(ctx, String(x.digit), pos[0], pos[1] + 14, 50, 40, { color: '#f2d27a', align: 'center', family: 'serif' }); ctx.globalAlpha = 1; }
    } else if (x.type === 'object') {
      ctx.font = `210px ${EMOJI}`; ctx.fillText(x.O.e, W / 2, 230);
      rr(ctx, 60, 420, W - 120, 50, 4); ctx.fillStyle = '#c99a2e'; ctx.fill(); fit(ctx, 'FOR THE FIRE', W / 2, 455, W - 140, 28, { color: '#2a1606', align: 'center' });
    } else if (x.type === 'library') {
      fit(ctx, 'THE LODGE LIBRARY', W / 2, 60, W - 60, 28, { color: '#f2d27a', align: 'center' });
      for (let k = 0; k < 6; k++) {
        const cx = 80 + (k % 3) * 120, cy = 150 + Math.floor(k / 3) * 160;
        ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 6; ctx.strokeRect(cx - 50, cy - 40, 100, 120);
        fit(ctx, SLOTS[k].s, cx, cy - 50, 60, 30, { color: '#f2d27a', align: 'center', family: 'serif' });
        const p = x.st.pairs.find(q => q.slot === k); if (p) { ctx.fillStyle = p.book.col; ctx.fillRect(cx - 18, cy - 30, 36, 100); }
      }
    } else if (x.type === 'button') {
      ctx.font = `200px ${EMOJI}`; ctx.fillText(x.B.e, W / 2, 210);
      rr(ctx, 120, 400, W - 240, 70, 6); ctx.fillStyle = '#c99a2e'; ctx.fill(); fit(ctx, ROMAN[x.n], W / 2, 452, W - 260, 50, { color: '#2a1606', align: 'center', family: 'serif' });
    }
    S.commit();
  }
  // side-panel control board: props, readers, bookcase, buttons, phone keypad
  _drawBoard() {
    const S = this.board, ctx = S.begin(), W = 1000, H = 760; ctx.fillStyle = '#0b1410'; ctx.fillRect(0, 0, W, H);
    const lbl = (t, x, y) => fit(ctx, t, x, y, 400, 22, { color: '#d9a93a', family: MONO });
    // in hand
    lbl('IN HAND', 20, 30);
    const H0 = this.held; const heldName = !H0 ? 'nothing — click a prop to pick it up' : H0.kind === 'obj' ? OBJECTS.find(o => o.id === H0.id).name : BOOKS.find(b => b.id === H0.id).title;
    fit(ctx, heldName, 130, 30, 560, 22, { color: H0 ? '#3ddc84' : '#777', family: MONO, weight: 500 });
    // mantle readers
    lbl('MANTLEPIECE READERS', 20, 80);
    this._padContents().forEach((O, i) => {
      const x = 20 + i * 120, y = 95; rr(ctx, x, y, 110, 90, 10); ctx.fillStyle = '#16301f'; ctx.fill(); ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = 2; ctx.stroke();
      if (O) { ctx.font = `56px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(O.e, x + 55, y + 48); }
      S.hit(x, y, 110, 90, () => this._clickSpot('pad' + i));
    });
    // bookcase
    lbl('BOOKCASE SLOTS', 520, 80);
    this._slotContents().forEach((B, i) => {
      const x = 520 + (i % 3) * 155, y = 95 + Math.floor(i / 3) * 105; rr(ctx, x, y, 145, 95, 8); ctx.fillStyle = '#2a1a0e'; ctx.fill(); ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2; ctx.stroke();
      fit(ctx, SLOTS[i].s, x + 18, y + 30, 30, 28, { color: '#f2d27a', family: 'serif' });
      if (B) { ctx.fillStyle = B.col; ctx.fillRect(x + 45, y + 12, 90, 72); fit(ctx, B.title, x + 90, y + 54, 84, 16, { color: '#fff', align: 'center', weight: 600 }); }
      S.hit(x, y, 145, 95, () => this._clickSpot('slot' + i));
    });
    // side table
    lbl('SIDE TABLE (click a prop to pick it up · click here to put down)', 20, 330);
    rr(ctx, 20, 345, 960, 120, 10); ctx.fillStyle = '#3a2412'; ctx.fill();
    S.hit(20, 345, 960, 120, () => this._putDown('table'));
    let k = 0;
    for (const O of OBJECTS) if (this.world.objs[O.id] === 'table') { const x = 30 + k++ * 68; ctx.font = `48px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(O.e, x + 30, 405); S.hit(x, 355, 64, 100, () => this._pickUp('obj', O.id)); }
    for (const B of BOOKS) if (this.world.books[B.id] === 'table') { const x = 30 + k++ * 68; ctx.fillStyle = B.col; ctx.fillRect(x + 12, 360, 40, 90); S.hit(x, 355, 64, 100, () => this._pickUp('book', B.id)); }
    // brass buttons
    lbl('BRASS BUTTONS', 20, 505);
    BUTTONS.forEach((B, i) => {
      const x = 20 + i * 110, y = 520; ctx.beginPath(); ctx.arc(x + 48, y + 48, 44, 0, Math.PI * 2); ctx.fillStyle = '#c99a2e'; ctx.fill();
      ctx.font = `48px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(B.e, x + 48, y + 50);
      S.hit(x, y, 96, 96, () => this.pressButton(i));
    });
    // phone
    lbl('WALL PHONE', 520, 505);
    rr(ctx, 520, 515, 220, 40, 6); ctx.fillStyle = '#000'; ctx.fill(); fit(ctx, this.dialBuf || '—', 630, 545, 200, 28, { color: '#3ddc84', align: 'center', family: MONO });
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'CALL'];
    keys.forEach((kk, i) => {
      const x = 520 + (i % 3) * 75, y = 565 + Math.floor(i / 3) * 48; rr(ctx, x, y, 70, 42, 6); ctx.fillStyle = kk === 'CALL' ? '#1f6a3a' : '#222'; ctx.fill();
      fit(ctx, kk, x + 35, y + 29, 64, kk === 'CALL' ? 18 : 24, { color: '#eee', align: 'center', family: MONO });
      S.hit(x, y, 70, 42, () => {
        this.shell.unlockAudio();
        if (kk === '⌫') this.dialBuf = this.dialBuf.slice(0, -1);
        else if (kk === 'CALL') { if (this.dialBuf) this.dial(this.dialBuf); this.dialBuf = ''; }
        else if (this.dialBuf.length < 6) { this.dialBuf += kk; this.shell.beep(700 + (+kk) * 40, 0.05, 'sine', 0.06); }
      });
    });
    if (this.phoneMsg && this.time - this.phoneMsg.t < 14) wrap(ctx, '“' + this.phoneMsg.text + '”', 760, 525, 230, 26, { size: 19, color: '#e8dcc0', maxLines: 9 });
  }

  scoreboard() {
    if (this.phase === 'off' || !this.stages) return { score: 0 };
    if (this.phase === 'won') return { score: this.score, sub: 'ESCAPED!', footer: 'The fire opens…' };
    return { score: this.step * this.shell.settings.ptsPerStep, sub: `STEP ${Math.min(this.step + 1, this.stages.length)} OF ${this.stages.length}`, footer: `${this.step} solved` };
  }
  adminInfo() {
    const rows = [['Phase', this.phase], ['Holding', this.held ? this.held.id : '—']];
    if (this.stages) this.stages.forEach((st, k) => {
      let sol = '';
      if (st.act === 'dial') sol = `dial ${st.answer} (${st.hunt.map(p => p.name).join(', ')})`;
      if (st.act === 'mantle') sol = `mantle: ${st.set.map(O => O.name).join(', ')}`;
      if (st.act === 'shelf') sol = st.pairs.map(p => `${p.book.title}→${SLOTS[p.slot].name}`).join(', ');
      if (st.act === 'buttons') sol = 'buttons: ' + st.order.map(i => BUTTONS[i].name).join(' → ');
      rows.push([`Step ${k + 1}${st.done ? ' ✓' : k === this.step ? ' ◀' : ''}`, `${sol} · clue via ${st.from}/${st.via}`]);
    });
    rows.push(['Mantle now', this._padContents().map(O => O ? O.e : '·').join(' ')]);
    return rows;
  }
  adminActions() {
    return [
      { label: 'Solve the current step (demo)', fn: () => { const st = this.cur; if (!st || this.phase !== 'play') return; this._demoSolve(st); } },
      { label: 'Mess up the room (props left by the last team)', fn: () => { this._scatter(); } },
      { label: 'Tidy the room (staff reset)', fn: () => { this.held = null; this.world = this._tidyWorld(); this._changed(); } },
    ];
  }
  _demoSolve(st) {
    if (st.act === 'dial') return this.dial(st.answer);
    if (st.act === 'buttons') { st.order.forEach((b, k) => setTimeout(() => this.pressButton(b), k * 200)); return; }
    if (st.act === 'mantle') { for (const O of OBJECTS) if (this.world.objs[O.id] !== 'table' && !st.answer.includes(O.id)) this.world.objs[O.id] = 'table'; st.set.forEach((O, k) => { for (const id in this.world.objs) if (this.world.objs[id] === 'pad' + k) this.world.objs[id] = 'table'; this.world.objs[O.id] = 'pad' + k; }); }
    if (st.act === 'shelf') st.pairs.forEach(p => { for (const id in this.world.books) if (this.world.books[id] === 'slot' + p.slot) this.world.books[id] = 'table'; this.world.books[p.book.id] = 'slot' + p.slot; });
    this.held = null; this._changed();
  }
  _scatter() {
    this.held = null;
    const pads = shuffle(['pad0', 'pad1', 'pad2', 'pad3', 'table', 'table', 'table', 'table']);
    OBJECTS.forEach((O, i) => this.world.objs[O.id] = pads[i]);
    const slots = shuffle(['slot0', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5']);
    BOOKS.forEach((B, i) => this.world.books[B.id] = i < 4 ? slots[i] : 'table');
    this._changed();
  }
}

function emojiTex(e) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.font = `100px ${EMOJI}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const shell = new GameShell({
  id: 'escape', title: 'Escape Room · The Lodge', roomId: 'R10',
  schema: SCHEMA, presets: PRESETS,
  instructions: [
    'Escape the Lodge before time runs out.',
    'Start at the screen above the fireplace.',
    'Use the phone, the props, the books and the buttons.',
    'It\'s different every time. Dial 0 for a hint!',
  ],
  blurbs: { easy: '3½ minutes to escape.', hard: '3 minutes to escape.' },
  footnote: 'Click props in the room (or on the Lodge controls) to pick them up, then click a mantle reader, bookcase slot or the side table to put them down. Dial on the controls keypad. Props stay where you leave them for the next game.',
  game: new LodgeGame(),
});
shell.start();
window.__shell = shell;
