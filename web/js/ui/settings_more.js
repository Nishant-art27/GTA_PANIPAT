// Lines of the settings dialog that belong to weather and light. ui/settings.js calls this with its own small helpers, so everything looks and works like the rest of the dialog.
const LIGHT = [['auto', 'Like the picture'], ['full', 'Full'], ['simple', 'Simple']], SHADOW = [['auto', 'Like the picture'], ['sharp', 'Sharp'], ['soft', 'Soft'], ['off', 'Off']];
export function weatherLines(ctx, { line, seg }) {
  const W = ctx.weather, Q = W?.quality; if (!W) return []; const many = b => { b.classList.add('many'); return b; };
  return [line('Weather', many(seg([['auto', 'By itself'], ...Object.entries(W.KINDS).map(([k, v]) => [k, v.label])], () => W.auto ? 'auto' : W.kind, v => W.set(v)))),
    line('Rain and lightning', seg([['full', 'Full'], ['calm', 'Calm'], ['off', 'Off']], () => W.effects, v => W.setEffects(v))),
    Q && line('Shadows', many(seg(SHADOW, () => Q.get('shadows'), v => Q.set('shadows', v)))), Q && line('Light', many(seg(LIGHT, () => Q.get('lighting'), v => Q.set('lighting', v)))), ...(ctx.modules.talk?.lines?.({ line, seg }) ?? []), ...(ctx.modules.radio?.lines?.({ line, seg }) ?? []), ...(ctx.modules.tune?.lines?.({ line, seg }) ?? []), ...(ctx.modules.gang?.lines?.({ line, seg }) ?? [])]; // the last ones: how people talk, city/talk.js, the radio, city/radio.js, and the music, game/sangeet.js
}
