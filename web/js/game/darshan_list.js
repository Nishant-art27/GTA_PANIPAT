// The sights of Panipat Darshan. Places: the ones the map of the game already has (world/landmarks_list.js, places.json, bazaars.json), nothing is guessed. Words: only what several public sources agree on;
// sources and what was left out because it is not sure: data/work/team/khana/NOTES.md. r = how near he has to come (metres): it always reaches the next road. icon = place icon of ui/icons.js.
export const PAY = 50, LAST = 2000; // rupees for one sight, for the last one (invented)
export const SIGHTS = [
  { id: 'kabuli', x: 1872, z: -662, r: 80, icon: 'mosque', hi: 'काबुली बाग मस्जिद', en: 'Kabuli Bagh Mosque', say: 'Babur had it built after the First Battle of Panipat in 1526. Today it is a protected monument.' },
  { id: 'lodi', x: 278, z: -1279, r: 52, icon: 'landmark', hi: 'इब्राहिम लोदी का मकबरा', en: 'Tomb of Ibrahim Lodi', say: 'Ibrahim Lodi, the last Sultan of Delhi, fell in the First Battle of Panipat in 1526. His plain grave lies in this small park.' },
  { id: 'kalaamb', x: 4965, z: -675, r: 95, icon: 'landmark', hi: 'काला अम्ब', en: 'Kala Amb', say: 'This memorial stands for the Third Battle of Panipat on 14 January 1761, between the Marathas and Ahmad Shah Abdali. The name comes from a dark mango tree that is long gone.' },
  { id: 'hemu', x: -4309, z: -354, r: 55, icon: 'landmark', hi: 'हेमू समाधि स्थल', en: 'Hemu Samadhi Sthal', say: 'Hemu had taken Delhi. On 5 November 1556 he lost the Second Battle of Panipat against the army of young Akbar. This place in Shodapur remembers him.' },
  { id: 'qalandar', x: 909, z: -233, r: 60, icon: 'landmark', hi: 'दरगाह बू अली शाह कलंदर', en: 'Dargah of Bu Ali Shah Qalandar', say: 'Shrine of a Sufi saint of the 13th century. People of every faith come here, most of them on Thursdays. The poet Hali lies in the same court.' },
  { id: 'devi', x: 486, z: -1038, r: 55, icon: 'temple', hi: 'देवी मंदिर', en: 'Devi Mandir', say: 'Temple of Goddess Durga beside an old pond that has fallen dry. In the days of Navratri half the city comes here.' },
  { id: 'salar', x: 283, z: -768, r: 28, icon: 'landmark', hi: 'सालारगंज गेट', en: 'Salar Gunj Gate', say: 'Old gate in the middle of the city, bricks on a foundation of stone. The bazaar goes right through it.' },
  { id: 'museum', x: -1557, z: 3694, r: 58, icon: 'landmark', hi: 'पानीपत संग्रहालय', en: 'Panipat Museum', say: 'Shows the three battles of 1526, 1556 and 1761, and the art and crafts of the region.' },
  { id: 'kossewah', x: 2466.5, z: 6144.9, r: 36, icon: 'landmark', hi: 'कोस मीनार, सिवाह', en: 'Kos Minar, Sewah', say: 'Milestone of the old royal road that is now the Grand Trunk Road. Towers like this one were put up from the 16th century on.' },
  { id: 'kosafghan', x: 1103.6, z: 2167.8, r: 32, icon: 'landmark', hi: 'कोस मीनार, तरफ अफगान', en: 'Kos Minar, Taraf Afghan', say: 'It shows where the old royal road ran. Most of the kos minars that still stand are in Haryana.' },
  { id: 'hali', x: -1055, z: -892, r: 150, icon: 'park', hi: 'हाली पार्क', en: 'Hali Park', say: 'Named after the poet Altaf Hussain Hali, born in Panipat in 1837. He wrote the Musaddas and a life of Ghalib.' },
  { id: 'patshahi', x: -53, z: -248, r: 30, icon: 'gurudwara', hi: 'गुरुद्वारा पहली पातशाही', en: 'Gurudwara Pehli Patshahi', say: 'Pehli Patshahi means the first Guru, Guru Nanak Dev Ji. Cover your head before you go in.' },
  { id: 'station', x: -573, z: -57, r: 85, icon: 'station', hi: 'पानीपत जंक्शन', en: 'Panipat Junction', say: 'On the line from Delhi to Ambala. The lines from Rohtak and Jind join it here.' },
  { id: 'bus', x: 1137, z: 5365, r: 110, icon: 'bus', hi: 'नया बस अड्डा, सिवाह', en: 'New Bus Stand, Sewah', say: 'Opened in July 2023. The old bus stand in the city is now the home of the electric city buses.' },
  { id: 'stadium', x: -1441, z: 25, r: 115, icon: 'landmark', hi: 'शिवाजी स्टेडियम', en: 'Shivaji Stadium', say: 'The stadium of the district, in the middle of Model Town, about seven acres.' },
  { id: 'insar', x: 170, z: -459, r: 32, icon: 'clothes', hi: 'इंसार बाज़ार', en: 'Insar Bazaar', say: 'Bazaar of the old city. It runs from Salar Gunj Gate down to this chowk.' },
  { id: 'lalbatti', x: -115, z: -481, r: 42, icon: 'signal', hi: 'लाल बत्ती चौक', en: 'Lal Batti Chowk', say: 'The red light everybody means when they say Lal Batti. Above it runs the elevated highway, in use since 2008.' },
  { id: 'pachranga', x: 246, z: -85, r: 36, icon: 'food', hi: 'पचरंगा बाज़ार', en: 'Pachranga Bazaar', say: 'Pachranga means five colours. It is also the name of the mixed pickle Panipat is known for.' },
  { id: 'handloom', x: 421, z: 172, r: 42, icon: 'textile', hi: 'हैंडलूम मार्केट, अमर भवन चौक', en: 'Handloom Market, Amar Bhawan Chowk', say: 'Blankets, bedsheets, carpets: Panipat is called the city of weavers.' },
  { id: 'toll', x: 4, z: -4809, r: 60, icon: 'sign', hi: 'पानीपत टोल प्लाज़ा', en: 'Panipat Toll Plaza', say: 'On NH 44, the old Grand Trunk Road. From here it goes on to Karnal and Ambala.' },
];
