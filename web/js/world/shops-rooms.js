// Pictures for the inside of the shops on the GPU: one 512x512 layer (16 bit, sRGB by hand in the shader) per kind of room, painted by the workers at start.
import * as THREE from 'three';
import { ROOMS } from './shops-geom.js';
export async function createRooms(ctx, pool) {
  const n = ROOMS.length, S = 512, LV = 9, r = ctx.renderer, st = r.state, gl = r.getContext(), tex = gl.createTexture(), T = gl.TEXTURE_2D_ARRAY, ext = gl.getExtension('EXT_texture_filter_anisotropic'); st.bindTexture(T, tex); gl.texStorage3D(T, LV, gl.RGB5_A1, S, S, n);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (ext) gl.texParameterf(T, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  const put = (i, px) => { st.activeTexture(gl.TEXTURE0); st.bindTexture(T, tex); st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 1); let o = 0; for (let v = 0, s = S; v < LV; v++, s >>= 1) { gl.texSubImage3D(T, v, 0, 0, i, s, s, 1, gl.RGBA, gl.UNSIGNED_SHORT_5_5_5_1, px, o); o += s * s; } };
  await Promise.all(ROOMS.map((name, i) => pool.run({ t: 'room', name }, 5).then(q => { if (q?.px) put(i, q.px); }))); return { texture: new THREE.ExternalTexture(tex), bytes: S * S * 2 * n * 4 / 3 };
}
