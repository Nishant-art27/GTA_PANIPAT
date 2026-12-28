// Infrastructure: electric poles and wires, high-voltage lines, the railway with its trains. Data: web/data/lights.pack (pipeline/build_lights.py). Street lamps: sky/streetlights.js.
export async function create(ctx) {
  const L = ctx.data.lights, out = { parts: [] }; if (!L) { console.info('infra: no lights.pack'); return out; }
  const part = async (name, file, cls) => { // one broken part must not take the others with it
    try { const m = await import(file); out[name] = new m[cls](ctx, L); out.parts.push(name); } catch (e) { (/Failed to fetch dynamically imported|error loading dynamically/i.test(e.message) ? console.info : console.error)(`infra ${name}:`, e.message, e.stack); }
  };
  await part('poles', './infra-poles.js', 'Poles'); await part('hv', './infra-hv.js', 'HighVoltage'); await part('rail', './infra-rail.js', 'Railway');
  out.update = dt => { const p = ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos; for (const n of out.parts) out[n].update?.(p, dt); };
  return out;
}
