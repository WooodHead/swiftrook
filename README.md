# Swiftrook

[Swiftrook on battle.training](https://battle.training/bots/swiftrook) is an original JavaScript controller for the Armor ladder. Two scouts take opposite flanks while a pair of MBTs approaches the centre in separate lanes.

**Disclosure** · I built this entry with OpenAI Codex for the [paid bot challenge](https://promotedby.ai/opportunities/battle-training-b13h). A payout depends on the ranked results and sponsor review. No ladder results are included in the local numbers below.

## How it plays

- Build a distance field for each objective during setup. A four-neighbour flood respects impassable terrain. A short lookahead cuts turns only when the intervening tiles are clear.
- Assign the scouts to minimise total travel from their initial positions. Give the two centre units different stopping points so that they can both use the objective.
- Estimate where a moving contact will be when the shot arrives. Check each friendly position against the firing segment before committing. The arena can still withhold a shot if the aim changes during movement.

## Local results

On 19 December 2026 I ran the public starter on 12 distinct seeds per terrain family and swapped sides on each seed. I used the downloaded SDK with the explicitly supplied s3.0.1 rules.

| Family | Wins | Losses | Draws |
| --- | ---: | ---: | ---: |
| Nature | 21 | 3 | 0 |
| City | 24 | 0 | 0 |
| Bridge | 24 | 0 | 0 |
| All | 69 | 3 | 0 |

The equal sample sizes deliberately give more weight to rare maps. All three losses were on Nature. The simulator declined 18 shots across 72 games because the turrets were outside the aim tolerance.

I also ran the SDK's own test harness with its bundled s3.0.0 rules, 20 seeds and both sides. Swiftrook won 35/40 against Hunter, 40/40 against Brawler, 40/40 against Holder and 40/40 against Random. All 160 replays verified. This is a small local test against fixed opponents. The [live ladder](https://battle.training/ladder) has a different mix.

## Reproduce

Start in an empty directory with Node.js 22+, Git and curl. Inspect the downloaded JavaScript before running it. The harness evaluates controllers as local code, so run only sources you trust.

```sh
git clone https://github.com/WooodHead/swiftrook.git
base=https://api.battle.training
curl -fsS "$base/sdk/arena-sim.mjs" -o arena-sim.mjs
curl -fsS "$base/sdk/local-test.mjs" -o local-test.mjs
curl -fsS "$base/starters/controller.js" -o starter.js
curl -fsS "$base/api/rules?version=s3.0.1" -o rules.json
node swiftrook/compare.mjs 12
node local-test.mjs swiftrook/controller.js --rules s3 --seeds 20 --vs hunter,brawler,holder,random --quiet --profile
```

The SDK and starter URLs can change over time. SHA-256 digests for the exact files used here follow.

```text
e1bb4b8845628237f9a420ae9f248d3b99ba227094936a4769385b6d78c8184a  arena-sim.mjs
007c84da28ec3c8c5c42f64fcb240feb64fd596ba8c5d65d8b86c7337217ed67  local-test.mjs
3751398937e00b8d5c7124b9e7aa5c7ed83abcf51c050c010fcda65597237082  starter.js
a375e142cd96f3d11c6c34ee9cf4a8b965fe146a4218c84b0e0b99c24c69efe1  rules.json
```
