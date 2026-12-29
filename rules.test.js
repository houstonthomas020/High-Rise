// Run with macOS's own JavaScript shell: jsc rules.js rules.test.js -- [players] [games per setting]
const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); };
const throws = (f, m) => { let t = false; try { f(); } catch { t = true; } ok(t, m); };
const seats = n => [...Array(n)].map((_, i) => ({ name: 'P' + i, bot: true, color: i }));
const n = +(arguments[0] || 3), G = +(arguments[1] || 30);
{ // Reaper, doubles and Block Party
  const s = newGame({ seats: seats(n) }); while (s.phase === 'setup') act(s, botStep(s));
  throws(() => act(s, { t: 'end' }), 'must roll first');
  const clean = () => { s.goal = 200; s.race = null; s.verts.forEach(v => { v.b = null; }); s.players.forEach(p => { p.hand = none(); p.party = false; }); s.reaper = null; s.who = s.turn = 0; s.phase = 'roll'; };
  const rollAs = (a, b) => { const m = Math.random, q = [(a - .5) / 6, (b - .5) / 6]; Math.random = () => q.shift(); try { act(s, { t: 'roll' }); } finally { Math.random = m; } };
  s.tiles.forEach(t => { t.n = 3; }); const t = s.tiles[0]; t.n = 8; t.res = 'crystals';
  const put = () => { s.verts[t.v[0]].b = { p: 0, lvl: 1 }; s.verts[t.v[2]].b = { p: 1, lvl: 3 }; };
  clean(); put(); rollAs(3, 5); ok(s.players[0].hand.crystals === 1 && s.players[1].hand.crystals === 3, 'one good for every story');
  clean(); put(); rollAs(4, 4); ok(s.players[0].hand.crystals === 2 && s.players[1].hand.crystals === 6, 'doubles');
  clean(); put(); s.players[0].party = true; rollAs(4, 4); ok(s.players[0].hand.crystals === 4 && !s.players[0].party, 'party stacks with doubles');
  clean(); put(); s.players[0].party = true; rollAs(6, 6); ok(s.players[0].party, 'party waits');
  clean(); put(); s.phase = 'reap'; act(s, { t: 'reap', at: 0 }); ok(s.players[0].hand.crystals === 3, 'moving the Reaper pays for rivals only');
  throws(() => { s.phase = 'reap'; act(s, { t: 'reap', at: 0 }); }, 'reaper must move');
  s.phase = 'roll'; s.players[0].party = true; rollAs(4, 4); ok(s.players[0].hand.crystals === 6 && s.players[1].hand.crystals === 0 && s.players[0].party, 'while it stays it collects for rivals only, undoubled');
  clean(); s.verts[t.v[0]].b = { p: 0, lvl: 7 }; s.phase = 'reap'; act(s, { t: 'reap', at: 0 }); ok(total(s.players[0].hand) === 0, 'nothing for moving it onto only your own tower'); s.phase = 'roll'; rollAs(3, 5); ok(total(s.players[0].hand) === 0, 'and nothing when its number comes up');
  if (n > 2) for (const k of ['reap', 'mover']) { clean(); put(); s.verts[t.v[4]].b = { p: 2, lvl: 2 }; s.players[0].cards = [{ k: 'mover', at: -1 }]; s.played = false; s.phase = k === 'reap' ? 'reap' : 'build'; act(s, k === 'reap' ? { t: 'reap', at: 0 } : { t: 'card', k, at: 0 }); ok(s.players[0].hand.crystals === 5, k + ' adds up every other color'); s.players[0].cards = []; }
  const hold = (i, n) => { s.players[i].hand = { ...none(), meat: n - 1, weed: 1 }; }, drop = give => act(s, { t: 'discard', give });
  clean(); hold(0, 7); hold(1, 7); rollAs(3, 4); ok(s.phase === 'reap' && total(s.players[0].hand) === 7, '7 goods are safe');
  clean(); hold(0, 9); hold(1, 15); rollAs(3, 4); ok(s.phase === 'discard' && s.who === 0, 'roller discards first');
  throws(() => drop({ meat: 5 }), 'too many'); throws(() => drop({ meat: 3 }), 'too few'); throws(() => drop({ meat: 6, weed: -2 }), 'negative discard'); throws(() => drop({ bricks: 4 }), 'goods not held'); throws(() => act(s, { t: 'reap', at: 0 }), 'discard before the Reaper');
  drop({ meat: 4 }); ok(total(s.players[0].hand) === 5 && s.who === 1, '9 drops 4'); act(s, botStep(s)); ok(total(s.players[1].hand) === 8 && s.who === 0 && s.phase === 'reap', '15 drops 7, then the roller moves the Reaper');
  clean(); hold(1, 8); rollAs(3, 4); ok(s.who === 1, 'only the rich discard'); drop({ meat: 4 }); ok(s.who === 0 && s.phase === 'reap', 'back to the roller');
  s.phase = 'roll'; s.players[0].hand = none(); throws(() => act(s, { t: 'swap', with: 1, give: 'meat', get: 'weed', n: -1 }), 'negative swap'); throws(() => act(s, { t: 'bank', give: 'meat', get: 'weed' }), 'bank short'); throws(() => act(s, { t: 'house', at: 0 }), 'cannot afford');
  for (const kind of ['any', 'night']) { // 'night' is the name in games saved by an older version
    const v = s.docks[0].e, at = s.edges[v].a, had = s.verts[at].b, was = s.docks[0].kind; s.verts.forEach(x => { if (x.b && x.b.p === 0) x.b.p = 1; }); s.docks[0].kind = kind; s.phase = 'build';
    s.players[0].hand = { ...none(), weed: 2 }; throws(() => act(s, { t: 'bank', give: 'weed', get: 'meat' }), 'no port, no 2 for 1');
    s.verts[at].b = { p: 0, lvl: 1 }; ok(RES.every(r => rates(s, 0)[r] === 2), 'any port: every good is 2 for 1'); act(s, { t: 'bank', give: 'weed', get: 'meat' }); ok(s.players[0].hand.weed === 0 && s.players[0].hand.meat === 1, '2 weed for 1 meat'); s.verts[at].b = had; s.docks[0].kind = was;
  }
  s.players[0].hand = none(); s.phase = 'build'; s.played = false; s.players[0].cards = [{ k: 'swap', at: -1 }]; s.players[0].hand.meat = s.players[1].hand.weed = 2; // what a tampered page might send
  for (const x of ['length', '__proto__', '1', [1], .5, -1, null]) { throws(() => act(s, { t: 'card', k: 'swap', a: x, b: 0 }), 'swap needs a real tile'); throws(() => act(s, { t: 'swap', with: x, give: 'meat', get: 'weed', n: 1 }), 'trade needs a real player'); }
}
{ // Skyscrapers have no limit, and every story is a point and a good
  const s = newGame({ seats: seats(n), goal: 200 }); while (s.phase === 'setup') act(s, botStep(s));
  const at = built(s, 0)[0], q = s.players[0], pts = score(s, 0); s.who = s.turn = 0; s.phase = 'build'; q.hand = { meat: 500, weed: 500, crystals: 500, bricks: 500 };
  act(s, { t: 'sky', at }); ok(s.verts[at].b.lvl === 2 && score(s, 0) === pts + 1 && q.hand.crystals === 497 && q.hand.meat === 498, 'a house becomes 2 stories for 3 crystals and 2 meat');
  throws(() => act(s, { t: 'sky', at }), 'only a house can be raised to 2');
  for (let l = 3; l <= 40; l++) { const c = q.hand.crystals, b = q.hand.bricks; act(s, { t: 'floor', at }); ok(s.verts[at].b.lvl === l && q.hand.crystals === c - 3 && q.hand.bricks === b - 2, 'one story at a time, 3 crystals and 2 bricks each'); ok(score(s, 0) === pts + l - 1 + (l >= 4 ? 2 : 0), 'a point a story, and 2 for the tallest from 4 up'); }
  ok(yields(s.verts[at].b) === 40, 'a 40 story tower collects 40'); q.hand = { ...none(), crystals: 2, bricks: 9 }; throws(() => act(s, { t: 'floor', at }), '2 crystals no longer buys a story');
}
{ // Monster Mover
  const s = newGame({ seats: seats(n), goal: 200 }); while (s.phase === 'setup') act(s, botStep(s)); const give = c => { s.players[0].cards = Array(c).fill(0).map(() => ({ k: 'mover', at: -1 })); s.played = false; };
  s.who = s.turn = 0; s.phase = 'build'; give(1); s.players.forEach(p => { p.hand = { ...none(), weed: 12 }; }); const to = s.tiles.findIndex((_, i) => crowd(s, i, 0)), was = s.players.map(p => total(p.hand)), n0 = crowd(s, to, 0), res = s.tiles[to].res;
  throws(() => act(s, { t: 'card', k: 'mover' }), 'needs a hexagon'); throws(() => act(s, { t: 'card', k: 'mover', at: 9999 }), 'a real hexagon'); throws(() => act(s, { t: 'card', k: 'mover', at: '0' }), 'not text'); ok(s.players[0].cards.length === 1 && !s.players[0].moved, 'a refused card is kept');
  act(s, { t: 'card', k: 'mover', at: to }); ok(s.phase === 'build' && s.who === 0 && s.reaper.t === to && s.reaper.p === 0 && s.played, 'the Reaper moves and the turn goes on');
  ok(s.players.every((p, i) => total(p.hand) === was[i] + (i ? 0 : n0)) && s.players[0].hand[res] >= n0, 'nobody discards and the player is paid'); throws(() => { give(1); act(s, { t: 'card', k: 'mover', at: to }); }, 'it has to move');
  give(1); s.phase = 'build'; act(s, { t: 'card', k: 'mover', at: to ? 0 : 1 }); ok(s.phase === 'build' && s.players[0].moved === 2, 'and again on a later turn'); s.players[0].cards = [{ k: 'mover', at: s.count }]; s.played = false; throws(() => act(s, { t: 'card', k: 'mover', at: to }), 'not the turn it was bought'); give(2); act(s, { t: 'card', k: 'mover', at: to }); throws(() => act(s, { t: 'card', k: 'mover', at: to ? 0 : 1 }), 'one card a turn');
  // Monster Tamer: needs 3, ties stay put, one more takes it
  ok(s.race.tamer.who === 0 && honors(s, 0).includes('tamer'), 'Monster Tamer after 3'); const move = p => { s.who = s.turn = p; s.phase = 'build'; s.played = false; s.players[p].cards = [{ k: 'mover', at: -1 }]; const old = score(s, p); const line = act(s, { t: 'card', k: 'mover', at: targets(s, 'reap')[0] }); return [score(s, p) - old, line]; };
  move(1); move(1); ok(move(1)[0] === 0 && s.race.tamer.who === 0, 'a tie leaves it with the first'); const zero = score(s, 0), [up, line] = move(1); ok(up === 2 && s.race.tamer.who === 1 && score(s, 0) === zero - 2 && /takes Monster Tamer from P0/.test(line), 'one more takes it, 2 points move');
}
{ // Tallest Skyscraper
  const s = newGame({ seats: seats(n), goal: 200 }); while (s.phase === 'setup') act(s, botStep(s)); const grow = (p, l) => { const at = built(s, p)[0]; s.who = s.turn = p; s.phase = 'build'; while (s.verts[at].b.lvl < l) { s.players[p].hand = { meat: 9, weed: 9, crystals: 9, bricks: 9 }; act(s, { t: s.verts[at].b.lvl > 1 ? 'floor' : 'sky', at }); } };
  grow(0, 3); ok(s.race.tallest.who === null, '3 stories is not enough'); grow(0, 4); ok(s.race.tallest.who === 0, '4 is'); grow(1, 4); ok(s.race.tallest.who === 0, 'a tie stays with the first'); grow(1, 5); ok(s.race.tallest.who === 1, 'one higher takes it'); grow(0, 5); ok(s.race.tallest.who === 1, 'and ties again'); grow(0, 6); ok(s.race.tallest.who === 0 && honors(s, 1).length === 0, 'only one holder');
}
{ // Longest Road, against a plain search that tries everything
  const s = newGame({ seats: seats(n), goal: 200 }), wipe = () => { s.edges.forEach(e => { e.p = null; }); s.verts.forEach(v => { v.b = null; }); s.race = null; };
  const plain = p => { let top = 0; const used = new Set(), go = (v, d) => { top = Math.max(top, d); if (d && s.verts[v].b && s.verts[v].b.p !== p) return; for (const i of s.verts[v].e) if (s.edges[i].p === p && !used.has(i)) { used.add(i); go(other(s.edges[i], v), d + 1); used.delete(i); } }; s.verts.forEach((_, v) => go(v, 0)); return top; };
  for (let g = 0; g < 400; g++) { wipe(); const size = 1 + rnd(16); let v = rnd(s.verts.length); for (let i = 0; i < size; i++) { const reach = s.edges.map((_, j) => j).filter(j => s.edges[j].p === 0).flatMap(j => [s.edges[j].a, s.edges[j].b]), from = reach.length ? reach[rnd(reach.length)] : v, free = s.verts[from].e.filter(j => s.edges[j].p === null); if (free.length) s.edges[free[rnd(free.length)]].p = 0; }
    for (let i = 0; i < 3; i++) if (rnd(2)) { const e = s.edges.filter(x => x.p === 0); s.verts[e[rnd(e.length)].a].b = { p: rnd(2), lvl: 1 }; } ok(trail(s, 0) === plain(0), `road length ${trail(s, 0)} should be ${plain(0)}`); }
  // Two straight roads on opposite sides of the city
  const path = (from, len, no) => { const go = (v, p, vs) => { if (p.length === len) return { p, vs }; for (const i of s.verts[v].e) { const w = other(s.edges[i], v); if (vs.includes(w) || no.includes(w)) continue; const x = go(w, [...p, i], [...vs, w]); if (x) return x; } return null; }; return go(from, [], [from]); };
  wipe(); const A = path(0, 8, []), far = s.verts.map((_, i) => i).sort((a, b) => Math.hypot(s.verts[b].x - s.verts[0].x, s.verts[b].z - s.verts[0].z) - Math.hypot(s.verts[a].x - s.verts[0].x, s.verts[a].z - s.verts[0].z))[0], B = path(far, 8, A.vs);
  s.verts[A.vs[0]].b = { p: 0, lvl: 1 }; s.verts[B.vs[0]].b = { p: 1, lvl: 1 }; const lay = (p, i) => { s.who = s.turn = p; s.phase = 'build'; s.players[p].hand = { meat: 9, weed: 9, crystals: 9, bricks: 9 }; return act(s, { t: 'road', at: i }); };
  for (const i of A.p.slice(0, 3)) lay(0, i); ok(s.race.longest.who === null, '3 roads is not enough'); ok(/P0 earns Longest Road/.test(lay(0, A.p[3])) && score(s, 0) === 3, '4 roads earns it, worth 2');
  for (const i of B.p.slice(0, 4)) lay(1, i); ok(s.race.longest.who === 0, 'a tie stays with the first'); lay(1, B.p[4]); ok(s.race.longest.who === 1 && score(s, 0) === 1, 'one longer takes it'); lay(0, A.p[4]); ok(s.race.longest.who === 1, 'ties again'); lay(0, A.p[5]); ok(s.race.longest.who === 0, 'and back');
  s.verts[A.vs[3]].b = null; const spur = s.verts[A.vs[3]].e.find(i => s.edges[i].p === null); if (spur !== undefined) { s.edges[spur].p = 1; s.who = s.turn = 1; s.phase = 'build'; s.players[1].hand = { meat: 9, weed: 9, crystals: 9, bricks: 9 }; act(s, { t: 'house', at: A.vs[3] }); ok(trail(s, 0) === 3 && s.race.longest.who === 1, 'a rival house in the middle breaks a road, and the card moves on'); }
  // Someone can win on another player's turn if a special card reaches them
  s.phase = 'build'; s.goal = MINGOAL; s.players[1].murals = 0; const had = score(s, 1); ok(had >= 4, 'close to winning'); s.players[1].murals = MINGOAL - had; s.who = s.turn = 0; s.players[0].hand = { ...none(), meat: 4 }; act(s, { t: 'bank', give: 'meat', get: 'weed' }); ok(s.phase === 'over' && s.winner === 1, 'first to the goal wins, whoever is moving');
}
{ // Game length, and games saved by an older version
  ok(newGame({ seats: seats(n) }).goal === 24 && newGame({ seats: seats(n), goal: 18 }).goal === 18 && newGame({ seats: seats(n), goal: 57 }).goal === 57 && newGame({ seats: seats(n), goal: 1 }).goal === MINGOAL && newGame({ seats: seats(n), goal: 9e9 }).goal === MAXGOAL && newGame({ seats: seats(n), goal: 'x' }).goal === 24, 'points to win');
  const s = newGame({ seats: seats(n) }); for (let i = 0; i < 200 && s.phase !== 'over'; i++) { const a = botStep(s); if (a.t === 'swap') s.asked = true; act(s, a); } delete s.race; delete s.tick; s.players.forEach(p => { delete p.moved; }); s.goal = 200; if (s.phase === 'over') s.phase = 'build'; for (let i = 0; i < 100; i++) { const a = botStep(s); if (a.t === 'swap') s.asked = true; act(s, a); } ok(s.race && s.players.every((_, i) => Number.isFinite(score(s, i))), 'an old save plays on');
}
{ // Running out of time
  const skip = s => act(s, { t: 'skip' }), hands = s => JSON.stringify(s.players.map(p => p.hand));
  const s = newGame({ seats: seats(n) }); act(s, botStep(s)); skip(s); ok(s.who === 1 && s.step === 'house' && !built(s, 0).length, 'an unfinished house is taken back and the next player places');
  while (s.phase === 'setup') act(s, botStep(s)); ok(s.players.every((_, i) => built(s, i).length === 2 && s.edges.filter(e => e.p === i).length === 2) && s.second.length === n && new Set(s.second.map(x => x[0])).size === n, 'everyone still gets two houses and is paid for one');
  const idle = newGame({ seats: seats(n) }); for (let i = 0; i < n * 4 && idle.phase === 'setup'; i++) skip(idle); ok(idle.phase === 'roll' && idle.players.every((_, i) => built(idle, i).length === 2), 'set up ends even if nobody plays');
  let was = hands(s); skip(s); ok(s.who === 1 && s.turn === 1 && s.phase === 'roll' && s.count === 1 && !s.dice && hands(s) === was, 'no roll, straight to the next player');
  s.phase = 'reap'; s.free = 2; was = hands(s); skip(s); ok(!s.reaper && !s.free && hands(s) === was && s.count === 2, 'the Reaper stays put');
  s.phase = 'build'; const t = s.turn; skip(s); ok(s.turn === (t + 1) % n && s.phase === 'roll', 'skipped while building');
  { // only the player whose turn it is acts, and only after rolling
    s.players.forEach(q => { q.hand = { meat: 9, weed: 9, crystals: 9, bricks: 9 }; q.cards = ['party', 'roads', 'swap', 'force', 'mover'].map(k => ({ k, at: -1 })); }); s.phase = 'build'; const u = s.turn, before = hands(s);
    act(s, { t: 'end' }); ok(s.phase === 'roll' && s.who === (u + 1) % n && s.turn === s.who, 'straight to the next roll, even when others could build');
    for (const a of [{ t: 'buy' }, { t: 'bank', give: 'meat', get: 'weed' }, { t: 'swap', with: u, give: 'meat', get: 'weed', n: 1 }, { t: 'end' }, { t: 'card', k: 'party' }, { t: 'card', k: 'roads' }, { t: 'card', k: 'mover', at: targets(s, 'reap')[0] }, ...['road', 'house', 'sky', 'floor'].map(k => ({ t: k, at: targets(s, k)[0] }))]) throws(() => act(s, a), `${a.k || a.t} waits for the roll`);
    ok(hands(s) === before && s.players.every(q => q.cards.length === 5) && botStep(s).t === 'roll', 'nothing changed before the roll'); s.players.forEach(q => { q.cards = []; });
  }
  s.phase = 'discard'; s.drop = [s.who]; s.players[s.who].hand = { ...none(), meat: 9, weed: 1 }; const d = s.who; skip(s); ok(total(s.players[d].hand) === 5 && s.phase === 'reap', 'a 7 still costs half');
}
const goals = Object.values(GOALS), lengths = {}, claimed = { longest: 0, tallest: 0, tamer: 0 }; let peak = 0, slow = 0, moves = 0;
const mid = a => a.sort((x, y) => x - y)[Math.floor(a.length / 2)], seat = Array(n).fill(0); let reaperWins = 0, all = 0;
for (const size of SIZES) for (const mode of ['classic', 'blind', 'wild']) {
  const rounds = []; let stuck = 0;
  for (let g = 0; g < G; g++) {
    const goal = goals[g % 3], s = newGame({ seats: seats(n), mode, size, goal }), took = Array(n).fill(0); let k = 0;
    ok(s.tiles.length === TILES[band(n)][SIZES.indexOf(size)] && s.docks.length === DOCKS[band(n)] + 2 * SIZES.indexOf(size), 'map size ' + s.docks.length);
{ const seen = new Set([0]), go = [0]; while (go.length) for (const x of touching(s, go.pop())) if (!seen.has(x)) { seen.add(x); go.push(x); } ok(seen.size === s.tiles.length, 'one connected city'); }
    ok(s.docks.every(d => s.edges[d.e].n === 1), 'docks on the shore');
    ok(s.docks.every(d => d.kind === 'any' || RES.includes(d.kind)) && new Set(s.docks.map(d => d.kind)).size === 5, 'every dock has a real kind');
    ok(s.tiles.every((t, i) => PIPS(t.n) < 5 || touching(s, i).every(j => PIPS(s.tiles[j].n) < 5)), 'hot numbers apart');
    while (s.phase !== 'over') {
      const a = botStep(s); if (a.t === 'swap') s.asked = true; if (a.t === 'reap') took[s.who]++;
      const t0 = Date.now(), had = Object.keys(SPECIAL).map(k => s.race ? s.race[k].who : null); act(s, a); slow = Math.max(slow, Date.now() - t0); moves++; ok(s.players.every(q => RES.every(r => q.hand[r] >= 0)), 'negative hand');
      Object.keys(SPECIAL).forEach((k, i) => { const c = s.race[k], top = Math.max(...c.v); ok(top < LEAST[k] ? c.who === null : c.v[c.who] === top && (had[i] === null || had[i] === c.who || top > c.v[had[i]]), `${k} is with the right player`); });
      if (s.phase !== 'setup') { const over = s.players.some((_, i) => score(s, i) >= s.goal); ok(over === (s.phase === 'over'), 'the game ends exactly when someone gets there'); }
      if (++k > 20000) { stuck++; break; }
    }
    if (s.phase === 'over') { (lengths[goal] = lengths[goal] || []).push(s.count / n); for (const c in claimed) claimed[c] += s.race[c].who !== null; peak = Math.max(peak, ...s.verts.map(v => v.b ? v.b.lvl : 0)); ok(score(s, s.winner) >= goal, 'the winner has the points'); rounds.push(s.count / n); seat[s.winner]++; all++; if (took[s.winner] === Math.max(...took)) reaperWins++; }
  }
  ok(!stuck, `${stuck} endless games in ${size} ${mode}`);
  print(`${n}p ${size} ${mode}: median ${mid(rounds).toFixed(0)} rounds, longest ${Math.max(...rounds).toFixed(0)}`);
}
print(`${n}p wins by seat ${seat.map(x => Math.round(x / all * 100) + '%')}; winner had most Reaper moves (or tied) ${Math.round(reaperWins / all * 100)}%`);

print(`${n}p rounds by points to win: ${goals.map(g => `${g}: ${mid(lengths[g]).toFixed(0)}`).join(', ')}; special cards out at the end: ${Object.entries(claimed).map(([k, v]) => `${k} ${Math.round(v / all * 100)}%`).join(', ')}; tallest tower ${peak}; slowest move ${slow} ms of ${moves}`);
