import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rows = JSON.parse(readFileSync(new URL('first-eight.json', import.meta.url), 'utf8'));
assert.equal(rows.length, 8);
assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
const check = process.argv.includes('--verify');
const opponents = new Set();
const games = [], sets = [];
const outcome = (slot, winner) => winner === null ? 'D' : winner === slot ? 'W' : 'L';

for (const [i, row] of rows.entries()) {
  const { id, finished, slot, gameWinners, setWinner } = row;
  assert.match(id, /^m_[0-9a-f]{12}$/);
  assert.ok([0, 1].includes(slot));
  assert.ok(!i || finished > rows[i - 1].finished);
  assert.equal(gameWinners.length, 2);
  assert.ok([...gameWinners, setWinner].every(n => [0, 1, null].includes(n)));
  if (check) {
    const r = await fetch(`https://api.battle.training/api/matches/${id}`, {
      signal: AbortSignal.timeout(15000)
    });
    assert.ok(r.ok, `${id} returned HTTP ${r.status}`);
    const m = await r.json();
    const pair = [m.a, m.b];
    assert.deepEqual([m.id, m.ladder, m.status, m.set_size], [id, 'public', 'done', 2]);
    assert.deepEqual([pair[slot].bot, pair[slot].version], ['swiftrook', 'v1']);
    assert.equal(new Date(m.finished_at).toISOString().slice(0, 19) + 'Z', finished);
    assert.deepEqual(m.games.map(g => g.winner), gameWinners);
    assert.equal(m.winner, setWinner);
    opponents.add(pair[1 - slot].bot);
  }
  // Winner IDs use the set's original slots, including the game with swapped sides.
  const pairResults = gameWinners.map(winner => outcome(slot, winner));
  games.push(...pairResults);
  sets.push(outcome(slot, setWinner));
  console.log(i + 1, pairResults.join(' '), sets[i], `https://battle.training/watch?match=${id}`);
}
function tally(results) {
  return ['W', 'L', 'D'].map(a => results.filter(b => b === a).length + a).join(' ');
}
console.log('Games', tally(games));
console.log('Sets ', tally(sets));
if (check) console.log('Distinct opponents', opponents.size);
