// Sign pictures on the GPU. Three texture arrays: C = every board within 600 m (128x32), B = the ~200 most visible ones (512x128), A = the ~24 right in front
// of the rider (1024x256). Painted in the workers, uploaded in small slices. A little table texture tells the shader which layer each board uses.
import * as THREE from 'three';
const T = { a: { w: 1024, h: 256, n: 7, layers: 24, half: false }, b: { w: 512, h: 128, n: 6, layers: 224, half: true }, c: { w: 128, h: 32, n: 5, layers: 2048, half: true } };
export class SignCache {
  /** shared = [from, to[: ids of boards that hang on many shops (market rows): one picture, many places */
  constructor(ctx, pool, shared = [0, 0]) {
    this.ctx = ctx; this.pool = pool; this.shared = shared; this.gl = ctx.renderer.getContext(); const gl = this.gl, max = gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS), low = ctx.settings.quality === 'low', ext = gl.getExtension('EXT_texture_filter_anisotropic'); this.t = {}; this.bytes = 0;
    for (const k in T) { const d = { ...T[k] }; d.layers = Math.min(max, low ? Math.ceil(d.layers / 2) : d.layers); const tex = gl.createTexture(); ctx.renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, d.n, d.half ? gl.RGB5_A1 : gl.SRGB8_ALPHA8, d.w, d.h, d.layers);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (ext) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, k === 'c' ? 4 : 8);
      d.tex = new THREE.ExternalTexture(tex); d.free = Array.from({ length: d.layers }, (_, i) => d.layers - 1 - i); d.of = new Map(); this.t[k] = d; let s = 0; for (let l = 0, w = d.w, h = d.h; l < d.n; l++, w >>= 1, h = Math.max(1, h >> 1)) s += w * h; this.bytes += s * d.layers * (d.half ? 2 : 4); }
    this.table = new Uint8Array(128 * 128 * 4); this.slots = new THREE.DataTexture(this.table, 128, 128, THREE.RGBAFormat); this.slots.minFilter = this.slots.magFilter = THREE.NearestFilter; this.slots.needsUpdate = true;
    this.signs = new Map(); this.queue = []; this.clock = 0; this.busy = { a: 0, b: 0 }; this.want = { a: [], b: [] }; this.waiters = []; this.stats = { painted: 0, uploads: 0, maxMs: 0 };
    this.uniforms = { uSignA: { value: this.t.a.tex }, uSignB: { value: this.t.b.tex }, uSignC: { value: this.t.c.tex }, uSlots: { value: this.slots } };
  }
  /** list = Float32Array [id,x,y,z,nx,nz,w,h (negative: readable from both sides)]*. Resolves when the small pictures are on the GPU. */
  async add(list, key, specs) {
    const need = [], [s0, s1] = this.shared; for (let i = 0; i < list.length; i += 8) { const id = list[i], many = id >= s0 && id < s1; let s = this.signs.get(id); if (!s) this.signs.set(id, s = { id, refs: new Map() }); const at = s.refs.get(key); at ? at.push(i) : s.refs.set(key, [list, i]); if (many && s.look) continue; const look = JSON.stringify(specs[i / 8]); if (s.look !== look) { s.look = look; for (const k of ['a', 'b']) this.#release(k, id); need.push(id); } } // new, or renamed in edit mode
    const parts = []; for (let i = 0; i < need.length; i += 24) parts.push(this.#paint('c', need.slice(i, i + 24))); await Promise.all(parts);
  }
  remove(list, key) { for (let i = 0; i < list.length; i += 8) { const s = this.signs.get(list[i]); if (!s) continue; s.refs.delete(key); if (!s.refs.size) this.forget(s.id); } }
  forget(id) { for (const k in this.t) this.#release(k, id); this.signs.delete(id); }
  #release(k, id) { const d = this.t[k], l = d.of.get(id); if (l === undefined) return; d.of.delete(id); d.free.push(l); this.#mark(id); }
  #mark(id) { const o = id * 4, a = this.t.a.of.get(id) ?? -1, b = this.t.b.of.get(id) ?? -1, c = (this.t.c.of.get(id) ?? -1) + 1; this.table[o] = c & 255; this.table[o + 1] = c >> 8; this.table[o + 2] = b + 1; this.table[o + 3] = a + 1; this.dirty = true; }
  async #paint(tier, ids) { const sm = this.ctx.params.get('sm') || ''; if (sm.includes('no' + tier)) return;
    const d = this.t[tier], live = ids.map(id => this.signs.get(id)); if (live.some(s => !s)) { ids = ids.filter((_, i) => live[i]); if (!ids.length) return; } const looks = ids.map(id => this.signs.get(id).look), r = await this.pool.run({ t: 'paint', tier, specs: looks.map(l => JSON.parse(l)), half: d.half }, tier === 'c' ? 1 : 0); if (!r?.len) return; this.stats.painted += ids.length;
    await Promise.all(ids.map((id, i) => new Promise(ok => { this.queue.push({ tier, id, look: looks[i], data: r.buf, at: i * r.len, ok }); })));
  }
  #upload(q) {
    const d = this.t[q.tier], gl = this.gl, st = this.ctx.renderer.state; if (this.signs.get(q.id)?.look !== q.look) return q.ok(); let l = d.of.get(q.id); if (l === undefined) { l = d.free.pop(); if (l === undefined) return q.ok(); d.of.set(q.id, l); }
    st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D_ARRAY, d.tex.sourceTexture); st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 1); let o = q.at; const type = d.half ? gl.UNSIGNED_SHORT_5_5_5_1 : gl.UNSIGNED_BYTE;
    for (let v = 0, w = d.w, h = d.h; v < d.n; v++) { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, v, 0, 0, l, w, h, 1, gl.RGBA, type, q.data, o); o += w * h * (d.half ? 1 : 4); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } this.#mark(q.id); this.stats.uploads++; q.ok();
  }
  /** per frame: a few uploads, and four times a second decide which boards deserve the sharp pictures */
  update(dt, cam, vel, loading) {
    const t0 = performance.now(), budget = loading ? 12 : 0.9; while (this.queue.length) { let k = 0; if (!loading) for (let i = 1; i < Math.min(8, this.queue.length); i++) if (this.queue[i].tier < this.queue[k].tier) k = i; this.#upload(this.queue.splice(k, 1)[0]); if (performance.now() - t0 > budget) break; }
    if (this.dirty) { this.dirty = false; this.slots.needsUpdate = true; } this.clock -= dt; if (this.clock <= 0) { this.clock = .2; this.#choose(cam, vel); } const ms = performance.now() - t0; if (!loading && ms > this.stats.maxMs) this.stats.maxMs = ms;
  }
  #choose(cam, vel) {
    const p = cam.position, e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], L = []; const ax = p.x + vel.x * .9, az = p.z + vel.z * .9;
    // the place that shows a board best decides how sharp its picture has to be
    for (const s of this.signs.values()) { if (!this.t.c.of.has(s.id)) continue; s.v = 0; for (const at of s.refs.values()) { const q = at[0]; for (let j = 1; j < at.length; j++) { const i = at[j], dx = q[i + 1] - p.x, dz = q[i + 3] - p.z; if (dx > 180 || dx < -180 || dz > 180 || dz < -180) continue; const d1 = Math.hypot(dx, dz), d = Math.max(1.5, Math.min(d1, Math.hypot(q[i + 1] - ax, q[i + 3] - az)) + Math.abs(q[i + 2] - p.y) * .3); if (d > 170) continue; const face = -(dx * q[i + 4] + dz * q[i + 5]) / (d1 || 1); if (q[i + 7] > 0 && face < -.05) continue; const front = (dx * fx + dz * fz) / (d1 || 1), v = Math.sqrt(q[i + 6] * Math.abs(q[i + 7])) * (.35 + .65 * Math.abs(face)) * (front > -.2 ? 1 : .35) / d; if (v > s.v) { s.v = v; s.d = d; } } } if (s.v > 0) L.push(s); }
    L.sort((a, b) => b.v - a.v); this.#tier('b', L.slice(0, this.t.b.layers - 6), 3, 4); this.#tier('a', L.filter(s => s.d < 34).slice(0, this.t.a.layers - 2), 2, 1);
  }
  #tier(k, L, parallel, batch) { // evict what is no longer wanted only when room is needed
    const d = this.t[k], want = new Set(L.map(s => s.id)), miss = L.filter(s => !d.of.has(s.id) && !(s.p ??= {})[k]); if (!miss.length) return; let room = d.free.length - (this.busy[k] || 0) * batch; if (room < miss.length) for (const id of [...d.of.keys()]) if (!want.has(id)) { this.#release(k, id); if (++room >= miss.length) break; }
    for (let i = 0; i < miss.length && this.busy[k] < parallel && room > 0; i += batch) { const g = miss.slice(i, i + batch); room -= g.length; this.busy[k]++; for (const s of g) s.p[k] = 1; this.#paint(k, g.map(s => s.id)).finally(() => { this.busy[k]--; for (const s of g) s.p[k] = 0; }); }
  }
}
