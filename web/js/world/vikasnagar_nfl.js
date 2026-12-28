// National Fertilizers Limited, Panipat: the skyline west of Vikas Nagar.
// Positions and heights were measured in several satellite pictures (2017-2025) by their lean and shadows; the look of walls is our own drawing.
// Everything is merged: one opaque material with procedural sheet / window / pipe / steel-frame patterns, one see-through lattice, one mesh of lamps, one of steam.
// No import of three on purpose (ctx.THREE is used): the pipeline reads HALLS and friends from here to write pipeline/vikas_nfl.json.

// ---------------------------------------------------------------------------------------------------------------- measured layout
// colours (sRGB)
const C = { cream: '#d6cbb2', cream2: '#c6bba2', white: '#d9d6cc', conc: '#a8a294', concD: '#8b867a', concL: '#bdb6a6', roof: '#96948a', roofD: '#7c776b', steel: '#868983', steelD: '#5f635f', blue: '#4d6793', blueL: '#6f9db5', blueG: '#7b909f', sky: '#8fb0c4', tan: '#b39a78', green: '#5d8069', greenD: '#46564c', silver: '#a9aca8' };
const K = { conc: 0, sheet: 1, win: 2, tank: 3, pipes: 4, louvre: 5, coal: 6, glass: 7, frame: 8, water: 9, gallery: 10, plain: 11 };
/** Boxes. r = roof outline as seen in the measuring picture (that picture leans, so it is moved back by the height), g = outline on the ground. h = top, y0 = underside.
 *  far: also in the cheap version. t: 'gable' (e = eaves, ax = ridge along x or z) | 'saw'. gl: lamp light on the walls at night 0..9 */
export const HALLS = [
  // old captive power house (its boilers are gone, the turbine hall and the bunker bay stand)
  { n: 'turbine hall', r: [-962, 3224.5, -946.5, 3286], h: 18.5, w: C.cream2, c: C.roof, k: K.win, far: 1, gl: 4 }, { g: [-963.5, 3241, -957.2, 3289], h: 13.5, w: C.cream2, c: C.roof, k: K.win, gl: 3 }, { g: [-942, 3230, -934.6, 3289], h: 14, w: C.conc, c: C.roofD, far: 1 },
  { n: 'bunker bay', r: [-942.5, 3221, -930.5, 3272.5], h: 30, w: C.concL, c: C.roofD, k: K.win, far: 1, gl: 3 }, { r: [-941.5, 3274, -930.5, 3281.5], h: 33, w: C.cream2, c: C.roof, k: K.sheet, far: 1, gl: 3 },
  // coal fired steam plant: bunker bay, three boilers, precipitators
  { n: 'SGP bunker bay', r: [-939, 3326, -929.5, 3398], h: 33, w: C.concL, c: C.roof, k: K.win, far: 1, gl: 5 }, { g: [-921, 3333, -899, 3402], h: 9, w: C.steelD, c: C.steelD, k: K.frame, far: 1, gl: 4 },
  ...[3337, 3361, 3384.5].flatMap(z => [{ n: 'boiler', g: [-920.8, z, -906, z + 14], h: 31.5, w: C.steel, c: C.steel, k: K.frame, far: 1, gl: 7 }, { g: [-906, z + 1.5, -897.5, z + 12.5], h: 21, w: C.steel, c: C.steel, k: K.frame, far: 1, gl: 6 }]),
  ...[3334, 3358, 3382].flatMap(z => [{ n: 'precipitator', g: [-893.5, z, -874.5, z + 16], y0: 5, h: 12.5, w: C.silver, c: C.roof, k: K.sheet, far: 1, gl: 4, legs: 1 }]),
  ...[3333.5, 3357.5, 3380.5].flatMap(z => [{ n: 'precipitator', g: [-838, z, -822, z + 14.5], y0: 6, h: 17.5, w: C.silver, c: C.roof, k: K.sheet, far: 1, gl: 5, legs: 1 }]),
  { r: [-949, 3343, -944.5, 3380], h: 14, w: C.concL, c: C.concL, far: 1, gl: 3 }, { r: [-950, 3315, -942, 3323], h: 5, w: C.concL, c: '#47617a', k: K.sheet },
  { r: [-881, 3403, -869, 3418], h: 7, w: C.cream2, c: C.roof, k: K.win }, { r: [-868, 3403, -855.5, 3418], h: 6.5, w: C.cream2, c: C.roof, k: K.win }, { r: [-853.5, 3404, -840.5, 3418], h: 6.5, w: C.cream2, c: '#33503a', ct: K.water }, { r: [-919, 3404, -907, 3412], h: 4, w: C.concL, c: C.concL },
  // conveyor transfer towers
  { n: 'transfer tower', r: [-802, 3274, -797, 3284], h: 17, w: C.blue, c: C.blue, k: K.sheet, far: 1, gl: 4 }, { r: [-797, 3275, -787, 3283.5], h: 16.5, w: C.blueG, c: C.roof, k: K.sheet, far: 1, gl: 4 }, { r: [-787, 3273.5, -781, 3283], h: 17, w: C.blue, c: C.blue, k: K.sheet, far: 1, gl: 4 },
  { r: [-688, 3271.5, -679, 3278], h: 8.5, w: '#5b86b3', c: '#5b86b3', k: K.sheet, far: 1, gl: 4 }, { r: [-684, 3304, -677.5, 3311], h: 8, w: '#5b86b3', c: '#5b86b3', k: K.sheet, gl: 4 },
  { n: 'transfer tower', r: [-939, 3308, -929.5, 3317], h: 34, w: C.cream2, c: C.cream, k: K.sheet, far: 1, gl: 5 }, { r: [-936, 3316.5, -931, 3324], h: 35, y0: 30, w: C.cream2, c: C.concL, k: K.sheet },
  { r: [-793.5, 3304, -786, 3315], h: 13.5, w: C.cream, c: C.cream, k: K.sheet, far: 1, gl: 4 }, { r: [-799, 3307, -793.5, 3316], h: 6, w: C.blue, c: C.blue, k: K.sheet }, { r: [-698, 3307, -691, 3313], h: 6, w: C.cream, c: C.cream, k: K.sheet },
  { n: 'transfer tower', r: [-671, 3308, -661.5, 3318], h: 14, w: C.cream, c: C.cream, k: K.sheet, far: 1, gl: 5 }, { n: 'transfer tower', r: [-666.5, 3461, -658, 3469], h: 13, w: C.cream, c: '#5b86b3', k: K.sheet, far: 1, gl: 5 },
  // small sheds in and around the coal yard
  ...[[-651, 3453, -645.5, 3458.5, 3.5], [-573, 3389.5, -567.5, 3395.5, 4], [-569.5, 3452, -564, 3458, 4], [-569, 3477.5, -563.5, 3484, 4], [-559, 3465, -553, 3478, 4], [-684, 3360, -680, 3365, 3], [-693, 3512, -688, 3523, 4], [-682, 3512, -674, 3522, 4.5], [-667, 3510, -657, 3521, 5]].map(a => ({ r: a.slice(0, 4), h: a[4], w: C.cream2, c: C.concL, k: K.win, slab: 1 })),
  // cooling water area
  { r: [-883, 3465, -869, 3494.5], h: 6.5, w: C.cream2, c: C.roof, k: K.win }, { r: [-891, 3477, -883, 3494.5], h: 6, w: C.cream2, c: C.roof, k: K.win }, { r: [-882.5, 3501, -869, 3514.5], h: 6, w: C.cream2, c: C.roof, k: K.win },
  { r: [-896, 3506, -887, 3529], h: 5, w: C.concD, c: '#3a4a38', ct: K.water }, { r: [-884, 3520, -877.5, 3529], h: 4, w: C.concD, c: '#33503a', ct: K.water }, { n: 'pump house', r: [-850, 3495, -834.5, 3538.5], h: 12, e: 10.5, t: 'gable', ax: 'z', w: C.cream2, c: '#a9a495', k: K.win, far: 1, gl: 4 }, { r: [-851, 3441, -835, 3452.5], h: 7, w: C.cream2, c: C.roof, k: K.win },
  { r: [-894, 3600, -885, 3612], h: 6, w: C.conc, c: '#7d7a74', k: K.win }, { r: [-874, 3606, -867, 3616], h: 5, w: C.conc, c: C.roof }, { r: [-777, 3579, -747.5, 3629.5], h: 3.5, w: C.conc, c: '#a19c8f', far: 1 }, { r: [-787, 3587, -777, 3600], h: 5, w: C.cream2, c: C.roof, k: K.win },
  { r: [-849.5, 3646, -818.5, 3655.5], h: 5.5, w: C.cream2, c: '#8a877d', k: K.win }, { r: [-849.5, 3640.5, -824, 3646], h: 4.5, w: C.cream2, c: C.roof }, { r: [-816.5, 3649.5, -800, 3660], h: 5, w: C.cream, c: C.cream, k: K.sheet }, { r: [-816, 3641.5, -801, 3649.5], h: 4, w: C.concL, c: C.roof },
  { r: [-775, 3643, -746.5, 3650.5], h: 4, w: C.cream, c: C.cream, k: K.sheet }, { r: [-767, 3634.5, -746.5, 3643], h: 4, w: C.cream, c: C.cream, k: K.sheet }, { r: [-814, 3602, -807, 3611], h: 5, w: C.cream2, c: C.roof }, { r: [-831, 3621, -819, 3628], h: 5, w: C.cream2, c: C.roof }, { r: [-875, 3646, -868.5, 3650.5], h: 9, w: C.sky, c: C.sky, k: K.sheet },
  // sulphur / bentonite area, nearest to the colony
  { n: 'sulphur plant tower', r: [-634, 3591, -619.5, 3612], h: 17, w: '#cbbd94', c: '#b3a67f', k: K.sheet, far: 1, gl: 5 }, { r: [-624, 3574, -594.5, 3591], h: 8, e: 6.5, t: 'gable', ax: 'x', w: '#a2aaa8', c: '#74899a', k: K.sheet, far: 1, gl: 4 }, { n: 'big shed', r: [-613, 3593.5, -577.5, 3635], h: 8, e: 6.6, t: 'gable', ax: 'z', w: '#a9aeac', c: '#8d969d', k: K.sheet, far: 1, gl: 4 },
  { r: [-619.5, 3613, -613, 3630], h: 9, w: C.cream2, c: '#c2b48e', k: K.sheet, gl: 4 }, { r: [-621.5, 3633, -608.5, 3654], h: 8.5, w: C.cream2, c: '#8b8c88', k: K.win, far: 1, gl: 4 }, { r: [-666, 3599, -646, 3612], h: 5, w: C.concL, c: C.concL, k: K.win }, { r: [-659, 3622, -648.5, 3635], h: 5, w: C.concL, c: C.concL, k: K.win }, { r: [-672, 3589, -667, 3599], h: 4, w: C.concL, c: C.concL }, { r: [-585.5, 3564, -581, 3571], h: 4, w: C.concL, c: C.concL }, { r: [-635, 3575, -630.5, 3581], h: 5, w: C.concL, c: C.concL },
  { n: 'blue shed', r: [-601, 3677, -585, 3737], h: 7.8, e: 6.4, t: 'gable', ax: 'z', w: '#b4bfc3', c: C.blueL, k: K.sheet, far: 1, gl: 4 }, { r: [-585, 3677, -572.5, 3700], h: 6.2, w: '#b4bfc3', c: C.blueL, k: K.sheet, far: 1, gl: 4 }, { r: [-632, 3690, -611.5, 3702], h: 8, w: C.cream2, c: C.roof, k: K.win, far: 1, gl: 3 },
  // water treatment
  { r: [-692.5, 3721, -686, 3741], h: 4.5, w: C.concL, c: C.concL }, { g: [-703, 3727, -692, 3746], h: 1.5, w: C.conc, c: '#2f6a63', ct: K.water }, { r: [-704, 3754, -689, 3761], h: 5, w: C.cream, c: C.cream, k: K.win }, { r: [-684, 3750, -678, 3756], h: 4, w: C.cream, c: C.concL }, { r: [-641.5, 3732, -635, 3741], h: 4, w: C.cream, c: C.concL }, { g: [-605, 3744, -588, 3758.5], h: 3, w: C.conc, c: '#5c5547', ct: K.water }, { r: [-629.5, 3764, -621, 3771], h: 4, w: C.cream, c: C.concL },
  // urea storage and bagging
  { r: [-1109, 3634.5, -1102, 3641.5], h: 10.5, w: C.cream, c: C.cream, k: K.sheet, gl: 4 }, { r: [-1110, 3715, -1103.5, 3724], h: 21, w: C.cream, c: C.cream, k: K.sheet, far: 1, gl: 4 }, { n: 'transfer tower', g: [-1109.2, 3851.5, -1099, 3860.5], h: 22.5, w: C.cream, c: C.cream, k: K.sheet, far: 1, gl: 4 },
  { n: 'bagging plant', g: [-1093, 3790, -1075, 3885], h: 15, t: 'saw', nt: 12, w: C.cream, c: C.cream, k: K.win, far: 1, gl: 4 }, { n: 'bagging plant', g: [-1075, 3788.5, -988.5, 3874], h: 10.5, t: 'saw', nt: 11, w: C.cream, c: C.cream, k: K.win, far: 1, gl: 4 },
  { g: [-1073.7, 3849.3, -1021.7, 3857.3], h: 18.5, y0: 8, w: '#a9a89f', c: '#84867f', k: K.win, far: 1, gl: 4 }, { g: [-1073, 3857.3, -1021, 3873.5], h: 14, y0: 8, w: C.cream, c: C.concL, far: 1 }, { g: [-1073, 3874, -1020.6, 3888.4], h: 18.8, w: '#a9a89f', c: '#84867f', k: K.win, far: 1, gl: 4 }, { g: [-1073, 3888.4, -1019, 3898.5], h: 11, y0: 6.5, w: C.cream, c: C.cream, k: K.sheet, legs: 1 }, { g: [-1093, 3885, -1073, 3898], h: 12.5, w: C.cream, c: '#84867f', k: K.win, far: 1 },
  { n: 'store shed', g: [-1291.5, 3772, -1259, 3853.5], h: 6.5, t: 'saw', nt: 11, w: C.cream2, c: C.concL, far: 1 }, { n: 'store shed', g: [-1232.4, 3764, -1187.5, 3851], h: 10.5, t: 'saw', nt: 11, w: C.cream2, c: C.concL, far: 1 },
  // urea and ammonia plants
  { n: 'urea hall', g: [-1035.4, 3431, -1008, 3510], h: 24, e: 18, t: 'gable', ax: 'z', w: C.cream2, c: '#b9ae95', k: K.win, far: 1, gl: 4, vent: 1 }, { n: 'urea compressor house', g: [-1061, 3551, -1038.6, 3584], h: 21, e: 17, t: 'gable', ax: 'z', w: C.cream, c: C.cream, k: K.win, far: 1, gl: 4, vent: 1 },
  { n: 'urea reactor block', g: [-1028, 3612.5, -1021, 3619.5], h: 34, w: C.steel, c: C.white, k: K.frame, far: 1, gl: 8 }, { g: [-1061, 3590, -1039.5, 3613], h: 9.5, w: '#8f8460', c: '#6d6a58', k: K.frame, far: 1, gl: 6 }, { g: [-1044, 3617, -1031, 3634], h: 12.5, w: C.steel, c: C.steelD, k: K.frame, gl: 7 }, { r: [-1066, 3657, -1053, 3665.5], h: 6, w: C.cream2, c: C.sky },
  { r: [-1076, 3361, -1055.5, 3384.5], h: 12, e: 10.5, t: 'gable', ax: 'z', w: '#b3b6b2', c: C.blue, k: K.sheet, far: 1, gl: 4 }, { g: [-1106, 3371, -1090, 3386], h: 21.5, w: C.steel, c: C.blue, k: K.frame, far: 1, gl: 6 }, { g: [-1042, 3376, -1019, 3393], h: 16, w: C.concD, c: C.concD, k: K.frame, far: 1, gl: 5 }, { g: [-1108, 3425, -1066, 3440], h: 15, w: C.steel, c: C.steelD, k: K.frame, far: 1, gl: 6 },
  { n: 'hall', r: [-1272, 3401, -1242.5, 3477], h: 11.5, w: C.cream, c: C.cream, k: K.win, far: 1, gl: 3 }, { n: 'hall', r: [-1271, 3489, -1237.5, 3536.5], h: 8, w: C.cream, c: C.cream, k: K.win, far: 1, gl: 3 }, { n: 'compressor house', r: [-1185, 3394.5, -1165, 3411], h: 22, w: C.cream2, c: C.concL, k: K.win, far: 1, gl: 4 }, { n: 'compressor house', r: [-1201.5, 3454, -1151.5, 3478], h: 20, e: 16.5, t: 'gable', ax: 'x', w: C.cream2, c: C.concL, k: K.win, far: 1, gl: 4 },
  { g: [-1200, 3490, -1172, 3508], h: 27, w: C.steel, c: C.steelD, k: K.frame, far: 1, gl: 8 }, { g: [-1198, 3510, -1176, 3521], h: 17, w: C.steel, c: C.steelD, k: K.frame, far: 1, gl: 7 }, { g: [-1200, 3416, -1166, 3431], h: 9, w: C.steel, c: C.steelD, k: K.frame, gl: 6 }, { r: [-1124, 3484, -1112, 3495], h: 8, w: C.concL, c: C.roof }, { r: [-1071.5, 3481, -1062.5, 3488], h: 5, w: C.concL, c: C.roof },
];
/** enclosed conveyor galleries: ground points [x, z, height of the roof], width */
const GALLERIES = [
  { p: [[-922.8, 3284.5, 29], [-858, 3282.4, 16.5], [-799, 3283.2, 6]], w: 3.4, c: C.cream, far: 1 }, { p: [[-777.5, 3281, 16.5], [-698, 3276.8, 8.6], [-686.5, 3276.4, 8.2]], w: 3.4, c: C.white, far: 1 }, { p: [[-680.2, 3279, 7], [-680.2, 3306, 7], [-680.4, 3325, 3.8]], w: 4, c: C.concL },
  { p: [[-926, 3289, 30.5], [-926, 3315, 31]], w: 4.4, c: C.cream, far: 1 }, { p: [[-921.2, 3318.6, 29], [-855, 3317.6, 15], [-826, 3316, 8], [-797, 3313.6, 5]], w: 3.2, c: C.silver, far: 1 }, { p: [[-784.3, 3314.6, 12.8], [-757, 3313.8, 9.5], [-722, 3313, 6], [-697, 3312.6, 5]], w: 3.2, c: C.blueG, far: 1 },
  { p: [[-655, 3469.7, 9.5], [-632, 3469.7, 7], [-600, 3469.2, 4.4]], w: 3.8, c: C.cream, far: 1 }, { p: [[-663, 3469.7, 7], [-679, 3469.7, 5]], w: 3.4, c: C.concL }, { p: [[-1102, 3641, 10], [-1073, 3641.6, 9.5]], w: 4.2, c: C.cream, far: 1 },
  { p: [[-1102, 3644, 9], [-1102, 3661, 9], [-1100, 3719, 19]], w: 4.6, c: C.cream, far: 1 }, { p: [[-1109, 3754, 5], [-1105, 3852, 22]], w: 4.6, c: C.cream, far: 1 }, { p: [[-1099, 3856, 18.5], [-1073, 3855.4, 18.4]], w: 4, c: C.concL, far: 1 }, { p: [[-619.5, 3614, 14], [-617.6, 3634, 9.5]], w: 3.8, c: C.cream },
];
/** pipe racks: points [x, z], width, height of the upper pipes */
const RACKS = [
  { p: [[-938, 3405], [-938, 3690]], w: 8, h: 8.2, far: 1 }, { p: [[-934, 3547], [-682, 3546]], w: 5.5, h: 7.6, far: 1 }, { p: [[-666, 3533], [-586, 3531.5]], w: 4, h: 6.2, far: 1 }, { p: [[-680, 3551], [-680, 3692]], w: 4, h: 6.2, far: 1 }, { p: [[-950.5, 3315], [-950.5, 3399]], w: 5, h: 8 }, { p: [[-946, 3396], [-1046, 3396]], w: 6, h: 8, far: 1 }, { p: [[-1046, 3388], [-1046, 3640]], w: 5, h: 8.5, far: 1 },
  { p: [[-1043, 3513], [-943, 3513]], w: 4, h: 7 }, { p: [[-1148, 3423], [-1050, 3423]], w: 6, h: 13.5, far: 1 }, { p: [[-1148, 3335], [-1148, 3425]], w: 5, h: 11.5 }, { p: [[-1207, 3412], [-1207, 3522]], w: 10, h: 15.5, far: 1 }, { p: [[-1201, 3447], [-1146, 3447]], w: 7, h: 14.5 }, { p: [[-1288, 3487], [-1212, 3487]], w: 5, h: 12 }, { p: [[-1172, 3508], [-1128, 3508]], w: 7, h: 10.5 },
  { p: [[-867, 3655], [-867, 3888]], w: 4, h: 8, far: 1 }, { p: [[-984, 3897], [-868, 3896]], w: 4, h: 7.2, far: 1 }, { p: [[-930, 3657.5], [-870, 3657]], w: 4, h: 6 },
];
/** induced draft cooling towers: ground outline, deck height, fan stacks [x, z], stack diameter, stack top */
const COOLING = [
  { g: [-927, 3459.5, -904, 3541], deck: 12, d: 9, top: 16, f: [3468.3, 3478.3, 3487.3, 3497.3, 3507.3, 3526.3, 3536.3].map(z => [-915.4, z]), far: 1 }, { g: [-845, 3460, -825, 3482], deck: 12.5, d: 9.5, top: 17.5, f: [[-834.6, 3466.5], [-834.1, 3477.5]], far: 1 }, { g: [-922, 3589, -902, 3622], deck: 12, d: 9, top: 16.5, f: [[-912.9, 3593.8], [-912.4, 3604.6], [-911.8, 3616.4]], far: 1 },
  { g: [-920, 3624, -905, 3644], deck: 11.5, d: 7.5, top: 15, f: [[-912, 3630.1], [-912, 3639.1]], far: 1 }, { g: [-1060, 3215.5, -1008, 3234.6], deck: 7, d: 6.5, top: 9.3, f: [-1053.7, -1045.2, -1036.7, -1029.2, -1022.1, -1014.9].map(x => [x, 3223.6]) }, { g: [-678.4, 3718, -659.5, 3731], deck: 9.5, d: 5.2, top: 11.6, f: [[-675.3, 3721.2], [-669.2, 3721.2], [-663.1, 3721.2]], far: 1 },
];
/** upright cylinders [x, z, diameter, top, colour, far, bottom]. The first six are storage tanks with a cone roof. */
const CYL = [
  [-829.3, 3566.8, 17, 8.6, C.concL, 1], [-805.8, 3565.8, 17, 8.6, C.concL, 1], [-828.8, 3586.8, 17, 8.6, C.concL, 1], [-806.3, 3585.8, 17, 8.6, C.concL, 1], [-774.2, 3565.8, 17.5, 9, C.concL, 1], [-1050, 3632.5, 8, 9.5, C.tan, 1],
  [-839.5, 3623.2, 5, 5, C.silver], [-839.5, 3629.2, 5, 5, C.silver], [-1022.5, 3657.5, 6, 5.5, C.white], [-1016, 3657.5, 6, 5.5, C.white], [-1008, 3655.5, 6.5, 6.5, C.white],
  [-1223.8, 3407.8, 2.8, 28, C.silver, 1], [-1178, 3497, 3, 38, C.silver, 1], [-1186, 3513, 2.6, 33, C.silver, 1], [-1172, 3512, 2.2, 29, C.silver, 1], [-1214, 3515, 2.6, 21, C.silver, 1], [-1212, 3531, 3, 18, C.silver, 1], [-1152, 3538, 8, 7.5, C.sky], [-1033, 3627, 2.4, 22, C.silver, 1], [-1018.5, 3627, 2.2, 19, C.silver, 1], [-1015, 3641, 2, 13, '#5e8a63'], [-1092, 3503.5, 1.8, 12, C.white], [-1096.5, 3503.5, 1.8, 12, C.white], [-1101, 3503.5, 1.8, 12, C.white], [-1083, 3432, 2.4, 24, C.silver, 1], [-1073, 3436, 2, 20, C.silver, 1],
];
/** round water treatment tanks [x, z, diameter, height, water colour] */
const POOLS = [[-624.2, 3715.6, 13, 3.4, '#5a5142'], [-612.3, 3711.8, 13, 3.4, '#5a5142'], [-624.2, 3734.6, 13, 3.4, '#5a5142'], [-611.8, 3735.6, 13, 3.4, '#5a5142'], [-637.3, 3755.3, 13, 1.4, '#a8a290'], [-620.8, 3755, 12, 2.8, '#2c4a3a'], [-609, 3780.5, 21, 2.4, '#26392c'], [-608.8, 3810.2, 25, 1, '#2a4c3f'], [-1121, 4114, 38, 2, '#b8b3a4'], [-1062, 4112, 38, 2, '#1f6f78']];
const PRILL = { x: -1060.6, z: 3647.9 }, CH1 = { x: -817.4, z: 3249.2 }, CH2 = { x: -853.6, z: 3364.8 }, FLARE = { x: -1182, z: 3349 }, OHT = { x: -1137.5, z: 3994.5 }, SILO = { x0: -1100, x1: -917.5, z0: 3700.5, z1: 3746, h: 19.6 };
/** round things as outlines for the collision data: [name, x, z, diameter, height] */
export const ROUND = [['prilling tower', PRILL.x, PRILL.z, 21, 63], ['chimney', CH1.x, CH1.z, 6.4, 84], ['chimney', CH2.x, CH2.z, 7.2, 76.5], ['ammonia sphere', -1101.7, 3555.8, 18.4, 20], ['ammonia sphere', -1099.7, 3603.3, 18.4, 20], ['water tank', OHT.x, OHT.z, 4, 28], ...CYL.filter(c => c[2] >= 5).map(c => ['tank', c[0], c[1], c[2], c[3]]), ...POOLS.map(p => ['basin', p[0], p[1], p[2], p[3]])];
export const BOXES = [{ n: 'urea silo', g: [SILO.x0, SILO.z0, SILO.x1, SILO.z1], h: SILO.h }, ...COOLING.map(c => ({ n: 'cooling tower', g: c.g, h: c.deck })), { n: 'flare tower', g: [FLARE.x - 4.5, FLARE.z - 4.5, FLARE.x + 4.5, FLARE.z + 4.5], h: 56 }];
export const onGround = b => b.g || [b.r[0] + 0.258 * b.h, b.r[1] + 0.206 * b.h, b.r[2] + 0.258 * b.h, b.r[3] + 0.206 * b.h];

// ---------------------------------------------------------------------------------------------------------------- geometry builder
const lin = (() => { const m = new Map(); return hex => { let c = m.get(hex); if (!c) { const n = parseInt(hex.slice(1), 16); m.set(hex, c = [n >> 16, n >> 8 & 255, n & 255].map(v => { v /= 255; return Math.round(255 * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); })); } return c; }; })();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const WID = { P: 3, N: 4, C: 4, U: 2, A: 4 };
class Geo {
  constructor(cap = 4096) { this.n = 0; this.m = 0; this.cap = cap; this.P = new Float32Array(cap * 3); this.N = new Int8Array(cap * 4); this.C = new Uint8Array(cap * 4); this.U = new Float32Array(cap * 2); this.A = new Uint8Array(cap * 4); this.I = new Uint32Array(cap * 2); this.gl = 0; }
  room(v, i) {
    if (this.n + v > this.cap) { this.cap = Math.max(this.cap * 2, this.n + v); for (const k in WID) { const q = new this[k].constructor(this.cap * WID[k]); q.set(this[k]); this[k] = q; } }
    if (this.m + i > this.I.length) { const q = new Uint32Array(Math.max(this.I.length * 2, this.m + i)); q.set(this.I); this.I = q; }
  }
  v(x, y, z, nx, ny, nz, c, k, u, w) {
    const n = this.n++; this.P[3 * n] = x; this.P[3 * n + 1] = y; this.P[3 * n + 2] = z; this.N[4 * n] = nx * 127; this.N[4 * n + 1] = ny * 127; this.N[4 * n + 2] = nz * 127;
    this.C[4 * n] = c[0]; this.C[4 * n + 1] = c[1]; this.C[4 * n + 2] = c[2]; this.C[4 * n + 3] = 255; this.U[2 * n] = u; this.U[2 * n + 1] = w; this.A[4 * n] = k; this.A[4 * n + 1] = this.gl; this.A[4 * n + 2] = this.sd || 0; return n;
  }
  /** a b c d counter-clockwise seen from outside, uv in metres */
  quad(a, b, c, d, col, k = 0, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
    this.room(4, 6); let ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = d[0] - a[0], by = d[1] - a[1], bz = d[2] - a[2]; if (ax * ax + ay * ay + az * az < 1e-8) { ax = c[0] - a[0]; ay = c[1] - a[1]; az = c[2] - a[2]; }
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; col = lin(col);
    const i = this.v(a[0], a[1], a[2], nx, ny, nz, col, k, u0, v0); this.v(b[0], b[1], b[2], nx, ny, nz, col, k, u1, v0); this.v(c[0], c[1], c[2], nx, ny, nz, col, k, u1, v1); this.v(d[0], d[1], d[2], nx, ny, nz, col, k, u0, v1);
    const I = this.I; let m = this.m; I[m++] = i; I[m++] = i + 1; I[m++] = i + 2; I[m++] = i; I[m++] = i + 2; I[m++] = i + 3; this.m = m;
  }
  /** box with the footprint x0 z0 x1 z1 */
  box(x0, z0, x1, z1, y0, y1, w, k = 0, top = w, kt = 0, bottom = y0 > 0.5) {
    const X = x1 - x0, Z = z1 - z0; this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], w, k, 0, X, y0, y1); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], w, k, 0, X, y0, y1);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], w, k, 0, Z, y0, y1); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], w, k, 0, Z, y0, y1);
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top, kt, 0, X, 0, Z); if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], C.steelD, K.plain, 0, X, 0, Z);
  }
  /** bar between two points, w wide (horizontally), h high; p = centre line of the underside or of the top (dy) */
  bar(a, b, w, h, col, k = 0, top = col, kt = k, dy = 0, u = 0) {
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, sx = -dz / L * w / 2, sz = dx / L * w / 2, y0 = a[1] + dy, y1 = b[1] + dy, S = Math.hypot(L, y1 - y0);
    const A = [a[0] + sx, y0, a[2] + sz], B = [b[0] + sx, y1, b[2] + sz], D = [a[0] - sx, y0, a[2] - sz], E = [b[0] - sx, y1, b[2] - sz], U = (p, h_) => [p[0], p[1] + h_, p[2]];
    this.quad(A, B, U(B, h), U(A, h), col, k, u, u + S, 0, h); this.quad(E, D, U(D, h), U(E, h), col, k, u, u + S, 0, h); this.quad(U(A, h), U(B, h), U(E, h), U(D, h), top, kt, u, u + S, 0, w); this.quad(D, E, B, A, C.steelD, K.plain, u, u + S, 0, w); this.quad(D, A, U(A, h), U(D, h), col, K.plain, 0, w, 0, h); this.quad(B, E, U(E, h), U(B, h), col, K.plain, 0, w, 0, h); return u + S;
  }
  /** surface of revolution: profile [r, y]* from bottom to top. smooth = normals across the bends */
  lathe(x, z, prof, n, col, k = 0, u0 = 0) {
    for (let s = 0; s + 1 < prof.length; s++) {
      const [r0, y0, c0] = prof[s], [r1, y1] = prof[s + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / l, nh = (y1 - y0) / l, cc = lin(c0 || col); this.room((n + 1) * 2, n * 6); const b = this.n;
      for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), u = u0 + a * Math.max(r0, r1); this.v(x + c * r0, y0, z + q * r0, c * nh, ny, q * nh, cc, k, u, y0); this.v(x + c * r1, y1, z + q * r1, c * nh, ny, q * nh, cc, k, u, y1); }
      for (let i = 0; i < n; i++) { const a = b + 2 * i, I = this.I; let m = this.m; I[m++] = a; I[m++] = a + 1; I[m++] = a + 3; I[m++] = a; I[m++] = a + 3; I[m++] = a + 2; this.m = m; }
    }
  }
  disc(x, y, z, r, n, col, k = 0) { this.room(n + 1, n * 3); const c = lin(col), b = this.v(x, y, z, 0, 1, 0, c, k, 0, 0); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; this.v(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, 1, 0, c, k, Math.cos(a) * r, Math.sin(a) * r); } for (let i = 0; i < n; i++) { const I = this.I; let m = this.m; I[m++] = b; I[m++] = b + 1 + (i + 1) % n; I[m++] = b + 1 + i; this.m = m; } }
  sphere(x, y, z, r, n, col, k = 0) { const q = []; for (let i = 0; i <= n / 2; i++) { const a = -Math.PI / 2 + i / (n / 2) * Math.PI; q.push([Math.max(0.001, Math.cos(a) * r), y + Math.sin(a) * r]); } this.lathe(x, z, q, n, col, k); }
  /** round pipe through points */
  pipe(p, r, n, col, k = K.plain) {
    const c = lin(col); for (let s = 0; s + 1 < p.length; s++) {
      const a = p[s], b = p[s + 1]; let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let ux = -dz, uy = 0, uz = dx; const h = Math.hypot(ux, uz); if (h < 1e-3) { ux = 1; uz = 0; } else { ux /= h; uz /= h; } const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
      this.room((n + 1) * 2, n * 6); const o = this.n; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, q = Math.cos(t), w = Math.sin(t), nx = ux * q + vx * w, ny = uy * q + vy * w, nz = uz * q + vz * w; this.v(a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx, ny, nz, c, k, t * r, 0); this.v(b[0] + nx * r, b[1] + ny * r, b[2] + nz * r, nx, ny, nz, c, k, t * r, l); }
      for (let i = 0; i < n; i++) { const e = o + 2 * i, I = this.I; let m = this.m; I[m++] = e; I[m++] = e + 2; I[m++] = e + 3; I[m++] = e; I[m++] = e + 3; I[m++] = e + 1; this.m = m; }
    }
  }
  /** -> Mesh; copies one attribute per yield so that no step is long */
  *mesh(THREE, mat) {
    const g = new THREE.BufferGeometry(); for (const [name, k, norm] of [['position', 'P', false], ['normal', 'N', true], ['color', 'C', true], ['uv', 'U', false], ['aK', 'A', false]]) { g.setAttribute(name, new THREE.BufferAttribute(this[k].slice(0, this.n * WID[k]), WID[k], norm)); this[k] = null; yield; }
    g.setIndex(new THREE.BufferAttribute(this.I.slice(0, this.m), 1)); this.I = null; yield; g.computeBoundingBox(); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m;
  }
}
// ---------------------------------------------------------------------------------------------------------------- parts of the plant
/** o = { big, det, lat, lamps, puffs, near }: big solids (cast shadows), small things, lattice panels, lamp list, steam list */
function hall(o, b) {
  const g = o.big, [x0, z0, x1, z1] = onGround(b), h = b.h, y0 = b.y0 || 0, k = b.k ?? K.conc, X = x1 - x0, Z = z1 - z0; g.gl = (b.gl || 1.5) * 28; g.sd = rnd() * 255;
  if (b.t === 'gable') {
    const e = b.e, v = 0.5, long = b.ax === 'z', m = long ? (x0 + x1) / 2 : (z0 + z1) / 2, kr = K.sheet; g.box(x0, z0, x1, z1, y0, e, b.w, k, null);
    if (long) { g.quad([x0, e, z1], [x1, e, z1], [m, h, z1], [m, h, z1], b.w, K.sheet, 0, X, 0, h - e); g.quad([x1, e, z0], [x0, e, z0], [m, h, z0], [m, h, z0], b.w, K.sheet, 0, X, 0, h - e); const s = Math.hypot(X / 2, h - e), d = (h - e) / (X / 2) * v; g.quad([x1 + v, e - d, z1 + v], [x1 + v, e - d, z0 - v], [m, h, z0 - v], [m, h, z1 + v], b.c, kr, 0, Z, 0, s); g.quad([x0 - v, e - d, z0 - v], [x0 - v, e - d, z1 + v], [m, h, z1 + v], [m, h, z0 - v], b.c, kr, 0, Z, 0, s); }
    else { g.quad([x1, e, z1], [x1, e, z0], [x1, h, m], [x1, h, m], b.w, K.sheet, 0, Z, 0, h - e); g.quad([x0, e, z0], [x0, e, z1], [x0, h, m], [x0, h, m], b.w, K.sheet, 0, Z, 0, h - e); const s = Math.hypot(Z / 2, h - e), d = (h - e) / (Z / 2) * v; g.quad([x0 - v, e - d, z1 + v], [x1 + v, e - d, z1 + v], [x1 + v, h, m], [x0 - v, h, m], b.c, kr, 0, X, 0, s); g.quad([x1 + v, e - d, z0 - v], [x0 - v, e - d, z0 - v], [x0 - v, h, m], [x1 + v, h, m], b.c, kr, 0, X, 0, s); }
    if (b.vent) { const w = 2.6; if (long) g.box(m - w, z0 + 4, m + w, z1 - 4, h - 1.5, h + 1.6, b.w, K.louvre, b.c, K.sheet, false); }
  } else if (b.t === 'saw') { // north light roof: glass faces north, the sheet slopes down to the south
    const lo = h - Math.min(3, Z / b.nt * 0.4), n = o.near ? b.nt : Math.ceil(b.nt / 2), s = Z / n; g.box(x0, z0, x1, z1, y0, lo, b.w, k, null);
    for (let i = 0; i < n; i++) { const a = z0 + i * s, c = a + s; g.quad([x1, lo, a], [x0, lo, a], [x0, h, a], [x1, h, a], '#5a6266', K.glass, 0, X, 0, h - lo); g.quad([x0, lo + 0.1, c], [x1, lo + 0.1, c], [x1, h, a], [x0, h, a], b.c, K.sheet, 0, X, 0, s); g.quad([x1, lo, c], [x1, lo, a], [x1, h, a], [x1, h, a], b.w, K.plain, 0, s, 0, 3); g.quad([x0, lo, a], [x0, lo, c], [x0, h, a], [x0, h, a], b.w, K.plain, 0, s, 0, 3); }
  } else {
    g.box(x0, z0, x1, z1, y0, h, b.w, k, b.c, b.ct ?? (k === K.sheet ? K.sheet : K.conc));
    if (o.near && b.slab) { o.det.gl = g.gl; o.det.box(x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5, h - 0.12, h + 0.16, C.concL, K.plain); }
    if (o.near && h > 5 && b.ct !== K.water && k !== K.frame) { const d = o.det, p = 0.35, e = 0.8; d.gl = g.gl; for (const [a, q, c, r] of [[x0 - 0.1, z0 - 0.1, x1 + 0.1, z0 + p], [x0 - 0.1, z1 - p, x1 + 0.1, z1 + 0.1], [x0 - 0.1, z0 + p, x0 + p, z1 - p], [x1 - p, z0 + p, x1 + 0.1, z1 - p]]) d.box(a, q, c, r, h - 0.35, h + e, b.w, K.plain); // parapet
      if (X * Z > 150 && k !== K.sheet) for (let i = 0, n = Math.min(5, X * Z / 160 | 0); i < n; i++) { const x = x0 + 2 + rnd() * (X - 6), z = z0 + 2 + rnd() * (Z - 6); d.box(x, z, x + 1.4 + rnd() * 2, z + 1.4 + rnd() * 2, h, h + 1 + rnd() * 1.6, C.concL, K.plain); } }
    if (o.near && k === K.frame) { // steel structure: vessels and pipes look out of the top, floors stick out
      const d = o.det; d.gl = g.gl; for (let y = 6; y < h - 1; y += 7.5 + rnd() * 3) d.box(x0 - 1.1, z0 - 1.1, x1 + 1.1, z1 + 1.1, y, y + 0.35, C.steel, K.plain); const n = 2 + (X * Z / 90 | 0); for (let i = 0; i < n; i++) { const x = x0 + 1.5 + rnd() * (X - 3), z = z0 + 1.5 + rnd() * (Z - 3), r = 0.5 + rnd() * 0.9; d.lathe(x, z, [[r, h - 1], [r, h + 2 + rnd() * 4], [0.05, h + 3.2 + rnd() * 3.4]], 8, C.silver, K.tank); }
      for (let i = 0; i < n + 2; i++) { const s = rnd() < 0.5 ? x1 + 0.7 : x0 - 0.7, z = z0 + rnd() * Z; d.pipe([[s, 0, z], [s, h * (0.6 + rnd() * 0.4), z]], 0.18 + rnd() * 0.22, 5, rnd() < 0.3 ? C.white : C.silver); }
      const L = o.lat, w = [x0 - 1.1, z0 - 1.1, x1 + 1.1, z1 + 1.1]; rail(L, w, h + 0.05);
      for (let y = 6; y < h + 3; y += 7.5) for (const [x, z] of [[x0, z0], [x1, z1], [x1, z0], [x1, (z0 + z1) / 2]]) if (rnd() < 0.75) o.lamps.push([x + (x > x0 ? 1 : -1), Math.min(y + 2.4, h + 2), z, 1]); }
  }
  if (o.near && !y0 && k === K.sheet && h >= 7 && Z > 14 && X > 9) { const d = o.det; d.gl = g.gl; for (let i = 0, n = Math.max(1, Math.round(Z / 17)); i < n; i++) { const z = z0 + Z * (i + 0.5) / n; d.box(x1, z - 2.3, x1 + 0.12, z + 2.3, 0, 4.6, i % 2 ? '#5a6266' : '#6d7376', K.sheet); d.box(x1, z - 2.8, x1 + 1.5, z + 2.8, 4.8, 5, C.steel, K.plain); } }
  if (b.legs && o.near) { const d = o.det; d.gl = 60; const n = Math.max(1, Math.round(X / 6)), q = Math.max(1, Math.round(Z / 6)); for (let i = 0; i <= n; i++) for (let j = 0; j <= q; j++) { const x = x0 + 0.3 + (X - 0.6) * i / n, z = z0 + 0.3 + (Z - 0.6) * j / q; d.box(x - 0.22, z - 0.22, x + 0.22, z + 0.22, 0, y0, C.steelD, K.plain, null); }
    if (b.n === 'precipitator') { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const cx = x0 + X * (i + 0.5) / 3, cz = z0 + Z * (j + 0.5) / 2, a = X / 6 - 0.2, c = Z / 4 - 0.2, t = 0.5, yb = 1.9, B = [[cx - a, y0, cz - c], [cx + a, y0, cz - c], [cx + a, y0, cz + c], [cx - a, y0, cz + c]], T = [[cx - t, yb, cz - t], [cx + t, yb, cz - t], [cx + t, yb, cz + t], [cx - t, yb, cz + t]]; for (let s = 0; s < 4; s++) { const r = (s + 1) % 4; d.quad(T[r], T[s], B[s], B[r], C.steel, K.plain, 0, 3, 0, 3); } // ash hoppers
      d.box(cx - 1.1, cz - 0.9, cx + 1.1, cz + 0.9, h, h + 1.9, C.silver, K.plain); } rail(o.lat, [x0, z0, x1, z1], h); o.lamps.push([x1 + 0.5, h + 2, z1, 1], [x0, h + 2, z0, 1], [x1 + 0.4, y0 + 1, (z0 + z1) / 2, 1]); } }
  if (b.gl >= 3 && k !== K.frame && b.n !== 'precipitator') { const n = Math.max(1, Math.round(Z / 26)), m = Math.max(1, Math.round(X / 30)), y = Math.min(h - 0.8, 9); for (let i = 0; i < n; i++) o.lamps.push([x1 + 0.7, y, z0 + Z * (i + 0.5) / n, rnd() < 0.8 ? 1 : 2]); for (let i = 0; i < m; i++) o.lamps.push([x0 + X * (i + 0.5) / m, y, z1 + 0.7, 1]); }
}
/** see-through panel, ab = foot line, uv.x 0..n across, uv.y in the same unit */
const panel = (L, a, b, y0, y1, n = 1) => { const w = Math.hypot(b[0] - a[0], b[1] - a[1]) / n; L.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], C.steel, 0, 0, n, 0, (y1 - y0) / w); };
const rail = (L, [x0, z0, x1, z1], y, h = 1.15) => { const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6)); L.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], C.steel, 1, 0, n, 0, 1); } };
function mast(L, x, z, w0, w1, y0, y1) { // four sided lattice mast, panels about as high as wide
  let y = y0; const W = q => w0 + (w1 - w0) * (q - y0) / (y1 - y0); while (y < y1 - 0.2) { const step = Math.min(y1 - y, Math.max(W(y) * 4, 6)), a = W(y) / 2, b = W(y + step) / 2, P = r => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], A = P(a), B = P(b); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; L.quad([A[i][0], y, A[i][1]], [A[j][0], y, A[j][1]], [B[j][0], y + step, B[j][1]], [B[i][0], y + step, B[i][1]], C.steel, 0, 0, 1, 0, step / (a + b)); } y += step; }
}
function gallery(o, G) {
  const H = 2.9; let u = 0; o.big.gl = 70; o.big.sd = rnd() * 255; for (let s = 0; s + 1 < G.p.length; s++) {
    const [ax, az, ah] = G.p[s], [bx, bz, bh] = G.p[s + 1]; o.big.bar([ax, ah - H, az], [bx, bh - H, bz], G.w, H, G.c, K.gallery, G.c, K.sheet, 0, u); const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 17)), dx = (bx - ax) / L, dz = (bz - az) / L; u += L;
    for (let i = s ? 0 : 1; i < n + (s + 2 === G.p.length ? 0 : 1); i++) { // trestles
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ah + (bh - ah) * t - H, w = G.w / 2, q = 1.3; if (y < 1.2) continue; const c = (a, b) => [x + dx * a - dz * b, z + dz * a + dx * b], A = [c(-q, -w), c(q, -w), c(q, w), c(-q, w)];
      if (o.near) { for (let e = 0; e < 4; e++) panel(o.lat, A[e], A[(e + 1) % 4], 0, y); o.det.gl = 40; for (const p of A) o.det.box(p[0] - 0.14, p[1] - 0.14, p[0] + 0.14, p[1] + 0.14, 0, y, C.steelD, K.plain, null); } else { o.big.gl = 30; o.big.box(x - 0.6, z - 0.6, x + 0.6, z + 0.6, 0, y, C.steelD, K.plain, null); o.big.gl = 70; }
      if (o.near) o.lamps.push([x - dz * (w + 0.6), y + 2.2, z + dx * (w + 0.6), i % 2 ? 1 : 2]);
    }
    if (o.near) for (let d = 7; d < L; d += 14) { const t = d / L, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ah + (bh - ah) * t; o.det.box(x - 0.35, z - 0.35, x + 0.35, z + 0.35, y - 0.2, y + 0.55, C.steel, K.plain); } // roof ventilators
  }
}
function rack(o, R) {
  const D = o.near ? o.det : o.big; for (let s = 0; s + 1 < R.p.length; s++) {
    const [ax, az] = R.p[s], [bx, bz] = R.p[s + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, w = R.w; D.gl = 90; D.sd = rnd() * 255;
    o.big.gl = 90; for (const [y, h] of o.near ? [[R.h - 0.85, 0.85], [R.h - 3.1, 0.7]] : [[R.h - 0.9, 0.9]]) o.big.bar([ax, y, az], [bx, y, bz], w * 0.94, h, C.silver, K.pipes, C.silver, K.pipes);
    const n = Math.max(1, Math.round(L / (o.near ? 9 : 36))); for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; for (const e of [-1, 1]) { const X = x - dz * w / 2 * e, Z = z + dx * w / 2 * e, r = o.near ? 0.2 : 0.35; D.box(X - r, Z - r, X + r, Z + r, 0, R.h, C.steelD, K.plain, null); }
      if (o.near) { for (const y of [R.h - 1.15, R.h - 3.45]) D.bar([x - dz * w / 2, y, z + dx * w / 2], [x + dz * w / 2, y, z - dx * w / 2], 0.32, 0.35, C.steel, K.plain); if (i % 3 === 1) o.lamps.push([x - dz * w / 2, R.h + 1.6, z + dx * w / 2, 1]); }
    }
    if (o.near) for (let i = 0; i < 3; i++) { const e = (i - 1) * w * 0.3, r = 0.2 + rnd() * 0.28, y = R.h + r; D.pipe([[ax - dz * e, y, az + dx * e], [bx - dz * e, y, bz + dx * e]], r, 6, [C.silver, C.white, '#a98f5c', C.steel][rnd() * 4 | 0]); }
  }
}
function cooling(o, T) {
  const [x0, z0, x1, z1] = T.g, g = o.big, n = o.near ? 24 : 10; g.gl = 70; g.sd = rnd() * 255; g.box(x0 + 0.8, z0 + 0.3, x1 - 0.8, z1 - 0.3, 0, T.deck - 0.8, '#6d6c62', K.louvre, null); g.box(x0, z0, x1, z1, T.deck - 0.8, T.deck, C.concD, K.conc, '#75766c', K.conc); g.box(x0 - 1.2, z0 - 0.6, x1 + 1.2, z1 + 0.6, 0, 1.3, C.conc, K.conc, '#2b3a33', K.water);
  const r = T.d / 2; for (const [x, z] of T.f) {
    const y = T.deck, t = T.top; g.lathe(x, z, [[r * 1.12, y], [r * 0.96, y + (t - y) * 0.45], [r, t]], n, C.concL, K.tank); g.lathe(x, z, [[r - 0.18, t], [r * 0.93, y + 0.6]], n, '#3b3d3a', K.plain); g.lathe(x, z, [[r, t], [r - 0.18, t]], n, C.concL, K.plain); g.disc(x, y + (t - y) * 0.4, z, r * 0.95, n, '#1f2322', K.plain);
    if (o.near) { o.fans.push([x, y + (t - y) * 0.55, z, r * 0.9]); o.det.gl = 60; o.det.pipe([[x1 - 1.6, y, z], [x1 - 1.6, y + 1.2, z], [x + r * 1.15, y + 1.2, z]], 0.4, 6, C.white); }
    if (o.near) for (let i = 0; i < 7; i++) o.puffs.push([x, t - 0.5, z, r * 0.62, 5.5, 13, (i + rnd()) / 7, 0.26, 1.7]);
  }
  if (o.near) { rail(o.lat, [x0, z0, x1, z1], T.deck); o.det.gl = 60; const m = Math.round((z1 - z0) / 5); for (let i = 0; i <= m; i++) { const z = z0 + (z1 - z0) * i / m; for (const x of [x0 - 0.15, x1 + 0.15]) o.det.box(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 0, T.deck, C.conc, K.plain, null); } for (let z = z0 + 6; z < z1; z += 16) o.lamps.push([x1 + 0.4, T.deck + 2.4, z, 2], [x0 - 0.4, T.deck + 2.4, z, 1]); }
}
function chimney(o, { x, z }, H, d0, d1, col, rings, top, n) {
  const g = o.big, r = y => (d0 + (d1 - d0) * y / H) / 2, a = top.at; g.gl = 60; g.sd = 90; g.lathe(x, z, [[r(0) + 0.5, 0], [r(0) + 0.5, 1.6], [r(1.6), 1.7], [r(H * 0.35), H * 0.35], [r(H * 0.7), H * 0.7], [r(a), a, top.c], [r(H) * 1.02, H]], n, col, K.conc); g.lathe(x, z, [[r(H), H], [r(H) - 0.35, H]], n, top.c, K.plain); g.lathe(x, z, [[r(H) - 0.35, H], [r(H) - 0.35, H - 3]], n, '#262422', K.plain); g.disc(x, H - 3, z, r(H) - 0.3, n, '#1c1c1c', K.plain);
  if (!o.near) return; const d = o.det; d.gl = 60; for (const y of rings) { const q = r(y); d.lathe(x, z, [[q, y - 0.5], [q + 1.15, y], [q + 1.15, y + 0.18], [q, y + 0.18]], n, C.steelD, K.plain); for (let i = 0; i < 12; i++) { const s = i / 12 * 2 * Math.PI, t = (i + 1) / 12 * 2 * Math.PI, R = q + 1.1; o.lat.quad([x + Math.cos(s) * R, y + 0.18, z + Math.sin(s) * R], [x + Math.cos(t) * R, y + 0.18, z + Math.sin(t) * R], [x + Math.cos(t) * R, y + 1.35, z + Math.sin(t) * R], [x + Math.cos(s) * R, y + 1.35, z + Math.sin(s) * R], C.steel, 1, 0, 2, 0, 1); } }
  const s = [-0.78, 0.62]; d.bar([x + s[0] * (r(0) + 0.45), 2, z + s[1] * (r(0) + 0.45)], [x + s[0] * (r(H) + 0.45), H, z + s[1] * (r(H) + 0.45)], 0.1, 0.1, C.steelD, K.plain); for (let y = 0; y < H - 6; y += 6) { const p = (r(y) + 0.45), q = (r(y + 6) + 0.45), e = 0.35; o.lat.quad([x + s[0] * p - s[1] * e, y, z + s[1] * p + s[0] * e], [x + s[0] * p + s[1] * e, y, z + s[1] * p - s[0] * e], [x + s[0] * q + s[1] * e, y + 6, z + s[1] * q - s[0] * e], [x + s[0] * q - s[1] * e, y + 6, z + s[1] * q + s[0] * e], C.steelD, 0, 0, 1, 0, 8); }
}
function* prilling(o) {
  const { x, z } = PRILL, g = o.big, n = o.near ? 48 : 16; g.gl = 110; g.sd = 40; g.lathe(x, z, [[9.5, 0, C.concD], [9.5, 3, C.concD], [9, 3.2], [9, 15], [9, 30], [9, 44.6], [10.4, 46.2, C.greenD], [10.4, 55, C.greenD], [10.4, 63]], n, C.green, K.conc); g.lathe(x, z, [[10.4, 63, C.concL], [10.4, 64.1, C.concL], [10, 64.1, C.concL], [10, 63]], n, C.concL, K.plain); g.disc(x, 63.02, z, 10.1, n, '#b4b0a4', K.conc);
  const W = C.white, d = o.near ? o.det : g; d.gl = 110; // white ducts, two scrubber stacks and the long beam that sticks out to the east (seen in every picture)
  d.bar([x - 2.6, 65.2, z + 1.2], [x + 16, 65.2, z], 1.3, 1.35, W, K.plain); for (const e of [-0.2, 4.6]) { d.lathe(x + e + 0.6, z + 4.8, [[1.5, 63], [1.5, 66.2], [1.15, 66.8], [1.15, 68.3]], o.near ? 16 : 8, W, K.plain); d.disc(x + e + 0.6, 68.1, z + 4.8, 1.1, 10, '#2a2b2a', K.plain); }
  yield; if (!o.near) return; for (let y = 47.4; y < 62.6; y += 2.25) d.lathe(x, z, [[10.38, y - 0.2], [10.85, y], [10.85, y + 0.32], [10.38, y + 0.5]], 48, '#7f8e82', K.plain); // ribs of the wide head
  d.pipe([[x + 0.4, 64.4, z + 4.8], [x + 5.2, 64.4, z + 4.8], [x + 6.4, 65.8, z + 1]], 0.75, 10, W); d.pipe([[x - 4, 64.2, z + 5], [x - 6.5, 64.2, z + 1], [x - 5, 64.2, z - 4], [x, 64.2, z - 6]], 0.6, 8, W); d.box(x - 5.5, z - 1, x - 1.5, z + 3, 63, 66, C.concL, K.win); d.lathe(x + 3, z - 5, [[1.6, 63], [1.6, 65.6], [0.1, 66.4]], 14, W, K.plain); d.box(x + 3.6, z + 2, x + 8, z + 3.4, 63, 64.8, C.silver, K.plain); d.lathe(x, z, [[9.0, 21.8], [10.1, 22], [10.1, 22.25], [9.0, 22.25]], 40, C.steelD, K.plain);
  mast(o.lat, x + 15.2, z - 1.6, 2.3, 2.3, 0, 65.4); for (const y of [15, 30, 45, 58]) d.bar([x + 8.6, y, z - 1.2], [x + 14.2, y, z - 1.6], 1.1, 0.25, C.steel, K.plain); for (let a = 0; a < 24; a++) { const s = a / 24 * 2 * Math.PI, t = (a + 1) / 24 * 2 * Math.PI, R = 10.2; o.lat.quad([x + Math.cos(s) * R, 64.1, z + Math.sin(s) * R], [x + Math.cos(t) * R, 64.1, z + Math.sin(t) * R], [x + Math.cos(t) * R, 65.2, z + Math.sin(t) * R], [x + Math.cos(s) * R, 65.2, z + Math.sin(s) * R], C.steel, 1, 0, 2, 0, 1); }
  for (const y of [14, 28, 42, 56]) o.lamps.push([x + 16.6, y, z - 1.6, 1]); for (const a of [0, 1.6, 3.1, 4.7]) o.lamps.push([x + Math.cos(a) * 9.6, 66, z + Math.sin(a) * 9.6, 2], [x + Math.cos(a + 0.4) * 9.9, 8, z + Math.sin(a + 0.4) * 9.9, 1]);
  for (let i = 0; i < 44; i++) o.puffs.push([x + (i % 2 ? 5.2 : 0.4), 68, z + 4.8, 1.9, 17, 34, (i + rnd()) / 44, 0.62, 2.2]);
}
function* silo(o) { // arched urea store: concrete shell from ground to ground, repainted at the west end
  const { x0, x1, z0, z1, h } = SILO, n = o.near ? 28 : 10, m = o.near ? 12 : 4, g = o.big, zc = (z0 + z1) / 2, w = (z1 - z0) / 2, L = x1 - x0, P = t => [zc - Math.cos(t * Math.PI) * w * (1 - 0.06 * Math.sin(t * Math.PI)), h * Math.sin(t * Math.PI) ** 0.82]; g.gl = 60; g.sd = 20;
  for (let i = 0; i < m; i++) { const a = x0 + L * i / m, b = x0 + L * (i + 1) / m, f = (i + 0.5) / m, c = f < 0.26 ? '#cdc5b2' : f > 0.8 ? '#a69f8e' : i % 2 ? '#8f897a' : '#989282'; for (let j = 0; j < n; j++) { const [p, q] = P(j / n), [r, s] = P((j + 1) / n), l = Math.hypot(r - p, s - q); g.quad([b, q, p], [a, q, p], [a, s, r], [b, s, r], c, K.conc, 0, b - a, j * l, (j + 1) * l); } if (o.near && i) for (let j = 0; j < n; j++) { const [p, q] = P(j / n), [r, s] = P((j + 1) / n); o.det.gl = 40; o.det.quad([a + 0.35, q * 1.012, p], [a - 0.35, q * 1.012, p], [a - 0.35, s * 1.012, r], [a + 0.35, s * 1.012, r], '#b5ae9d', K.plain); } }
  yield; for (let j = 0; j < n; j++) { const [p, q] = P(j / n), [r, s] = P((j + 1) / n); g.quad([x1, 0, r], [x1, 0, p], [x1, q, p], [x1, s, r], C.cream, K.louvre, -r, -p, 0, q); g.quad([x0, 0, p], [x0, 0, r], [x0, s, r], [x0, q, p], C.cream, K.conc, p, r, 0, q); }
  if (o.near) { o.det.gl = 90; for (const z of [3707, 3721]) o.det.box(x1, z, x1 + 6, z + 6.5, 0, 5, C.cream, K.plain); for (let i = 0; i < 6; i++) o.lamps.push([x1 + 0.6, 7, z0 + 6 + i * 6.5, 1]); for (let x = x0 + 15; x < x1; x += 32) o.lamps.push([x, 6, z1 + 2, 1]); }
}
/** the piles: x0, z0, x1, z1, height, colour, metres per step, seed */
const HEAPS = [[-657, 3330, -584, 3458, 4.6, '#1e1f20', 3, 1.3], [-728, 3346, -668, 3450, 3.4, '#202121', 3, 4.1], [-716, 3474, -598, 3508, 1.8, '#272828', 3.5, 2.2], [-670, 3539, -588, 3573, 3, '#a39a76', 2.5, 3], [-834, 3700, -770, 3754, 2.3, '#958b6e', 3, 5.2]];
/** height of a low pile of coal or sulphur at the corners of its grid */
function pile(x0, z0, x1, z1, h, step, s) {
  const R = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); }, N = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (R(i, j) * (1 - a) + R(i + 1, j) * a) * (1 - b) + (R(i, j + 1) * (1 - a) + R(i + 1, j + 1) * a) * b; };
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), H = (i, j) => { const u = i / nx, v = j / nz, e = Math.min(u, 1 - u, v, 1 - v), X = i * step, Z = j * step, a = N(X / 27, Z / 27) * 1.15 + N(X / 11 + 50, Z / 11) * 0.42 + N(X / 5, Z / 5 + 50) * 0.13 - 0.42, f = Math.min(1, Math.max(0, e * 6 - 0.75 * N(X / 14 + 9, Z / 14) + 0.12)); return Math.max(-0.4, f * f * (3 - 2 * f) * Math.max(0.12, a) * h * 1.15 - 0.12); };
  return { nx, nz, H };
}
/** Wheels and feet go up a pile instead of into it: the same grid as the picture, for ctx.ground.at */
function climb(ctx) {
  const L = HEAPS.map(([x0, z0, x1, z1, h, , step, s]) => { const { nx, nz, H } = pile(x0, z0, x1, z1, h, step, s), Y = new Float32Array((nx + 1) * (nz + 1)); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) Y[j * (nx + 1) + i] = H(i, j); return { x0, z0, step, nx, nz, Y }; }), base = ctx.ground.at;
  ctx.ground.at = function (x, z, yRef = 0, step = 1) { const g = base.call(this, x, z, yRef, step); if (x < -834 || x > -584 || z < 3330 || z > 3754) return g; for (const q of L) { const u = (x - q.x0) / q.step, v = (z - q.z0) / q.step, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= q.nx || j >= q.nz) continue; const a = u - i, b = v - j, W = q.nx + 1, k = j * W + i, y = b > a /* the same two triangles per field as drawn */ ? q.Y[k] * (1 - b) + q.Y[k + W] * (b - a) + q.Y[k + W + 1] * a : q.Y[k] * (1 - a) + q.Y[k + 1] * (a - b) + q.Y[k + W + 1] * b; if (y > g.y + 0.002 && y <= yRef + step) { g.y = y; g.surface = 'dirt'; } break; } return g; };
}
function heap(g, x0, z0, x1, z1, h, col, k, step, s) { // drawn
  const { nx, nz, H } = pile(x0, z0, x1, z1, h, step, s);
  const c = lin(col), o = g.n, W = nx + 1; g.room(W * (nz + 1), nx * nz * 6); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const dx = (H(i - 1, j) - H(i + 1, j)) / (2 * step), dz = (H(i, j - 1) - H(i, j + 1)) / (2 * step), l = Math.hypot(dx, 1, dz), x = x0 + i * step, z = z0 + j * step; g.v(x, H(i, j), z, dx / l, 1 / l, dz / l, c, k, x, z); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = o + j * W + i, I = g.I; let m = g.m; I[m++] = q; I[m++] = q + W; I[m++] = q + W + 1; I[m++] = q; I[m++] = q + W + 1; I[m++] = q + 1; g.m = m; }
}
function* rest(o) {
  const g = o.big, d = o.near ? o.det : o.big, L = o.lat, n = o.near ? 28 : 12;
  for (const [i, c] of CYL.entries()) { const [x, z, D, h, col, far] = c; if (!o.near && !far) continue; g.gl = 70; g.sd = i * 9; const r = D / 2, m = r > 3 ? n : o.near ? 14 : 6; g.lathe(x, z, r > 1.6 ? [[r, 0], [r, h], [0.05, h + r * 0.14]] : [[r, 0], [r, h - r], [r * 0.7, h - r * 0.3], [0.05, h]], m, col, K.tank);
    if (o.near && h > 11) { for (let y = 7; y < h; y += 7) { d.gl = 90; d.lathe(x, z, [[r, y - 0.3], [r + 1.1, y], [r + 1.1, y + 0.15], [r, y + 0.15]], 12, C.steelD, K.plain); o.lamps.push([x + r + 1, y + 2, z, 1]); } d.pipe([[x, 0, z + r + 0.5], [x, h, z + r + 0.5], [x, h + 0.6, z]], 0.22, 6, C.silver); } else if (o.near && r > 3) { rail(L, [x - r * 0.7, z - r * 0.7, x + r * 0.7, z + r * 0.7], h + 0.2, 1); o.lamps.push([x + r + 0.6, h + 1.5, z, 1]); } }
  yield; for (const [x, z] of [[-1101.7, 3555.8], [-1099.7, 3603.3]]) { g.gl = 90; g.sphere(x, 11, z, 9.2, o.near ? 32 : 12, '#a9a594', K.tank); d.gl = 90; for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI; d.box(x + Math.cos(a) * 8.9 - 0.35, z + Math.sin(a) * 8.9 - 0.35, x + Math.cos(a) * 8.9 + 0.35, z + Math.sin(a) * 8.9 + 0.35, 0, 11, C.concL, K.plain, null); } d.lathe(x, z, [[2.4, 19.9], [2.4, 20.5], [0.1, 20.6]], 14, C.steel, K.plain); if (o.near) { d.lathe(x, z, [[9.2, 10.8], [10.3, 11], [10.3, 11.2], [9.2, 11.2]], 32, C.steelD, K.plain); mast(L, x + 10.5, z + 2, 2, 2, 0, 20.5); d.bar([x, 20.4, z], [x + 10, 20.4, z + 2], 1, 0.2, C.steel, K.plain); o.lamps.push([x + 3, 22, z, 1], [x + 10.5, 12, z + 2, 1]); } }
  yield; for (const [x, z, D, h, c] of POOLS) { const r = D / 2, m = o.near ? 32 : 12; if (!o.near && h < 2) continue; d.gl = 30; d.lathe(x, z, [[r, 0], [r, h], [r - 0.4, h], [r - 0.4, h - 0.6]], m, C.concL, K.plain); d.disc(x, h - 0.5, z, r - 0.4, m, c, K.water); if (o.near) d.box(x - r, z - 0.5, x + 0.5, z + 0.5, h, h + 0.9, C.concL, K.plain); }
  // smoke ducts from the precipitators to chimney 2
  g.gl = 80; for (const [a, b, c, e, y0, y1] of [[-874, 3395.4, -817, 3399, 8.6, 12.4], [-869, 3330.4, -838, 3334, 8.6, 12.4], [-849.5, 3334, -846, 3395.4, 8.6, 12.4], [-852, 3363, -845.8, 3366.6, 6, 12.6], ...[3342, 3366, 3390].flatMap(z => [[-874.5, z - 2, -867, z + 2, 6.5, 11.5], [-844, z - 2, -838, z + 2, 8, 13.5]]), [-869, 3334, -866, 3395.4, 7, 11]]) { g.box(a, b, c, e, y0, y1, C.silver, K.sheet, C.roof, K.sheet); if (o.near) for (let i = 0; i < 3; i++) { const x = a + (c - a) * (i + 0.5) / 3, z = b + (e - b) * (i + 0.5) / 3; d.box(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 0, y0, C.steelD, K.plain, null); } }
  yield; // coal yard: open belt on trestles with the stacker, coal and sulphur heaps
  const X = -662.7; g.gl = 60; g.bar([X, 8.2, 3320], [X, 8.2, 3464], 4.4, 1.1, '#7f8079', K.sheet, '#3b3c39', K.plain); for (let z = 3328; z < 3462; z += o.near ? 12 : 36) { if (o.near) { panel(L, [X - 2, z], [X + 2, z], 0, 8.2); panel(L, [X - 2, z - 1], [X - 2, z + 1], 0, 8.2); panel(L, [X + 2, z - 1], [X + 2, z + 1], 0, 8.2); o.lamps.push([X + 2.4, 11.4, z, 1]); } d.box(X - 2.1, z - 0.15, X - 1.8, z + 0.15, 0, 8.2, C.steelD, K.plain, null); d.box(X + 1.8, z - 0.15, X + 2.1, z + 0.15, 0, 8.2, C.steelD, K.plain, null); } if (o.near) rail(L, [X - 2.2, 3320, X + 2.2, 3464], 9.3); g.box(X - 11.5, 3392, X + 11.5, 3394.6, 9.4, 10.9, C.steel, K.frame, C.steelD); g.box(X - 2.6, 3389, X + 2.6, 3398, 9.3, 12.2, C.blueG, K.sheet, C.concL);
  yield; if (o.near) { d.gl = 14; for (const [x0, z0, x1, z1, h, c, step, seed] of HEAPS) { heap(d, x0, z0, x1, z1, h, c, K.coal, step, seed); yield; } }
  yield; // elevated water tank by the office, flare derrick
  g.gl = 40; g.lathe(OHT.x, OHT.z, [[2, 0], [1.75, 21.5], [2.2, 22.4], [5.4, 25], [5.6, 27.2], [5.4, 27.6], [0.2, 28.7]], o.near ? 24 : 10, '#cfc6b2', K.conc); if (o.near) o.lamps.push([OHT.x, 29.5, OHT.z, 3]);
  if (o.near) { mast(L, FLARE.x, FLARE.z, 9, 3.6, 0, 56); d.gl = 60; d.pipe([[FLARE.x, 0, FLARE.z], [FLARE.x, 60, FLARE.z]], 0.55, 8, C.steel); for (const y of [14, 28, 42, 55]) d.box(FLARE.x - 4.6 + y * 0.048, FLARE.z - 4.6 + y * 0.048, FLARE.x + 4.6 - y * 0.048, FLARE.z + 4.6 - y * 0.048, y, y + 0.2, C.steelD, K.plain); } else { g.bar([FLARE.x, 0, FLARE.z], [FLARE.x + 0.01, 0, FLARE.z], 2, 56, C.steelD, K.plain); }
}
// ---------------------------------------------------------------------------------------------------------------- materials
const PAT = /* glsl */`
float nH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float nN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( nH( i ), nH( i + vec2( 1, 0 ) ), f.x ), mix( nH( i + vec2( 0, 1 ) ), nH( i + 1.0 ), f.x ), f.y ); }
float nL( float x, float per, float w, float a ) { float d = abs( fract( x / per + 0.5 ) - 0.5 ) * per; return 1.0 - smoothstep( w - a, w + a, d ); }	// soft line of half width w every per metres
`;
const PATTERN = /* glsl */`
vec3 nflE = vec3( 0.0 );
{
	float k = floor( vK.x + 0.5 ), sd = vK.z; vec2 p = vP, a = max( fwidth( p ), vec2( 1e-3 ) ), wc = vec2( vCityWorld.x + vCityWorld.z, vCityWorld.y ); vec3 b = diffuseColor.rgb;
	float dirt = nN( wc * 0.09 ) * 0.6 + nN( wc * vec2( 0.9, 0.05 ) + sd ) * 0.4;
	const vec3 SOD = vec3( 1.0, 0.56, 0.20 );
	if ( k == 0.0 ) { b *= 0.80 + 0.32 * dirt; b *= 1.0 - 0.10 * nL( p.y, 2.4, 0.04, a.y ) * step( a.y, 0.8 ); }
	else if ( k == 1.0 || k == 10.0 ) {
		float f = 1.0 - smoothstep( 0.05, 0.16, a.x ); b *= 1.0 + f * 0.16 * sin( p.x * 20.9 ); b *= 0.90 + 0.14 * nH( floor( vec2( p.x / 1.05, p.y / 6.0 ) ) + sd ) + 0.10 * ( dirt - 0.5 ); b = mix( b, vec3( 0.20, 0.11, 0.06 ), 0.30 * smoothstep( 0.66, 0.95, nN( wc * vec2( 0.8, 0.12 ) + sd * 3.0 ) ) );
		if ( k == 10.0 ) { vec2 c = vec2( p.x / 3.4, p.y ), q = vec2( fract( c.x ), c.y ); float w = smoothstep( 0.0, a.x / 3.4 + 0.01, q.x - 0.22 ) * smoothstep( 0.0, a.x / 3.4 + 0.01, 0.78 - q.x ) * smoothstep( 0.0, a.y + 0.01, q.y - 1.25 ) * smoothstep( 0.0, a.y + 0.01, 2.05 - q.y ), on = step( 0.45, nH( vec2( floor( c.x ), sd ) ) ); b = mix( b, vec3( 0.035, 0.045, 0.05 ), w ); nflE += SOD * w * on * 0.9; }
	}
	else if ( k == 2.0 ) {
		vec2 c = p / vec2( 4.2, 3.9 ), i = floor( c ), q = fract( c ), e = a / vec2( 4.2, 3.9 ) + 0.006; float w = smoothstep( 0.0, e.x, q.x - 0.16 ) * smoothstep( 0.0, e.x, 0.84 - q.x ) * smoothstep( 0.0, e.y, q.y - 0.30 ) * smoothstep( 0.0, e.y, 0.76 - q.y ), h = nH( i + sd );
		w = mix( w, 0.31, smoothstep( 0.35, 1.0, max( e.x, e.y ) ) ); float bar = max( nL( p.x, 0.71, 0.035, a.x ), nL( p.y, 0.9, 0.035, a.y ) ) * step( max( a.x, a.y ), 0.3 );
		b *= 0.82 + 0.28 * dirt; b *= 1.0 - 0.10 * nL( p.x, 4.2, 0.22, a.x ) - 0.08 * nL( p.y, 3.9, 0.12, a.y ); b = mix( b, mix( vec3( 0.045, 0.055, 0.06 ), vec3( 0.10, 0.10, 0.09 ), h ) * ( 1.0 + bar ), w * 0.92 );
		nflE += mix( SOD, vec3( 0.85, 0.95, 1.0 ), step( 0.72, fract( h * 7.3 ) ) ) * w * step( 0.70, h ) * ( 0.25 + 0.55 * fract( h * 13.1 ) ) * ( 1.0 - 0.7 * bar );
	}
	else if ( k == 3.0 ) { b *= 0.84 + 0.24 * dirt; b *= 1.0 - 0.14 * nL( p.y, 2.1, 0.03, a.y ) * step( a.y, 0.6 ); b = mix( b, b * vec3( 0.72, 0.60, 0.48 ), 0.5 * smoothstep( 0.6, 0.95, nN( wc * vec2( 1.3, 0.06 ) + sd ) ) ); }
	else if ( k == 4.0 ) { float w = 0.62, c = p.y / w, fd = 1.0 - smoothstep( 0.25, 0.8, a.y / w ); float h = nH( vec2( floor( c ), sd ) ), s = sin( fract( c ) * 3.14159 ); vec3 q = h < 0.5 ? vec3( 0.36, 0.37, 0.36 ) : h < 0.72 ? vec3( 0.55, 0.54, 0.50 ) : h < 0.88 ? vec3( 0.20, 0.17, 0.13 ) : vec3( 0.36, 0.27, 0.10 ); b = mix( vec3( 0.23, 0.225, 0.21 ), q * ( 0.35 + 0.75 * s ), fd ); }
	else if ( k == 5.0 ) { float f = 1.0 - smoothstep( 0.12, 0.45, a.y ), s = smoothstep( 0.15, 0.6, fract( p.y / 0.62 ) ); b *= mix( 0.62, 0.28 + 0.80 * s, f ); b = mix( b, vec3( 0.30, 0.29, 0.26 ), 0.8 * nL( p.x, 4.6, 0.16, a.x ) ); b *= 0.8 + 0.4 * dirt; }
	else if ( k == 6.0 ) { b *= 0.60 + 0.50 * nN( p * 0.35 ) + 0.30 * nN( p * 0.09 ) + 0.40 * ( nN( p * 2.3 ) - 0.5 ) * ( 1.0 - smoothstep( 0.2, 0.6, max( a.x, a.y ) ) ); }
	else if ( k == 7.0 ) { b = mix( vec3( 0.05, 0.065, 0.075 ), vec3( 0.16, 0.17, 0.165 ), nH( floor( vec2( p.x / 1.5, sd ) ) ) ); b = mix( b, vec3( 0.33, 0.31, 0.27 ), nL( p.x, 1.5, 0.05, a.x ) * step( a.x, 0.7 ) ); nflE += vec3( 1.0, 0.72, 0.42 ) * 0.16; }
	else if ( k == 8.0 ) {	// open steel structure: columns, floors, handrails, dark plant inside, a lamp here and there
		vec2 s = vec2( 5.2, 4.6 ), c = p / s, i = floor( c ), q = fract( c ); float col = nL( p.x, s.x, 0.20, a.x ), fl = nL( p.y, s.y, 0.24, a.y ), br = 1.0 - smoothstep( 0.10, 0.10 + a.x * 1.4, abs( abs( q.x * 2.0 - 1.0 ) - q.y ) * 2.3 ), h = nH( i + sd );
		float rl = max( nL( p.y - 1.1, s.y, 0.04, a.y ), nL( p.y - 0.6, s.y, 0.03, a.y ) ) * 0.6, fd = 1.0 - smoothstep( 0.5, 1.8, max( a.x, a.y ) ); float in1 = nN( vec2( p.x * 0.9 + sd, floor( p.y / 1.7 ) * 3.7 ) ), in2 = nN( vec2( floor( p.x / 0.7 ) * 5.1, p.y * 0.35 + sd ) );
		vec3 dk = b * ( 0.10 + 0.42 * smoothstep( 0.45, 0.8, max( in1, in2 ) ) ); float m = max( max( col, fl ), max( br * step( 0.55, h ) * 0.85, rl ) ); b = mix( b * 0.42, mix( dk, b * ( 0.85 + 0.25 * dirt ), m ), fd );
		vec2 l = ( q - vec2( 0.5, 0.80 ) ) * s; float on = step( 0.52, fract( h * 5.7 ) ); nflE += SOD * on * ( 0.55 * exp( - dot( l, l ) * 0.55 ) * ( 0.25 + b * 3.0 ) + 2.6 * exp( - dot( l, l ) * 22.0 ) * fd );
	}
	else if ( k == 9.0 ) { b *= 0.85 + 0.3 * nN( p * 0.25 ); }
	else { b *= 0.88 + 0.20 * dirt; }
	if ( k != 6.0 && k != 9.0 ) { float low = 1.0 - smoothstep( 0.2, 5.5, vCityWorld.y + 3.0 * dirt - 1.2 ); b = mix( b, b * vec3( 0.66, 0.58, 0.49 ), 0.62 * low ); float soot = smoothstep( 330.0, 60.0, length( vCityWorld.xz - vec2( -760.0, 3370.0 ) ) ); b *= 1.0 - 0.34 * soot * ( 0.35 + 0.9 * dirt ); b = mix( b, vec3( dot( b, vec3( 0.33 ) ) ), 0.18 * soot ); }
	diffuseColor.rgb = b; float up = exp( - max( vCityWorld.y - 3.0, 0.0 ) * 0.035 );
	nflE += b * SOD * vK.y * ( 0.35 + 0.95 * nN( wc * 0.16 + 7.0 ) ) * ( 0.35 + 0.65 * up ) * 0.42;
}
`;
function materials(ctx) {
  const { THREE, uniforms: u } = ctx, solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  solid.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; flat varying vec3 vK; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = vec3( aK.x, aK.y / 255.0, aK.z ); vP = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying vec3 vK; varying vec2 vP;\n${PAT}`).replace('#include <color_fragment>', `#include <color_fragment>\n${PATTERN}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += nflE * uNight;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vK.x == 9.0 ? 0.08 : vK.x == 7.0 ? 0.25 : roughness;');
  }; ctx.mat.patch(solid);
  // lattice: posts, a cross and a belt per square; second half of the picture: handrail
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d'); c.strokeStyle = '#fff'; c.lineWidth = 9; c.strokeRect(0, 0, 128, 128); c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(128, 128); c.moveTo(128, 0); c.lineTo(0, 128); c.stroke(); c.clearRect(128, 0, 128, 128); c.fillStyle = '#fff'; c.fillRect(128, 0, 128, 12); c.fillRect(128, 56, 128, 7); c.fillRect(128, 112, 128, 16); c.fillRect(188, 0, 9, 128);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const lattice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, alphaToCoverage: true });
  lattice.onBeforeCompile = s => {
    s.uniforms.tLat = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; flat varying float vR; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aK.x; vP = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tLat; flat varying float vR; varying vec2 vP;').replace('#include <color_fragment>', '#include <color_fragment>\nvec2 lp = vec2( clamp( fract( vP.x ), 0.01, 0.99 ) * 0.5 + 0.5 * vR, fract( vP.y ) ); diffuseColor.a *= clamp( textureGrad( tLat, lp, dFdx( vP ) * vec2( 0.5, 1.0 ), dFdy( vP ) * vec2( 0.5, 1.0 ) ).a * 1.35, 0.0, 1.0 ); if ( diffuseColor.a < 0.04 ) discard;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3( 1.0, 0.56, 0.2 ) * 0.07 * uNight;');
  }; ctx.mat.patch(lattice);
  // lamps: camera facing glow, never smaller than about two pixels. kind 1 sodium, 2 cool white, 3 slow red aircraft light
  const lamp = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uViewH: { value: 720 } }]), vertexShader: /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aL; uniform float uViewH, uNight, uTime; varying vec2 vQ; varying vec3 vC; varying float vS;
void main() {
	vQ = position.xy * 2.0; vC = vec3( 0.0 ); vS = 0.0; vec4 mvPosition = vec4( 0.0, 0.0, 1.0, 1.0 ); vec3 to = cameraPosition - aL.xyz; float d = length( to );
	if ( uNight < 0.02 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }
	float px = 2.0 * d / ( projectionMatrix[1][1] * uViewH ), full = aL.w > 2.5 ? 2.6 : aL.w < 1.5 ? 1.5 : 1.3, size = max( full, px * 2.4 ), h = fract( sin( dot( aL.xz, vec2( 12.99, 78.23 ) ) ) * 43758.5 );
	vS = clamp( full / size, 0.0, 1.0 ); vC = aL.w > 2.5 ? vec3( 5.0, 0.16, 0.06 ) * smoothstep( 0.15, 0.55, 0.5 + 0.5 * sin( uTime * 2.1 + floor( aL.y / 30.0 ) ) ) : aL.w < 1.5 ? vec3( 1.9, 0.98, 0.34 ) * ( 0.6 + 0.7 * h ) : vec3( 1.35, 1.5, 1.55 ) * ( 0.6 + 0.6 * h ); vC *= smoothstep( 0.15, 0.8, uNight ) * smoothstep( 3300.0, 2300.0, d );
	mvPosition = viewMatrix * vec4( aL.xyz + to / d * min( 1.6, d * 0.4 ), 1.0 ); mvPosition.xy += position.xy * 2.0 * size; gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`, fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying vec3 vC; varying float vS;
void main() { float r = length( vQ ); if ( r >= 1.0 ) discard; float e = 1.0 - r; gl_FragColor = vec4( vC * mix( exp( - r * r * 5.0 ) * e, e * e * ( 1.3 / ( 1.0 + 40.0 * r * r ) + 0.06 ), vS ), 1.0 );
	#include <fog_fragment>
}` }); lamp.uniforms.uNight = u.uNight; lamp.uniforms.uTime = u.uTime; ctx.mat.glow(lamp); ctx.events.on('resize', () => { lamp.uniforms.uViewH.value = innerHeight; }); lamp.uniforms.uViewH.value = innerHeight;
  // steam: puffs that rise, grow and drift with the wind (north-west, as in the pictures). All motion is in the vertex shader.
  const steam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aA; attribute vec4 aB; attribute float aS; uniform float uTime; varying vec2 vQ; varying float vA; varying vec2 vN; varying float vUp;
void main() {
	float t = fract( uTime / aB.z * 0.55 + aB.w ), h = fract( aB.w * 57.3 ), far = aB.z * aB.y * 0.115 * ( 0.8 + 0.4 * h );
	vec3 c = aA.xyz + vec3( 0.80, 0.0, 0.58 ) * far * t * ( 0.35 + 0.65 * t ) + vec3( 0.0, aB.y * aS * ( 1.0 - exp( - 2.4 * t ) ), 0.0 ); c += vec3( sin( h * 40.0 + t * 5.0 ), 0.6 * sin( h * 71.0 + t * 4.0 ), cos( h * 23.0 + t * 6.0 ) ) * aA.w * ( 0.25 + 1.3 * t );
	float s = aA.w * ( 1.0 + 0.2 * h ) + aB.y * 0.75 * t; vQ = position.xy * 2.0; vN = position.xy * 1.6 + vec2( h * 37.0, h * 91.0 - t * 0.8 ); vA = aB.x * smoothstep( 0.0, 0.10, t ) * pow( 1.0 - t, 1.6 ); vUp = position.y;
	vec4 mvPosition = viewMatrix * vec4( c, 1.0 ); mvPosition.xy += position.xy * 2.0 * s; gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`, fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
${PAT}
uniform float uNight; varying vec2 vQ; varying float vA; varying vec2 vN; varying float vUp;
void main() { float r = length( vQ ), n = nN( vN * 2.2 ) * 0.6 + nN( vN * 5.1 ) * 0.4, a = vA * smoothstep( 1.0, 0.25, r + ( n - 0.5 ) * 0.9 ); if ( a < 0.004 ) discard;
	vec3 day = mix( vec3( 0.44, 0.46, 0.49 ), vec3( 0.96, 0.94, 0.90 ), smoothstep( -0.5, 0.5, vUp + ( n - 0.5 ) * 0.7 ) ), night = mix( vec3( 0.070, 0.046, 0.026 ), vec3( 0.030, 0.026, 0.024 ), smoothstep( -0.5, 0.4, vUp ) );
	gl_FragColor = vec4( mix( day, night, smoothstep( 0.0, 0.75, uNight ) ), a );
	#include <fog_fragment>
}` }); steam.uniforms.uNight = u.uNight; steam.uniforms.uTime = u.uTime;
  return { solid, lattice, lamp, steam };
}
// ---------------------------------------------------------------------------------------------------------------- module
export async function create(ctx) {
  climb(ctx); const { THREE } = ctx, M = materials(ctx), root = new THREE.Group(), near = new THREE.Group(), far = new THREE.Group(), always = new THREE.Group(), stats = { ms: 0, worst: 0 }; root.name = 'nfl'; root.add(near, far, always); root.matrixAutoUpdate = near.matrixAutoUpdate = far.matrixAutoUpdate = always.matrixAutoUpdate = false;
  let t = performance.now(); const breathe = async (force) => { const d = performance.now() - t; if (d < 1.6 && !force) return; stats.ms += d; stats.worst = Math.max(stats.worst, d); await new Promise(r => setTimeout(r)); t = performance.now(); };
  const mesh = async (geo, mat) => { const it = geo.mesh(THREE, mat); for (;;) { const r = it.next(); if (r.done) return r.value; await breathe(); } };
  const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const lamps = [], puffs = [], fans = [], box = new THREE.Sphere(new THREE.Vector3(-900, 40, 3600), 720);
  for (const isNear of [true, false]) {
    const o = { near: isNear, big: new Geo(isNear ? 32000 : 16000), det: isNear ? new Geo(80000) : null, lat: new Geo(isNear ? 5000 : 16), lamps: isNear ? lamps : [], puffs: isNear ? puffs : [], fans };
    for (const b of HALLS) { if (!isNear && !b.far) continue; hall(o, b); await breathe(); } for (const G of GALLERIES) if (isNear || G.far) { gallery(o, G); await breathe(); } for (const R of RACKS) if (isNear || R.far) { rack(o, R); await breathe(); } for (const T of COOLING) if (isNear || T.far) { cooling(o, T); await breathe(); }
    for (const part of [prilling, silo, rest]) for (const _ of part(o)) await breathe(); await breathe(); chimney(o, CH1, 84, 6.4, 4.2, '#cbc2ac', [27, 58, 81.5], { at: 75, c: '#8d887c' }, isNear ? 32 : 12); chimney(o, CH2, 76.5, 7.2, 5.8, '#b3ab9a', [20, 48, 73.5], { at: 72.5, c: '#d9d6cc' }, isNear ? 32 : 12); await breathe(true);
    const G = isNear ? near : far, big = await mesh(o.big, M.solid); big.castShadow = big.receiveShadow = true; big.name = isNear ? 'nfl big' : 'nfl far'; G.add(big); await breathe(true); if (isNear) { const d = await mesh(o.det, M.solid); d.name = 'nfl details'; d.receiveShadow = true; G.add(d); await breathe(true); const l = await mesh(o.lat, M.lattice); l.name = 'nfl lattice'; l.receiveShadow = true; G.add(l); await breathe(true); }
  }
  // red aircraft lights
  for (const [p, H, r] of [[CH1, 84, 2.3], [CH1, 58.6, 3.8], [CH2, 76.5, 3], [CH2, 48.6, 4.4]]) for (const a of [0.2, 2.3, 4.4]) lamps.push([p.x + Math.cos(a) * (r + 0.3), H + 0.9, p.z + Math.sin(a) * (r + 0.3), 3]); lamps.push([PRILL.x + 15.2, 67, PRILL.z - 1.6, 3], [PRILL.x - 9.5, 66, PRILL.z, 3], [FLARE.x, 61, FLARE.z, 3]);
  for (let i = 0; i < 40; i++) puffs.push([CH2.x, 76, CH2.z, 2.4, 18, 32, (i + rnd()) / 40, 0.55, 1.7]);
  { const g = quadGeo(); g.setAttribute('aL', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flat()), 4)); g.instanceCount = lamps.length; g.boundingSphere = box; const m = new THREE.Mesh(g, M.lamp); m.name = 'nfl lamps'; m.renderOrder = 6; m.matrixAutoUpdate = false; always.add(m); }
  // [x y z radius rise life phase alpha lift]
  { const g = quadGeo(), A = new Float32Array(puffs.length * 4), B = new Float32Array(puffs.length * 4), S = new Float32Array(puffs.length); puffs.forEach((p, i) => { A.set([p[0], p[1], p[2], p[3]], 4 * i); B.set([p[7], p[4], p[5], p[6]], 4 * i); S[i] = p[8]; }); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 1)); g.instanceCount = puffs.length; g.boundingSphere = box; const m = new THREE.Mesh(g, M.steam); m.name = 'nfl steam'; m.renderOrder = 5; m.matrixAutoUpdate = false; always.add(m); }
  // fan blades turning inside the stacks
  const blade = new Geo(256); blade.gl = 30; for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), w = 0.09; blade.quad([c * 0.12 + s * w, 0.02, s * 0.12 - c * w], [c * 0.12 - s * w, -0.02, s * 0.12 + c * w], [c - s * w, -0.02, s + c * w], [c + s * w, 0.02, s - c * w], '#8f9189', K.plain); } blade.disc(0, 0.03, 0, 0.16, 8, '#6a6c66', K.plain);
  await breathe(true); const bm = await mesh(blade, M.solid), fan = new THREE.InstancedMesh(bm.geometry, M.solid, fans.length), mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(); fan.name = 'nfl fans'; near.add(fan); let spin = 0;
  const turn = () => { for (let i = 0; i < fans.length; i++) { const f = fans[i]; mx.compose(v.set(f[0], f[1], f[2]), q.setFromAxisAngle(up, i % 5 === 3 ? 0.4 : spin * (1 + 0.06 * (i % 3)) + i), sc.set(f[3], 1, f[3])); fan.setMatrixAt(i, mx); } fan.instanceMatrix.needsUpdate = true; }; turn();
  ctx.scene.add(root); root.updateMatrixWorld(true);
  await breathe(true); const yellow = lamps.filter(l => l[3] < 3 && l[1] < 14); ctx.lightmap.set('nfl', yellow.flatMap(l => l[3] === 1 ? [l[0], l[1], l[2], 0.75, 0.42, 0.16, 15] : [l[0], l[1], l[2], 0.55, 0.6, 0.62, 15]));
  await breathe(true); const R = [-1300, 3210, -560, 4010]; let mode = -1;
  return {
    root, stats, lamps: lamps.length, puffs: puffs.length,
    update(dt) {
      const p = ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos, d = Math.hypot(Math.max(R[0] - p.x, 0, p.x - R[2]), Math.max(R[1] - p.z, 0, p.z - R[3])), m = d > 3200 ? 0 : d > (mode === 2 ? 1330 : 1270) ? 1 : 2;
      if (m !== mode) { mode = m; root.visible = m > 0; near.visible = m === 2; far.visible = m === 1; }
      if (m === 2 && d < 260) { spin += dt * 7; turn(); }
    },
  };
}
