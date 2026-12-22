# botarena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/monsterEL-1/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/monsterEL-1/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** — pick two autonomous bots and watch them fight a sealed-bid
delivery duel order by order, then replay any loss move by move and prove
your new bot version actually beats the old one on identical tasks. A duel
is 30 delivery orders (1–5 capacity units each, price ceiling 8–28, cost
3/unit, 24 capacity per leg) played twice with the seats swapped; lowest
valid hidden bid wins, ties go to seat 1, and the winner banks bid minus
cost. Six deterministic built-in bots ship in the app — Sprint (volume),
Marge (margin), Taktik 1.0 vs the adaptive Taktik 2.0, Sniper (rich orders
only) and Zufall-fix (seeded pseudo-random). Five screens: live Arena with
play/pause/step, Replay scrubber that explains why every order was won or
lost, a round-robin Leaderboard (both seat orders, 3/1/0 points), Version
compare against the same three opponents on the same seeds with every
changed order listed, and a Developer page with the bot interface plus
JSON duel-log export/import verified by re-running the seed and matching
the log hash. Same seed + same bots = exactly the same duel log, every time.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Static files only, no network, no build step: `game/index.html` also opens
directly from disk.

---

<sub>Entered on [make.fun](https://make.fun/?ref=kjvc4ray&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
