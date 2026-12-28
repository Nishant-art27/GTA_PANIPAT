// Every surface of the bike and the rider. One uber material draws all of it: colour, roughness, metal, clear coat, detail layer and lamp number are stored per vertex.
// name: [sRGB colour, roughness, metalness, clearcoat, detail layer, detail strength, lamp, paint]
// detail layers (textures.mjs): 0 none 1 leather 2 denim 3 cast metal 4 knurled rubber 5 rear tread 6 front tread 7 turned metal 8 woven cloth 9 chain   |  1,3,8 use object space, the others use uv
// lamps: 0 none 1 headlight 2 tail 3 brake 4 left indicator 5 right indicator 6 dial light 7 neutral lamp 8 pilot lamps 9 high beam lamp    paint: 1 body colour 2 pinstripe 3 picture atlas (dial, number plates)
export const DETAIL = ['none', 'leather', 'denim', 'cast', 'knurl', 'treadR', 'treadF', 'turned', 'cloth', 'chain'];
export const MATS = {
  paint: [0x4a0c12, 0.36, 0, 1, 0, 0, 0, 1], stripe: [0xd9a441, 0.34, 0.55, 1, 0, 0, 0, 2], frame: [0x0b0b0c, 0.32, 0, 0.85], enamel: [0x0c0c0d, 0.4, 0, 0.6],
  chrome: [0xe3e6e9, 0.045, 1, 0], chromeSoft: [0xd2d5d8, 0.16, 1, 0], alloy: [0xc3c5c8, 0.24, 1, 0, 3, 0.10], cast: [0x9a9c9e, 0.5, 0.9, 0, 3, 0.55], castDark: [0x55575a, 0.55, 0.8, 0, 3, 0.6], fin: [0x2b2c2e, 0.5, 0.55, 0, 3, 0.35], finEdge: [0xb9bbbd, 0.32, 1, 0, 3, 0.2],
  steel: [0x9b9da0, 0.33, 1, 0], darkSteel: [0x3c3d40, 0.42, 0.9, 0], disc: [0xb7b9bc, 0.22, 1, 0, 7, 0.5], brass: [0xb98d3e, 0.3, 1, 0], chain: [0x6f6a60, 0.4, 0.9, 0, 9, 1],
  rubber: [0x141415, 0.82, 0, 0, 0, 0], grip: [0x131314, 0.78, 0, 0, 4, 1], tyreR: [0x18181a, 0.88, 0, 0, 5, 1], tyreF: [0x18181a, 0.88, 0, 0, 6, 1], wall: [0x161618, 0.8, 0, 0], plastic: [0x0e0f10, 0.45, 0, 0.1], cable: [0x0d0d0e, 0.5, 0, 0.2],
  seat: [0x16130f, 0.5, 0, 0.08, 1, 0.8], piping: [0xcfc6b2, 0.55, 0, 0.1], pad: [0x101011, 0.7, 0, 0, 1, 0.3],
  mirror: [0xf4f6f8, 0.012, 1, 0], reflector: [0xe8eaec, 0.1, 1, 0], bulb: [0xfff3da, 0.3, 0, 0, 0, 0, 1], beam: [0xfdf6e6, 0.1, 1, 0, 0, 0, 1], tail: [0x8d0a0c, 0.16, 0, 1, 0, 0, 2], brake: [0x9c0b0d, 0.16, 0, 1, 0, 0, 3], amberL: [0xd96a06, 0.18, 0, 1, 0, 0, 4], amberR: [0xd96a06, 0.18, 0, 1, 0, 0, 5], pilot: [0xfff0d8, 0.12, 0.2, 1, 0, 0, 8], reflex: [0xa50d10, 0.25, 0, 1],
  dial: [0xffffff, 0.55, 0, 0, 0, 0, 6, 3], neutral: [0x0d5c22, 0.3, 0, 0.5, 0, 0, 7], high: [0x123a86, 0.3, 0, 0.5, 0, 0, 9], needle: [0xe8481c, 0.45, 0, 0, 0, 0, 6], plate: [0xffffff, 0.42, 0, 0.35, 0, 0, 0, 3], glass: [0xffffff, 0.03, 0, 1],
  // rider
  jacket: [0x2e241d, 0.5, 0, 0.05, 1, 0.55], jacketTrim: [0x181412, 0.58, 0, 0.05, 1, 0.4], zip: [0xb9bcc0, 0.25, 1, 0], shirt: [0xb8b2a4, 0.9, 0, 0, 8, 0.8], jeans: [0x2b3c57, 0.92, 0, 0, 2, 1], jeansSeam: [0x9b7a48, 0.9, 0, 0, 2, 0.6], belt: [0x24170f, 0.5, 0, 0.1, 1, 0.5],
  jacketBand: [0x5a1518, 0.5, 0, 0.1, 1, 0.8], jacketLine: [0xc9b48a, 0.55, 0, 0.05, 1, 0.5],
  shoe: [0x2c1c12, 0.42, 0, 0.25, 1, 0.35], sole: [0x1a1816, 0.85, 0, 0], sock: [0x202226, 0.95, 0, 0, 8, 1], glove: [0x191613, 0.6, 0, 0, 1, 0.5], glovePad: [0x2a2622, 0.6, 0, 0, 1, 0.7], helmet: [0xb9b2a2, 0.3, 0, 1], helmetTrim: [0x121213, 0.5, 0, 0.1], helmetStripe: [0x5c1016, 0.3, 0, 1], visor: [0x07090c, 0.05, 0.15, 1], skin: [0x9a6a4a, 0.55, 0, 0], hair: [0x0d0b0a, 0.6, 0, 0, 8, 0.6], strap: [0x171718, 0.8, 0, 0, 8, 0.8],
};
