// First-person controls shared by the walk-through (corridors) and the in-room first-person mode.
// WASD / arrow keys to move, Q/E or drag to turn, drag up/down to look. A short click (no drag)
// is left to the page for interacting with things under the cursor.
import * as THREE from './vendor/three.module.min.js';

export class FirstPerson {
  constructor(camera, el, { x = 0, z = 0, yaw = 0, pitch = 0, eye = 1.6, speed = 2.0, canMove = () => true } = {}) {
    Object.assign(this, { camera, el, x, z, yaw, pitch, eye, speed, canMove });
    this.keys = new Set();
    this.onKeyDown = (e) => {
      if (e.target.closest && e.target.closest('input,select,textarea')) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { this.keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); }
    };
    this.onKeyUp = (e) => this.keys.delete(e.key.toLowerCase());
    addEventListener('keydown', this.onKeyDown); addEventListener('keyup', this.onKeyUp);
    addEventListener('blur', () => this.keys.clear());
    let last = null;
    el.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; });
    el.addEventListener('pointermove', e => {
      if (!last || !(e.buttons & 1)) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1]; last = [e.clientX, e.clientY];
      this.yaw -= dx * 0.005; this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - dy * 0.004));
    });
    addEventListener('pointerup', () => { last = null; });
    this.apply();
  }
  place(x, z, yaw) { this.x = x; this.z = z; if (yaw != null) this.yaw = yaw; this.pitch = 0; this.apply(); }
  update(dt) {
    const k = this.keys, turn = (k.has('q') ? 1 : 0) - (k.has('e') ? 1 : 0);
    this.yaw += turn * dt * 1.8;
    let f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    let s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    // left/right arrows turn (easier with one hand while the other holds the mouse)
    this.yaw += ((k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0)) * dt * 1.8;
    if (f || s) {
      const len = Math.hypot(f, s), sp = this.speed * (k.has('shift') ? 1.8 : 1) * dt / len;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const nx = this.x + (fx * f + rx * s) * sp, nz = this.z + (fz * f + rz * s) * sp;
      if (this.canMove(nx, this.z)) this.x = nx;
      if (this.canMove(this.x, nz)) this.z = nz;
    }
    this.apply();
  }
  apply() {
    const c = this.camera; c.position.set(this.x, this.eye, this.z);
    c.rotation.order = 'YXZ'; c.rotation.set(this.pitch, this.yaw, 0);
  }
}
export { THREE };
