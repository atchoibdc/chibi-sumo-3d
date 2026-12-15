// Custom Chibi Sumo Roster of 13 Fighters
// Each has unique personality archetypes, mass, speed, aggression, and signature mawashi colors.

export const SUMO_ROSTER = [
  {
    id: 'sumo_ross',
    name: 'Ross',
    title: 'The Iron Wall',
    personality: 'Super Heavy Tank',
    signatureId: 'heavy_slam',
    mawashiColor: 0x70499b, // 01 - Yokozuna Signature Royal Plum Purple
    skinColor: 0xf2bb93,
    modelId: '01_yokozuna',
    portraitUrl: './models/thumbs/01_yokozuna.png',
    preserveOriginalMawashi: true,
    mass: 1.45,
    speed: 0.85,
    aggression: 1.10
  },
  {
    id: 'sumo_lew',
    name: 'Lew',
    title: 'Swift Hayate',
    personality: 'Speed Demon',
    signatureId: 'palm_barrage',
    mawashiColor: 0xe0ab42, // 04 - Punk Signature Gold
    skinColor: 0xf2bb93,
    modelId: '04_punk',
    portraitUrl: './models/thumbs/04_punk.png',
    preserveOriginalMawashi: true,
    mass: 0.88,
    speed: 1.35,
    aggression: 1.25
  },
  {
    id: 'sumo_rr',
    name: 'RR',
    title: 'El Rayo Dorado',
    personality: 'Balanced Powerhouse',
    signatureId: 'tornado_lariat',
    mawashiColor: 0x28959c, // 14 - Luchador Signature Teal
    skinColor: 0xf2bb93,
    modelId: '14_luchador',
    portraitUrl: './models/thumbs/14_luchador.png',
    preserveOriginalMawashi: true,
    mass: 1.20,
    speed: 1.10,
    aggression: 1.30
  },
  {
    id: 'sumo_charly',
    name: 'Charly',
    title: 'Mochi Master',
    personality: 'Elastic Trickster',
    signatureId: 'counter_throw',
    mawashiColor: 0x2e5aa6, // 11 - Prince Signature Saiyan Royal Blue
    skinColor: 0xf2bb93,
    modelId: '11_prince',
    portraitUrl: './models/thumbs/11_prince.png',
    preserveOriginalMawashi: true,
    mass: 1.00,
    speed: 1.15,
    aggression: 1.05
  },
  {
    id: 'sumo_roel',
    name: 'Roel',
    title: 'The Ring Tactician',
    personality: 'Center Strategist',
    signatureId: 'counter_throw',
    mawashiColor: 0x5682a3, // 10 - Viking Signature Nordic Steel Blue
    skinColor: 0xf2bb93,
    modelId: '10_viking',
    portraitUrl: './models/thumbs/10_viking.png',
    preserveOriginalMawashi: true,
    mass: 1.10,
    speed: 1.00,
    aggression: 0.95
  },
  {
    id: 'sumo_philip',
    name: 'Philip',
    title: 'Wild Fireball',
    personality: 'Relentless Berserker',
    signatureId: 'tornado_lariat',
    mawashiColor: 0xf28fb4, // 13 - Tutu Signature Ballerina Pink
    skinColor: 0xf2bb93,
    modelId: '13_tutu',
    portraitUrl: './models/thumbs/13_tutu.png',
    preserveOriginalMawashi: true,
    mass: 1.15,
    speed: 1.20,
    aggression: 1.45
  },
  {
    id: 'sumo_junnie',
    name: 'Junnie',
    title: 'The Iron Bulldozer',
    personality: 'Linear Pusher',
    signatureId: 'heavy_slam',
    mawashiColor: 0x9e3b35, // 08 - Ninja Signature Shinobi Crimson
    skinColor: 0xf2bb93,
    modelId: '08_ninja',
    portraitUrl: './models/thumbs/08_ninja.png',
    preserveOriginalMawashi: true,
    mass: 1.40,
    speed: 0.90,
    aggression: 1.20
  },
  {
    id: 'sumo_xtian',
    name: 'XTian',
    title: 'Counter Striker',
    personality: 'Agile Flanker',
    signatureId: 'palm_barrage',
    mawashiColor: 0xb56b3a, // 07 - Beast Signature Grizzly Chestnut-Bronze
    skinColor: 0x9f6741,
    modelId: '07_beast',
    portraitUrl: './models/thumbs/07_beast.png',
    preserveOriginalMawashi: true,
    mass: 0.95,
    speed: 1.25,
    aggression: 1.10
  },
  {
    id: 'sumo_james',
    name: 'James',
    title: 'Ozeki Boulder',
    personality: 'Crushing Heavyweight',
    signatureId: 'heavy_slam',
    mawashiColor: 0x6a8e42, // 15 - Fig Leaf Botanical Green
    skinColor: 0xf2bb93,
    modelId: '15_figleaf',
    portraitUrl: './models/thumbs/15_figleaf.png',
    preserveOriginalMawashi: true,
    mass: 1.35,
    speed: 0.95,
    aggression: 1.15
  },
  {
    id: 'sumo_george',
    name: 'George',
    title: 'Tornado Chibi',
    personality: 'Spinning Shover',
    signatureId: 'tornado_lariat',
    mawashiColor: 0xffb238, // 05 - Golem Signature Amber Rune Gold
    skinColor: 0xa79e92,
    modelId: '05_golem',
    portraitUrl: './models/thumbs/05_golem.png',
    preserveOriginalMawashi: true,
    mass: 1.05,
    speed: 1.18,
    aggression: 1.22
  },
  {
    id: 'sumo_peter',
    name: 'Peter',
    title: 'Grand Maestro',
    personality: 'Veteran Balance',
    signatureId: 'counter_throw',
    mawashiColor: 0x465378, // 06 - Master Signature Slate Indigo
    skinColor: 0xf2bb93,
    modelId: '06_master',
    portraitUrl: './models/thumbs/06_master.png',
    preserveOriginalMawashi: true,
    mass: 1.15,
    speed: 1.05,
    aggression: 1.00
  },
  {
    id: 'sumo_franz',
    name: 'Franz',
    title: 'The Cyber Titan',
    personality: 'Relentless Power',
    signatureId: 'heavy_slam',
    mawashiColor: 0x44e2ff, // 02 - Cyber Signature Electric Cyan
    skinColor: 0xb4c4d4,
    modelId: '02_cyber',
    portraitUrl: './models/thumbs/02_cyber.png',
    preserveOriginalMawashi: true,
    mass: 1.30,
    speed: 1.12,
    aggression: 1.28
  },
  {
    id: 'sumo_lowe',
    name: 'Lowe',
    title: 'The Cobalt Gale',
    personality: 'Dynamic Striker',
    signatureId: 'palm_barrage',
    mawashiColor: 0xf4a6c8, // 12 - Unicorn Signature Pastel Pink
    skinColor: 0xf7c9a4,
    modelId: '12_unicorn',
    portraitUrl: './models/thumbs/12_unicorn.png',
    preserveOriginalMawashi: true,
    mass: 1.18,
    speed: 1.22,
    aggression: 1.32
  }
];
