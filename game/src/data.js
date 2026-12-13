// EMBER BANNER — data: terrain, hero classes, enemy kinds, campaign maps, shop.
// All names, places and units are original to this game.

// Terrain legend used by the map strings below.
// cost: movement points to enter (99 = impassable). evade/def: cover bonuses for
// the unit standing there. hit: accuracy bonus. range: extra weapon range.
export const TERRAIN = {
  '.': { name: 'Ashen Plain', cost: 1, evade: 0, def: 0, hit: 0, range: 0 },
  '=': { name: 'Old Road', cost: 1, evade: 0, def: 0, hit: 5, range: 0 },
  'T': { name: 'Emberwood', cost: 2, evade: 20, def: 2, hit: 0, range: 0 },
  'R': { name: 'Broken Ruin', cost: 2, evade: 15, def: 3, hit: 0, range: 0 },
  '^': { name: 'High Ground', cost: 2, evade: 10, def: 1, hit: 15, range: 1 },
  'F': { name: 'Wayfort', cost: 2, evade: 10, def: 3, hit: 5, range: 0, heal: 6 },
  'S': { name: 'Banner Point', cost: 1, evade: 10, def: 2, hit: 5, range: 0 },
  '~': { name: 'Black Water', cost: 99, evade: 0, def: 0, hit: 0, range: 0 },
  '#': { name: 'Basalt Wall', cost: 99, evade: 0, def: 0, hit: 0, range: 0 },
};

// The six heroes of the Ember Banner. spd drives the initiative turn order.
export const HEROES = [
  { id: 'aldan', name: 'Ser Aldan', cls: 'Dawn Knight', weapon: 'Oathblade', hp: 34, atk: 11, def: 7, spd: 6, move: 5, rMin: 1, rMax: 1, hit: 92, crit: 8,
    color: '#2f8cff', accent: '#ffd166', glyph: 'knight',
    ability: { id: 'shieldwall', name: 'Shield Wall', cd: 3, desc: 'Guard: Aldan and adjacent allies take half damage until his next turn.' },
    bio: 'Last knight of the Dawn Order, carrying a banner that will not burn.' },
  { id: 'mira', name: 'Mira Thornvale', cls: 'Thorn Archer', weapon: 'Yew Longbow', hp: 24, atk: 10, def: 4, spd: 9, move: 5, rMin: 2, rMax: 3, hit: 95, crit: 18,
    color: '#22c55e', accent: '#eaffb0', glyph: 'archer',
    ability: { id: 'volley', name: 'Thorn Volley', cd: 3, desc: 'Rain arrows on a 3x3 area at range 2-4 for 70% damage.' },
    bio: 'Warden of the Emberwood. Her arrows find gaps armour forgets.' },
  { id: 'kael', name: 'Kael Emberhand', cls: 'Ember Mage', weapon: 'Cinder Staff', hp: 22, atk: 13, def: 3, spd: 7, move: 5, rMin: 1, rMax: 2, hit: 90, crit: 12,
    color: '#ff5a2e', accent: '#ffd166', glyph: 'mage',
    ability: { id: 'nova', name: 'Ember Nova', cd: 3, desc: 'Blast a cross-shaped area at range 1-3 for full magic damage. Ignores cover.' },
    bio: 'He lit the first ember of the Banner and has been apologising since.' },
  { id: 'liora', name: 'Sister Liora', cls: 'Tide Cleric', weapon: 'Tide Mace', hp: 26, atk: 8, def: 5, spd: 8, move: 5, rMin: 1, rMax: 1, hit: 90, crit: 5,
    color: '#e8e3d5', accent: '#4fc3d9', glyph: 'cleric',
    ability: { id: 'mend', name: 'Tide Mend', cd: 0, desc: 'Heal an ally at range 1-2 for 14 HP and cleanse poison. Counts as her action.' },
    bio: 'A healer of the drowned chapels. The tide answers when she calls.' },
  { id: 'juno', name: 'Juno Gale', cls: 'Gale Lancer', weapon: 'Storm Lance', hp: 28, atk: 11, def: 5, spd: 11, move: 7, rMin: 1, rMax: 1, hit: 93, crit: 14,
    color: '#a678ff', accent: '#cfe8ff', glyph: 'lancer',
    ability: { id: 'gale', name: 'Gale Charge', cd: 2, desc: 'Dash up to 4 extra tiles, then strike an adjacent foe with +4 damage.' },
    bio: 'Fastest rider in the Ashen Vale. The wind files complaints.' },
  { id: 'vex', name: 'Vex Marlowe', cls: 'Shade Rogue', weapon: 'Widow Knives', hp: 25, atk: 10, def: 4, spd: 12, move: 6, rMin: 1, rMax: 1, hit: 96, crit: 30,
    color: '#5a64c8', accent: '#7ef0c9', glyph: 'rogue',
    ability: { id: 'venom', name: 'Venom Strike', cd: 2, desc: 'Strike and poison: the foe loses 5 HP at the start of its next 3 turns.' },
    bio: 'Nobody hired Vex. Vex simply arrived, and the locks gave up.' },
];

// Enemy kinds. The Pyre Tyrant is the two-phase final boss.
export const ENEMIES = {
  raider:  { name: 'Ash Raider', cls: 'Raider', weapon: 'Notched Axe', hp: 29, atk: 11, def: 5, spd: 7, move: 5, rMin: 1, rMax: 1, hit: 88, crit: 8, xp: 30, gold: 18, color: '#b8452e', accent: '#5c2418', glyph: 'raider' },
  cinder:  { name: 'Cinder Archer', cls: 'Archer', weapon: 'Ash Bow', hp: 23, atk: 11, def: 3, spd: 8, move: 5, rMin: 2, rMax: 3, hit: 90, crit: 12, xp: 32, gold: 20, color: '#c96a2e', accent: '#3d2c1c', glyph: 'archer' },
  cultist: { name: 'Hex Cultist', cls: 'Cultist', weapon: 'Hex Rod', hp: 23, atk: 14, def: 3, spd: 6, move: 5, rMin: 1, rMax: 2, hit: 88, crit: 10, xp: 36, gold: 26, color: '#7a2e5c', accent: '#ff8fd0', glyph: 'cultist' },
  brute:   { name: 'Stone Brute', cls: 'Brute', weapon: 'Gate Maul', hp: 42, atk: 12, def: 7, spd: 4, move: 4, rMin: 1, rMax: 1, hit: 84, crit: 6, xp: 55, gold: 40, color: '#6e6257', accent: '#2e2a24', glyph: 'brute' },
  wraith:  { name: 'Vale Wraith', cls: 'Wraith', weapon: 'Cold Claws', hp: 25, atk: 13, def: 3, spd: 12, move: 6, rMin: 1, rMax: 1, hit: 94, crit: 20, xp: 44, gold: 34, color: '#4a6b7a', accent: '#bfefff', glyph: 'wraith', poison: true },
  hexer:   { name: 'Hex Mender', cls: 'Mender', weapon: 'Bone Charm', hp: 22, atk: 8, def: 3, spd: 8, move: 5, rMin: 1, rMax: 2, hit: 88, crit: 5, xp: 40, gold: 30, color: '#5c7a3a', accent: '#d8ffb0', glyph: 'cleric', healer: true },
  captain: { name: 'Captain Rook', cls: 'War Captain', weapon: 'Rookbrand', hp: 50, atk: 13, def: 6, spd: 8, move: 5, rMin: 1, rMax: 1, hit: 92, crit: 15, xp: 90, gold: 120, color: '#8c2e3e', accent: '#ffd166', glyph: 'knight', boss: true },
  tyrant:  { name: 'The Pyre Tyrant', cls: 'Pyre Tyrant', weapon: 'Thronebrand', hp: 62, atk: 14, def: 7, spd: 9, move: 5, rMin: 1, rMax: 2, hit: 92, crit: 15, xp: 200, gold: 400, color: '#d92e2e', accent: '#ffb347', glyph: 'tyrant', boss: true },
};

// Campaign: five maps that end. Objective kinds: rout, seize, survive, boss.
export const MAPS = [
  {
    id: 'ford', title: 'Chapter 1 — The Ashen Ford', place: 'Ashen Ford',
    objective: 'rout', objectiveText: 'Rout the raiders holding the ford',
    intro: 'Raiders have seized the only ford for twenty miles. The Banner marches at dawn.',
    par: 6, reward: 120,
    rows: [
      '....TT....~~....',
      '..T....R..~~.T..',
      '....==....~~....',
      '.T..==..^===....',
      '....==..^~~..R..',
      '..R.========....',
      '....==..^~~..T..',
      '.T..==....~~....',
      '....==..R.~~.T..',
      '..T....T..~~....',
      '....F.....~~....',
    ],
    heroes: [[1, 3], [1, 5], [0, 4], [1, 7], [2, 5], [0, 6]],
    foes: [['raider', 11, 4], ['raider', 12, 6], ['cinder', 14, 3], ['raider', 10, 7], ['cultist', 13, 5], ['raider', 11, 2], ['cinder', 14, 7]],
  },
  {
    id: 'ruins', title: 'Chapter 2 — Ruins of Vess', place: 'Ruins of Vess',
    objective: 'seize', objectiveText: 'Seize the Banner Point — hold it for a full round',
    intro: 'Vess fell a century ago. Its plaza still holds the old Banner Point — take it back.',
    par: 7, reward: 160,
    rows: [
      '..TT....##....TT',
      '.T...R..##..R...',
      '....RR......RR..',
      '..R....TT....R..',
      '.....T.SS.T.....',
      '.==....SS....==.',
      '.....T....T.....',
      '..R....RR....R..',
      '....RR..^^..RR..',
      '.T....^^..^^...T',
      '..TT....F....TT.',
    ],
    heroes: [[0, 10], [1, 10], [0, 9], [2, 10], [1, 9], [3, 10]],
    foes: [['raider', 6, 3], ['cinder', 5, 2], ['cultist', 10, 4], ['raider', 9, 6], ['hexer', 8, 3], ['raider', 6, 6], ['cinder', 11, 5], ['wraith', 9, 2], ['brute', 7, 5], ['raider', 8, 4], ['cinder', 12, 7]],
    reinforcements: [{ round: 2, foes: [['raider', 7, 0], ['wraith', 15, 5]] }, { round: 4, foes: [['cinder', 15, 2], ['raider', 0, 4]] }],
  },
  {
    id: 'emberwood', title: 'Chapter 3 — Emberwood Ambush', place: 'Emberwood',
    objective: 'survive', objectiveText: 'Survive 6 rounds — or rout the ambush',
    surviveRounds: 6, par: 6, reward: 200,
    intro: 'The trees are too quiet. Hold the road until the relief horn sounds.',
    rows: [
      'TT..TT....TT..TT',
      'T.TT..T..T..TT.T',
      '..TT..====..TT..',
      'TT...T====T...TT',
      '.T....====....T.',
      '....F.====.F....',
      '.T....====....T.',
      'TT...T====T...TT',
      '..TT..====..TT..',
      'T.TT..T..T..TT.T',
      'TT..TT....TT..TT',
    ],
    heroes: [[7, 4], [8, 6], [6, 5], [9, 5], [7, 6], [8, 4]],
    foes: [['wraith', 2, 2], ['raider', 13, 2], ['cinder', 1, 5], ['cultist', 14, 5], ['raider', 2, 8], ['wraith', 13, 8], ['cinder', 7, 0], ['raider', 8, 10], ['hexer', 14, 9], ['brute', 7, 2], ['cultist', 8, 8], ['wraith', 4, 5], ['raider', 11, 5]],
    reinforcements: [{ round: 3, foes: [['raider', 0, 0], ['wraith', 15, 10]] }, { round: 5, foes: [['cultist', 15, 0], ['raider', 0, 10]] }],
  },
  {
    id: 'causeway', title: 'Chapter 4 — The Sunken Causeway', place: 'Sunken Causeway',
    objective: 'boss', objectiveText: 'Defeat Captain Rook (warded while his Hex Mender lives)',
    intro: 'Rook holds the causeway with a warband and a grudge. Break his line.',
    par: 8, reward: 260,
    rows: [
      '~~~~....^^..~~~~',
      '~~~...T....T.~~~',
      '~~..R..==..R..~~',
      '~.....====.....~',
      '....T.====.T....',
      '..R...====...R..',
      '....T.====.T....',
      '~.....====.....~',
      '~~..R..==..R..~~',
      '~~~...F....T.~~~',
      '~~~~....^^..~~~~',
    ],
    heroes: [[7, 9], [8, 9], [6, 8], [9, 8], [7, 7], [8, 7]],
    foes: [['captain', 7, 1], ['brute', 6, 2], ['brute', 9, 2], ['cinder', 4, 2], ['cinder', 11, 2], ['cultist', 8, 2], ['hexer', 7, 2], ['raider', 6, 4], ['raider', 9, 4], ['wraith', 5, 5], ['cultist', 10, 5]],
    reinforcements: [{ round: 3, foes: [['raider', 3, 2], ['raider', 12, 2]] }],
  },
  {
    id: 'throne', title: 'Chapter 5 — The Pyre Throne', place: 'Pyre Throne',
    objective: 'boss', objectiveText: 'Defeat the Pyre Tyrant (warded while his Hex Mender lives)',
    intro: 'The Tyrant lit the Vale to rule its ashes. Tonight the Banner answers.',
    par: 9, reward: 500,
    rows: [
      '##....^^^^....##',
      '#..R..^^^^..R..#',
      '....T..FF..T....',
      '.R....====....R.',
      '...T..====..T...',
      '..^...====...^..',
      '...T..====..T...',
      '.R....====....R.',
      '....T......T....',
      '..R....==....R..',
      '##....F..F....##',
    ],
    heroes: [[7, 8], [8, 8], [6, 7], [9, 7], [5, 8], [10, 8]],
    foes: [['tyrant', 7, 1], ['cultist', 5, 2], ['cultist', 10, 2], ['brute', 6, 4], ['brute', 9, 4], ['wraith', 3, 5], ['wraith', 12, 5], ['hexer', 10, 1], ['cinder', 2, 3], ['cinder', 13, 3], ['cinder', 5, 6]],
  },
];

// Between-map shop. Effects apply to the whole party or a chosen hero.
export const SHOP = [
  { id: 'potion', name: 'Ember Draught', price: 60, desc: 'Heal the active hero for 12 HP in battle (carry up to 5).', kind: 'potion' },
  { id: 'whet', name: 'Whetstone Rite', price: 140, desc: 'Every hero +1 ATK for the rest of the campaign.', kind: 'party', stat: 'atk', amt: 1 },
  { id: 'plate', name: 'Banner Plate', price: 140, desc: 'Every hero +1 DEF for the rest of the campaign.', kind: 'party', stat: 'def', amt: 1 },
  { id: 'boots', name: 'Gale Boots', price: 120, desc: 'Every hero +1 SPD (acts earlier in turn order).', kind: 'party', stat: 'spd', amt: 1 },
  { id: 'heart', name: 'Heart of Vess', price: 160, desc: 'Every hero +4 max HP and fully healed.', kind: 'party', stat: 'maxhp', amt: 4 },
  { id: 'tonic', name: 'Focus Tonic', price: 100, desc: 'Every hero +6 HIT and +4 CRIT.', kind: 'party', stat: 'hit', amt: 6 },
];

// Level-up choices offered when a hero gains a level.
export const LEVEL_CHOICES = [
  { id: 'might', name: '+2 ATK', desc: 'Hit harder with every strike.' },
  { id: 'vigor', name: '+6 Max HP', desc: 'Endure more punishment.' },
  { id: 'swift', name: '+2 SPD, +1 Move', desc: 'Act earlier, reach farther.' },
  { id: 'guard', name: '+2 DEF', desc: 'Shrug off enemy blows.' },
  { id: 'keen', name: '+10 CRIT', desc: 'Find the fatal gap more often.' },
];

export const STORY = {
  title: 'EMBER BANNER',
  subtitle: 'Tactics of the Ashen Vale',
  blurb: 'Six heroes. Five battlefields. One banner that will not burn. Command the Ember Banner across the Ashen Vale, out-think the Pyre Tyrant, and end the burning — turn by turn.',
};
