// One set of physical constants for everything that moves (bike, walker, traffic, loose objects). Owned by the integrator.
export const G = 9.81;                                                    // m/s2
export const AIR = 1.2;                                                   // air density kg/m3
export const MU = { asphalt: 0.8, concrete: 0.7, paver: 0.65, dirt: 0.45 }; // dry, dusty tyre grip per ctx.ground surface
export const ROLL = { asphalt: 0.015, concrete: 0.017, paver: 0.02, dirt: 0.05 }; // rolling resistance coefficient
export const MASS = { bike: 270, scooter: 180, cycle: 90, person: 65, auto: 550, erickshaw: 500, hatch: 1000, sedan: 1100, suv: 1400, bigsuv: 2150, pickup: 1700, tractor: 2500, bus: 11000, truck: 14000 }; // kg incl. riders/load
/** ROAD.wet: 0 = dry, 1 = soaked. The weather writes it, grip follows at once for everything that asks mu(): steering, brakes and lean of all vehicles, and the brakes of the traffic */
export const ROAD = { wet: 0 };
export const WET = { asphalt: 0.30, concrete: 0.30, paver: 0.35, dirt: 0.40 }; // share of the grip that is gone on a soaked road (typical values, not measured here)
export const mu = s => (MU[s] ?? 0.45) * (1 - (WET[s] ?? 0.40) * ROAD.wet);
export const roll = s => ROLL[s] ?? 0.05;
/** steady lean angle of a two-wheeler: tan(lean) = v^2 / (r g) */
export const leanFor = (v, radius) => Math.atan((v * v) / (Math.max(radius, 0.5) * G));
/** fastest speed through a curve of this radius with a given share of the available grip */
export const cornerSpeed = (radius, surface, share = 1) => Math.sqrt(mu(surface) * share * G * radius);
/** shortest stopping distance */
export const stopDistance = (v, surface) => (v * v) / (2 * mu(surface) * G);
/** impulse (kg m/s) along the contact normal for two bodies, restitution e; vRel = closing speed > 0 */
export const impulse = (vRel, m1, m2, e = 0.15) => ((1 + e) * vRel) / (1 / m1 + 1 / m2);
