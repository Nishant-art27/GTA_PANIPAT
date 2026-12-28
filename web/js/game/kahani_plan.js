// The story of Balli: nineteen missions, each opens the next: twelve about the loan and the loom, seven more (chapter two) about the gang of Bijli. Only data; what the kinds of steps do: kahani.js, the short films: kahani_film.js, what is said: kahani_text.js.
// Real: the places. Invented: everybody, Jagga's office and his godown (they stand for no house and no firm there), the loan, the court case, every word.
/** where something happens. The exact spot on the road is looked for in the game (jobs_plan.js stop()) */
import { LOOKS } from './gang_look.js';
export const SPOTS = {
  ghar: { x: -112, z: 3825.8, name: 'Ghar, Vikas Nagar' },
  dawai: { x: -50, z: 3263, name: 'Medical Store' },
  bittu: { x: -292, z: 3475, name: 'Bittu, BMK Market' },
  daftar: { x: 421, z: 172, name: 'Jagga ka daftar, Handloom Market' },
  mill: { x: 138, z: 1096, name: 'Kambal mill' },
  mandir: { x: -165, z: 3048, name: 'Khatu Shyam Dham' },
  godown: { x: -164, z: 1930, name: 'Purana godown' },
  kachahri: { x: -248, z: -1384, name: 'District Court' },
  devi: { x: 542, z: -1121, name: 'Kaki, Devi Mandir' },
  lalbatti: { x: -115, z: -481, name: 'Master ji, Lal Batti Chowk' },
  insar: { x: 170, z: -459, name: 'Salim Chacha, Insar Chowk' },
  mandi: { x: -300, z: 2400, name: 'Anaj Mandi' },
  stadium: { x: -1441, z: 25, name: 'Monu, Shivaji Stadium' },
  amb: { x: 4965, z: -675, name: 'Kala Amb' },
  thana: { x: 2287, z: 142, name: 'Baljeet Nagar thana' },
  /* chapter two: beside the yards of world/adda_data.js, all of them invented */ bhatta: { x: 2440, z: 3035, name: 'Purana Bhatta' }, kothi: { x: -4516, z: 1723, name: 'Bijli ki Kothi' },
};
/** who is who: model of the street (traffic/bake), a seed of his own (clothes, skin and voice stay the same all through the story) */
const man = (id, more) => ({ ...LOOKS[id], skin: id, ...more });
export const PEOPLE = {
  DADI: { kind: 'dadi', name: 'Dadi', seed: 0.31, k0: 0.93 }, BAPU: { kind: 'tau', name: 'Bapu', seed: 0.62 }, BITTU: man('bittu'), CHEMIST: { kind: 'man3', name: 'Chemist', seed: 0.44 },
  LAMBU: { kind: 'jacket', name: 'Lambu', seed: 0.83, k0: 1.07 }, TEJA: { kind: 'sweater', name: 'Teja', seed: 0.12 }, JAGGA: man('jagga'), MUNSHI: { kind: 'elder', name: 'Munshi ji', seed: 0.55 },
  SETH: { kind: 'chacha', name: 'Seth ji', seed: 0.18 }, PINKI: { kind: 'cardigan', name: 'Pinki', seed: 0.36 }, KAKI: { kind: 'salwar2', name: 'Shanti Kaki', seed: 0.77 }, MASTER: { kind: 'office', name: 'Master ji', seed: 0.48 }, SALIM: { kind: 'elder', name: 'Salim Chacha', seed: 0.91 },
  KAPTAAN: man('kaptaan'), SHERU: man('sheru'), MEWA: man('mewa'), BIJLI: man('bijli'),
  MONU: { kind: 'lad', name: 'Monu', seed: 0.64 }, THANEDAR: { kind: 'police3', name: 'Thanedar', seed: 0.5, k0: 1.03 }, GUARD1: { kind: 'man3', name: 'Chowkidar', seed: 0.22 }, GUARD2: { kind: 'jacket', name: 'Chowkidar', seed: 0.41 },
};
/** Steps: film (id, at = SPOTS or 'here', where = [big, small] card) · go (to, text, secs, need) · race (i) · paisa (n) · car (type, at, load, text) · haul (to, text, secs, soft, load, after = metres until Teja comes) · ride (who, to, talk) · tail (who, from, to) · sneak (at) · flee · gather (list of [spot, film, who]) · call (id) · duel (who) · catch (who, from, to) · hour (h)
    chapter two (game/gang.js, ladai.js, wanted.js): arrive = his four men come · adda (id) = a yard is taken · fight (at, waves) = so many men come, wave after wave · escape (n) = n stars until the police has lost him. alone = without his men, less = one of them is missing */
export const MISSIONS = [
  { id: 'ghar', hi: 'घर वापसी', title: 'Ghar wapsi', info: 'Teen saal baad ghar. Bapu ki dawai khatam hai.', start: 'ghar', pay: 200, steps: [
    { k: 'film', id: 'ghar1', at: 'ghar', where: ['Ghar', 'Vikas Nagar'] }, { k: 'go', to: 'dawai', text: 'Bapu ki dawai lao', secs: 210 },
    { k: 'film', id: 'chemist', at: 'dawai' }, { k: 'go', to: 'ghar', text: 'Dawai ghar pahunchao', secs: 210 }, { k: 'film', id: 'ghar2', at: 'ghar' }] },
  { id: 'bittu', hi: 'पुराना यार', title: 'Purana yaar', info: 'Bittu ka phone Golu ke paas hai. Race se hi wapas aayega.', start: 'bittu', pay: 300, steps: [
    { k: 'film', id: 'bittu1', at: 'bittu', where: ['BMK Market', 'Vikas Nagar ke paas'] }, { k: 'race', i: 0, text: 'Golu ko haraao' }, { k: 'film', id: 'bittu2', at: 'here' }] },
  { id: 'kist', hi: 'पहली किस्त', title: 'Pehli kist', info: 'Jagga ke aadmi darwaze pe hain. ₹1,000, aaj ke aaj.', start: 'ghar', pay: 0, steps: [
    { k: 'film', id: 'kist1', at: 'ghar', where: ['Ghar', 'Vikas Nagar'] }, { k: 'paisa', n: 1000, text: 'Ek hazaar rupaye kamao' }, { k: 'go', to: 'daftar', text: 'Kist Jagga ke daftar le jao' }, { k: 'film', id: 'jagga1', at: 'daftar', where: ['Handloom Market', 'Jagga ka daftar'], pay: 1000 }] },
  { id: 'maal', hi: 'माल टाइम पे', title: 'Maal time pe', info: 'Paanch gaanth kambal, bazaar band hone se pehle.', start: 'mill', pay: 800, steps: [
    { k: 'film', id: 'maal1', at: 'mill', where: ['Kambal mill', 'Maal taiyar hai'] }, { k: 'car', type: 'pickup', at: 'mill', load: 'blanket', text: 'Pickup mein baitho' }, { k: 'haul', to: 'daftar', name: 'Seth ji, Handloom Market', text: 'Kambal bazaar pahunchao', secs: 300, load: 'blanket' }, { k: 'film', id: 'maal2', at: 'daftar' }] },
  { id: 'dadi', hi: 'दादी की गवाही', title: 'Dadi ki gawaahi', info: 'Dadi ko mandir le jao. Unhe kuchh yaad hai.', start: 'ghar', pay: 200, steps: [
    { k: 'film', id: 'dadi1', at: 'ghar', where: ['Ghar', 'Vikas Nagar'], keep: 'DADI' }, { k: 'car', type: 'auto', at: 'ghar', text: 'Auto mein baitho', with: 'DADI' }, { k: 'haul', to: 'mandir', text: 'Dadi ko aaram se mandir le jao', secs: 330, soft: true, with: 'DADI', talk: 'dadiraah' }, { k: 'film', id: 'dadi2', at: 'mandir' }] },
  { id: 'munshi', hi: 'मुंशी का पीछा', title: 'Munshi ka peechha', info: 'Munshi ji daftar se nikalne wale hain. Lal bahi kahan hai?', start: 'daftar', pay: 300, steps: [
    { k: 'film', id: 'munshi1', at: 'daftar', where: ['Handloom Market', 'Jagga ke daftar ke bahar'] }, { k: 'tail', who: 'MUNSHI', from: 'daftar', to: 'godown', text: 'Munshi ka peechha karo', hint: 'Na zyada paas, na zyada door' }, { k: 'film', id: 'munshi2', at: 'godown', spy: true, where: ['Purana godown', 'Jagga ka'] }] },
  { id: 'raat', hi: 'लाल बही', title: 'Lal bahi', info: 'Aaj raat, godown, teen chowkidar. Kal bahi jal jayegi.', start: 'godown', pay: 500, steps: [
    { k: 'hour', h: 22.6 }, { k: 'film', id: 'raat1', at: 'godown', where: ['Purana godown', 'Raat ke saadhe das'], back: 46 }, { k: 'sneak', at: 'godown', text: 'Bolero se lal bahi uthao', hint: 'Peeli roshni mein mat aana. Dheere chalo.' }, { k: 'flee', say: 'pakdo', text: 'Teja se peechha chhudao' }, { k: 'film', id: 'raat2', at: 'here' }] },
  { id: 'pinki', hi: 'तीन गवाह', title: 'Teen gawaah', info: 'Pinki ab vakeel hai. Bahi ke saath teen gawaah chahiye.', start: 'kachahri', pay: 500, steps: [
    { k: 'hour', h: 11, day: true }, { k: 'film', id: 'pinki1', at: 'kachahri', where: ['District Court', 'Panipat'] }, { k: 'gather', list: [['devi', 'gawaah1'], ['lalbatti', 'gawaah2'], ['insar', 'gawaah3']], text: 'Teen dastakhat lao', secs: 720 }, { k: 'go', to: 'kachahri', text: 'Dastakhat Pinki ko do' }, { k: 'film', id: 'pinki2', at: 'kachahri' }] },
  { id: 'mandi', hi: 'मुँह की जंग', title: 'Munh ki jung', info: 'Bittu gayab hai. Lambu ne anaj mandi bulaya hai.', start: 'mandi', call: 'dhamki', pay: 500, steps: [
    { k: 'film', id: 'mandi1', at: 'mandi', where: ['Anaj Mandi', 'Lambu ka ilaaka'], keep: 'LAMBU' }, { k: 'duel', who: 'LAMBU', text: 'Lambu ko baaton mein haraao' }, { k: 'film', id: 'mandi2', at: 'here' }] },
  { id: 'monu', hi: 'चाबी', title: 'Chaabi', info: 'Godown ki chaabi Monu ke paas hai. Wo race ke bina nahi dega.', start: 'stadium', pay: 500, steps: [
    { k: 'film', id: 'monu1', at: 'stadium', where: ['Shivaji Stadium', 'Monu ka adda'] }, { k: 'race', i: 2, text: 'Monu ko haraao' }, { k: 'film', id: 'monu2', at: 'here' }] },
  { id: 'khaddi', hi: 'खड्डी घर आई', title: 'Khaddi ghar aayi', info: 'Taala khulega. Bapu ki khaddi ghar le chalo.', start: 'godown', pay: 800, steps: [
    { k: 'film', id: 'khaddi1', at: 'godown', where: ['Purana godown', 'Is baar chaabi ke saath'] }, { k: 'car', type: 'pickup', at: 'godown', load: 'loom', text: 'Pickup mein baitho' }, { k: 'haul', to: 'ghar', text: 'Khaddi ghar pahunchao', secs: 540, load: 'loom', after: 420, say: 'teja' }, { k: 'film', id: 'khaddi2', at: 'ghar', where: ['Ghar', 'Vikas Nagar'] }] },
  { id: 'jung', hi: 'चौथी जंग', title: 'Chauthi jung', info: 'Jagga ne Kala Amb bulaya hai. Aakhri hisaab.', start: 'amb', pay: 5000, steps: [
    { k: 'film', id: 'amb1', at: 'amb', where: ['Kala Amb', 'Teesri jung ka maidaan, 1761'] }, { k: 'catch', who: 'JAGGA', from: 'amb', to: 'thana', text: 'Jagga ko pakdo', hint: 'Uske bilkul paas raho' }, { k: 'film', id: 'amb2', at: 'here' }, { k: 'film', id: 'ant', at: 'ghar', jump: true, where: ['Ghar', 'Khaddi phir chal rahi hai'] }] },
  // ---- chapter two: Bijli
  { id: 'naye', hi: 'नये यार', title: 'Naye yaar', info: 'Jagga zamaanat pe bahar hai, aur ab akela nahi.', start: 'bittu', pay: 500, steps: [
    { k: 'film', id: 'naye1', at: 'bittu', where: ['BMK Market', 'Buri khabar'] }, { k: 'arrive', text: 'Yaaron ka intezaar karo' }, { k: 'film', id: 'naye2', at: 'here' }, { k: 'adda', id: 'kabaad', text: 'Kabaad adda khaali karao' }, { k: 'film', id: 'naye3', at: 'here' }] },
  { id: 'ghaat', hi: 'घात', title: 'Ghaat', info: 'Jagga sulah chahta hai. Purana godown, akele aana.', start: 'godown', call: 'ghaatfon', pay: 1500, steps: [
    { k: 'film', id: 'ghaat1', at: 'godown', back: 46, where: ['Purana godown', 'Kuchh gadbad hai'] }, { k: 'go', to: 'godown', text: 'Godown ke darwaze tak jao' }, { k: 'film', id: 'ghaat2', at: 'godown' }, { k: 'fight', at: 'godown', waves: [4, 5], text: 'Ghaat se bacho' }, { k: 'film', id: 'ghaat3', at: 'here' }] },
  { id: 'sheru', hi: 'शेरू कहाँ है', title: 'Sheru kahan hai', info: 'Sheru raat se gayab hai. Uski chain purane bhatte ke paas mili.', start: 'bhatta', call: 'sherufon', less: 'Sheru', pay: 2000, steps: [
    { k: 'film', id: 'sheru1', at: 'bhatta', where: ['Purana Bhatta', 'Jagga ka adda'] }, { k: 'adda', id: 'bhatta', text: 'Sheru ko chhudao' }, { k: 'film', id: 'sheru2', at: 'bhatta' }] },
  { id: 'kafila', hi: 'दो सौ कंबल', title: 'Do sau kambal', info: 'Kaki ki basti ke liye kambal. Raaste mein Lambu baitha hai.', start: 'mill', pay: 2500, steps: [
    { k: 'film', id: 'kafila1', at: 'mill', where: ['Kambal mill', 'Do sau kambal'] }, { k: 'car', type: 'pickup', at: 'mill', load: 'blanket', text: 'Gaadi mein baitho' }, { k: 'haul', to: 'mandi', text: 'Kambal le ke chalo', secs: 480, load: 'blanket', stay: true }, { k: 'film', id: 'kafila2', at: 'mandi', where: ['Anaj Mandi', 'Raasta band hai'] }, { k: 'fight', at: 'mandi', waves: [3, 4], text: 'Kambal bachao' }, { k: 'haul', to: 'devi', name: 'Kaki, Devi Mandir', text: 'Kambal Kaki tak pahunchao', secs: 600, load: 'blanket' }, { k: 'film', id: 'kafila3', at: 'devi' }] },
  { id: 'mohalla', hi: 'अपना मोहल्ला', title: 'Apna mohalla', info: 'Raat mein gali ke bahar ajnabi gaadiyan. Ghar jao.', start: 'ghar', call: 'mohallafon', pay: 2500, steps: [
    { k: 'hour', h: 20.6 }, { k: 'film', id: 'mohalla1', at: 'ghar', where: ['Vikas Nagar', 'Raat ke saadhe aath'] }, { k: 'fight', at: 'ghar', waves: [3, 4, 5], text: 'Mohalla bachao' }, { k: 'film', id: 'mohalla2', at: 'ghar' }] },
  { id: 'gaddaar', hi: 'अपना ही कोई', title: 'Apna hi koi', info: 'Kisi ne Bijli ko sab bataya. Monu ke paas nayi gaadi hai.', start: 'stadium', alone: true, pay: 1500, steps: [
    { k: 'film', id: 'gaddaar1', at: 'stadium', where: ['Shivaji Stadium', 'Monu ka adda'] }, { k: 'tail', who: 'MONU', from: 'stadium', to: 'daftar', text: 'Monu ka peechha karo', hint: 'Na zyada paas, na zyada door' }, { k: 'film', id: 'gaddaar2', at: 'daftar', spy: true, where: ['Jagga ka daftar', 'Bijli yahin hai'] }, { k: 'escape', n: 2, text: 'Police se bacho' }, { k: 'film', id: 'gaddaar3', at: 'here' }] },
  { id: 'kothi', hi: 'बिजली गुल', title: 'Bijli gul', info: 'Bijli ki Kothi. Jagga bhi wahin hai. Aakhri hisaab.', start: 'kothi', pay: 10000, steps: [
    { k: 'arrive', text: 'Yaaron ka intezaar karo' }, { k: 'film', id: 'kothi1', at: 'kothi', where: ['Bijli ki Kothi', 'Aakhri hisaab'] }, { k: 'adda', id: 'kothi', text: 'Bijli ko pakdo' }, { k: 'film', id: 'kothi2', at: 'kothi' }, { k: 'film', id: 'ant2', at: 'kothi', jump: true, where: ['Panipat', 'Teen hafte baad'] }] },
];
