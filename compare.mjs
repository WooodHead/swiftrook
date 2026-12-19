// Run from a directory holding the official arena SDK, rules and starter.
import {readFileSync} from 'node:fs';
import {runMatch, urbanFamilyFor} from '../arena-sim.mjs';

const {rules} = JSON.parse(readFileSync('rules.json', 'utf8'));
const source = readFileSync(new URL('controller.js', import.meta.url), 'utf8');
const starter = readFileSync('starter.js', 'utf8');
const count = Number(process.argv[2] || 5);
const fresh = code => {
  delete globalThis.controller;
  new Function(code)();
  const c = globalThis.controller;
  return {
    draft: h => c.draft?.(h),
    hello: h => c.hello(h),
    tick: obs => ({...c.tick(obs), tick: obs.tick})
  };
};
for (const [family] of rules.urban.families) {
  let tested = 0, wins = 0, ties = 0, losses = 0;
  const refused = {};
  for (let s = 1; tested < count; s++) {
    const seed = Math.imul(s, 2654435761) >>> 0;
    if (urbanFamilyFor(seed, rules.urban.families) !== family) continue;
    tested++;
    for (const side of [0, 1]) {
      const bots = [fresh(source), fresh(starter)];
      if (side === 1) bots.reverse();
      const {final} = runMatch(seed, ...bots, {
        rules,
        onTick: (_, events) => {
          for (const ev of events) {
            if (ev.kind === 'refused' && ev.side === side) {
              refused[ev.reason] = (refused[ev.reason] || 0) + 1;
            }
          }
        }
      });
      if (final.winner === side) wins++;
      else if (final.winner === 1 - side) losses++;
      else ties++;
    }
  }
  console.log({version: rules.version, family, wins, ties, losses, refused});
}
