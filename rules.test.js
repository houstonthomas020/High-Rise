// Run with macOS's own JavaScript shell: jsc rules.js rules.test.js -- [players] [games per setting]
const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); };
const throws = (f, m) => { let t = false; try { f(); } catch { t = true; } ok(t, m); };
const seats = n => [...Array(n)].map((_, i) => ({ name: 'P' + i, bot: true, color: i }));
const n = +(arguments[0] || 3), G = +(arguments[1] || 30);
{ // Reaper, doubles and Block Party
  const s = newGame({ seats: seats(n) }); while (s.phase === 'setup') act(s, botStep(s));
  throws(() => act(s, { t: 'end' }), 'must roll first');
  const clean = () => { s.verts.forEach(v => { v.b = null; }); s.players.forEach(p => { p.hand = none(); p.party = false; }); s.reaper = null; s.who = s.turn = 0; s.phase = 'roll'; };
  const rollAs = (a, b) => { const m = Math.random, q = [(a - .5) / 6, (b - .5) / 6]; Math.random = () => q.shift(); try { act(s, { t: 'roll' }); } finally { Math.random = m; } };
  s.tiles.forEach(t => { t.n = 3; }); const t = s.tiles[0]; t.n = 8; t.res = 'crystals';
  const put = () => { s.verts[t.v[0]].b = { p: 0, lvl: 1 }; s.verts[t.v[2]].b = { p: 1, lvl: 3 }; };
  clean(); put(); rollAs(3, 5); ok(s.players[0].hand.crystals === 1 && s.players[1].hand.crystals === 2, 'house 1, skyscraper 2');
  clean(); put(); rollAs(4, 4); ok(s.players[0].hand.crystals === 2 && s.players[1].hand.crystals === 4, 'doubles');
  clean(); put(); s.players[0].party = true; rollAs(4, 4); ok(s.players[0].hand.crystals === 4 && !s.players[0].party, 'party stacks with doubles');
  clean(); put(); s.players[0].party = true; rollAs(6, 6); ok(s.players[0].party, 'party waits');
  clean(); put(); s.phase = 'reap'; act(s, { t: 'reap', at: 0 }); ok(s.players[0].hand.crystals === 3, 'reaper harvest');
  throws(() => { s.phase = 'reap'; act(s, { t: 'reap', at: 0 }); }, 'reaper must move');
  s.phase = 'roll'; s.players[0].party = true; rollAs(4, 4); ok(s.players[0].hand.crystals === 6 && s.players[1].hand.crystals === 0 && s.players[0].party, 'reaper keeps collecting, undoubled');
  const hold = (i, n) => { s.players[i].hand = { ...none(), meat: n - 1, weed: 1 }; }, drop = give => act(s, { t: 'discard', give });
  clean(); hold(0, 7); hold(1, 7); rollAs(3, 4); ok(s.phase === 'reap' && total(s.players[0].hand) === 7, '7 goods are safe');
  clean(); hold(0, 9); hold(1, 15); rollAs(3, 4); ok(s.phase === 'discard' && s.who === 0, 'roller discards first');
  throws(() => drop({ meat: 5 }), 'too many'); throws(() => drop({ meat: 3 }), 'too few'); throws(() => drop({ meat: 6, weed: -2 }), 'negative discard'); throws(() => drop({ bricks: 4 }), 'goods not held'); throws(() => act(s, { t: 'reap', at: 0 }), 'discard before the Reaper');
  drop({ meat: 4 }); ok(total(s.players[0].hand) === 5 && s.who === 1, '9 drops 4'); act(s, botStep(s)); ok(total(s.players[1].hand) === 8 && s.who === 0 && s.phase === 'reap', '15 drops 7, then the roller moves the Reaper');
  clean(); hold(1, 8); rollAs(3, 4); ok(s.who === 1, 'only the rich discard'); drop({ meat: 4 }); ok(s.who === 0 && s.phase === 'reap', 'back to the roller');
  s.phase = 'roll'; s.players[0].hand = none(); throws(() => act(s, { t: 'swap', with: 1, give: 'meat', get: 'weed', n: -1 }), 'negative swap'); throws(() => act(s, { t: 'bank', give: 'meat', get: 'weed' }), 'bank short'); throws(() => act(s, { t: 'house', at: 0 }), 'cannot afford');
  s.phase = 'build'; s.played = false; s.players[0].cards = [{ k: 'swap', at: -1 }]; s.players[0].hand.meat = s.players[1].hand.weed = 2; // what a tampered page might send
  for (const x of ['length', '__proto__', '1', [1], .5, -1, null]) { throws(() => act(s, { t: 'card', k: 'swap', a: x, b: 0 }), 'swap needs a real tile'); throws(() => act(s, { t: 'swap', with: x, give: 'meat', get: 'weed', n: 1 }), 'trade needs a real player'); }
}
{ // Running out of time
  const skip = s => act(s, { t: 'skip' }), hands = s => JSON.stringify(s.players.map(p => p.hand));
  const s = newGame({ seats: seats(n) }); act(s, botStep(s)); skip(s); ok(s.who === 1 && s.step === 'house' && !built(s, 0).length, 'an unfinished house is taken back and the next player places');
  while (s.phase === 'setup') act(s, botStep(s)); ok(s.players.every((_, i) => built(s, i).length === 2 && s.edges.filter(e => e.p === i).length === 2) && s.second.length === n && new Set(s.second.map(x => x[0])).size === n, 'everyone still gets two houses and is paid for one');
  const idle = newGame({ seats: seats(n) }); for (let i = 0; i < n * 4 && idle.phase === 'setup'; i++) skip(idle); ok(idle.phase === 'roll' && idle.players.every((_, i) => built(idle, i).length === 2), 'set up ends even if nobody plays');
  let was = hands(s); skip(s); ok(s.who === 1 && s.turn === 1 && s.phase === 'roll' && s.count === 1 && !s.dice && hands(s) === was, 'no roll, straight to the next player');
  s.phase = 'reap'; s.free = 2; was = hands(s); skip(s); ok(!s.reaper && !s.free && hands(s) === was && (n > 4 ? s.phase === 'extra' : s.phase === 'roll') && s.who === 2 % n, 'the Reaper stays put');
  while (s.phase === 'extra') skip(s); s.phase = 'build'; const t = s.turn; skip(s); while (s.phase === 'extra') skip(s); ok(s.turn === (t + 1) % n && s.phase === 'roll', 'skipped while building');
  s.phase = 'discard'; s.drop = [s.who]; s.players[s.who].hand = { ...none(), meat: 9, weed: 1 }; const d = s.who; skip(s); ok(total(s.players[d].hand) === 5 && s.phase === 'reap', 'a 7 still costs half');
}
const mid = a => a.sort((x, y) => x - y)[Math.floor(a.length / 2)], seat = Array(n).fill(0); let reaperWins = 0, all = 0;
for (const size of SIZES) for (const mode of ['classic', 'blind', 'wild']) {
  const rounds = []; let stuck = 0;
  for (let g = 0; g < G; g++) {
    const s = newGame({ seats: seats(n), mode, size }), took = Array(n).fill(0); let k = 0;
    ok(s.tiles.length === TILES[band(n)][SIZES.indexOf(size)] && s.docks.length === DOCKS[band(n)] + 2 * SIZES.indexOf(size), 'map size ' + s.docks.length);
{ const seen = new Set([0]), go = [0]; while (go.length) for (const x of touching(s, go.pop())) if (!seen.has(x)) { seen.add(x); go.push(x); } ok(seen.size === s.tiles.length, 'one connected city'); }
    ok(s.docks.every(d => s.edges[d.e].n === 1), 'docks on the shore');
    ok(s.docks.every(d => d.kind === 'night' || RES.includes(d.kind)) && new Set(s.docks.map(d => d.kind)).size === 5, 'every dock has a real kind');
    ok(s.tiles.every((t, i) => PIPS(t.n) < 5 || touching(s, i).every(j => PIPS(s.tiles[j].n) < 5)), 'hot numbers apart');
    while (s.phase !== 'over') {
      const a = botStep(s); if (a.t === 'swap') s.asked = true; if (a.t === 'reap') took[s.who]++;
      act(s, a); ok(s.players.every(q => RES.every(r => q.hand[r] >= 0)), 'negative hand');
      if (++k > 9000) { stuck++; break; }
    }
    if (s.phase === 'over') { rounds.push(s.count / n); seat[s.winner]++; all++; if (took[s.winner] === Math.max(...took)) reaperWins++; }
  }
  ok(!stuck, `${stuck} endless games in ${size} ${mode}`);
  print(`${n}p ${size} ${mode}: median ${mid(rounds).toFixed(0)} rounds, longest ${Math.max(...rounds).toFixed(0)}`);
}
print(`${n}p wins by seat ${seat.map(x => Math.round(x / all * 100) + '%')}; winner had most Reaper moves (or tied) ${Math.round(reaperWins / all * 100)}%`);
