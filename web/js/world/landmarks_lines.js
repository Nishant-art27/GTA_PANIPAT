// The lines of the railway station and the halls of the two bus stands: only numbers, so that the builders (landmarks_station.js, landmarks_newbus.js, in the worker) and the people who walk there (city/adda.js) use the same ones. No import in here.
// Platform outlines: OSM, W = west edge, E = east edge as [x, z]. PY = height of the platforms, DECK = floor of the foot bridge. HALL = new bus stand in Sewah, OLD = old bus stand: middle, direction, half width, half length.
export const PY = 1.14, DECK = 6.7;
export const P1W = [[-579.6, 172.6], [-587.4, -59.7], [-598.3, -378.6]], P1E = [[-574.1, 172.4], [-578.6, 40.6], [-575.8, 39.8], [-577.0, 2.1], [-578.6, -57.2], [-578.9, -59.9], [-592.8, -378.8]];
export const P2W = [[-594.4, 366.8], [-596.1, 331], [-607.5, -51.6], [-608.6, -86], [-609, -109.9], [-608.2, -138.7], [-604.8, -198.3]], P2E = [[-582.8, 366.7], [-595.9, -52.2], [-600.5, -198.3]];
export const P4W = [[-609, 368.5], [-611.3, 330.7], [-623.2, -51.4], [-624.1, -78.1], [-624.6, -118.3], [-623.2, -154.7], [-620.9, -198.6]], P4E = [[-603.2, 368.1], [-616, -51.4], [-617, -85.8], [-617.8, -118.5], [-616.5, -158.6], [-613.9, -198.6]];
export const HALL = { x: 1108.25, z: 5362.85, a: 0.012, w: 12.95, l: 45.75, f: 0.2, h: 5, t: 5.5 }, OLD = { x: -36.3, z: -877.6, a: -Math.atan2(3.9, 57.4), w: 28.6, l: 13.3, f: 0.25 };
/** x of a line at this z */
export const xAt = (l, z) => { const s = l[0][1] < l[l.length - 1][1] ? l : [...l].reverse(); if (z <= s[0][1]) return s[0][0]; for (let i = 0; i + 1 < s.length; i++) if (z <= s[i + 1][1]) return s[i][0] + (s[i + 1][0] - s[i][0]) * (z - s[i][1]) / (s[i + 1][1] - s[i][1]); return s[s.length - 1][0]; };
/** where the benches and columns of the platforms stand */
export const c1 = z => xAt([[-583.9 - 2.45, -110], [-583.9 + 1.2, 0], [-576.8, 172]], z), c2 = z => (xAt(P2W, z) + xAt(P2E, z)) / 2, c4 = z => (xAt(P4W, z) + xAt(P4E, z)) / 2;
