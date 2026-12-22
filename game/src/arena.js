// BotArena engine: sealed-bid delivery duels, fully deterministic.
// A duel is 30 delivery orders played twice with the seats swapped.
// Each order needs 1-5 capacity units and pays at most 8-28 points (its
// ceiling). Each bot starts a leg with 24 capacity. On every order both
// bots see the size, the ceiling and their own remaining capacity, then
// submit one hidden integer bid or pass. A bid is valid only above the
// bot's cost (3 points per unit), at or below the ceiling, and only if
// the bot still has the capacity. The lowest valid bid wins; equal bids
// go to the fixed seat priority (seat 1), which is why the seats swap
// for leg 2. The winner spends the capacity and earns bid minus cost.
// Higher total over both legs wins the duel; equal totals draw.
// Same seed + same two bots => exactly the same duel log, every time.

export const ORDERS_PER_LEG = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// --- deterministic randomness -------------------------------------------
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seedInt) {
  let a = seedInt >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Short readable hash of any JSON-able value (the duel-log fingerprint).
export function shortHash(value) {
  const s = JSON.stringify(value);
  let h1 = 2166136261 >>> 0;
  let h2 = 424243 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
    h2 = (Math.imul(h2, 31) + s.charCodeAt(i)) >>> 0;
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

// --- orders --------------------------------------------------------------
// Ceilings are drawn so most orders are profitable, some are rich, and a
// few sit at or below cost (both bots must pass: discipline is visible).
export function makeOrders(seed) {
  const rng = mulberry32(hashSeed('orders:' + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_LEG; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const cost = COST_PER_UNIT * size;
    const roll = rng();
    let ceiling;
    if (roll < 0.12) ceiling = Math.max(8, cost - Math.floor(rng() * 3)); // trap: at/below cost
    else ceiling = Math.round(cost + 1 + rng() * rng() * (28 - cost - 1));
    ceiling = Math.min(28, Math.max(8, ceiling));
    orders.push({ n: i + 1, size, ceiling, cost });
  }
  return orders;
}

// --- bots ----------------------------------------------------------------
// A bot is a function: (view) => integer bid, or null to pass.
// view = { order, size, ceiling, cost, capacity, opponentCapacity,
//          ordersLeft, leg, seat, seed, rng }  (rng is seeded per order)
function clampBid(bid, view) {
  if (bid === null || bid === undefined) return null;
  bid = Math.round(bid);
  if (view.capacity < view.size) return null;
  if (bid <= view.cost || bid > view.ceiling) return null;
  return bid;
}

export const BOTS = [
  {
    id: 'sprint', name: 'Sprint', tag: 'wins volume',
    blurb: 'Bids cost + 1 per unit. Takes almost every order it can carry and dares you to undercut a 1-point margin.',
    bid: (v) => clampBid(v.cost + v.size, v),
  },
  {
    id: 'marge', name: 'Marge', tag: 'bids for margin',
    blurb: 'Bids one point under the ceiling. Loses the cheap orders on purpose; every win pays nearly the maximum.',
    bid: (v) => clampBid(v.ceiling - 1, v),
  },
  {
    id: 'taktik1', name: 'Taktik 1.0', tag: 'fixed margin',
    blurb: 'The original Taktik: a flat cost + 2 per unit, no memory, no endgame. The baseline version 2.0 has to beat.',
    bid: (v) => clampBid(v.cost + 2 * v.size, v),
  },
  {
    id: 'taktik2', name: 'Taktik 2.0', tag: 'adapts to capacity',
    blurb: 'Prices scarcity: undercuts volume bidders by a point, passes thin freight while capacity is precious, and spends stranded capacity cheap in the endgame.',
    bid: (v) => {
      const room = v.ceiling - v.cost;
      if (room <= 0) return null;
      const richness = room / v.size; // headroom per capacity unit
      const scarce = v.capacity < v.ordersLeft * 1.1;
      if (scarce && richness < 1.15 && v.ordersLeft > 5) return null; // save room for better freight
      // Split the headroom: low enough to undercut margin bidders, high
      // enough that every win still pays. Endgame: stranded capacity is
      // worthless, so the split drops toward cost.
      const share = v.ordersLeft <= 5 ? 0.3 : 0.55;
      const margin = Math.max(1, Math.round(room * share));
      return clampBid(Math.min(v.ceiling, v.cost + margin), v);
    },
  },
  {
    id: 'sniper', name: 'Sniper', tag: 'waits for rich orders',
    blurb: 'Passes anything paying under 2.2 points of headroom per unit, then bids two under the ceiling to take the rich orders at near-full price.',
    bid: (v) => ((v.ceiling - v.cost) / v.size >= 2.2 ? clampBid(v.ceiling - 2, v) : null),
  },
  {
    id: 'zufall', name: 'Zufall-fix', tag: 'seeded pseudo-random',
    blurb: 'Draws its margin from a PRNG seeded by the duel seed and order number. Chaotic to face, perfectly replayable.',
    bid: (v) => {
      if (v.rng() < 0.18) return null;
      const room = v.ceiling - v.cost;
      if (room <= 0) return null;
      return clampBid(v.cost + 1 + Math.floor(v.rng() * room), v);
    },
  },
];

export function botById(id) {
  return BOTS.find((b) => b.id === id) || BOTS[0];
}

// --- one leg -------------------------------------------------------------
export function runLeg(botSeat1, botSeat2, orders, seed, leg) {
  const seats = [botSeat1, botSeat2];
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const won = [0, 0];
  const rows = [];
  orders.forEach((order, idx) => {
    const bids = seats.map((bot, seat) => {
      const view = {
        order: order.n, size: order.size, ceiling: order.ceiling, cost: order.cost,
        capacity: capacity[seat], opponentCapacity: capacity[1 - seat],
        ordersLeft: ORDERS_PER_LEG - idx, leg, seat: seat + 1, seed,
        rng: mulberry32(hashSeed(`${seed}:${bot.id}:leg${leg}:order${order.n}`)),
      };
      const raw = bot.bid(view);
      return clampBid(raw, view); // engine enforces validity, whatever the bot returned
    });
    let winner = -1;
    if (bids[0] !== null && bids[1] !== null) winner = bids[0] <= bids[1] ? 0 : 1; // tie -> seat 1 priority
    else if (bids[0] !== null) winner = 0;
    else if (bids[1] !== null) winner = 1;
    let reason;
    if (winner === -1) {
      reason = order.ceiling <= order.cost
        ? `Ceiling ${order.ceiling} never beats cost ${order.cost} — both bots correctly pass.`
        : 'Both bots pass: capacity saved for richer freight.';
    } else if (bids[0] !== null && bids[1] !== null && bids[0] === bids[1]) {
      reason = `Equal bids at ${bids[0]} — fixed seat priority gives the order to seat 1 (${seats[0].name}).`;
    } else if (bids[1 - winner] === null) {
      reason = `${seats[winner].name} bids ${bids[winner]} unopposed — ${seats[1 - winner].name} passes.`;
    } else {
      reason = `${seats[winner].name} undercuts ${bids[1 - winner]} with ${bids[winner]} and banks ${bids[winner] - order.cost}.`;
    }
    if (winner >= 0) {
      capacity[winner] -= order.size;
      score[winner] += bids[winner] - order.cost;
      won[winner] += 1;
    }
    rows.push({
      leg, n: order.n, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bids, winner, reason,
      capacityAfter: [...capacity], scoreAfter: [...score], wonAfter: [...won],
    });
  });
  return { leg, seatBots: seats.map((b) => b.id), rows, score, capacity, won };
}

// --- a full duel: same orders, seats swapped -----------------------------
export function runDuel(botAId, botBId, seed) {
  const a = botById(botAId);
  const b = botById(botBId);
  const orders = makeOrders(seed);
  const leg1 = runLeg(a, b, orders, seed, 1);
  const leg2 = runLeg(b, a, orders, seed, 2); // seats swapped, same 30 orders
  // Totals per bot (not per seat): A sat in seat 1 of leg 1, seat 2 of leg 2.
  const totalA = leg1.score[0] + leg2.score[1];
  const totalB = leg1.score[1] + leg2.score[0];
  const wonA = leg1.won[0] + leg2.won[1];
  const wonB = leg1.won[1] + leg2.won[0];
  const log = {
    game: 'botarena', version: 1, seed: String(seed), botA: a.id, botB: b.id,
    orders, legs: [leg1, leg2], totals: { [a.id]: totalA, [b.id]: totalB },
    winner: totalA === totalB ? 'draw' : totalA > totalB ? a.id : b.id,
  };
  log.hash = shortHash({ ...log, hash: undefined });
  return { ...log, totalA, totalB, wonA, wonB };
}

// Flattened, bot-relative timeline for stepping: 60 rows, A/B fixed.
export function duelTimeline(duel) {
  const rows = [];
  duel.legs.forEach((leg, li) => {
    leg.rows.forEach((r) => {
      const aSeat = li === 0 ? 0 : 1;
      rows.push({
        leg: r.leg, n: r.n, size: r.size, ceiling: r.ceiling, cost: r.cost,
        bidA: r.bids[aSeat], bidB: r.bids[1 - aSeat],
        winner: r.winner === -1 ? 'none' : r.winner === aSeat ? 'A' : 'B',
        reason: r.reason,
        capA: r.capacityAfter[aSeat], capB: r.capacityAfter[1 - aSeat],
        legScoreA: r.scoreAfter[aSeat], legScoreB: r.scoreAfter[1 - aSeat],
      });
    });
  });
  // Running duel totals across both legs.
  let runA = 0; let runB = 0; let prevLeg = 1; let baseA = 0; let baseB = 0;
  rows.forEach((r) => {
    if (r.leg !== prevLeg) { baseA = runA; baseB = runB; prevLeg = r.leg; }
    runA = baseA + r.legScoreA; runB = baseB + r.legScoreB;
    r.totalA = runA; r.totalB = runB;
  });
  return rows;
}

// --- leaderboard: round-robin, each pair in both seat orders -------------
export function runLeague(seed) {
  const table = new Map(BOTS.map((b) => [b.id, {
    id: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scored: 0,
  }]));
  const matches = [];
  for (let i = 0; i < BOTS.length; i++) {
    for (let j = i + 1; j < BOTS.length; j++) {
      // Both seat orders: A-vs-B and B-vs-A on the same seed family.
      for (const [x, y] of [[BOTS[i], BOTS[j]], [BOTS[j], BOTS[i]]]) {
        const duel = runDuel(x.id, y.id, `${seed}:${BOTS[i].id}-v-${BOTS[j].id}`);
        matches.push({ a: x.id, b: y.id, totalA: duel.totalA, totalB: duel.totalB, winner: duel.winner, hash: duel.hash });
        const tx = table.get(x.id); const ty = table.get(y.id);
        tx.played++; ty.played++;
        tx.scored += duel.totalA; ty.scored += duel.totalB;
        if (duel.winner === 'draw') { tx.draws++; ty.draws++; tx.points++; ty.points++; }
        else if (duel.winner === x.id) { tx.wins++; ty.losses++; tx.points += 3; }
        else { ty.wins++; tx.losses++; ty.points += 3; }
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avg: r.played ? r.scored / r.played : 0 }))
    .sort((p, q) => q.points - p.points || q.avg - p.avg || p.name.localeCompare(q.name));
  return { seed: String(seed), rows, matches };
}

// --- version comparison ---------------------------------------------------
// X and Y each face the same three opponents on the same seeds; report the
// score difference and every order whose outcome changed between versions.
export function compareVersions(xId, yId, opponentIds, seeds) {
  const perOpponent = opponentIds.map((oppId) => {
    let xTotal = 0; let yTotal = 0; let xWins = 0; let yWins = 0;
    const changed = [];
    seeds.forEach((seed) => {
      const dx = runDuel(xId, oppId, seed);
      const dy = runDuel(yId, oppId, seed);
      xTotal += dx.totalA; yTotal += dy.totalA;
      if (dx.winner === xId) xWins++;
      if (dy.winner === yId) yWins++;
      const tx = duelTimeline(dx); const ty = duelTimeline(dy);
      tx.forEach((rx, k) => {
        const ry = ty[k];
        if (rx.winner !== ry.winner || rx.bidA !== ry.bidA) {
          changed.push({
            seed: String(seed), leg: rx.leg, n: rx.n, size: rx.size, ceiling: rx.ceiling,
            xBid: rx.bidA, yBid: ry.bidA, oppBid: rx.bidB,
            xOutcome: rx.winner === 'A' ? 'won' : rx.winner === 'B' ? 'lost' : 'passed',
            yOutcome: ry.winner === 'A' ? 'won' : ry.winner === 'B' ? 'lost' : 'passed',
          });
        }
      });
    });
    return { opponent: oppId, xTotal, yTotal, diff: yTotal - xTotal, xWins, yWins, changed };
  });
  return {
    x: xId, y: yId, seeds: seeds.map(String), perOpponent,
    xGrand: perOpponent.reduce((s, r) => s + r.xTotal, 0),
    yGrand: perOpponent.reduce((s, r) => s + r.yTotal, 0),
  };
}
