// tools/frame_time.js   Used by tools/budget.sh (through tools/shot.mjs --eval, which sets window.__spots). Frame time at every place in three ways:
// row    = 40 frames one after the other and one wait for the graphics chip at the end, the best of five rows. This is what a frame costs.
// single = a wait for the chip after every frame, lower quartile of 30: the method until 24 Dec 2026, 17:45. The chip clocks down in the pauses, so it reads up to three times too high. Only there to compare with old lines.
// shown  = pictures per second that reach a 60 Hz screen while the app simply runs for 1.5 s, and the longest pause between two of them.
(async () => {
  const R = window.__ride, gl = R.renderer.getContext(), read = Object.getPrototypeOf(gl).readPixels, px = new Uint8Array(4), sync = () => read.call(gl, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), wait = ms => new Promise(r => setTimeout(r, ms)), out = [];
  for (const [n, x, z, h, y] of window.__spots) {
    R.teleport(x, z, h * Math.PI / 180, y ?? 0); await wait(500); for (let i = 0; i < 70 && !R.chunks.idle; i++) await wait(100); const late = !R.chunks.idle; await wait(400);
    window.__bench(20); const s = []; for (let i = 0; i < 30; i++) s.push(window.__bench(1)); s.sort((a, b) => a - b);
    const rows = []; gl.readPixels = () => {}; // __bench waits with this call after every frame, here it must not
    try { window.__bench(40); sync(); for (let k = 0; k < 5; k++) { const t = performance.now(); window.__bench(40); const script = performance.now() - t; sync(); rows.push([(performance.now() - t) / 40, script / 40]); } } finally { delete gl.readPixels; }
    rows.sort((a, b) => a[0] - b[0]); const r = R.renderer.info.render, draws = r.calls, tris = r.triangles;
    await wait(300); const T = []; await new Promise(done => { let skip = 6, t0 = 0; const f = t => { if (skip-- > 0) t0 = performance.now(); else T.push(t); if (performance.now() - t0 < 1500) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); }); // the first pictures after a row still carry the time of before it
    let gap = 0; for (let i = 1; i < T.length; i++) gap = Math.max(gap, T[i] - T[i - 1]);
    out.push([n, rows[0][0].toFixed(1), rows[0][1].toFixed(1), rows[4][0].toFixed(1), s[7].toFixed(1), ((T.length - 1) / (T.at(-1) - T[0]) * 1000).toFixed(0), gap.toFixed(0), draws, (tris / 1e6).toFixed(2), late ? 'tiles_late' : '-'].join(' '));
  }
  return 'ROWS ' + out.join(' ; ') + ' ;';
})()
