// Sizes as they appear on cards, on the tape and in edit mode: value in metres and feet, then in plain words where the number comes from.
import { h } from './dom.js';
import { metres, feet, gaj, source } from './sizes.js';
/** Little tag "naapa hua (aapne)" ... "andaaza"; hover shows the English sentence */
export const sourceTag = k => { const [own, en, sure] = source(k); return h('span', { class: 'src s' + sure, title: en }, own); };
export const row = (label, value, src, note) => h('div', null, h('dt', null, label), h('dd', null, h('b', null, value), note && h('span', null, note), src && sourceTag(src)));
const list = (...rows) => h('dl', { class: 'sizes' }, rows);
const cross = (a, b) => [`${metres(a)} x ${metres(b)}`, `${feet(a)} x ${feet(b)}, ${gaj(a * b)}`];
export const sizeLines = {
  /** s from laneSize() */
  lane: s => s && list(row('Length', metres(s.len), 'map', s.parts > 1 ? `${feet(s.len)}, corner to corner. End to end ${metres(s.whole)}` : feet(s.len)), row('Width', metres(s.w), s.wsrc, feet(s.w)), s.gap > 0 ? row('Wall to wall', metres(s.gap), s.wsrc === 'owner' ? 'owner' : s.wsrc === 'image' ? 'image' : 'footprint', feet(s.gap)) : null),
  /** s from shopSize(), b = buildingSize() of the building it is in */
  shop: (s, b) => (s || b) && list(s && (s.wd && s.dp ? row('Front x depth', cross(s.wd, s.dp)[0], s.src, cross(s.wd, s.dp)[1]) : s.wd ? row('Front', metres(s.wd), s.src, feet(s.wd)) : s.dp ? row('Depth', metres(s.dp), s.src, feet(s.dp)) : null), b && row('Building height', metres(b.h), b.hsrc || 'floors', `${b.floors || 1} ${b.floors > 1 ? 'floors' : 'floor'}`)),
  building: b => b && list(row('Front x depth', cross(b.wd, b.dp)[0], b.src, cross(b.wd, b.dp)[1]), row('Height', metres(b.h), b.hsrc || 'floors', `${feet(b.h)}, ${b.floors || 1} ${b.floors > 1 ? 'floors' : 'floor'}`)),
};
