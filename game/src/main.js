// EMBER BANNER — game controller: screens, input (mouse + keyboard + touch),
// turn flow with animated movement/combat, abilities, campaign persistence.
// How to play: click a blue tile to move, click a red enemy for the forecast,
// click again to strike. Press H in game for the full tutorial.
import { HEROES, MAPS, SHOP, LEVEL_CHOICES } from './data.js';
import {
  W, H, key, dist, createBattle, activeUnit, advance, beginTurn, moveRange,
  attackTilesFrom, canHitFrom, forecast, strike, gainXp, planTurn, dangerZone,
  checkEnd, unitAt, makeRng, terrainAt,
} from './engine.js';
import { Juice, drawBattle, drawTitle, drawCampaign, drawShop, drawHelp, cx, cy, TILE, BX, BY, lerp, easeInOut } from './render.js';
import { Sound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed') || 20261213);

// ---- campaign persistence (localStorage) -----------------------------------
function freshCampaign() {
  return { unlocked: 0, finished: false, gold: 120, potions: 2, bought: [], heroes: {}, score: 0, muted: false };
}
function loadCampaign() {
  try {
    const raw = localStorage.getItem('ember-banner-save');
    if (raw) {
      const c = { ...freshCampaign(), ...JSON.parse(raw) };
      if (!c.heroes || typeof c.heroes !== 'object') c.heroes = {};
      if (!Array.isArray(c.bought)) c.bought = [];
      for (const k of ['unlocked', 'gold', 'potions', 'score']) if (!Number.isFinite(c[k])) c[k] = freshCampaign()[k];
      c.potions = Math.max(0, Math.min(5, c.potions));
      return c;
    }
  } catch (e) { /* private mode: play without saving */ }
  return freshCampaign();
}
const campaign = loadCampaign();
function save() {
  try { localStorage.setItem('ember-banner-save', JSON.stringify(campaign)); } catch (e) { /* ignore */ }
}

const st = {
  screen: 'title', t: 0, mouse: { x: -99, y: -99 }, buttons: [],
  battle: null, phase: 'move', reach: null, threatTiles: null, actionTiles: null,
  abilityMode: null, forecast: null, forecastTarget: null, inspectUid: null,
  cursor: { x: 7, y: 5 }, hoverPath: null, showDanger: false, danger: null,
  animating: false, paused: false, banner: null, battleTime: 0, showEnd: false,
  animPos: new Map(), flashUnit: new Map(), levelQueue: [], shopMsg: '',
  juice: new Juice(), sound: new Sound(), campaign, score: campaign.score || 0, displayScore: campaign.score || 0,
  titleParty: null, frozen: false, attempt: 0, movedFrom: null, lastRound: 0,
  ffHeld: false, ffToggle: false, deployZone: null, deploySel: null, battleGen: 0, battleFinished: false,
};
st.sound.muted = !!campaign.muted;
st.titleParty = HEROES.map((h, i) => ({
  uid: 900 + i, side: 'hero', kind: h.id, name: h.name, cls: h.cls, glyph: h.glyph,
  color: h.color, accent: h.accent, facing: 1, hp: h.hp, maxhp: h.hp, level: 1, poison: 0, guard: false,
}));
window.__EMBER__ = st;
const speedFactor = () => ((st.ffHeld || st.ffToggle) && st.phase === 'enemy' ? 2.6 : 1);
const sleep = ms => new Promise(r => setTimeout(r, ms / speedFactor()));
const say = s => { if (statusEl) statusEl.textContent = s; };

function showBanner(title, sub, dur) {
  st.banner = { title, sub: sub || '', life: 0, max: dur || 1.6 };
  st.sound.banner();
}

// ---- battle setup -----------------------------------------------------------
function startBattle(mapIndex) {
  st.battleGen++; // invalidate any async loop still running for the old battle
  st.battle = createBattle(mapIndex, campaign, seedParam + mapIndex * 131 + st.attempt * 17);
  st.screen = 'battle'; st.battleTime = 0; st.showEnd = false; st.paused = false;
  st.showDanger = false; st.danger = null; st.levelQueue = []; st.lastRound = 0;
  st.battleFinished = false; st.animating = false; st.forecast = null; st.forecastTarget = null;
  st.battle.log.push(st.battle.map.intro);
  showBanner(st.battle.map.title, st.battle.map.objectiveText, 2.2);
  say(st.battle.map.title + '. ' + st.battle.map.objectiveText + ' Deploy your heroes, then begin.');
  setupDeploy();
}

// Deployment: heroes may rearrange inside the green zone (swap or move)
// before the first turn. Zone = passable tiles within 2 of any hero start.
function setupDeploy() {
  const b = st.battle;
  st.phase = 'deploy'; st.deploySel = null; st.reach = null; st.actionTiles = null;
  st.deployZone = new Set();
  for (const h of b.units.filter(u => u.side === 'hero'))
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (Math.abs(x - h.x) + Math.abs(y - h.y) <= 2 && terrainAt(b, x, y).cost < 99) {
        const occ = unitAt(b, x, y);
        if (!occ || occ.side === 'hero') st.deployZone.add(key(x, y));
      }
  const first = b.units.find(u => u.side === 'hero');
  st.cursor = { x: first.x, y: first.y }; st.inspectUid = first.uid;
  refreshDanger();
}
function beginBattle() {
  if (st.phase !== 'deploy' || !st.battle) return;
  st.deployZone = null; st.deploySel = null;
  st.sound.confirm();
  showBanner('⚔ BATTLE!', st.battle.map.objectiveText, 1.3);
  say('Battle begins. ' + st.battle.map.objectiveText);
  runTurns();
}
function deployClick(tile) {
  const b = st.battle, occ = unitAt(b, tile.x, tile.y);
  if (occ && occ.side === 'hero' && !(st.deploySel && st.deploySel !== occ.uid && st.deployZone.has(key(tile.x, tile.y)))) {
    st.deploySel = occ.uid; st.inspectUid = occ.uid; st.sound.select();
    say(`${occ.name} selected — click a green tile to move or swap.`);
    return;
  }
  if (!st.deploySel || !st.deployZone.has(key(tile.x, tile.y))) return;
  const sel = b.units.find(u => u.uid === st.deploySel);
  if (!sel) return;
  if (occ && occ.side === 'hero') { const ox = sel.x, oy = sel.y; sel.x = occ.x; sel.y = occ.y; occ.x = ox; occ.y = oy; }
  else if (!occ) { sel.x = tile.x; sel.y = tile.y; }
  else return;
  st.juice.burst(cx(sel.x), cy(sel.y) - 10, 16, ['#8dffab', '#ffffff'], 130, 0.6, 120, 3.6);
  st.sound.select();
  say(`${sel.name} deployed. Click another hero, or begin the battle.`);
}

function setupHeroPhase() {
  const b = st.battle, u = activeUnit(b);
  st.phase = 'move'; st.abilityMode = null; st.forecast = null; st.forecastTarget = null;
  st.movedFrom = null; st.actionTiles = null;
  st.reach = moveRange(b, u);
  st.threatTiles = new Set();
  for (const n of st.reach.values()) for (const t of attackTilesFrom(b, u, n.x, n.y)) st.threatTiles.add(key(t.x, t.y));
  st.cursor = { x: u.x, y: u.y };
  st.inspectUid = null;
  refreshDanger();
  say(`${u.name}'s turn. Click a blue tile to move.`);
}
function refreshDanger() { if (st.showDanger && st.battle) st.danger = dangerZone(st.battle); }

// In move phase, hovering an enemy inside attack reach previews the forecast
// from the best reachable tile that can hit it (and the path to that tile).
function updateForecastPreview(tile) {
  if (st.phase !== 'move' || !st.reach || !st.battle) return;
  const b = st.battle, u = activeUnit(b);
  const occ = tile && unitAt(b, tile.x, tile.y);
  if (!u || !occ || occ.side !== 'enemy' || !st.threatTiles || !st.threatTiles.has(key(occ.x, occ.y))) {
    if (st.forecastTarget) { st.forecast = null; st.forecastTarget = null; }
    return;
  }
  let best = null;
  for (const n of st.reach.values()) {
    if (!canHitFrom(b, u, n.x, n.y, occ)) continue;
    const f = forecast(b, u, occ, { ax: n.x, ay: n.y });
    const score = f.dmg * f.hit - (f.counter ? f.counter.dmg * f.counter.hit * 0.7 : 0) + (f.kill ? 400 : 0) - n.cost;
    if (!best || score > best.score) best = { score, f, node: n };
  }
  if (best) {
    st.forecast = best.f; st.forecastTarget = occ; st.inspectUid = occ.uid;
    st.hoverPath = best.node.path.length > 1 ? best.node.path : null;
  }
}

// ---- animation helpers -------------------------------------------------------
async function tweenUnit(u, path, speed) {
  if (!path || path.length < 2) return;
  const pts = path.map(p => ({ x: cx(p.x), y: cy(p.y) }));
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); segs.push(d); total += d; }
  const dur = Math.max(0.22, total / (speed || 330));
  const t0 = performance.now();
  let lastStep = 0;
  while (true) {
    const t = Math.min(1, (performance.now() - t0) / (dur * 1000));
    let d = easeInOut(t) * total, i = 0;
    while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const f = segs[i] ? d / segs[i] : 0;
    const x = lerp(pts[i].x, pts[i + 1].x, f), y = lerp(pts[i].y, pts[i + 1].y, f) - Math.sin(f * Math.PI) * 7;
    u.facing = pts[i + 1].x >= pts[i].x ? 1 : -1;
    st.animPos.set(u.uid, { x, y, squash: 1 - Math.sin(f * Math.PI) * 0.08 });
    if (performance.now() - lastStep > 150) { st.sound.move(); lastStep = performance.now(); }
    if (t >= 1) break;
    await sleep(16);
  }
  st.animPos.delete(u.uid);
}
async function lunge(u, target) {
  const sx = cx(u.x), sy = cy(u.y);
  const dx = Math.sign(target.x - u.x) * 20, dy = Math.sign(target.y - u.y) * 14;
  u.facing = target.x >= u.x ? 1 : -1;
  for (let i = 0; i <= 6; i++) { const f = Math.sin((i / 6) * Math.PI); st.animPos.set(u.uid, { x: sx + dx * f, y: sy + dy * f, squash: 1 - f * 0.1 }); await sleep(22); }
  st.animPos.delete(u.uid);
}
function projectile(from, to, color) {
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    setTimeout(() => {
      const f = i / steps;
      st.juice.burst(lerp(cx(from.x), cx(to.x), f), lerp(cy(from.y) - 14, cy(to.y) - 14, f) - Math.sin(f * Math.PI) * 34, 2, [color, '#ffffff'], 26, 0.32, 0, 3.4);
    }, i * 17 / speedFactor());
  }
  return sleep(steps * 17); // sleep() already divides by speedFactor
}

// Animate engine events: hits, crits, misses, heals, deaths, level-ups.
async function animateEvents(events, attacker) {
  for (const ev of events) {
    const b = st.battle;
    if (!b) return; // battle abandoned mid-animation
    const def = b.units.find(u => u.uid === ev.def);
    const att = b.units.find(u => u.uid === ev.att) || attacker;
    const px = cx(ev.x), py = cy(ev.y);
    if (ev.type === 'hit' || ev.type === 'counter') {
      if (att && def && dist(att, def) > 1) await projectile(att, def, att.side === 'hero' ? '#ffd166' : '#ff8a75');
      else if (att && def) await lunge(att, def);
      st.sound.swing();
      st.flashUnit.set(ev.def, 0.85);
      st.juice.burst(px, py - 12, ev.crit ? 34 : 18, ['#ff5a4e', '#ffb347', '#ffffff'], ev.crit ? 300 : 210, 0.65, 380, 4.4);
      st.juice.float(px, py - 52, ev.crit ? `CRIT ${ev.dmg}!` : `${ev.dmg}`, ev.crit ? '#ffd166' : '#ffffff', ev.crit ? 34 : 27);
      st.juice.addShake(ev.crit ? 11 : 5);
      if (ev.crit) { st.juice.hitStop = 0.13; st.juice.addFlash('255,210,120', 0.22); st.sound.crit(); }
      else st.sound.hit();
      await sleep(ev.crit ? 430 : 330);
      st.flashUnit.delete(ev.def);
    } else if (ev.type === 'miss' || ev.type === 'counter-miss') {
      if (att && def) await lunge(att, def);
      st.juice.float(px, py - 52, 'MISS', '#bdb4d4', 23);
      st.sound.miss();
      await sleep(300);
    } else if (ev.type === 'heal') {
      st.juice.burst(px, py - 8, 22, ['#7ef0c9', '#b8ffd8', '#ffffff'], 90, 0.9, -160, 4);
      st.juice.float(px, py - 52, `+${ev.dmg}`, '#7ef0c9', 27);
      st.sound.heal();
      await sleep(380);
    } else if (ev.type === 'poisoned' || ev.type === 'poison-tick') {
      st.juice.burst(px, py - 10, 14, ['#9dff57', '#5ca832'], 110, 0.7, 120, 4);
      st.juice.float(px, py - 52, ev.type === 'poison-tick' ? `☠ ${ev.dmg}` : '☠ POISONED', '#9dff57', 23);
      st.sound.poison();
      await sleep(330);
    } else if (ev.type === 'death') {
      st.juice.burst(px, py - 12, 42, ['#ffffff', '#ffb347', '#ff5a4e'], 280, 0.95, 300, 4.6);
      st.juice.float(px, py - 58, '☠ ' + ev.name, '#ff8a75', 24);
      st.juice.addShake(8); st.sound.death();
      if (def && def.side === 'enemy') st.score += 50;
      await sleep(520);
    } else if (ev.type === 'levelup') {
      st.juice.burst(px, py - 10, 46, ['#ffd166', '#57b6ff', '#ffffff'], 240, 1.1, -60, 4.4);
      st.juice.float(px, py - 62, `★ LEVEL ${ev.level}!`, '#ffd166', 30);
      st.sound.levelup();
      if (def && def.side === 'hero') queueLevelChoice(def);
      await sleep(560);
    } else if (ev.type === 'xp') {
      st.juice.float(px + 24, py - 40, `+${ev.amount} XP`, '#9fd8ff', 16);
    } else if (ev.type === 'phase2') {
      showBanner('🔥 THE TYRANT IGNITES! 🔥', 'Faster, fiercer — hold the line!', 1.9);
      st.juice.burst(px, py - 16, 70, ['#ff5a2e', '#ffb347', '#ffd166'], 340, 1.1, -40, 5);
      st.juice.addShake(13); st.juice.addFlash('255,120,50', 0.3); st.sound.fire();
      await sleep(900);
    } else if (ev.type === 'ward') {
      st.juice.float(px, py - 66, '⛨ WARDED', '#c9a8ff', 18);
    }
  }
  // Boon choices are modal: no further turns run behind the level-up screen,
  // and consecutive level-ups are chosen one after another.
  while (st.levelQueue.length && st.battle) await new Promise(r => setTimeout(r, 90));
}

function queueLevelChoice(unit) {
  const rng = makeRng(seedParam + unit.uid * 31 + unit.level * 7);
  const pool = [...LEVEL_CHOICES];
  const choices = [];
  for (let i = 0; i < 3; i++) choices.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  st.levelQueue.push({ unit, choices });
}
function applyBoon(unit, id) {
  if (id === 'might') unit.atk += 2;
  else if (id === 'vigor') { unit.maxhp += 6; unit.hp += 6; }
  else if (id === 'swift') { unit.spd += 2; unit.move += 1; }
  else if (id === 'guard') unit.def += 2;
  else if (id === 'keen') unit.crit += 10;
  st.juice.burst(cx(unit.x), cy(unit.y) - 12, 30, ['#ffd166', '#ffffff'], 200, 0.8, -40, 4);
  st.sound.confirm();
}

// ---- turn engine --------------------------------------------------------------
async function runTurns() {
  const b = st.battle, gen = st.battleGen;
  if (!b || st.frozen) return;
  const stale = () => gen !== st.battleGen || st.battle !== b;
  while (b && !b.over) {
    if (stale()) return;
    const u = activeUnit(b);
    if (!u) break;
    if (b.round !== st.lastRound) {
      st.lastRound = b.round;
      if (b.round > 1) showBanner(`ROUND ${b.round}`, b.map.objective === 'survive' ? `Survive to round ${(b.map.surviveRounds || 6) + 1}` : '', 1.25);
    }
    st.animating = true;
    const upEvents = beginTurn(b, u);
    if (upEvents.length) await animateEvents(upEvents, u);
    if (stale()) return;
    checkEnd(b);
    if (b.over) break;
    if (!u.alive) { u.acted = true; advance(b); continue; }
    if (u.side === 'hero') {
      st.animating = false;
      setupHeroPhase();
      return; // wait for player input; endHeroTurn() resumes the loop
    }
    // enemy turn: plan, walk, strike
    st.phase = 'enemy'; st.reach = null; st.forecast = null; st.forecastTarget = null;
    st.inspectUid = u.uid; st.cursor = { x: u.x, y: u.y };
    await sleep(340);
    if (stale()) return;
    const plan = planTurn(b, u, b.rng, 2);
    if (plan) {
      await tweenUnit(u, plan.dest.path);
      if (stale()) return;
      u.x = plan.dest.x; u.y = plan.dest.y;
      if (plan.healTarget && plan.healTarget.alive) {
        const amt = Math.min(14, plan.healTarget.maxhp - plan.healTarget.hp);
        plan.healTarget.hp += amt; plan.healTarget.poison = 0;
        b.log.push(`${u.name} mends ${plan.healTarget.name} (+${amt}).`);
        await animateEvents([{ type: 'heal', def: plan.healTarget.uid, dmg: amt, x: plan.healTarget.x, y: plan.healTarget.y }], u);
      } else if (plan.target && plan.target.alive) {
        b.log.push(`${u.name} attacks ${plan.target.name}!`);
        await animateEvents(strike(b, u, plan.target, { poison: !!u.poisoner }), u);
      }
    }
    if (stale()) return;
    u.acted = true;
    checkEnd(b);
    refreshDanger();
    advance(b);
  }
  if (!stale()) finishBattle();
}

async function endHeroTurn() {
  const b = st.battle;
  if (!b) return;
  const u = activeUnit(b);
  if (u) {
    if (b.grid[u.y][u.x] === 'S') { b.seizePending = u.uid; b.log.push(`${u.name} holds the Banner Point — survive the round!`); }
    u.acted = true;
  }
  st.phase = 'enemy'; st.forecast = null; st.forecastTarget = null; st.actionTiles = null;
  refreshDanger(); // a kill this turn shrinks the danger zone immediately
  checkEnd(b);
  advance(b);
  await runTurns();
}

function finishBattle() {
  const b = st.battle;
  if (!b || !b.over || st.battleFinished) return; // never pay out twice
  st.battleFinished = true;
  const gen = st.battleGen;
  st.animating = false;
  // persist hero growth as bonuses over base stats
  for (const u of b.units.filter(x => x.side === 'hero')) {
    const spec = HEROES.find(h => h.id === u.kind);
    campaign.heroes[u.kind] = {
      level: u.level, xp: u.xp, maxhp: u.maxhp - spec.hp, atk: u.atk - spec.atk,
      def: u.def - spec.def, spd: u.spd - spec.spd, move: u.move - spec.move,
      hit: u.hit - spec.hit, crit: u.crit - spec.crit,
    };
  }
  const win = b.over === 'victory';
  campaign.gold += b.goldEarned + (win ? b.map.reward : 0);
  if (win) {
    st.score += 300 + Math.max(0, (b.map.par - b.round + 3)) * 40 + b.units.filter(u => u.side === 'hero' && u.alive).length * 60;
    if (b.mapIndex >= campaign.unlocked && b.mapIndex < 4) campaign.unlocked = b.mapIndex + 1;
    if (b.mapIndex === 4) campaign.finished = true;
  }
  campaign.score = st.score;
  save();
  setTimeout(() => {
    if (gen !== st.battleGen || st.battle !== b) return;
    st.showEnd = true;
    if (win) { st.sound.victory(); st.juice.embers(200, 500, 880, 240, 90); }
    else st.sound.defeat();
    say(win ? 'Victory!' : 'Defeat. Retry the battle.');
  }, 650);
}

// ---- player actions -------------------------------------------------------------
async function heroMoveTo(node) {
  const b = st.battle, u = activeUnit(b);
  st.animating = true; st.hoverPath = null;
  st.movedFrom = { x: u.x, y: u.y };
  await tweenUnit(u, node.path);
  u.x = node.x; u.y = node.y;
  st.animating = false;
  st.phase = 'action';
  st.actionTiles = attackTilesFrom(b, u, u.x, u.y);
  st.forecast = null; st.forecastTarget = null;
  refreshDanger();
  say(`${u.name} moved. Click a red enemy to attack, Q for ability, E to wait.`);
}

async function heroAttack(target, opts) {
  const b = st.battle, u = activeUnit(b);
  st.animating = true; st.forecast = null; st.forecastTarget = null;
  b.log.push(`${u.name} attacks ${target.name}!`);
  const events = strike(b, u, target, opts || {});
  gainXp(b, u, 12, events);
  await animateEvents(events, u);
  st.animating = false;
  if (st.battle !== b) return;
  checkEnd(b);
  if (b.over) { finishBattle(); return; }
  await endHeroTurn();
}

async function heroAbilityAt(tile) {
  const b = st.battle, u = activeUnit(b), mode = st.abilityMode;
  st.animating = true; st.forecast = null; st.forecastTarget = null;
  const events = [];
  if (mode === 'mend') {
    const ally = unitAt(b, tile.x, tile.y);
    const amt = Math.min(14, ally.maxhp - ally.hp);
    ally.hp += amt; ally.poison = 0;
    b.log.push(`${u.name} mends ${ally.name} (+${amt}).`);
    events.push({ type: 'heal', def: ally.uid, dmg: amt, x: ally.x, y: ally.y });
    gainXp(b, u, 18, events);
  } else if (mode === 'volley' || mode === 'nova') {
    const area = mode === 'volley'
      ? Array.from({ length: 9 }, (_, i) => ({ x: tile.x + (i % 3) - 1, y: tile.y + Math.floor(i / 3) - 1 }))
      : [tile, { x: tile.x + 1, y: tile.y }, { x: tile.x - 1, y: tile.y }, { x: tile.x, y: tile.y + 1 }, { x: tile.x, y: tile.y - 1 }];
    st.sound.fire();
    for (const p of area) if (p.x >= 0 && p.y >= 0 && p.x < W && p.y < H)
      st.juice.burst(cx(p.x), cy(p.y) - 10, 16, mode === 'nova' ? ['#ff7a3c', '#ffb347', '#ffd166'] : ['#c9e89a', '#ffffff'], 230, 0.7, 260, 4.2);
    st.juice.addShake(7); st.juice.addFlash('255,150,70', 0.2);
    await sleep(360);
    for (const p of area) {
      const foe = unitAt(b, p.x, p.y);
      if (foe && foe.side === 'enemy') {
        const opts = mode === 'volley' ? { bonus: -Math.ceil(u.atk * 0.3), noCounter: true } : { ignoreCover: true, noCounter: true };
        events.push(...strike(b, u, foe, opts));
      }
    }
    b.log.push(`${u.name} unleashes ${u.ability.name}!`);
    gainXp(b, u, 14, events);
    if (u.ability.cd) u.cd = u.ability.cd;
  } else if (mode === 'venom') {
    const foe = unitAt(b, tile.x, tile.y);
    b.log.push(`${u.name} strikes with venom!`);
    events.push(...strike(b, u, foe, { poison: true, bonus: 2 }));
    gainXp(b, u, 12, events);
    u.cd = u.ability.cd;
  } else if (mode === 'gale') {
    const foe = unitAt(b, tile.x, tile.y);
    const reach = moveRange(b, u, 4);
    const spots = [...reach.values()].filter(n => Math.abs(n.x - foe.x) + Math.abs(n.y - foe.y) === 1)
      .sort((a, c) => a.cost - c.cost);
    if (spots.length) { await tweenUnit(u, spots[0].path); u.x = spots[0].x; u.y = spots[0].y; }
    b.log.push(`${u.name} charges with the gale!`);
    events.push(...strike(b, u, foe, { bonus: 4 }));
    gainXp(b, u, 12, events);
    u.cd = u.ability.cd;
  }
  await animateEvents(events, u);
  st.animating = false; st.abilityMode = null;
  if (st.battle !== b) return;
  checkEnd(b);
  if (b.over) { finishBattle(); return; }
  await endHeroTurn();
}

async function heroShieldWall() {
  const b = st.battle, u = activeUnit(b);
  st.animating = true;
  u.guard = true;
  for (const a of b.units.filter(x => x.alive && x.side === 'hero' && dist(x, u) === 1)) a.guard = true;
  b.log.push(`${u.name} raises the Shield Wall!`);
  st.juice.burst(cx(u.x), cy(u.y) - 14, 36, ['#9fd8ff', '#ffffff', '#ffd166'], 190, 0.9, -30, 4.2);
  st.juice.float(cx(u.x), cy(u.y) - 58, '⛨ SHIELD WALL', '#9fd8ff', 26);
  st.sound.confirm();
  u.cd = u.ability.cd;
  const events = [];
  gainXp(b, u, 10, events);
  await sleep(620);
  await animateEvents(events, u);
  st.animating = false;
  await endHeroTurn();
}

function startAbility() {
  const b = st.battle, u = activeUnit(b);
  if (!u || u.side !== 'hero' || u.cd > 0 || st.animating) return;
  if (st.phase === 'ability') { cancelAbility(); return; }
  if (st.phase !== 'action') { say('Move first — abilities are used after moving.'); return; }
  const id = u.ability.id;
  if (id === 'shieldwall') { heroShieldWall(); return; }
  st.abilityMode = id; st.phase = 'ability'; st.forecast = null; st.forecastTarget = null;
  const tiles = [];
  if (id === 'mend') {
    for (const a of b.units.filter(x => x.alive && x.side === 'hero' && dist(x, u) <= 2)) tiles.push({ x: a.x, y: a.y });
  } else if (id === 'volley') {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.abs(x - u.x) + Math.abs(y - u.y); if (d >= 2 && d <= 4) tiles.push({ x, y }); }
  } else if (id === 'nova') {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.abs(x - u.x) + Math.abs(y - u.y); if (d >= 1 && d <= 3) tiles.push({ x, y }); }
  } else if (id === 'venom') {
    for (const e of b.units.filter(x => x.alive && x.side === 'enemy' && dist(x, u) === 1)) tiles.push({ x: e.x, y: e.y });
  } else if (id === 'gale') {
    const reach = moveRange(b, u, 4);
    for (const e of b.units.filter(x => x.alive && x.side === 'enemy'))
      if ([...reach.values()].some(n => Math.abs(n.x - e.x) + Math.abs(n.y - e.y) === 1)) tiles.push({ x: e.x, y: e.y });
  }
  st.actionTiles = tiles;
  st.sound.select();
  say(`${u.ability.name}: choose a target. Esc to cancel.`);
  if (!tiles.length) { say('No valid target for ' + u.ability.name + '.'); cancelAbility(); }
}
function cancelAbility() {
  const u = activeUnit(st.battle);
  st.abilityMode = null;
  st.phase = st.movedFrom ? 'action' : 'move';
  st.actionTiles = st.phase === 'action' && u ? attackTilesFrom(st.battle, u, u.x, u.y) : null;
  st.forecast = null; st.forecastTarget = null;
}

// ---- input ----------------------------------------------------------------------
function tileFromMouse(mx, my) {
  const x = Math.floor((mx - BX) / TILE), y = Math.floor((my - BY) / TILE);
  return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
}
function buttonAt(mx, my) {
  for (let i = st.buttons.length - 1; i >= 0; i--) {
    const b = st.buttons[i];
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b;
  }
  return null;
}

async function handleButton(id) {
  st.sound.ensure();
  if (id === 'mute') { st.sound.setMuted(!st.sound.muted); campaign.muted = st.sound.muted; save(); return; }
  if (id === 'help') { st.prevScreen = st.screen; st.screen = 'help'; st.sound.select(); return; }
  if (id === 'pause') { st.paused = true; return; }
  if (id === 'resume') { st.paused = false; return; }
  if (id === 'restart' || id === 'retry') { st.paused = false; st.attempt++; startBattle(st.battle.mapIndex); return; }
  if (id === 'quit' || id === 'campaign') { st.paused = false; st.battleGen++; st.screen = 'campaign'; st.battle = null; st.levelQueue = []; return; }
  if (id === 'start') { st.screen = 'campaign'; st.sound.confirm(); return; }
  if (id === 'title') { st.screen = 'title'; return; }
  if (id === 'shop') { st.screen = 'shop'; st.shopMsg = ''; return; }
  if (id.startsWith('map')) { st.attempt = 0; startBattle(Number(id.slice(3))); st.sound.confirm(); return; }
  if (id.startsWith('buy:')) {
    const item = SHOP.find(s => s.id === id.slice(4));
    if (!item || campaign.gold < item.price) return;
    if (item.kind !== 'potion' && campaign.bought.includes(item.id)) return;
    if (item.kind === 'potion' && campaign.potions >= 5) { st.shopMsg = 'Draught pouch is full (5).'; return; }
    campaign.gold -= item.price;
    if (item.kind === 'potion') campaign.potions = Math.min(5, campaign.potions + 1);
    else {
      campaign.bought.push(item.id);
      for (const h of HEROES) {
        const c = campaign.heroes[h.id] || (campaign.heroes[h.id] = {});
        c[item.stat] = (c[item.stat] || 0) + item.amt;
        if (item.id === 'tonic') c.crit = (c.crit || 0) + 4;
      }
    }
    st.shopMsg = `Purchased ${item.name}!`;
    st.sound.coin(); save();
    return;
  }
  if (id.startsWith('boon:')) {
    const item = st.levelQueue.shift();
    if (item) applyBoon(item.unit, id.slice(5));
    return;
  }
  if (id === 'next') {
    const idx = st.battle.mapIndex;
    if (idx >= 4) { st.screen = 'campaign'; st.battle = null; }
    else { st.attempt = 0; startBattle(idx + 1); }
    return;
  }
  if (id === 'begin') { beginBattle(); return; }
  if (id === 'ff') { st.ffToggle = !st.ffToggle; st.sound.select(); say(st.ffToggle ? 'Enemy turns fast-forward 2x.' : 'Enemy turns at normal speed.'); return; }
  if (!st.battle || st.animating) return;
  const u = activeUnit(st.battle);
  if (id === 'ability') startAbility();
  else if (id === 'undo' && st.phase === 'action' && st.movedFrom && u) {
    u.x = st.movedFrom.x; u.y = st.movedFrom.y;
    setupHeroPhase(); st.sound.cancel();
  } else if (id === 'potion' && u && u.side === 'hero' && st.phase !== 'deploy' && campaign.potions > 0 && u.hp < u.maxhp) {
    campaign.potions--; save();
    const amt = Math.min(12, u.maxhp - u.hp); u.hp += amt;
    st.juice.burst(cx(u.x), cy(u.y) - 10, 24, ['#ffb347', '#7ef0c9'], 120, 0.8, -120, 4);
    st.juice.float(cx(u.x), cy(u.y) - 54, `+${amt} HP`, '#7ef0c9', 26);
    st.sound.heal();
    st.battle.log.push(`${u.name} drinks an Ember Draught (+${amt}).`);
  } else if (id === 'danger') {
    st.showDanger = !st.showDanger; refreshDanger(); st.sound.select();
  } else if (id === 'wait' && u && u.side === 'hero') {
    st.battle.log.push(`${u.name} waits.`);
    await endHeroTurn();
  }
}

async function handleTile(tile) {
  const b = st.battle;
  if (!b || st.animating || st.paused || b.over || st.levelQueue.length) return;
  const u = activeUnit(b);
  st.cursor = tile;
  if (st.phase === 'deploy') { deployClick(tile); return; }
  const occ = unitAt(b, tile.x, tile.y);
  if (!u || u.side !== 'hero') { if (occ) st.inspectUid = occ.uid; return; }
  if (st.phase === 'move') {
    const node = st.reach && st.reach.get(key(tile.x, tile.y));
    if (node && (node.x !== u.x || node.y !== u.y)) { st.sound.select(); await heroMoveTo(node); return; }
    if (occ && occ.uid === u.uid) { // stay in place -> action phase
      st.movedFrom = { x: u.x, y: u.y };
      st.phase = 'action'; st.actionTiles = attackTilesFrom(b, u, u.x, u.y);
      st.sound.select(); return;
    }
    if (occ) { st.inspectUid = occ.uid; st.sound.select(); }
    return;
  }
  if (st.phase === 'action') {
    if (occ && occ.side === 'enemy' && canHitFrom(b, u, u.x, u.y, occ)) {
      if (st.forecastTarget && st.forecastTarget.uid === occ.uid) { await heroAttack(occ); return; }
      st.forecast = forecast(b, u, occ); st.forecastTarget = occ; st.inspectUid = occ.uid;
      st.sound.select(); return;
    }
    if (occ) st.inspectUid = occ.uid;
    st.forecast = null; st.forecastTarget = null;
    return;
  }
  if (st.phase === 'ability') {
    const valid = st.actionTiles && st.actionTiles.some(t => t.x === tile.x && t.y === tile.y);
    if (!valid) { if (occ) st.inspectUid = occ.uid; return; }
    if (st.abilityMode === 'venom' || st.abilityMode === 'gale') {
      const foe = occ;
      const opts = st.abilityMode === 'venom' ? { poison: true, bonus: 2 } : { bonus: 4 };
      if (st.forecastTarget && st.forecastTarget.uid === foe.uid) { await heroAbilityAt(tile); return; }
      st.forecast = forecast(b, u, foe, opts); st.forecastTarget = foe; st.inspectUid = foe.uid;
      st.sound.select(); return;
    }
    await heroAbilityAt(tile);
  }
}

function toGameCoords(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * 1280 / r.width, y: (e.clientY - r.top) * 800 / r.height };
}
canvas.addEventListener('pointermove', e => {
  st.mouse = toGameCoords(e);
  if (st.screen === 'battle' && st.battle && !st.animating) {
    const tile = tileFromMouse(st.mouse.x, st.mouse.y);
    if (tile) {
      st.cursor = tile;
      if (st.phase === 'move' && st.reach) {
        const node = st.reach.get(key(tile.x, tile.y));
        st.hoverPath = node && node.path.length > 1 ? node.path : null;
        updateForecastPreview(tile);
      } else st.hoverPath = null;
    }
  }
});
canvas.addEventListener('pointerdown', async e => {
  st.sound.ensure();
  const p = toGameCoords(e); st.mouse = p;
  if (st.screen === 'help') { st.screen = st.prevScreen || 'title'; return; }
  const btn = buttonAt(p.x, p.y);
  if (btn) { await handleButton(btn.id); return; }
  if (st.screen === 'battle') {
    const tile = tileFromMouse(p.x, p.y);
    if (tile) await handleTile(tile);
  }
});
window.addEventListener('keydown', async e => {
  const k = e.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
  if (e.repeat && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(k)) {
    if (k === ' ' && st.screen === 'battle' && (st.animating || st.phase === 'enemy')) st.ffHeld = true;
    return;
  }
  st.sound.ensure();
  if (k === 'm' || k === 'M') { await handleButton('mute'); return; }
  if (st.screen === 'help') { if (k === 'Escape' || k === 'h' || k === 'H' || k === 'Enter') st.screen = st.prevScreen || 'title'; return; }
  if (k === 'h' || k === 'H') { await handleButton('help'); return; }
  if (st.screen === 'title' && (k === 'Enter' || k === ' ')) { await handleButton('start'); return; }
  if (st.screen === 'campaign') {
    if (k >= '1' && k <= '5' && Number(k) - 1 <= campaign.unlocked) await handleButton('map' + (Number(k) - 1));
    else if (k === 's' || k === 'S') await handleButton('shop');
    else if (k === 'Escape') await handleButton('title');
    return;
  }
  if (st.screen === 'shop') { if (k === 'Escape' || k === 'Enter') await handleButton('campaign'); return; }
  if (st.screen !== 'battle' || !st.battle) return;
  if (st.levelQueue.length) { // boon modal is keyboard-operable: 1 / 2 / 3
    const item = st.levelQueue[0];
    const idx = ['1', '2', '3'].indexOf(k);
    if (idx >= 0 && item.choices[idx]) await handleButton('boon:' + item.choices[idx].id);
    return;
  }
  if (st.battle.over && st.showEnd) { // end screen: Enter = primary, Esc = Vale
    if (k === 'Enter' || k === ' ') await handleButton(st.battle.over === 'victory' ? 'next' : 'retry');
    else if (k === 'Escape') await handleButton('campaign');
    return;
  }
  if (st.paused) {
    if (k === 'p' || k === 'P' || k === 'Escape' || k === 'Enter') st.paused = false;
    else if (k === 'r' || k === 'R') await handleButton('restart');
    else if (k === 'q' || k === 'Q') await handleButton('quit');
    return;
  }
  if (k === 'p' || k === 'P') { st.paused = true; return; }
  if (k === ' ' && (st.animating || st.phase === 'enemy')) { st.ffHeld = true; return; } // hold Space: fast-forward
  if (st.phase === 'deploy' && (k === ' ' || k === 'b' || k === 'B')) { beginBattle(); return; }
  if (st.animating) return;
  const dirs = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0] };
  if (k === 'g' || k === 'G') { await handleButton('danger'); return; }
  if (dirs[k]) {
    st.cursor = { x: Math.max(0, Math.min(W - 1, st.cursor.x + dirs[k][0])), y: Math.max(0, Math.min(H - 1, st.cursor.y + dirs[k][1])) };
    if (st.phase === 'move' && st.reach) {
      const node = st.reach.get(key(st.cursor.x, st.cursor.y));
      st.hoverPath = node && node.path.length > 1 ? node.path : null;
      updateForecastPreview(st.cursor);
    }
    st.sound.select();
    return;
  }
  if (k === 'Enter' || k === ' ') { await handleTile({ ...st.cursor }); return; }
  if (k === 'Escape') {
    if (st.phase === 'ability') cancelAbility();
    else if (st.forecast) { st.forecast = null; st.forecastTarget = null; }
    else if (st.phase === 'action') await handleButton('undo');
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    const foes = st.battle.units.filter(u => u.alive && u.side === 'enemy');
    const idx = foes.findIndex(u => u.uid === st.inspectUid);
    const next = foes[(idx + 1) % foes.length];
    if (next) { st.inspectUid = next.uid; st.cursor = { x: next.x, y: next.y }; st.sound.select(); }
    return;
  }
  if (k === 'e' || k === 'E') { if (st.phase !== 'deploy') await handleButton('wait'); return; }
  if (k === 'q' || k === 'Q') { await handleButton('ability'); return; }
  if (k === 'f' || k === 'F') { await handleButton('potion'); return; }
  if (k === 'u' || k === 'U') { await handleButton('undo'); return; }
});

window.addEventListener('keyup', e => { if (e.key === ' ') st.ffHeld = false; });

// ---- staged screenshot scenes (real game state, deterministic) ------------------
function stageShot(name) {
  st.frozen = true;
  if (name === 'title') { st.screen = 'title'; return; }
  const mapIndex = name === 'boss' ? 4 : name === 'aoe' ? 2 : 0;
  st.battle = createBattle(mapIndex, campaign, seedParam);
  st.screen = 'battle'; st.battleTime = 187;
  const b = st.battle;
  const hero = id => b.units.find(u => u.kind === id);
  const foes = b.units.filter(u => u.side === 'enemy');
  if (name === 'battle') {
    // Vex's turn at the ford, BEFORE moving: bright blue move range, red
    // attack reach beyond it, forecast preview on the cultist, turn order.
    const spots = { aldan: [7, 6], mira: [5, 3], kael: [5, 7], liora: [4, 6], juno: [8, 7], vex: [6, 5] };
    for (const [id, [x, y]] of Object.entries(spots)) { const u = hero(id); u.x = x; u.y = y; }
    const fspots = [[11, 4], [12, 6], [13, 3], [11, 7], [10, 5], [12, 2], [14, 7]];
    foes.forEach((f, i) => { if (fspots[i]) { f.x = fspots[i][0]; f.y = fspots[i][1]; } f.hp = Math.max(6, f.hp - (i * 4) % 13); });
    hero('aldan').hp = 26; hero('juno').hp = 19; hero('kael').hp = 17;
    const mira = hero('vex'); // fastest hero: legitimately first in turn order
    b.activeUid = mira.uid; b.round = 3;
    b.queue = [mira.uid, ...b.units.filter(u => u.alive && u.uid !== mira.uid).sort((a, c) => c.spd - a.spd).map(u => u.uid)];
    st.phase = 'move'; st.movedFrom = null;
    st.reach = moveRange(b, mira);
    st.threatTiles = new Set();
    for (const n of st.reach.values()) for (const t of attackTilesFrom(b, mira, n.x, n.y)) st.threatTiles.add(key(t.x, t.y));
    const target = foes.find(f => f.x === 10 && f.y === 5);
    st.cursor = { x: 10, y: 5 };
    updateForecastPreview(st.cursor);
    st.showDanger = false; st.danger = null;
    b.log.push('Juno Gale charges the raider line!', 'Mira Thornvale snipes from the trees.', 'Vex Marlowe sizes up the cultist…');
    st.juice.embers(60, 160, 820, 540, 40);
  } else if (name === 'aoe') {
    const spots = { aldan: [6, 5], mira: [7, 3], kael: [8, 5], liora: [9, 6], juno: [10, 4], vex: [5, 7] };
    for (const [id, [x, y]] of Object.entries(spots)) { const u = hero(id); u.x = x; u.y = y; }
    const fspots = [[10, 2], [12, 4], [11, 6], [13, 5], [9, 3], [12, 8], [8, 1], [7, 9], [13, 9], [6, 2], [10, 8]];
    foes.forEach((f, i) => { if (fspots[i]) { f.x = fspots[i][0]; f.y = fspots[i][1]; } });
    const kael = hero('kael');
    b.activeUid = kael.uid; b.round = 4;
    b.queue = [kael.uid, ...b.units.filter(u => u.alive && u.uid !== kael.uid).sort((a, c) => c.spd - a.spd).map(u => u.uid)];
    st.phase = 'ability'; st.abilityMode = 'nova'; st.movedFrom = { x: 8, y: 6 };
    st.actionTiles = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.abs(x - kael.x) + Math.abs(y - kael.y); if (d >= 1 && d <= 3) st.actionTiles.push({ x, y }); }
    st.cursor = { x: 10, y: 5 }; st.showDanger = true; st.danger = dangerZone(b);
    b.log.push('Ambush in the Emberwood!', 'Kael Emberhand gathers the nova…');
    st.juice.embers(60, 160, 820, 540, 60);
    st.juice.burst(cx(10), cy(5) - 12, 30, ['#ff7a3c', '#ffb347', '#ffd166'], 260, 0.9, 200, 4.4);
  } else if (name === 'boss') {
    const spots = { aldan: [7, 4], mira: [5, 6], kael: [9, 5], liora: [7, 7], juno: [10, 3], vex: [6, 3] };
    for (const [id, [x, y]] of Object.entries(spots)) { const u = hero(id); u.x = x; u.y = y; u.level = 5; u.atk += 7; u.def += 3; u.maxhp += 16; u.hp = u.maxhp; }
    hero('aldan').hp = 21; hero('kael').hp = 14; hero('juno').hp = 18;
    const tyrant = foes.find(f => f.kind === 'tyrant');
    tyrant.x = 7; tyrant.y = 2; tyrant.hp = Math.floor(tyrant.maxhp * 0.42); tyrant.phase = 2; tyrant.atk += 4;
    const aldan = hero('aldan');
    b.activeUid = aldan.uid; b.round = 7;
    b.queue = [aldan.uid, ...b.units.filter(u => u.alive && u.uid !== aldan.uid).sort((a, c) => c.spd - a.spd).map(u => u.uid)];
    st.phase = 'action'; st.movedFrom = { x: 7, y: 5 };
    st.actionTiles = attackTilesFrom(b, aldan, aldan.x, aldan.y);
    // move aldan adjacent for the forecast
    aldan.y = 3;
    st.actionTiles = attackTilesFrom(b, aldan, aldan.x, aldan.y);
    st.forecast = forecast(b, aldan, tyrant); st.forecastTarget = tyrant; st.inspectUid = tyrant.uid;
    st.cursor = { x: 7, y: 2 }; st.showDanger = true; st.danger = dangerZone(b);
    
    b.log.push('The Pyre Tyrant ignites — faster and fiercer!', 'Ser Aldan steps into the fire.');
    st.juice.embers(60, 140, 820, 560, 80);
  }
}

// ---- main loop ---------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  st.t += dt;
  if (st.banner) { st.banner.life += dt; if (st.banner.life > st.banner.max) st.banner = null; }
  if (st.screen === 'battle' && st.battle && !st.paused && !st.battle.over) st.battleTime += dt;
  st.juice.update(dt);
  st.displayScore += (st.score - st.displayScore) * Math.min(1, dt * 6); // score count-up animation
  if ((st.screen === 'title' || st.screen === 'campaign') && Math.random() < 0.5) st.juice.embers(0, 500, 1280, 280, 1);
  ctx.clearRect(0, 0, 1280, 800);
  if (st.screen === 'title') drawTitle(ctx, st, st.t);
  else if (st.screen === 'campaign') drawCampaign(ctx, st, st.t);
  else if (st.screen === 'shop') drawShop(ctx, st, st.t);
  else if (st.screen === 'help') {
    if (st.prevScreen === 'battle' && st.battle) drawBattle(ctx, st, st.t);
    else { drawTitle(ctx, st, st.t); drawHelp(ctx, st); }
  } else if (st.battle) drawBattle(ctx, st, st.t);
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);
