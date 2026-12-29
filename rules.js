// High Rise rules. No drawing here. The state is plain JSON; every change goes through act().
const RES = ['meat', 'weed', 'crystals', 'bricks'];
const COST = {
  road: { bricks: 1, weed: 1 },
  house: { bricks: 2, meat: 1, weed: 1 },
  sky: { crystals: 3, meat: 2 },
  floor: { crystals: 2, bricks: 2 },
  buy: { crystals: 1, meat: 1, weed: 1 },
};
const CARDS = { party: 'Block Party', roads: 'Road Crew', swap: 'Zoning Swap', force: 'Hard Bargain', mural: 'Mural' };
const DECK = ['party', 'party', 'party', 'roads', 'roads', 'swap', 'swap', 'force', 'force', 'mural', 'mural'];
const SIZES = ['regular', 'big', 'huge'];
const TILES = { 3: [40, 52, 64], 4: [50, 64, 80], 6: [64, 82, 100] };
const DOCKS = { 3: 9, 4: 10, 6: 12 };
const MAXLVL = 4, WILD = 10, LIMIT = 7;
const NUMS = [6, 8, 5, 9, 4, 10, 3, 11, 5, 9, 2, 8, 6, 10, 4, 12, 9, 5, 11, 3, 10, 4];
const PIPS = n => n ? 6 - Math.abs(7 - n) : 0;

const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { for (let i = a.length; i > 1;) { const j = rnd(i--); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const none = () => ({ meat: 0, weed: 0, crystals: 0, bricks: 0 });
const total = o => RES.reduce((a, r) => a + o[r], 0);
const band = n => n <= 3 ? 3 : n === 4 ? 4 : 6;
const defaultGoal = (n, size) => (n > 4 ? 14 : 16) + 2 * SIZES.indexOf(size);

// ---- Map: one wide oval city with water all round ----
function makeMap(n, size) {
  const k = SIZES.indexOf(size), count = TILES[band(n)][k], W = Math.sqrt(3), at = (q, r) => ({ x: W * (q + r / 2), z: 1.5 * r });
  const all = [];
  for (let r = -9; r <= 9; r++) for (let q = -16; q <= 16; q++) { const p = at(q, r); all.push({ q, r, ...p, far: p.x * p.x * .55 + p.z * p.z + p.x * .01 + p.z * .02 }); }
  const cells = all.sort((a, b) => a.far - b.far).slice(0, count);
  const verts = [], edges = [], vid = {}, eid = {};
  const vert = (x, z) => { const key = Math.round(x * 50) + ',' + Math.round(z * 50); if (!(key in vid)) { vid[key] = verts.length; verts.push({ x, z, t: [], e: [], b: null, dock: null }); } return vid[key]; };
  const edge = (a, b) => { const key = Math.min(a, b) + '-' + Math.max(a, b); if (!(key in eid)) { const i = eid[key] = edges.length; edges.push({ a, b, n: 0, p: null }); verts[a].e.push(i); verts[b].e.push(i); } return eid[key]; };
  const corners = c => [0, 1, 2, 3, 4, 5].map(i => { const t = Math.PI / 6 + i * Math.PI / 3; return [c.x + Math.cos(t), c.z + Math.sin(t)]; });
  const tiles = cells.map((c, i) => {
    const v = corners(c).map(([x, z]) => vert(x, z)); v.forEach(j => verts[j].t.push(i));
    const e = v.map((a, j) => edge(a, v[(j + 1) % 6])); e.forEach(j => edges[j].n++);
    return { x: c.x, z: c.z, r: c.r, v, e, res: null, n: 0 };
  });
  // Docks: spread around the shore, never sharing a corner.
  const docks = [], want = DOCKS[band(n)] + 2 * k;
  const kinds = []; while (kinds.length < want) kinds.push(...shuffle([...RES, 'night'])); // even mix: one of each before any repeats
  const mid = i => [verts[edges[i].a].x + verts[edges[i].b].x, verts[edges[i].a].z + verts[edges[i].b].z];
  const shore = edges.map((_, i) => i).filter(i => edges[i].n === 1).sort((i, j) => Math.atan2(mid(i)[1], mid(i)[0]) - Math.atan2(mid(j)[1], mid(j)[0]));
  for (let i = 0; i < want; i++) {
    const goal = (i + .5) * shore.length / want - .5;
    const e = shore.map((e, j) => ({ e, d: Math.abs(j - goal) })).sort((a, b) => a.d - b.d).find(({ e }) => verts[edges[e].a].dock === null && verts[edges[e].b].dock === null).e;
    verts[edges[e].a].dock = verts[edges[e].b].dock = docks.length; docks.push({ e, kind: kinds[docks.length] });
  }
  return { tiles, verts, edges, docks };
}

const touching = (s, i) => [...new Set(s.tiles[i].v.flatMap(v => s.verts[v].t))].filter(j => j !== i);
// Deals resources and numbers. 6s and 8s never touch.
function deal(s) {
  const n = s.tiles.length, nums = [...Array(n)].map((_, i) => NUMS[i % NUMS.length]), hot = nums.filter(x => x === 6 || x === 8), cold = shuffle(nums.filter(x => x !== 6 && x !== 8));
  const res = shuffle([...Array(n)].map((_, i) => RES[i % 4]));
  let spots;
  do { spots = []; const no = new Set(); for (const i of shuffle([...Array(n).keys()])) if (spots.length < hot.length && !no.has(i)) { spots.push(i); touching(s, i).forEach(j => no.add(j)); } } while (spots.length < hot.length);
  shuffle(hot);
  s.tiles.forEach((t, i) => { t.res = res[i]; const h = spots.indexOf(i); t.n = h >= 0 ? hot[h] : cold.pop(); });
}

function newGame({ seats, mode = 'classic', size = 'regular', goal }) {
  const n = seats.length, order = [...Array(n).keys()];
  const s = {
    v: 1, mode, size, goal: goal || defaultGoal(n, size), n, ...makeMap(n, size),
    players: seats.map(p => ({ name: p.name, bot: p.bot, color: p.color, hand: none(), cards: [], murals: 0, party: false })),
    phase: 'setup', step: 'house', queue: [...order, ...order.slice().reverse()], last: null, second: [],
    turn: 0, who: 0, count: 0, extra: [], dice: null, reaper: null, free: 0, played: false, asked: false, winner: null,
  };
  deal(s);
  return s;
}

// ---- Questions about the state ----
const hidden = s => s.mode === 'blind' && s.phase === 'setup';
const missing = (hand, cost) => RES.reduce((a, r) => a + Math.max(0, (cost[r] || 0) - hand[r]), 0);
const other = (e, v) => e.a === v ? e.b : e.a;
const built = (s, p) => s.verts.map((_, i) => i).filter(i => s.verts[i].b && s.verts[i].b.p === p);
const score = (s, p) => built(s, p).reduce((a, i) => a + s.verts[i].b.lvl, 0) + s.players[p].murals;
const yields = b => b.lvl > 1 ? 2 : 1;
const crowd = (s, t) => s.tiles[t].v.reduce((a, v) => a + (s.verts[v].b ? yields(s.verts[v].b) : 0), 0);
function rates(s, p) {
  const r = { meat: 4, weed: 4, crystals: 4, bricks: 4, night: false };
  for (const i of built(s, p)) { const d = s.verts[i].dock; if (d !== null) { const k = s.docks[d].kind; if (k === 'night') r.night = true; else r[k] = 2; } }
  return r;
}
const clear = (s, v) => !s.verts[v].b && s.verts[v].e.every(e => !s.verts[other(s.edges[e], v)].b);
const reaches = (s, v, p) => { const b = s.verts[v].b; return b ? b.p === p : s.verts[v].e.some(e => s.edges[e].p === p); };

// Every place the acting player may use for this. Ignores cost.
function targets(s, kind) {
  const p = s.who, all = kind === 'road' ? s.edges : kind === 'reap' || kind === 'swap' ? s.tiles : s.verts, out = [];
  all.forEach((x, i) => {
    let ok = false;
    if (kind === 'house') ok = clear(s, i) && (s.phase === 'setup' || x.e.some(e => s.edges[e].p === p));
    if (kind === 'sky') ok = x.b && x.b.p === p && x.b.lvl === 1;
    if (kind === 'floor') ok = x.b && x.b.p === p && x.b.lvl > 1 && x.b.lvl < MAXLVL;
    if (kind === 'road') ok = x.p === null && (s.phase === 'setup' ? x.a === s.last || x.b === s.last : reaches(s, x.a, p) || reaches(s, x.b, p));
    if (kind === 'reap') ok = !s.reaper || s.reaper.t !== i;
    if (kind === 'swap') ok = true;
    if (ok) out.push(i);
  });
  return out;
}
function blocked(s, kind) {
  if (s.phase !== 'build' && s.phase !== 'extra') return s.phase === 'roll' ? 'Roll first' : 'Not now';
  if (kind === 'buy') return s.phase === 'extra' ? 'Only on your turn' : missing(s.players[s.who].hand, COST.buy) ? 'Not enough' : '';
  if (!(kind === 'road' && s.free) && missing(s.players[s.who].hand, COST[kind])) return 'Not enough';
  return targets(s, kind).length ? '' : 'Nowhere to build';
}
// Could p afford this after swapping spare goods at the bank and docks?
function withinReach(s, p, cost) {
  const h = s.players[p].hand, r = rates(s, p);
  return missing(h, cost) <= RES.reduce((a, x) => a + Math.floor(Math.max(0, h[x] - (cost[x] || 0)) / r[x]), 0);
}
const canBuild = s => ['road', 'house', 'sky', 'floor'].some(k => withinReach(s, s.who, COST[k]) && targets(s, k).length);
const playable = (s, k) => (s.phase === 'roll' || s.phase === 'build') && !s.played && s.players[s.who].cards.some(c => c.k === k && c.at < s.count) && !(k === 'party' && s.players[s.who].party);

const mustDrop = s => Math.floor(total(s.players[s.who].hand) / 2);
const listed = g => RES.filter(r => g[r]).map(r => `${g[r]} ${r}`).join(', ');

// Applies one action. Throws if it breaks a rule. Returns a line for the log.
function act(s, a) {
  const p = s.who, pl = s.players[p], need = (ok, why) => { if (!ok) throw new Error(why); }, good = r => RES.includes(r);
  const pay = c => { for (const r in c) pl.hand[r] -= c[r]; };
  need(s.phase !== 'over', 'The game is over');
  let say = '';
  if (a.t === 'skip') { // out of time: the turn passes on and nothing is rolled, built or taken
    const late = `${pl.name} ran out of time`;
    if (s.phase === 'setup') { // nobody can play without starting houses, so they go last, and a second time (or with nobody left to go) the computer places for them
      s.late = s.late || [];
      if (s.late.includes(p) || s.queue.every(q => q === p)) { do act(s, botStep(s)); while (s.phase === 'setup' && s.step === 'road'); return `${late}, so a house and road were placed for them`; }
      if (s.step === 'road') { s.verts[s.last].b = null; s.second = s.second.filter(x => x[1] !== s.last); s.step = 'house'; }
      s.late.push(p); while (s.queue[0] === p) s.queue.push(s.queue.shift());
      s.who = s.turn = s.queue[0]; return `${late} and will place later`;
    }
    if (s.phase === 'discard') { // still owed after a 7, or waiting would be a way to keep everything
      const give = none(); for (let i = mustDrop(s); i;) { const r = RES[rnd(4)]; if (give[r] < pl.hand[r]) { give[r]++; i--; } }
      act(s, { t: 'discard', give }); return `${late}, so lost ${listed(give)}`;
    }
    if (s.phase === 'roll') { s.phase = 'extra'; s.extra = [p]; } else if (s.phase === 'reap') s.phase = 'build';
    s.free = 0; const line = act(s, { t: 'end' }); return line.endsWith('is done') ? late : `${late}. ${line}`;
  }
  if (s.phase === 'setup') {
    need(a.t === s.step && targets(s, a.t).includes(a.at), a.t === 'road' ? 'Pick a road beside your new house' : 'Pick a free corner with no neighbour');
    if (a.t === 'house') {
      s.verts[a.at].b = { p, lvl: 1 }; s.last = a.at; s.step = 'road'; if (s.queue.filter(q => q === p).length === 1) s.second.push([p, a.at]);
      return `${pl.name} placed a house`;
    }
    s.edges[a.at].p = p; say = `${pl.name} placed a road`;
    s.queue.shift(); s.step = 'house';
    if (s.queue.length) { s.who = s.turn = s.queue[0]; return say; }
    for (const [q, v] of s.second) for (const t of s.verts[v].t) s.players[q].hand[s.tiles[t].res]++;
    s.phase = 'roll'; s.who = s.turn = 0;
    return s.mode === 'blind' ? 'The city is revealed. Everyone collects from their second house' : 'Everyone collects from their second house';
  }
  if (a.t === 'roll') {
    need(s.phase === 'roll', 'You have already rolled');
    const d = s.dice = [1 + rnd(6), 1 + rnd(6)], sum = d[0] + d[1], twice = d[0] === d[1] ? 2 : 1;
    say = `${pl.name} rolled ${sum}`;
    if (sum === 7) {
      s.drop = s.players.map((_, i) => (p + i) % s.n).filter(i => total(s.players[i].hand) > LIMIT);
      if (!s.drop.length) { s.phase = 'reap'; return say + '. The Reaper is coming'; }
      s.phase = 'discard'; s.who = s.drop[0];
      return `${say}. Over ${LIMIT} goods, so discarding half: ${s.drop.map(i => s.players[i].name).join(', ')}`;
    }
    const got = s.players.map(none), reaped = none();
    s.tiles.forEach((t, i) => {
      if (t.n !== sum) return;
      if (s.reaper && s.reaper.t === i) reaped[t.res] += crowd(s, i);
      else for (const v of t.v) { const b = s.verts[v].b; if (b) got[b.p][t.res] += yields(b) * twice; }
    });
    const parts = [];
    s.players.forEach((q, i) => {
      let note = '';
      if (q.party && total(got[i])) { for (const r of RES) got[i][r] *= 2; q.party = false; note = ' (Block Party)'; }
      if (s.reaper && s.reaper.p === i && total(reaped)) { for (const r of RES) got[i][r] += reaped[r]; note += ' (Reaper)'; }
      for (const r of RES) q.hand[r] += got[i][r];
      if (total(got[i])) parts.push(`${q.name} +${listed(got[i])}${note}`);
    });
    s.phase = 'build';
    return `${say}${twice > 1 ? ', doubles pay double' : ''}. ${parts.join('; ') || 'Nobody collects'}`;
  }
  if (a.t === 'discard') {
    const give = { ...none(), ...a.give }, n = mustDrop(s);
    need(s.phase === 'discard', 'Nothing to discard'); need(RES.every(r => Number.isInteger(give[r]) && give[r] >= 0 && give[r] <= pl.hand[r]) && total(give) === n, `Discard exactly ${n} goods you hold`);
    for (const r of RES) pl.hand[r] -= give[r];
    s.drop.shift(); if (s.drop.length) s.who = s.drop[0]; else { s.who = s.turn; s.phase = 'reap'; }
    return `${pl.name} discarded ${listed(give)}`;
  }
  if (a.t === 'reap') {
    need(s.phase === 'reap' && targets(s, 'reap').includes(a.at), 'Move the Reaper to a different hexagon');
    const n = crowd(s, a.at), r = s.tiles[a.at].res;
    s.reaper = { t: a.at, p }; pl.hand[r] += n; s.phase = 'build';
    return `${pl.name} sent the Reaper to ${r} ${s.tiles[a.at].n} and took ${n} ${r}`;
  }
  if (a.t === 'card') {
    need(playable(s, a.k), 'You cannot play that card now');
    if (a.k === 'party') { pl.party = true; say = 'their next collection is doubled'; }
    else if (a.k === 'roads') { s.free = 2; say = 'two free roads'; }
    else if (a.k === 'swap') {
      const x = s.tiles[a.a], y = s.tiles[a.b]; need(Number.isInteger(a.a) && Number.isInteger(a.b) && x && y && x.n !== y.n, 'Pick two hexagons with different numbers');
      say = `${x.res} ${x.n} and ${y.res} ${y.n} trade numbers`; [x.n, y.n] = [y.n, x.n];
    } else if (a.k === 'force') {
      const o = s.players[a.with]; need(o && Number.isInteger(a.with) && a.with !== p && good(a.give) && good(a.get) && a.give !== a.get && pl.hand[a.give] > 0 && o.hand[a.get] > 0, 'That trade is not possible');
      pl.hand[a.give]--; o.hand[a.give]++; o.hand[a.get]--; pl.hand[a.get]++; say = `${o.name} must swap 1 ${a.get} for 1 ${a.give}`;
    } else need(false, 'Murals score on their own');
    pl.cards.splice(pl.cards.findIndex(c => c.k === a.k && c.at < s.count), 1); s.played = true;
    return `${pl.name} played ${CARDS[a.k]}: ${say}`;
  }
  need(s.phase === 'build' || s.phase === 'extra', 'Roll first');
  if (['road', 'house', 'sky', 'floor'].includes(a.t)) {
    const why = blocked(s, a.t); need(!why, why); need(targets(s, a.t).includes(a.at), 'That spot does not fit');
    if (a.t === 'road' && s.free) s.free--; else pay(COST[a.t]);
    if (a.t === 'road') { s.edges[a.at].p = p; say = 'built a road'; }
    if (a.t === 'house') { s.verts[a.at].b = { p, lvl: 1 }; say = 'built a house'; }
    if (a.t === 'sky') { s.verts[a.at].b.lvl = 2; say = 'raised a skyscraper'; }
    if (a.t === 'floor') { s.verts[a.at].b.lvl++; say = 'added a floor'; }
    say = `${pl.name} ${say}`;
  } else if (a.t === 'buy') {
    const why = blocked(s, 'buy'); need(!why, why); pay(COST.buy);
    const k = DECK[rnd(DECK.length)]; if (k === 'mural') pl.murals++; else pl.cards.push({ k, at: s.count });
    say = `${pl.name} bought a street card${k === 'mural' ? ': a Mural, worth 1 point' : ''}`;
  } else if (a.t === 'bank') {
    const r = rates(s, p)[a.give]; need(good(a.give) && good(a.get) && a.give !== a.get, 'Pick two different goods'); need(pl.hand[a.give] >= r, `You need ${r} ${a.give}`);
    pl.hand[a.give] -= r; pl.hand[a.get]++; say = `${pl.name} swapped ${r} ${a.give} for 1 ${a.get}`;
  } else if (a.t === 'night') {
    need(rates(s, p).night, 'You have no Night Market'); need(good(a.a) && good(a.b) && good(a.get) && new Set([a.a, a.b, a.get]).size === 3 && pl.hand[a.a] && pl.hand[a.b], 'Give two different goods you hold');
    pl.hand[a.a]--; pl.hand[a.b]--; pl.hand[a.get]++; say = `${pl.name} swapped ${a.a} and ${a.b} for 1 ${a.get}`;
  } else if (a.t === 'swap') {
    const o = s.players[a.with]; need(s.phase === 'build', 'Only on your turn');
    need(o && Number.isInteger(a.with) && a.with !== p && good(a.give) && good(a.get) && a.give !== a.get, 'Pick two different goods'); need((a.n === 1 || a.n === 2) && pl.hand[a.give] >= a.n && o.hand[a.get] >= 1, 'Someone is short of goods');
    pl.hand[a.give] -= a.n; o.hand[a.give] += a.n; o.hand[a.get]--; pl.hand[a.get]++; say = `${pl.name} gave ${o.name} ${a.n} ${a.give} for 1 ${a.get}`;
  } else if (a.t === 'end') {
    if (s.phase === 'build') { s.extra = s.n > 4 ? [...Array(s.n - 1)].map((_, i) => (s.turn + 1 + i) % s.n) : []; s.phase = 'extra'; s.free = 0; } else s.extra.shift();
    say = `${pl.name} is done`;
    if (s.extra.length) s.who = s.extra[0];
    else {
      s.count++; s.who = s.turn = (s.turn + 1) % s.n; s.phase = 'roll'; s.played = s.asked = false;
      if (s.mode === 'wild' && s.count % WILD === 0) { deal(s); say = 'The city shuffles. Every resource and number has changed'; }
    }
    return say;
  } else need(false, 'Unknown action');
  if (score(s, p) >= s.goal) { s.phase = 'over'; s.winner = p; }
  return say;
}

// ---- Computer players ----
const best = (list, f) => list.reduce((b, i) => { const v = f(i); return !b || v > b.v ? { i, v } : b; }, null);
function income(s, p) { const o = none(); for (const i of built(s, p)) for (const t of s.verts[i].t) o[s.tiles[t].res] += PIPS(s.tiles[t].n) * yields(s.verts[i].b); return o; }
function siteValue(s, v, have) {
  const x = s.verts[v], dock = x.dock === null ? 0 : .35;
  return dock + (hidden(s) ? x.t.length : x.t.reduce((a, t) => a + PIPS(s.tiles[t].n) / (4 + have[s.tiles[t].res]), 0));
}
function roadValue(s, e, have, p) {
  const x = s.edges[e]; let v = 0;
  for (const a of [x.a, x.b]) {
    if (s.verts[a].b) continue;
    if (clear(s, a) && !reaches(s, a, p)) v = Math.max(v, siteValue(s, a, have));
    for (const f of s.verts[a].e) { const c = other(s.edges[f], a); if (s.edges[f].p === null && clear(s, c) && !reaches(s, c, p)) v = Math.max(v, siteValue(s, c, have) * .7); }
  }
  return v;
}
function goalOf(s, p) {
  const was = s.who; s.who = p; const have = income(s, p), h = s.players[p].hand, opts = [];
  const add = (k, v) => { if (k === 'buy' || targets(s, k).length) opts.push([k, v]); };
  add('house', 2.6); add('sky', 2.3); add('floor', 1.5); add('buy', .7);
  const r = targets(s, 'road'); if (r.length) { const b = best(r, e => roadValue(s, e, have, p)); if (b.v > .3) opts.push(['road', targets(s, 'house').length ? .4 : 1.7]); }
  s.who = was;
  return best(opts, ([k, v]) => v - missing(h, COST[k]) * .55 + (withinReach(s, p, COST[k]) ? .5 : 0)).i[0];
}
function accepts(s, p, give, n, get) {
  const h = s.players[p].hand; if (h[get] < 1 || score(s, s.turn) >= s.goal - 2) return false;
  const c = COST[goalOf(s, p)], now = missing(h, c), then = missing({ ...h, [give]: h[give] + n, [get]: h[get] - 1 }, c);
  return then < now || (n > 1 && then === now);
}
function botStep(s) {
  const p = s.who, h = s.players[p].hand, have = income(s, p);
  const where = k => best(targets(s, k), i => k === 'house' ? siteValue(s, i, have) : k === 'road' ? roadValue(s, i, have, p) : s.verts[i].t.reduce((a, t) => a + PIPS(s.tiles[t].n), 0)).i;
  if (s.phase === 'setup') return { t: s.step, at: where(s.step) };
  if (s.phase === 'roll') return playable(s, 'party') ? { t: 'card', k: 'party' } : { t: 'roll' };
  if (s.phase === 'discard') { // give up whatever the next build needs least
    const give = none(), c = COST[goalOf(s, p)]; for (let i = mustDrop(s); i--;) give[best(RES.filter(r => h[r] > give[r]), r => h[r] - give[r] - (c[r] || 0) * 2).i]++;
    return { t: 'discard', give };
  }
  if (s.phase === 'reap') return { t: 'reap', at: best(targets(s, 'reap'), i => {
    const own = s.tiles[i].v.reduce((a, v) => a + (s.verts[v].b && s.verts[v].b.p === p ? yields(s.verts[v].b) : 0), 0), all = crowd(s, i);
    return all + (all * 2 - own) * PIPS(s.tiles[i].n) / 12;
  }).i };
  if (s.phase === 'extra' && !canBuild(s)) return { t: 'end' };
  if (s.free && !blocked(s, 'road')) return { t: 'road', at: where('road') };
  const goal = goalOf(s, p), cost = COST[goal], lack = RES.filter(r => (cost[r] || 0) > h[r]), spare = RES.filter(r => h[r] > (cost[r] || 0));
  if (s.phase === 'build') {
    if (playable(s, 'roads') && targets(s, 'road').length) return { t: 'card', k: 'roads' };
    if (playable(s, 'force')) for (const get of lack) for (const give of spare) { const o = s.players.findIndex((q, i) => i !== p && q.hand[get]); if (o >= 0) return { t: 'card', k: 'force', with: o, give, get }; }
    if (playable(s, 'swap')) {
      const worth = i => s.tiles[i].v.reduce((a, v) => { const b = s.verts[v].b; return a + (b ? yields(b) * (b.p === p ? 1 : -.4) : 0); }, 0), all = s.tiles.map((_, i) => i);
      const m = best(all.flatMap(x => all.filter(y => y > x && s.tiles[x].n !== s.tiles[y].n).map(y => [x, y])), ([x, y]) => (worth(x) - worth(y)) * (PIPS(s.tiles[y].n) - PIPS(s.tiles[x].n)));
      if (m.v > 2) return { t: 'card', k: 'swap', a: m.i[0], b: m.i[1] };
    }
  }
  if (!blocked(s, goal)) return goal === 'buy' ? { t: 'buy' } : { t: goal, at: where(goal) };
  if (s.phase === 'build' && !s.asked) for (const get of lack) for (const give of spare) for (let i = 1; i < s.n; i++) {
    const o = (p + i) % s.n; if (s.players[o].hand[get] && (!s.players[o].bot || accepts(s, o, give, 1, get))) return { t: 'swap', with: o, give, n: 1, get };
  }
  const r = rates(s, p), extra = x => h[x] - (cost[x] || 0);
  for (const get of lack) {
    for (const give of spare) if (extra(give) >= r[give]) return { t: 'bank', give, get };
    if (r.night && spare.length > 1) return { t: 'night', a: spare[0], b: spare[1], get };
  }
  return { t: 'end' };
}
