// BotArena UI: arena playback, replay scrubber, league, version compare,
// developer export/import. All state comes from the deterministic engine
// in arena.js; this file only renders it.
import { BOTS, botById, runDuel, duelTimeline, runLeague, compareVersions } from './arena.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function fillBotSelect(el, value) {
  el.innerHTML = BOTS.map((b) => `<option value="${b.id}">${esc(b.name)} — ${esc(b.tag)}</option>`).join('');
  el.value = value;
}
fillBotSelect($('selA'), 'taktik2'); fillBotSelect($('selB'), 'sprint');
fillBotSelect($('repA'), 'taktik2'); fillBotSelect($('repB'), 'sprint');
fillBotSelect($('cmpX'), 'taktik1'); fillBotSelect($('cmpY'), 'taktik2');

// --- tabs -----------------------------------------------------------------
document.querySelectorAll('#tabs button').forEach((btn) => {
  btn.onclick = () => showScreen(btn.dataset.screen);
});
function showScreen(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === 'screen-' + name));
}

// --- duel stage rendering (shared by arena + replay) ----------------------
function pips(capacity, side) {
  let out = '';
  for (let i = 0; i < 24; i++) out += `<span class="pip ${side} ${i < capacity ? 'full' : ''}"></span>`;
  return out;
}

function botCard(bot, side, score, capacity, bid, verdict, isWinner) {
  const bidHtml = bid === null || bid === undefined
    ? '<div class="bid passTxt">PASS</div>'
    : `<div class="bid">${bid} <small class="dim">pts</small></div>`;
  return `<div class="card botCard ${side} ${isWinner ? 'winner' : ''}">
    <div class="botName">${esc(bot.name)}</div>
    <div class="botTag">${esc(bot.tag)} · seat ${side === 'a' ? 'A' : 'B'}</div>
    <div class="bigScore">${score} <small>points</small></div>
    <div class="capLabel"><span>capacity left</span><span>${capacity} / 24 units</span></div>
    <div class="pips">${pips(capacity, side)}</div>
    <div class="bidBox ${verdict.cls === 'winTxt' ? 'win' : ''}">${bidHtml}
      <div class="verdict ${verdict.cls}">${esc(verdict.text)}</div></div>
  </div>`;
}

// Render the stage at a timeline step (0 = before order 1, 60 = finished).
function renderStage(el, duel, timeline, step) {
  const botA = botById(duel.botA); const botB = botById(duel.botB);
  const row = step > 0 ? timeline[step - 1] : null;
  const next = step < 60 ? timeline[step] : null;
  const shown = row || next;
  const scoreA = row ? row.totalA : 0; const scoreB = row ? row.totalB : 0;
  const capA = row ? row.capA : 24; const capB = row ? row.capB : 24;
  const verdictFor = (side) => {
    if (!row) return { cls: 'passTxt', text: 'SEALED BID READY' };
    if (row.winner === 'none') return { cls: 'passTxt', text: 'NO WINNER — ORDER UNSOLD' };
    if (row.winner === side) return { cls: 'winTxt', text: `WINS ORDER · +${(side === 'A' ? row.bidA : row.bidB) - row.cost} PTS` };
    return { cls: 'loseTxt', text: (side === 'A' ? row.bidA : row.bidB) === null ? 'PASSED' : 'OUTBID' };
  };
  const crates = Array.from({ length: shown.size }, () => `<div class="crate">${shown.size}</div>`).join('');
  const ceilPct = Math.round((shown.ceiling / 28) * 100);
  const costPct = Math.round((shown.cost / 28) * 100);
  const finished = step >= 60;
  const banner = finished
    ? `<div class="finalBanner">${duel.winner === 'draw'
        ? `Draw ${duel.totalA} – ${duel.totalB}`
        : `<span class="${duel.winner === duel.botA ? 'a' : 'b'}">${esc(botById(duel.winner).name)}</span> wins the duel ${duel.totalA} – ${duel.totalB}`}</div>`
    : '';
  el.innerHTML = `<div class="stage">
    ${botCard(botA, 'a', scoreA, capA, row ? row.bidA : undefined, verdictFor('A'), finished && duel.winner === duel.botA)}
    <div class="card orderCard">
      <div class="leg">LEG ${shown.leg} OF 2 ${shown.leg === 2 ? '· SEATS SWAPPED' : ''} · ORDER ${shown.n} / 30 · SEED ${esc(duel.seed)} · LOG #${duel.hash}</div>
      <div class="crates">${crates}</div>
      <div class="orderNums">
        <div><b>${shown.size}</b><span>UNITS NEEDED</span></div>
        <div><b>${shown.ceiling}</b><span>PRICE CEILING</span></div>
        <div><b>${shown.cost}</b><span>COST (3/UNIT)</span></div>
      </div>
      <div class="ceilingBar"><em style="width:${ceilPct}%"></em><i style="left:${costPct}%"></i></div>
      <div class="capLabel"><span>bid must beat cost ${shown.cost}</span><span>ceiling ${shown.ceiling} / 28</span></div>
      <p class="why">${row ? esc(row.reason) : 'Both bots submit a hidden bid. Lowest valid bid wins the order — press Play.'}</p>
      ${banner}
    </div>
    ${botCard(botB, 'b', scoreB, capB, row ? row.bidB : undefined, verdictFor('B'), finished && duel.winner === duel.botB)}
  </div>`;
}

// --- arena ----------------------------------------------------------------
let duel = runDuel('taktik2', 'sprint', 'arena-72');
let timeline = duelTimeline(duel);
let step = 16; // open mid-duel on a 5-unit, ceiling-24 order tied 20-20
let timer = null;

function renderArena() {
  renderStage($('arenaStage'), duel, timeline, step);
  $('progressBar').style.width = (step / 60) * 100 + '%';
  const row = step > 0 ? timeline[step - 1] : null;
  $('progressLabel').textContent = step === 0
    ? 'Ready — 60 orders across two legs'
    : `Order ${step} / 60 · leg ${row.leg} · ${botById(duel.botA).name} ${row.totalA} – ${row.totalB} ${botById(duel.botB).name}`;
  $('hashLabel').textContent = `seed ${duel.seed} · duel log #${duel.hash}`;
  $('history').innerHTML = timeline.map((r, i) =>
    `<span class="hist ${r.winner === 'A' ? 'a' : r.winner === 'B' ? 'b' : ''} ${i === step - 1 ? 'now' : ''}" title="Leg ${r.leg} order ${r.n}: ${esc(r.reason)}">${r.n}</span>`).join('');
  $('btnPlay').textContent = timer ? '❚❚ Pause' : step >= 60 ? '↺ Replay duel' : '▶ Play duel';
}
function stopPlay() { if (timer) { clearInterval(timer); timer = null; } }
function newDuel() {
  stopPlay();
  duel = runDuel($('selA').value, $('selB').value, $('seed').value.trim() || 'arena-72');
  timeline = duelTimeline(duel);
  step = 0;
  renderArena();
}
$('btnNew').onclick = newDuel;
$('btnStep').onclick = () => { stopPlay(); step = Math.min(60, step + 1); renderArena(); };
$('btnBack').onclick = () => { stopPlay(); step = Math.max(0, step - 1); renderArena(); };
$('btnPlay').onclick = () => {
  if (timer) { stopPlay(); renderArena(); return; }
  if (step >= 60) step = 0;
  timer = setInterval(() => {
    step = Math.min(60, step + 1);
    if (step >= 60) stopPlay();
    renderArena();
  }, Number($('selSpeed').value));
  renderArena();
};
$('selSpeed').onchange = () => { if (timer) { stopPlay(); $('btnPlay').onclick(); } };
// Keyboard: space plays/pauses, arrows step one order at a time.
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); $('btnPlay').onclick(); }
  else if (e.code === 'ArrowRight') $('btnStep').onclick();
  else if (e.code === 'ArrowLeft') $('btnBack').onclick();
});
renderArena();

// --- replay ---------------------------------------------------------------
let repDuel = duel; let repTimeline = timeline;
function renderReplay() {
  const s = Number($('repSlider').value);
  renderStage($('replayStage'), repDuel, repTimeline, s);
  $('repHash').textContent = `seed ${repDuel.seed} · duel log #${repDuel.hash}`;
  $('repLabel').textContent = s === 0 ? 'Before order 1' : `Leg ${repTimeline[s - 1].leg}, order ${repTimeline[s - 1].n} of 30 (${s} / 60)`;
  $('repWhy').textContent = s === 0
    ? 'Scrub forward: every order shows both sealed bids and exactly why it was won or lost.'
    : repTimeline[s - 1].reason;
}
function loadReplay(botA, botB, seed, atStep) {
  repDuel = runDuel(botA, botB, seed);
  repTimeline = duelTimeline(repDuel);
  $('repA').value = botA; $('repB').value = botB; $('repSeed').value = seed;
  $('repSlider').value = atStep;
  renderReplay();
}
$('btnReplayLoad').onclick = () => loadReplay($('repA').value, $('repB').value, $('repSeed').value.trim() || 'arena-72', 0);
$('repSlider').oninput = renderReplay;
loadReplay('taktik2', 'sprint', 'arena-72', 24);

// --- leaderboard ----------------------------------------------------------
function renderLeague() {
  const league = runLeague($('leagueSeed').value.trim() || 'arena-42');
  const maxAvg = Math.max(...league.rows.map((r) => r.avg));
  $('leagueOut').innerHTML = `<div class="card"><table>
    <tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score / duel</th><th></th></tr>
    ${league.rows.map((r, i) => `<tr class="${i === 0 ? 'first' : ''}">
      <td class="rank">${i + 1}</td><td><strong>${esc(r.name)}</strong><br><span class="dim">${esc(botById(r.id).tag)}</span></td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td class="rank">${r.points}</td><td>${r.avg.toFixed(1)}</td>
      <td><div class="bar"><i style="width:${Math.round((r.avg / maxAvg) * 100)}%"></i></div></td></tr>`).join('')}
    </table>
    <p class="dim">30 duels: every pair meets in both seat orders on seed family “${esc(league.seed)}”. Re-run with another seed — the table is a pure function of it.</p></div>`;
}
$('btnLeague').onclick = renderLeague;
renderLeague();

// --- version compare ------------------------------------------------------
function renderCompare() {
  const x = $('cmpX').value; const y = $('cmpY').value;
  const opponents = ['sprint', 'marge', 'sniper'].filter((o) => o !== x && o !== y);
  while (opponents.length < 3) opponents.push(BOTS.find((b) => b.id !== x && b.id !== y && !opponents.includes(b.id)).id);
  const cmp = compareVersions(x, y, opponents, ['arena-42', 'dock-7', 'pier-9']);
  const diff = cmp.yGrand - cmp.xGrand;
  const changed = cmp.perOpponent.flatMap((r) => r.changed.map((c) => ({ ...c, opponent: r.opponent })));
  $('compareOut').innerHTML = `
    <div class="grid2">
      <div class="card"><h2>${esc(botById(y).name)} vs ${esc(botById(x).name)}:
        <span class="${diff >= 0 ? 'diffPos' : 'diffNeg'}">${diff >= 0 ? '+' : ''}${diff} points</span></h2>
        <table><tr><th>Opponent</th><th>${esc(botById(x).name)}</th><th>${esc(botById(y).name)}</th><th>Diff</th><th>Duels won X–Y</th></tr>
        ${cmp.perOpponent.map((r) => `<tr><td>${esc(botById(r.opponent).name)}</td><td>${r.xTotal}</td><td>${r.yTotal}</td>
          <td class="${r.diff >= 0 ? 'diffPos' : 'diffNeg'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td><td>${r.xWins} – ${r.yWins}</td></tr>`).join('')}
        <tr><td><strong>Total (9 duels)</strong></td><td><strong>${cmp.xGrand}</strong></td><td><strong>${cmp.yGrand}</strong></td>
          <td class="${diff >= 0 ? 'diffPos' : 'diffNeg'}">${diff >= 0 ? '+' : ''}${diff}</td><td></td></tr></table>
        <p class="dim">Identical opponents, identical seeds, identical orders — the only variable is the version.</p></div>
      <div class="card"><h2>Orders where the result changed (${changed.length})</h2>
        <div class="scrollBox"><table>
        <tr><th>Vs</th><th>Seed</th><th>Order</th><th>Size/ceil</th><th>X bid →</th><th>Y bid →</th></tr>
        ${changed.slice(0, 60).map((c) => `<tr><td>${esc(botById(c.opponent).name)}</td><td class="mono">${esc(c.seed)}</td>
          <td>L${c.leg} #${c.n}</td><td>${c.size} / ${c.ceiling}</td>
          <td>${c.xBid === null ? 'pass' : c.xBid} ${c.xOutcome}</td><td>${c.yBid === null ? 'pass' : c.yBid} ${c.yOutcome}</td></tr>`).join('')}
        </table></div>
        <p class="dim">First ${Math.min(60, changed.length)} changed orders. Open any seed in Replay to watch the exact moment the versions diverge.</p></div>
    </div>`;
}
$('btnCompare').onclick = renderCompare;
renderCompare();

// --- developer ------------------------------------------------------------
$('botList').innerHTML = BOTS.map((b) =>
  `<div class="botRow"><b>${esc(b.name)}</b> <span>${esc(b.tag)}</span><p>${esc(b.blurb)}</p></div>`).join('');

$('btnDeterminism').onclick = () => {
  const a = runDuel('taktik2', 'zufall', 'self-check');
  const b = runDuel('taktik2', 'zufall', 'self-check');
  const league1 = runLeague('self-check').rows.map((r) => r.id + r.points).join(',');
  const league2 = runLeague('self-check').rows.map((r) => r.id + r.points).join(',');
  $('determinismOut').textContent =
    `duel hash run1 #${a.hash} · run2 #${b.hash} · identical: ${a.hash === b.hash} · league identical: ${league1 === league2}`;
};

function exportLog() {
  const { totalA, totalB, wonA, wonB, ...log } = duel;
  return JSON.stringify(log, null, 1);
}
$('btnExport').onclick = () => { $('logBox').value = exportLog(); $('importOut').textContent = `exported duel #${duel.hash}`; };
$('btnDownload').onclick = () => {
  const blob = new Blob([exportLog()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-${duel.seed}-${duel.hash}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};
$('btnImport').onclick = () => {
  try {
    const log = JSON.parse($('logBox').value);
    if (log.game !== 'botarena' || !log.seed || !log.botA || !log.botB) throw new Error('not a BotArena duel log');
    const rerun = runDuel(log.botA, log.botB, log.seed);
    if (rerun.hash !== log.hash) {
      $('importOut').textContent = `hash mismatch: log #${log.hash} vs re-run #${rerun.hash} — log was altered, not loaded.`;
      return;
    }
    $('importOut').textContent = `verified #${log.hash} — loaded into Replay.`;
    loadReplay(log.botA, log.botB, log.seed, 60);
    showScreen('replay');
  } catch (err) {
    $('importOut').textContent = 'import failed: ' + err.message;
  }
};

// Screenshot states: ?shot=arena|replay|league|compare renders that screen
// at its most informative moment (used for the entry screenshots).
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'replay') { showScreen('replay'); loadReplay('taktik2', 'sprint', 'arena-72', 46); }
else if (shot === 'league') showScreen('league');
else if (shot === 'compare') showScreen('compare');
else if (shot === 'arena') { step = 16; renderArena(); }

window.__botarena = { runDuel, runLeague, compareVersions, get duel() { return duel; }, get step() { return step; } };
