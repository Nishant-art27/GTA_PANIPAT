// Every kind of vehicle on the road: size, weight, power, where it may go and how fast. Shared by the driving code, the renderer and the model builder (bake/).
import { CARS } from './carspec.js';
// len w h in metres (h with rider), wb = wheelbase, zf = front axle in model space (the model faces -z, z = 0 is the middle, y = 0 the road)
// g = group: 0 slow and small (galis), 1 two-wheelers, 2 car-sized, 3 big.  kg = weight with load, kw = engine, a = strongest pull m/s2, b = normal braking, be = emergency braking,
// r = turning radius, side = cornering m/s2 a normal driver accepts, cat = column of the speed table
const T = (name, len, w, h, wb, zf, g, cat, kg, kw, a, b, be, r, side, x = {}) => ({ name, len, w, h, wb, zf, g, cat, kg, kw, a, b, be, r, side, two: false, horn: 'horn_car', keep: 0.5, cda: w * h * 0.32, ...x });
export const TYPES = [
  ...Object.values(CARS).filter(c => !c.other).map(c => T(c.name, c.L, c.W, c.H, c.wb, c.zf, 2, 'car', c.kg + 130, c.kw, c.kg > 1700 ? 2.1 : 2.4, 2.6, 6.8, c.L > 4.6 ? 5.6 : c.L > 4.2 ? 5.2 : 4.8, c.H > 1.75 ? 2.3 : 2.8, { car: true, label: c.label, share: c.share })),
  T('erick',   2.80, 1.02, 1.80, 2.05, -1.06, 0, 'rick', 620,  1.2, 0.8, 1.8, 4.0, 2.4, 1.6, { horn: 'horn_rickshaw', keep: 0.95 }),
  T('auto',    2.66, 1.32, 1.72, 1.98, -1.05, 2, 'auto', 580,  6.0, 1.3, 2.3, 4.8, 2.6, 1.9, { horn: 'horn_rickshaw', keep: 0.85 }),
  T('bike',    2.04, 0.76, 1.68, 1.27, -0.66, 1, 'two',  205,  6.5, 2.4, 2.8, 6.0, 2.4, 3.0, { two: true, horn: 'horn_bike', keep: 0.75 }),
  T('bike2',   2.04, 0.80, 1.70, 1.27, -0.66, 1, 'two',  270,  6.5, 1.9, 2.6, 5.6, 2.4, 2.6, { two: true, horn: 'horn_bike', keep: 0.75 }),
  T('scooter', 1.86, 0.72, 1.62, 1.27, -0.65, 1, 'two',  180,  5.8, 2.0, 2.7, 5.6, 2.2, 2.7, { two: true, horn: 'horn_bike', keep: 0.8 }),
  T('scooter2',1.86, 0.74, 1.66, 1.27, -0.65, 1, 'two',  245,  5.8, 1.7, 2.5, 5.2, 2.2, 2.4, { two: true, horn: 'horn_bike', keep: 0.8 }),
  T('cycle',   1.84, 0.62, 1.70, 1.08, -0.56, 0, 'cycle', 85,  0.12, 0.7, 1.8, 3.6, 1.8, 1.8, { two: true, horn: 'bell_bicycle', keep: 1 }),
  T('crick',   2.46, 1.12, 1.72, 1.62, -0.92, 0, 'cycle', 230, 0.15, 0.4, 1.4, 2.8, 2.2, 1.2, { horn: 'bell_bicycle', keep: 1 }),
  T('truck',   8.60, 2.44, 3.30, 4.80, -2.95, 3, 'truck', 18000, 134, 0.8, 1.9, 5.0, 9.5, 1.6, { horn: 'horn_truck', keep: 0.65 }),
  T('tractor', 3.30, 1.75, 2.25, 1.95, -1.25, 3, 'tractor', 5200, 33, 0.7, 1.6, 3.4, 4.6, 1.3, { horn: 'horn_truck', keep: 0.85, tail: 6.42, tow: { len: 3.60, w: 2.06, h: 2.3, hitch: 1.72, eye: 2.90, axle: 0.35, cn: 4 } }),
  T('pickup',  4.70, 1.70, 1.96, 2.92, -1.55, 2, 'pickup', 2400, 52, 1.5, 2.4, 5.8, 5.6, 2.1, { keep: 0.6 }),
  T('bus',    10.70, 2.52, 3.16, 5.60, -2.75, 3, 'bus', 13500, 120, 0.9, 2.0, 5.2, 10.0, 1.6, { horn: 'horn_bus', keep: 0.65 }),
  T('gaadi',   4.72, 1.84, 1.89, 2.80, -1.46, 2, 'car', 2280, 165, 2.9, 2.8, 7.4, 5.6, 2.4, { car: true, label: 'KAALI GAADI', share: 0, own: true }), // only where somebody puts one (game/ghadi.js). 1.84 = without the lips over its wheels (1.90): the widest car of the traffic stays the Fortuner, for which the lanes are checked
  T('van',     3.675, 1.475, 1.825, 2.35, -1.1375, 2, 'auto', 1500, 54, 1.7, 2.4, 6.0, 4.4, 2.2, { keep: 0.7, label: 'SCHOOL VAN' }),
];
export const TID = Object.fromEntries(TYPES.map((t, i) => [t.name, i]));
// tail = from the middle of the vehicle to its very end (with trailer). cn circles of radius cr stand in for the body when others look for space
// Big ones have four small circles more, in the corners (body = circles without the trailer, rr = radius of each circle, trailer included).
// tow: trailer behind it. hitch = behind the middle of the tractor, eye / axle = drawbar eye before / axle behind the middle of the trailer bed
TYPES.forEach((t, i) => {
  t.id = i; t.hw = t.w / 2; t.tail ??= t.len / 2; t.cr = t.hw; t.cn = Math.max(2, Math.ceil((t.len - t.w) / (t.hw * 1.35)) + 1); t.corner = t.g === 3 && !t.tow ? 0.5 : 0; t.body = t.cn + (t.corner ? 4 : 0); t.rr = [...Array(t.cn).fill(t.cr), ...Array(t.body - t.cn).fill(t.corner), ...Array(t.tow?.cn ?? 0).fill((t.tow?.w ?? 0) / 2)]; t.slow = ['rick', 'cycle', 'tractor'].includes(t.cat); t.small = t.g < 2;
  t.s0 = t.two ? 0.9 : t.g === 3 ? 1.9 : 1.4; t.head = t.two ? 0.75 : t.g === 3 ? 1.35 : 0.95; // space and time kept to the one in front
});

// Who drives where. rank: how important the road is (also decides who gets the way at a crossing).
export const RANK = { motorway: 7, motorway_link: 6, trunk: 6, trunk_link: 5, primary: 5, primary_link: 5, secondary: 4, secondary_link: 4, tertiary: 3, tertiary_link: 3, unclassified: 2, road: 2, residential: 1, living_street: 1, service: 1, track: 0 };
// Usual speed in km/h on a clear stretch. Every driver multiplies it with an own temper (0.84 relaxed .. 1.20 in a hurry). The elevated highway: cars 70-100, trucks 45-65, buses 60-75;
// GT Road at ground level 25-45, city roads 25-50, sector roads 25-40, galis 8-20
const V = { car:   { motorway: 84, motorway_link: 46, trunk: 40, trunk_link: 32, primary: 39, primary_link: 30, secondary: 37, secondary_link: 28, tertiary: 32, tertiary_link: 26, unclassified: 26, road: 26, residential: 14, living_street: 11, service: 12, track: 13 } };
const as = (f, cap) => Object.fromEntries(Object.entries(V.car).map(([k, v]) => [k, Math.min(cap, v * f)]));
V.two = { ...as(1.02, 58), motorway: 60, residential: 17, living_street: 14, service: 15, track: 16 }; V.truck = { ...as(0.78, 55), motorway: 55 }; V.bus = { ...as(0.86, 67), motorway: 67 }; V.pickup = { ...as(0.88, 66), motorway: 66 };
V.auto = { ...as(0.74, 40), motorway: 42, residential: 13 }; V.rick = { ...as(0.62, 22), residential: 13, living_street: 11, service: 11 }; V.tractor = { ...as(0.52, 20), residential: 9 }; V.cycle = { ...as(0.38, 12.5), residential: 10.5, living_street: 9, service: 10, track: 9 };
export const wish = (t, e) => (V[t.cat][e.cls] ?? 20) / 3.6;
/** elevated decks and ramps of the bigger roads are driven faster than the street below */
export const fast = (t, e) => e.elev && e.bridge && (e.cls === 'trunk' || e.cls === 'primary') ? { car: 1.45, two: 1.25, truck: 1.35, bus: 1.35, pickup: 1.35 }[t.cat] ?? 1 : 1;
// vehicles per kilometre: one-way roads in total, two-way roads per direction (busy daytime)
export const DENSITY = { motorway: 24, motorway_link: 9, trunk: 44, trunk_link: 14, primary: 34, primary_link: 10, secondary: 27, secondary_link: 10, tertiary: 15, tertiary_link: 8, unclassified: 6.5, road: 5, residential: 2.0, living_street: 1.6, service: 0.7, track: 0.35 };
// share of each kind of vehicle by road rank (0 track .. 7 motorway); 'car' is split over the models by their share on the road
const MIX = {
  7: { car: 58, truck: 17, bus: 5, pickup: 9, bike: 7, bike2: 3, van: 1 },
  6: { bike: 18, bike2: 9, scooter: 7, scooter2: 3, erick: 14, auto: 8, car: 32, pickup: 5, truck: 4, bus: 3.5, tractor: 2.5, cycle: 2, van: 1.5, crick: 0.5 },
  5: { bike: 19, bike2: 9, scooter: 9, scooter2: 4, erick: 15, auto: 7, car: 28, pickup: 5, truck: 3, bus: 2.5, tractor: 2.5, cycle: 3, van: 2, crick: 1.5 },
  4: { bike: 20, bike2: 10, scooter: 10, scooter2: 5, erick: 16, auto: 6, car: 25, pickup: 5, truck: 2, bus: 1.5, tractor: 3, cycle: 4, van: 2, crick: 2 },
  3: { bike: 21, bike2: 11, scooter: 11, scooter2: 6, erick: 15, auto: 4, car: 22, pickup: 4, truck: 1, bus: 0.6, tractor: 3, cycle: 6, van: 1.8, crick: 2 },
  2: { bike: 24, bike2: 12, scooter: 12, scooter2: 6, erick: 13, auto: 2, car: 16, pickup: 3, truck: 0.3, tractor: 4, cycle: 8, van: 1.4, crick: 2 },
  1: { bike: 27, bike2: 11, scooter: 19, scooter2: 9, erick: 12, auto: 1, car: 10, pickup: 1, cycle: 12, van: 0.8, crick: 3 },
  0: { bike: 40, bike2: 15, cycle: 18, tractor: 22, scooter: 5 },
};
/** has(name) -> is there a model for it? */
export function mixes(has = () => true) {
  const cars = TYPES.filter(t => t.car && has(t.name)), sum = cars.reduce((a, t) => a + t.share, 0) || 1;
  return Object.entries(MIX).sort((a, b) => a[0] - b[0]).map(([rk, m]) => { const w = new Float64Array(TYPES.length); for (const k in m) if (k === 'car') for (const t of cars) w[t.id] = m[k] * t.share / sum * (rk < 2 && t.len > 4.4 ? 0.4 : 1); else if (has(k)) w[TID[k]] = m[k]; return w; });
}
export const MIXES = mixes();
/** more or fewer of this kind at this hour (estimated, no count exists): lorries roll at night, cycles go with the shifts of the mills, school vans in the morning and after noon, rickshaws and buses sleep */
export function atHour(t, h) {
  if (h === undefined) return 1; const night = h >= 22 || h < 5, on = (a, b) => h >= a && h < b;
  switch (t.name) {
    case 'truck': return night ? 2.4 : on(7, 21) ? 0.8 : 1.4; case 'bus': return on(5.5, 21.5) ? 1 : 0.3; case 'van': return on(6.7, 8.8) || on(13, 15) ? 2.2 : night ? 0.1 : 0.5; case 'cycle': return on(7, 9.5) || on(17, 20.5) ? 1.6 : night ? 0.4 : 0.9;
    case 'erick': case 'auto': return night ? 0.35 : 1; case 'crick': return on(6, 21) ? 1 : 0.1; case 'pickup': return on(4, 9) ? 1.6 : 1; case 'tractor': return on(6, 21) ? 1 : 0.5; default: return 1;
  }
}
