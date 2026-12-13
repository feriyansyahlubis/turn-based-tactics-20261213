// EMBER BANNER — pure battle engine: seeded RNG, movement BFS over terrain
// costs, combat forecast, initiative turn order and the enemy AI. No DOM here,
// so the same code drives the browser game and the headless balance simulator.
import { TERRAIN, HEROES, ENEMIES, MAPS } from './data.js';

export const W = 16, H = 11;
export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Deterministic seeded RNG (mulberry32) so battles and screenshots reproduce.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let uid = 1;
export function makeHero(spec, x, y, carry) {
  const c = carry || {};
  return {
    uid: uid++, side: 'hero', kind: spec.id, name: spec.name, cls: spec.cls, weapon: spec.weapon,
    glyph: spec.glyph, color: spec.color, accent: spec.accent, ability: spec.ability,
    x, y, level: c.level || 1, xp: c.xp || 0,
    maxhp: spec.hp + (c.maxhp || 0), hp: 0,
    atk: spec.atk + (c.atk || 0), def: spec.def + (c.def || 0),
    spd: spec.spd + (c.spd || 0), move: spec.move + (c.move || 0),
    rMin: spec.rMin, rMax: spec.rMax, hit: spec.hit + (c.hit || 0), crit: spec.crit + (c.crit || 0),
    cd: 0, poison: 0, guard: false, acted: false, alive: true, facing: 1,
  };
}
export function makeEnemy(kind, x, y, scale) {
  const s = ENEMIES[kind], k = scale || 0;
  return {
    uid: uid++, side: 'enemy', kind, name: s.name, cls: s.cls, weapon: s.weapon,
    glyph: s.glyph, color: s.color, accent: s.accent, ability: null,
    x, y, level: 1 + k, xp: s.xp, gold: s.gold,
    maxhp: s.hp + k * 4, hp: s.hp + k * 4,
    atk: s.atk + Math.floor(k * 0.8), def: s.def + Math.floor(k * 0.5),
    spd: s.spd, move: s.move, rMin: s.rMin, rMax: s.rMax, hit: s.hit, crit: s.crit,
    cd: 0, poison: 0, guard: false, acted: false, alive: true, facing: -1,
    healer: !!s.healer, boss: !!s.boss, poisoner: !!s.poison, phase: 1,
  };
}

// A battle: grid + units + initiative queue. Round = everyone acts once,
// fastest first (heroes win ties). This is the visible turn order.
export function createBattle(mapIndex, carry, seed) {
  const map = MAPS[mapIndex];
  const grid = map.rows.map(r => r.split(''));
  const units = [];
  HEROES.forEach((spec, i) => {
    const [x, y] = map.heroes[i];
    const u = makeHero(spec, x, y, carry && carry.heroes ? carry.heroes[spec.id] : null);
    u.hp = u.maxhp;
    units.push(u);
  });
  for (const [kind, x, y] of map.foes) units.push(makeEnemy(kind, x, y, mapIndex));
  const b = {
    map, mapIndex, grid, units, round: 1, queue: [], activeUid: null,
    rng: makeRng(seed || 12345), seed: seed || 12345,
    log: [], kills: 0, goldEarned: 0, over: null, seized: false,
    reinforcementsDone: new Set(),
  };
  startRound(b);
  return b;
}

export function terrainAt(b, x, y) { return TERRAIN[b.grid[y][x]]; }
export function unitAt(b, x, y) { return b.units.find(u => u.alive && u.x === x && u.y === y) || null; }
export function activeUnit(b) { return b.units.find(u => u.uid === b.activeUid) || null; }

export function startRound(b) {
  b.queue = b.units.filter(u => u.alive)
    .sort((a, c) => c.spd - a.spd || (a.side === 'hero' ? -1 : 1) || a.uid - c.uid)
    .map(u => u.uid);
  for (const u of b.units) u.acted = false;
  advance(b);
}

// Move to the next living unit in the initiative queue; roll the round over.
export function advance(b) {
  while (b.queue.length) {
    const u = b.units.find(x => x.uid === b.queue[0]);
    if (u && u.alive && !u.acted) { b.activeUid = u.uid; return u; }
    b.queue.shift();
  }
  b.round++;
  spawnReinforcements(b);
  checkEnd(b);
  if (b.over) { b.activeUid = null; return null; }
  startRound(b);
  return activeUnit(b);
}

function spawnReinforcements(b) {
  for (const r of b.map.reinforcements || []) {
    if (r.round === b.round && !b.reinforcementsDone.has(r.round)) {
      b.reinforcementsDone.add(r.round);
      for (const [kind, x, y] of r.foes) if (!unitAt(b, x, y)) b.units.push(makeEnemy(kind, x, y, b.mapIndex));
      b.log.push('Enemy reinforcements arrive!');
    }
  }
}

// Dijkstra over terrain costs. Allies can be passed through, enemies block,
// nobody may stop on an occupied tile. Returns Map key -> {x,y,cost,path}.
export function moveRange(b, unit, movePts) {
  const pts = movePts == null ? unit.move : movePts;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, c) => a.cost - c.cost);
    const cur = frontier.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(b, x, y);
      if (t.cost >= 99) continue;
      const occ = unitAt(b, x, y);
      if (occ && occ.side !== unit.side) continue; // enemies block the path
      const cost = cur.cost + t.cost;
      if (cost > pts) continue;
      const k = key(x, y);
      if (!best.has(k) || best.get(k).cost > cost) {
        const node = { x, y, cost, path: [...cur.path, { x, y }] };
        best.set(k, node);
        frontier.push(node);
      }
    }
  }
  // Cannot stop on an occupied tile (except own start).
  for (const [k, n] of [...best]) {
    const occ = unitAt(b, n.x, n.y);
    if (occ && occ.uid !== unit.uid) best.delete(k);
  }
  return best;
}

// Tiles a unit could attack from a given tile (weapon range + high ground).
export function attackTilesFrom(b, unit, x, y) {
  const bonus = terrainAt(b, x, y).range && unit.rMax > 1 ? 1 : 0;
  const out = [];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= unit.rMin && d <= unit.rMax + bonus) out.push({ x: tx, y: ty });
  }
  return out;
}
export function canHitFrom(b, unit, x, y, target) {
  const bonus = terrainAt(b, x, y).range && unit.rMax > 1 ? 1 : 0;
  const d = Math.abs(target.x - x) + Math.abs(target.y - y);
  return d >= unit.rMin && d <= unit.rMax + bonus;
}

// Combat forecast: damage, hit %, crit %, and the counterattack if any.
export function forecast(b, att, def, opts) {
  const o = opts || {};
  const ax = o.ax == null ? att.x : o.ax, ay = o.ay == null ? att.y : o.ay;
  const tDef = terrainAt(b, def.x, def.y), tAtt = terrainAt(b, ax, ay);
  const ignoreCover = !!o.ignoreCover;
  let dmg = Math.max(1, att.atk + (o.bonus || 0) - def.def - (ignoreCover ? 0 : tDef.def));
  // Forecast must match strike(): guard halves, the boss ward cuts a third.
  if (def.guard) dmg = Math.max(1, Math.ceil(dmg / 2));
  if (def.boss && b.units.some(u => u.alive && u.side === 'enemy' && u.healer)) dmg = Math.max(1, Math.ceil(dmg * 2 / 3));
  const hit = clamp(att.hit + tAtt.hit - (ignoreCover ? 0 : tDef.evade) - Math.max(0, def.spd - att.spd), 35, 100);
  const crit = clamp(att.crit + (o.critBonus || 0), 0, 80);
  let counter = null;
  if (!o.noCounter && def.alive && canHitFrom(b, { ...def, x: def.x, y: def.y }, def.x, def.y, { x: ax, y: ay })) {
    let cdmg = Math.max(1, def.atk - att.def - tAtt.def);
    if (att.guard) cdmg = Math.max(1, Math.ceil(cdmg / 2));
    const chit = clamp(def.hit + tDef.hit - tAtt.evade - Math.max(0, att.spd - def.spd), 35, 100);
    counter = { dmg: cdmg, hit: chit, crit: def.crit };
  }
  return { dmg, hit, crit, counter, kill: dmg >= def.hp, counterKill: counter ? counter.dmg >= att.hp : false };
}

// Resolve one strike. Returns an event list the UI animates; pure state change.
export function strike(b, att, def, opts) {
  const o = opts || {};
  const f = forecast(b, att, def, o);
  const events = [];
  const roll = b.rng() * 100;
  if (roll < f.hit) {
    const isCrit = b.rng() * 100 < f.crit;
    let dmg = isCrit ? Math.ceil(f.dmg * 1.7) : f.dmg;
    if (def.guard) dmg = Math.max(1, Math.ceil(dmg / 2));
    if (def.boss && b.units.some(u => u.alive && u.side === 'enemy' && u.healer)) { dmg = Math.max(1, Math.ceil(dmg * 2 / 3)); events.push({ type: 'ward', def: def.uid, x: def.x, y: def.y }); }
    def.hp -= dmg;
    events.push({ type: 'hit', att: att.uid, def: def.uid, dmg, crit: isCrit, x: def.x, y: def.y });
    if (o.poison && def.hp > 0) { def.poison = 3; events.push({ type: 'poisoned', def: def.uid, x: def.x, y: def.y }); }
    if (def.hp <= 0) killUnit(b, att, def, events);
    else maybePhase2(b, def, events);
  } else {
    events.push({ type: 'miss', att: att.uid, def: def.uid, x: def.x, y: def.y });
  }
  // Counterattack if the defender survived and can reach the attacker.
  if (def.alive && att.alive && f.counter && !o.noCounter) {
    const croll = b.rng() * 100;
    if (croll < f.counter.hit) {
      const isCrit = b.rng() * 100 < f.counter.crit;
      let dmg = isCrit ? Math.ceil(f.counter.dmg * 1.7) : f.counter.dmg;
      if (att.guard) dmg = Math.max(1, Math.ceil(dmg / 2));
      att.hp -= dmg;
      events.push({ type: 'counter', att: def.uid, def: att.uid, dmg, crit: isCrit, x: att.x, y: att.y });
      if (att.hp <= 0) killUnit(b, def, att, events);
      else maybePhase2(b, att, events);
    } else {
      events.push({ type: 'counter-miss', att: def.uid, def: att.uid, x: att.x, y: att.y });
    }
  }
  return events;
}

function maybePhase2(b, u, events) {
  if (u.kind === 'tyrant' && u.phase === 1 && u.hp <= u.maxhp / 2) {
    u.phase = 2; u.atk += 3; u.spd += 3; u.move += 1;
    events.push({ type: 'phase2', def: u.uid, x: u.x, y: u.y, text: 'THE TYRANT IGNITES!' });
    b.log.push('The Pyre Tyrant ignites — faster and fiercer!');
  }
}

export function killUnit(b, killer, victim, events) {
  victim.hp = 0; victim.alive = false;
  events.push({ type: 'death', def: victim.uid, x: victim.x, y: victim.y, name: victim.name });
  b.log.push(`${victim.name} falls.`);
  if (victim.side === 'enemy') {
    b.kills++; b.goldEarned += victim.gold || 0;
    if (killer && killer.side === 'hero') gainXp(b, killer, victim.xp || 30, events);
  }
}

export function gainXp(b, hero, amount, events) {
  if (hero.side !== 'hero' || !hero.alive) return;
  hero.xp += amount;
  events.push({ type: 'xp', def: hero.uid, amount, x: hero.x, y: hero.y });
  while (hero.xp >= 100) {
    hero.xp -= 100; hero.level++;
    hero.maxhp += 3; hero.hp = Math.min(hero.maxhp, hero.hp + 6);
    hero.atk += 1; if (hero.level % 2 === 0) hero.def += 1;
    hero.pendingChoice = (hero.pendingChoice || 0) + 1;
    events.push({ type: 'levelup', def: hero.uid, level: hero.level, x: hero.x, y: hero.y });
    b.log.push(`${hero.name} reaches level ${hero.level}!`);
  }
}

// Start-of-turn upkeep: poison ticks, fort healing, cooldowns, guard expiry.
export function beginTurn(b, unit) {
  const events = [];
  if (b.seizePending === unit.uid && unit.alive && b.grid[unit.y][unit.x] === 'S') { b.seized = true; checkEnd(b); }
  if (b.seizePending === unit.uid) b.seizePending = null;
  if (unit.guard) unit.guard = false;
  if (unit.cd > 0) unit.cd--;
  const t = terrainAt(b, unit.x, unit.y);
  if (t.heal && unit.hp < unit.maxhp) {
    const amt = Math.min(t.heal, unit.maxhp - unit.hp);
    unit.hp += amt;
    events.push({ type: 'heal', def: unit.uid, dmg: amt, x: unit.x, y: unit.y });
  }
  if (unit.poison > 0) {
    unit.poison--;
    unit.hp -= 5;
    events.push({ type: 'poison-tick', def: unit.uid, dmg: 5, x: unit.x, y: unit.y });
    if (unit.hp <= 0) killUnit(b, null, unit, events);
  }
  return events;
}

export function checkEnd(b) {
  if (b.over) return b.over;
  const heroes = b.units.filter(u => u.side === 'hero' && u.alive);
  const foes = b.units.filter(u => u.side === 'enemy' && u.alive);
  if (!heroes.length || b.round > 25) b.over = 'defeat';
  else if (b.map.objective === 'rout' && !foes.length) b.over = 'victory';
  else if (b.map.objective === 'boss' && !foes.some(u => u.boss)) b.over = 'victory';
  else if (b.map.objective === 'seize' && b.seized) b.over = 'victory';
  else if (b.map.objective === 'survive' && (b.round > (b.map.surviveRounds || 6) || !foes.length)) b.over = 'victory';
  return b.over;
}

// Enemy danger zone: every tile any living enemy could attack next turn.
export function dangerZone(b) {
  const set = new Set();
  for (const e of b.units.filter(u => u.side === 'enemy' && u.alive)) {
    for (const n of moveRange(b, e).values())
      for (const t of attackTilesFrom(b, e, n.x, n.y)) set.add(key(t.x, t.y));
  }
  return set;
}

// ---- AI -----------------------------------------------------------------
// Score every (destination, target) pair: kills first, then expected damage,
// cover, counter risk and closing distance. Healers mend the most wounded ally.
// The same brain drives enemies and the headless player-bot (with noise).
export function planTurn(b, unit, rng, noise) {
  const foes = b.units.filter(u => u.alive && u.side !== unit.side);
  const allies = b.units.filter(u => u.alive && u.side === unit.side);
  const reach = moveRange(b, unit);
  let best = null;
  const consider = (score, plan) => {
    const s = score + (noise ? rng() * noise : 0);
    if (!best || s > best.score) best = { score: s, ...plan };
  };
  // Healing plan.
  if (unit.healer || unit.kind === 'liora') {
    const wounded = allies.filter(a => a.hp < a.maxhp - 4).sort((x, y) => x.hp / x.maxhp - y.hp / y.maxhp);
    for (const n of reach.values()) for (const a of wounded) {
      const d = Math.abs(a.x - n.x) + Math.abs(a.y - n.y);
      if (d >= 1 && d <= 2) consider(60 + (a.maxhp - a.hp) * 2 - n.cost, { dest: n, healTarget: a });
    }
    if (best && wounded.length && wounded[0].hp / wounded[0].maxhp < 0.75) return best;
    best = null;
  }
  for (const n of reach.values()) {
    const t = terrainAt(b, n.x, n.y);
    const coverScore = t.evade * 0.25 + t.def * 2;
    for (const foe of foes) {
      if (!canHitFrom(b, unit, n.x, n.y, foe)) continue;
      const f = forecast(b, unit, foe, { ax: n.x, ay: n.y });
      let score = f.dmg * (f.hit / 100) * 3 + coverScore - n.cost * 0.4;
      if (f.kill && f.hit >= 60) score += 120;                    // secure the kill
      if (foe.hp <= f.dmg) score += 40;
      score += (1 - foe.hp / foe.maxhp) * 18;                     // focus wounded
      if (foe.cls === 'Tide Cleric' || foe.healer) score += 22;   // hunt healers
      if (f.counter) score -= f.counter.dmg * (f.counter.hit / 100) * 2.2;
      if (f.counterKill) score -= 90;                             // do not suicide
      if (unit.hp / unit.maxhp < 0.35) score -= 15;
      consider(score, { dest: n, target: foe });
    }
    // No target in reach: advance toward the nearest foe / objective, prefer cover.
    const nearest = Math.min(...foes.map(f => Math.abs(f.x - n.x) + Math.abs(f.y - n.y)), 99);
    let score = -nearest * 3 + coverScore - n.cost * 0.3;
    if (b.map.objective === 'seize' && unit.side === 'hero') {
      const s = seizeTiles(b);
      if (s.length) score -= Math.min(...s.map(p => Math.abs(p.x - n.x) + Math.abs(p.y - n.y))) * 4;
      if (b.grid[n.y][n.x] === 'S') score += 200;
    }
    if (b.map.objective === 'seize' && unit.side === 'enemy') {
      // Defenders hold the Banner Point: standing on it blocks the seize.
      const s = seizeTiles(b);
      if (s.length) {
        const dS = Math.min(...s.map(p => Math.abs(p.x - n.x) + Math.abs(p.y - n.y)));
        score -= dS * 2.6;
        if (b.grid[n.y][n.x] === 'S') score += 90;
        else if (dS === 1) score += 26;
      }
    }
    if (unit.hp / unit.maxhp < 0.3 && t.heal) score += 30;        // retreat to fort
    consider(score, { dest: n, target: null });
  }
  return best;
}

export function seizeTiles(b) {
  const out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b.grid[y][x] === 'S') out.push({ x, y });
  return out;
}

// Execute a planned turn instantly (simulator + AI fast path). Returns events.
export function executePlan(b, unit, plan) {
  const events = [];
  if (!plan) { unit.acted = true; return events; }
  unit.x = plan.dest.x; unit.y = plan.dest.y;
  if (plan.healTarget && plan.healTarget.alive) {
    const amt = Math.min(14, plan.healTarget.maxhp - plan.healTarget.hp);
    plan.healTarget.hp += amt; plan.healTarget.poison = 0;
    events.push({ type: 'heal', def: plan.healTarget.uid, dmg: amt, x: plan.healTarget.x, y: plan.healTarget.y });
    gainXp(b, unit, 18, events);
  } else if (plan.target && plan.target.alive) {
    events.push(...strike(b, unit, plan.target, { poison: !!unit.poisoner }));
    if (unit.side === 'hero') gainXp(b, unit, 12, events);
  }
  if (unit.side === 'hero' && b.grid[unit.y][unit.x] === 'S') b.seizePending = unit.uid;
  unit.acted = true;
  checkEnd(b);
  return events;
}
