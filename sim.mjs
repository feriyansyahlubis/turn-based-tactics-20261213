// Headless balance simulator: greedy player-bot vs the enemy AI, same engine
// as the browser game. Usage: node sim.mjs [gamesPerMap]
import { createBattle, activeUnit, advance, beginTurn, planTurn, executePlan, checkEnd, makeRng } from './game/src/engine.js';
import { MAPS } from './game/src/data.js';

const N = Number(process.argv[2] || 200);
let errors = 0;
for (let m = 0; m < MAPS.length; m++) {
  let wins = 0, rounds = 0, heroesLeft = 0;
  for (let g = 0; g < N; g++) {
    try {
      // Carry rough campaign growth so later maps are tested fairly.
      const carry = { heroes: {} };
      for (const id of ['aldan', 'mira', 'kael', 'liora', 'juno', 'vex'])
        carry.heroes[id] = { level: 1 + m, atk: Math.round(m * 1.5), def: m, maxhp: m * 6, spd: m, hit: m * 2, crit: m * 2 };
      const b = createBattle(m, carry, 1000 + g * 7919 + m * 104729);
      const botRng = makeRng(555 + g);
      let guard = 0;
      while (!b.over && guard++ < 600) {
        const u = activeUnit(b);
        if (!u) break;
        beginTurn(b, u);
        if (u.alive && !checkEnd(b)) {
          const plan = planTurn(b, u, botRng, u.side === 'hero' ? 10 : 0);
          executePlan(b, u, plan);
        } else u.acted = true;
        advance(b);
      }
      if (guard >= 600) { errors++; console.log(`map ${m} game ${g}: SOFTLOCK`); }
      if (b.over === 'victory') { wins++; heroesLeft += b.units.filter(u => u.side === 'hero' && u.alive).length; }
      rounds += b.round;
    } catch (e) { errors++; console.log(`map ${m} game ${g}: ERROR ${e.message}`); }
  }
  console.log(`${MAPS[m].place.padEnd(18)} bot win ${(100 * wins / N).toFixed(1)}%  avgRounds ${(rounds / N).toFixed(1)}  avgHeroesLeftOnWin ${wins ? (heroesLeft / wins).toFixed(1) : '-'}`);
}
console.log(`errors/softlocks: ${errors}`);
