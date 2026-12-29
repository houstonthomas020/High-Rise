{
  const $ = id => document.getElementById(id), KEY = 'highrise-1', NAMES = ['Red', 'Blue', 'Yellow', 'Purple', 'Orange', 'White'];
  const LVL = ['', 'house', 'skyscraper', 'skyscraper with 1 extra floor', 'skyscraper with 2 extra floors'];
  let s = null, board = null, mode = null, timer = 0, shown = -1, cursor = -1, log = [], picks = none();
  const cost = c => RES.filter(r => c[r]).map(r => `${c[r]} ${r}`).join(', ');
  const load = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && x.v === 1 && x.phase !== 'over' ? x : null; } catch { return null; } };
  const save = () => { if (role === 'guest') return; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: play on without saving */ } };
  // Playing on several devices: the host's page runs the real game, and guests get a copy without anyone else's goods or cards.
  let role = '', seat = -1, slots = [], waiting = null, deciding = false, home = '', gameCode = '';
  const me = () => !s.players[s.who].bot && (!role || s.who === seat), people = () => role ? 1 : s.players.filter(p => !p.bot).length;
  // Whose goods are on show: the only person at the table, or the person acting.
  const viewer = () => role ? seat : people() === 1 ? s.players.findIndex(p => !p.bot) : me() ? s.who : -1;

  // The turn timer. Whoever must act has IDLE to do something, and any click, tap or key starts it again. Only the page running the game skips anyone.
  const IDLE = 90000; let due = 0, answering = false, pinged = 0, last = 0;
  const ticking = () => s && s.phase !== 'over' && !question && (answering || !s.players[s.who].bot);
  function touch() { due = Date.now() + IDLE; tell(() => ({ clock: IDLE })); tick(); }
  function tick() {
    const now = Date.now(); if (!role && $('menu').open) due += now - last; last = now; if (!s) return; // on one computer the menu is a pause
    const left = Math.max(0, due - now), sec = Math.ceil(left / 1000), on = ticking();
    $('clock').hidden = !on; $('clock').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', sec <= 15);
    if (!on || left || role === 'guest') return;
    if (answering) $('askBtns').lastChild.click(); else if (!deciding) move({ t: 'skip' }); // no answer to a trade means no
  }
  setInterval(tick, 500);
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => {
    if (!s || !(me() || answering) || Date.now() - pinged < 1000) return; pinged = Date.now();
    if (role === 'guest') { due = pinged + IDLE; Net.send('host', { busy: 1 }); } else touch();
  }, true);

  function ask(text, options) {
    return new Promise(done => {
      $('askText').textContent = text;
      $('askBtns').replaceChildren(...options.map(([label, value], i) => { const b = document.createElement('button'); b.textContent = label; if (!i) b.className = 'go'; b.onclick = () => { $('ask').close(); done(value); }; return b; }));
      $('ask').showModal();
    });
  }
  $('ask').addEventListener('cancel', e => e.preventDefault());

  const KIND = { road: 'e', reap: 't', swap: 't' };
  const list = () => !mode ? [] : targets(s, mode.t).filter(i => mode.first === undefined || s.tiles[i].n !== s.tiles[mode.first].n);
  function setMode(m) { mode = m; cursor = -1; board.mark(m ? KIND[m.t] || 'v' : 'v', list(), m && m.first !== undefined ? m.first : -1); draw(); }
  function prompt() {
    const n = s.players[s.who].name;
    if (s.phase === 'discard' && me()) return `${n}: a 7 was rolled and you hold ${total(s.players[s.who].hand)} goods. Choose ${mustDrop(s)} to discard${total(picks) ? `, ${mustDrop(s) - total(picks)} to go` : ''}.`;
    if (!mode) return '';
    if (s.phase === 'setup') return mode.t === 'house' ? `${n}: place your ${s.queue.filter(q => q === s.who).length > 1 ? 'first' : 'second'} house on a corner.` : `${n}: add a road beside it.`;
    return { road: `Choose a glowing edge for the road.${s.free ? ` ${s.free} free.` : ''}`, house: 'Choose a corner for the house.', sky: 'Choose a house to turn into a skyscraper.', floor: 'Choose a skyscraper to make taller.', reap: `${n}: you rolled a 7. Send the Reaper to a hexagon.`, swap: mode.first === undefined ? 'Choose the first hexagon.' : 'Choose the hexagon to trade numbers with.' }[mode.t];
  }
  // Goods fly from the hexagon that paid to whoever earned them. Until they land, `air` holds them back from the counts.
  let air = null, airEnd = 0, airTimers = [];
  const held = (i, r) => Math.max(0, s.players[i].hand[r] - (air ? air[i][r] : 0));
  function touchdown() { airTimers.forEach(clearTimeout); airTimers = []; airEnd = 0; $('fly').replaceChildren(); if (air) { air = null; if (s) stock(); } }
  function deliver(gain, from, wait) {
    from = [...new Map(from.filter(([t, p]) => gain[p][s.tiles[t].res]).map(x => [x + '', x])).values()].slice(0, 24); if (!from.length) return;
    const v = viewer(), mine = v >= 0 ? total(gain[v]) : 0, gap = Math.min(60, 420 / from.length), fly = 620;
    if (calm) { if (mine) Sound.play('goods', 0, mine); return; }
    air = gain; airEnd = Date.now() + wait + fly + gap * from.length;
    airTimers = [setTimeout(() => {
      if (mine) Sound.play('goods', fly / 1000 - .05, mine);
      from.forEach(([t, p], i) => {
        const r = s.tiles[t].res, to = (p === v && $('hand').querySelector('.good.' + r) || $('seats').children[p]).getBoundingClientRect(), [x, y] = board.where(t), x2 = to.left + to.width / 2, y2 = to.top + to.height / 2;
        const c = document.createElement('i'); c.className = r; c.innerHTML = ART[r]; $('fly').append(c); const at = (a, b, z) => `translate(${a}px,${b}px) scale(${z})`;
        c.animate([{ transform: at(x, y, .3), opacity: 0 }, { transform: at(x, y - 34, 1.15), opacity: 1, offset: .28, easing: 'cubic-bezier(.4,0,.7,.4)' }, { transform: at(x2, y2, .75), opacity: 1 }], { duration: fly, delay: i * gap, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' }).onfinish = () => c.remove();
      });
    }, wait), setTimeout(() => {
      const got = air; touchdown(); if (!s) return;
      const pop = e => e && e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' });
      got.forEach((g, i) => { if (total(g)) pop($('seats').children[i]); }); if (v >= 0) RES.forEach(r => { if (got[v][r]) pop($('hand').querySelector('.good.' + r)); });
    }, wait + fly + gap * from.length)];
  }
  function stock() {
    const v = viewer();
    $('seats').innerHTML = s.players.map((p, i) => `<div class="seat${i === s.who ? ' now' : ''}" style="--c:${COLORS[p.color]}">${TOWER[p.color]}<b>${p.name}</b><strong aria-label="${score(s, i)} points">${score(s, i)}</strong><span>${p.away ? 'away, ' : ''}${Math.max(0, (p.count === undefined ? total(p.hand) : p.count) - (air ? total(air[i]) : 0))} goods${p.cards.length ? `, ${p.cards.length} card${p.cards.length > 1 ? 's' : ''}` : ''}${p.party ? ', party' : ''}</span></div>`).join('');
    const slid = $('hand').scrollLeft; $('hand').innerHTML = v < 0 ? '' : RES.map(r => goodCard(r, held(v, r) - (v === s.who ? picks[r] : 0))).join('');
    if (v >= 0) for (const k of [...new Set(s.players[v].cards.map(c => c.k))]) {
      const b = document.createElement('button'), own = s.players[v].cards.filter(c => c.k === k), can = v === s.who && playable(s, k); b.className = 'card street ' + k; b.disabled = !can; b.onclick = () => useCard(k);
      b.innerHTML = streetFace(k, own.length, can ? 'Play this card' : own.every(c => c.at >= s.count) ? 'Ready next turn' : v === s.who && s.played ? 'One card a turn' : 'Play on your turn'); $('hand').append(b);
    }
    if (v >= 0 && s.players[v].murals) $('hand').insertAdjacentHTML('beforeend', `<div class="card street mural">${streetFace('mural', s.players[v].murals, 'Already scored')}</div>`);
    $('hand').scrollLeft = slid;
  }
  // What a build costs, as small goods. Any you are short of are marked.
  const price = c => `<span class="price">${RES.filter(r => c[r]).map(r => `<span${s.players[s.who].hand[r] < c[r] ? ' class="short"' : ''}><i class="${r}">${ART[r]}</i>${c[r]}</span>`).join('')}</span>`;
  function draw() {
    stock(); $('mover').textContent = s.phase === 'over' ? `${s.players[s.winner].name} wins` : role && me() ? `Your move, ${s.players[s.who].name}` : `${s.players[s.who].name}'s move`; $('turn').style.setProperty('--c', COLORS[s.players[s.phase === 'over' ? s.winner : s.who].color]); tick();
    const left = WILD - s.count % WILD;
    $('logTop').textContent = `First to ${s.goal} points`; $('logBody').innerHTML = `${s.mode === 'wild' && s.phase !== 'setup' ? `City shuffles in ${left} turn${left > 1 ? 's' : ''}` : ''}${log.slice(-3).reverse().map(x => `<p>${x}</p>`).join('')}`;
    $('say').textContent = prompt() || (s.mode === 'wild' && innerWidth < 900 && s.phase === 'roll' ? `Shuffle in ${left}. ` : '') + (log[log.length - 1] || '') + (role && s.phase !== 'over' && !me() && !s.players[s.who].bot ? ` Waiting for ${s.players[s.who].name}.` : '');
    const acts = [], add = (label, sub, fn, o = {}) => acts.push({ label, sub, fn, ...o });
    if (me() && s.phase === 'roll') add('Roll the dice', '', () => play({ t: 'roll' }), { go: 1 });
    else if (me() && s.phase === 'discard') {
      const n = mustDrop(s), full = total(picks) === n;
      for (const r of RES) add(`Discard ${r}`, `${picks[r]} chosen`, () => { picks[r]++; draw(); }, { off: full || picks[r] >= s.players[s.who].hand[r] });
      add('Undo', 'choose again', () => { picks = none(); draw(); }, { off: !total(picks) });
      add('Confirm', `discard ${n}`, () => play({ t: 'discard', give: picks }), { go: 1, off: !full });
    } else if (me() && (s.phase === 'build' || s.phase === 'extra')) {
      for (const [t, label] of [['road', 'Road'], ['house', 'House'], ['sky', 'Skyscraper'], ['floor', 'Extra floor']]) {
        const why = blocked(s, t), on = !!mode && mode.t === t;
        add(label, why === 'Nowhere to build' ? why : t === 'road' && s.free ? `${s.free} free` : price(COST[t]), () => setMode(on ? null : { t }), { off: why, on, says: `${label}: ${cost(COST[t])}` });
      }
      if (s.phase === 'build') add('Street card', price(COST.buy), buyCard, { off: blocked(s, 'buy'), says: `Street card: ${cost(COST.buy)}` });
      add('Market', 'swap goods', openMarket); if (s.phase === 'build') add('Trade', 'with rivals', () => openTrade(false));
      add(s.phase === 'extra' ? 'Done' : 'End turn', '', () => play({ t: 'end' }), { go: 1 });
    } else if (s.phase === 'over' && role !== 'guest') add('Play again', '', again, { go: 1 });
    const was = document.activeElement && document.activeElement.dataset.k;
    $('acts').replaceChildren(...acts.map(a => { const b = document.createElement('button'); b.innerHTML = `${a.label}${a.sub ? `<small>${a.sub}</small>` : ''}`; b.dataset.k = a.label; if (a.says) b.setAttribute('aria-label', a.says); b.disabled = !!a.off; if (a.go) b.className = 'go'; if (a.on !== undefined) b.setAttribute('aria-pressed', a.on); b.onclick = a.fn; return b; }));
    if (was) { const b = [...$('acts').children].find(x => x.dataset.k === was && !x.disabled) || $('acts').querySelector('button:not(:disabled)'); if (b) b.focus({ preventScroll: true }); }
    if ($('panel').offsetHeight > panelMax + 4 && panelMax) board.refit();
  }

  // A played card fills the middle of the screen for everyone. Computer players wait for it.
  let showEnd = 0, showTimer = 0;
  function hideCard() { clearTimeout(showTimer); showEnd = 0; $('played').hidden = true; }
  function showCard(k, pl, what) {
    hideCard(); $('playedBy').textContent = `${pl.name} ${k === 'mural' ? 'drew' : 'played'}`; $('played').style.setProperty('--c', COLORS[pl.color]);
    $('playedCard').className = 'card street big ' + k; $('playedCard').innerHTML = streetFace(k, 1, what); $('played').hidden = false;
    showEnd = Date.now() + 2800; showTimer = setTimeout(hideCard, 2800);
  }
  // `done` runs once the move has gone through: at once here, or when the host answers.
  function play(a, done) {
    if (role === 'guest') { if (waiting) return false; waiting = { done, timer: setTimeout(() => { waiting = null; }, 40000) }; Net.send('host', { a }); return true; }
    const no = move(a); if (no) { $('say').textContent = no + '.'; Sound.play('no'); return false; }
    if (done) done(); return true;
  }
  // Plays a move in the real game, shows it here and sends it to every guest. Returns the reason if the rules refuse it.
  function move(a) {
    const setup = s.phase === 'setup', who = s.who, murals = s.players[who].murals, before = s.players.map(p => ({ ...p.hand })); let line;
    try { line = act(s, a) + '.'; } catch (e) { return e.message; }
    const gain = s.players.map((p, i) => Object.fromEntries(RES.map(r => [r, Math.max(0, p.hand[r] - before[i][r])])));
    const fx = { a, who, line, setup, mural: s.players[who].murals > murals, gain: a.t === 'roll' || a.t === 'reap' || setup && s.phase !== 'setup' ? gain : null, keep: a.t === 'road' && s.free && !setup ? { t: 'road' } : null };
    save(); tell(i => ({ view: viewFor(i), fx: { ...fx, a: a.t === 'discard' ? { t: 'discard' } : a } })); show(fx); next(fx.keep); return '';
  }
  function show({ a, who, line, setup, mural, gain }) {
    if (a.t === 'skip' && (!role || who === seat)) { for (const id of ['ask', 'trade', 'market', 'got']) if ($(id).open) $(id).close(); $('hand').style.visibility = ''; }
    touchdown(); if (!(a.t === 'end' && line.endsWith('is done.'))) log.push(line); const actor = s.players[who];
    if (a.t === 'card') { const what = line.split(': ').slice(1).join(': '); showCard(a.k, actor, what[0].toUpperCase() + what.slice(1)); }
    else if (mural && (role ? who !== seat : actor.bot)) showCard('mural', actor, '1 point scored'); // people see their own Mural when they buy it
    const sum = a.t === 'roll' ? s.dice[0] + s.dice[1] : 0, slow = calm ? 0 : 1;
    if (a.t === 'roll') {
      const hit = s.tiles.map((_, i) => i).filter(i => s.tiles[i].n === sum); board.pay(hit, .78); Sound.play('dice'); if (sum === 7) Sound.play('seven', .85 * slow);
      deliver(gain, hit.flatMap(i => s.reaper && s.reaper.t === i ? [[i, s.reaper.p]] : s.tiles[i].v.filter(v => s.verts[v].b).map(v => [i, s.verts[v].b.p])), 950);
    } else if (a.t === 'reap') { Sound.play('reaper', .95 * slow); deliver(gain, [[a.at, who]], 1250); }
    else if (setup && s.phase !== 'setup') deliver(gain, s.second.flatMap(([p, v]) => s.verts[v].t.map(t => [t, p])), 500);
    const noise = { road: 'road', house: 'house', sky: 'rise', floor: 'rise', card: 'card', buy: 'buy', bank: 'trade', night: 'trade', swap: 'trade', discard: 'drop' }[a.t]; if (noise) Sound.play(noise);
    if ((a.t === 'end' || a.t === 'skip') && s.mode === 'wild' && s.phase === 'roll' && s.count && s.count % WILD === 0) Sound.play('shuffle');
    if (s.phase === 'over') { Sound.play('win', .7 * slow); board.cheer(s.winner); }
  }
  function next(keep) {
    clearTimeout(timer); picks = none(); due = Date.now() + IDLE; board.sync(s);
    const auto = !me() ? null : s.phase === 'setup' ? { t: s.step } : s.phase === 'reap' ? { t: 'reap' } : keep && !blocked(s, keep.t) ? keep : null;
    setMode(auto);
    if (s.phase === 'over') { const game = s; setTimeout(() => { if (s !== game || $('start').open) return; ask(`${s.players[s.winner].name} wins with ${score(s, s.winner)} points after ${Math.floor(s.count / s.n) + 1} rounds`, [...(role === 'guest' ? [] : [['Play again', 1]]), ['Look at the city', 0]]).then(x => { if (x) again(); }); }, calm ? 0 : 2600); return; }
    if (me()) {
      if (s.phase === 'roll' && people() === 1 && turnSaid !== s.count) { turnSaid = s.count; Sound.play('turn', .1); }
      if (s.phase === 'extra' && !canBuild(s)) { play({ t: 'end' }); return; } // nothing they could build: don't stop the table
      if (people() > 1 && shown !== s.who && s.phase !== 'setup') { shown = s.who; $('hand').style.visibility = 'hidden'; ask(`Pass the screen to ${s.players[s.who].name}${s.phase === 'extra' ? ' for a quick build' : s.phase === 'discard' ? ' to discard' : ''}`, [['Ready', 1]]).then(() => { $('hand').style.visibility = ''; }); }
      return;
    }
    if (role === 'guest' || !s.players[s.who].bot) return; // someone on another device, or a computer the host is running
    timer = setTimeout(async () => {
      if (!s.players[s.who].bot) return;
      const game = s, a = botStep(s);
      if (a.t === 'swap') {
        s.asked = true; const o = s.players[a.with];
        if (!o.bot) { const yes = await consent(a.with, `${o.name}: ${s.players[s.who].name} offers you ${a.n} ${a.give} for 1 ${a.get}`); if (s !== game) return; if (!yes) { log.push(`${o.name} said no to a trade.`); next(); return; } }
      }
      play(a);
    }, (s.phase === 'setup' ? 450 : a0() ? 60 : s.phase === 'build' && s.dice ? 1000 : 700) + Math.max(0, showEnd - Date.now(), airEnd - Date.now()));
  }
  let turnSaid = -1;
  const a0 = () => s.phase === 'extra' && !canBuild(s);

  function pick(i) {
    if (!s || !me() || !mode) return;
    if (!list().includes(i)) { $('say').textContent = 'Choose one of the glowing spots.'; return; }
    if (mode.t === 'swap') { if (mode.first === undefined) setMode({ t: 'swap', first: i }); else play({ t: 'card', k: 'swap', a: mode.first, b: i }); return; }
    play({ t: mode.t, at: i });
  }
  function buyCard() {
    const p = s.who, had = s.players[p].murals; play({ t: 'buy' }, () => { const pl = s.players[p];
    const k = pl.murals > had ? 'mural' : pl.cards[pl.cards.length - 1].k;
    $('gotCard').className = 'card street big ' + k; $('gotCard').innerHTML = streetFace(k, 1, k === 'mural' ? '' : 'Ready next turn'); if (s.phase !== 'over') $('got').showModal(); });
  }
  function useCard(k) { if (k === 'swap') setMode({ t: 'swap' }); else if (k === 'force') openTrade(true); else play({ t: 'card', k }, () => { if (k === 'roads' && !blocked(s, 'road')) setMode({ t: 'road' }); }); }
  const tileText = i => { const t = s.tiles[i]; if (hidden(s)) return 'Hidden until everyone has placed.'; return `${t.res[0].toUpperCase() + t.res.slice(1)}, pays on ${t.n}.${s.reaper && s.reaper.t === i ? ` The Reaper is here, collecting ${crowd(s, i)} for ${s.players[s.reaper.p].name}.` : mode && mode.t === 'reap' ? ` You would take ${crowd(s, i)}.` : ''}`; };
  function spotText(i) {
    if (KIND[mode.t] === 't') return tileText(i);
    const ends = KIND[mode.t] === 'e' ? [...new Set([s.edges[i].a, s.edges[i].b].flatMap(v => s.verts[v].t))] : s.verts[i].t, d = KIND[mode.t] === 'e' ? null : s.verts[i].dock;
    return `${KIND[mode.t] === 'e' ? 'Road near' : s.verts[i].b ? LVL[s.verts[i].b.lvl] + ' on' : 'Corner of'} ${hidden(s) ? `${ends.length} hidden hexagons` : ends.map(t => `${s.tiles[t].res} ${s.tiles[t].n}`).join(', ')}${d === null ? '' : `, with ${s.docks[d].kind === 'night' ? 'the Night Market' : `the ${s.docks[d].kind} dock`}`}.`;
  }
  function hover(i, x, y) { const tip = $('tip'); if (!s || i < 0) { tip.style.display = 'none'; return; } tip.textContent = tileText(i); tip.style.display = 'block'; tip.style.left = Math.min(x + 14, innerWidth - 240) + 'px'; tip.style.top = y + 16 + 'px'; }
  $('view').addEventListener('keydown', e => {
    if (!s || !mode) return; const l = list(), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) { e.preventDefault(); cursor = cursor < 0 ? (step > 0 ? 0 : l.length - 1) : (cursor + step + l.length) % l.length; board.focus(l[cursor]); $('say').textContent = spotText(l[cursor]); }
    if (e.key === 'Enter' && cursor >= 0) { e.preventDefault(); pick(l[cursor]); }
    if (e.key === 'Escape' && s.phase !== 'setup' && s.phase !== 'reap') setMode(null);
  });

  // Trading with rivals. `forced` is the Hard Bargain card.
  let forced = false;
  for (const id of ['give', 'get', 'nightA', 'nightB']) $(id).innerHTML = RES.map(r => `<option>${r}</option>`).join('');
  $('nightB').value = 'weed'; $('get').value = 'bricks';
  function deals() {
    const give = $('give').value, get = $('get').value, hand = s.players[s.who].hand, out = [];
    const b = (label, off, fn) => { const x = document.createElement('button'); x.textContent = label; x.disabled = off || give === get; x.onclick = fn; out.push(x); };
    const did = a => play(a, () => { $('reply').textContent = log[log.length - 1]; if (s.phase === 'over') { $('trade').close(); return; } deals(); });
    if (forced) s.players.forEach((o, i) => { if (i !== s.who) b(`${o.name} must give 1 ${get} for 1 ${give}`, !hand[give] || role !== 'guest' && !o.hand[get], () => { $('trade').close(); play({ t: 'card', k: 'force', with: i, give, get }); }); });
    else {
      if (s.phase === 'build') s.players.forEach((o, i) => { if (i !== s.who) for (const n of [1, 2]) b(`${o.name}: ${n} ${give} for 1 ${get}`, hand[give] < n, async () => {
        if (role === 'guest') { $('reply').textContent = `Asking ${o.name}...`; did({ t: 'swap', with: i, give, n, get }); return; } // the host puts it to them
        const yes = o.bot ? accepts(s, i, give, n, get) : o.hand[get] > 0 && await consent(i, `${o.name}: do you accept ${n} ${give} for 1 ${get}?`);
        if (yes) did({ t: 'swap', with: i, give, n, get }); else $('reply').textContent = `${o.name} said no.`;
      }); });
    }
    $('deals').replaceChildren(...out);
  }
  $('give').onchange = $('get').onchange = deals;

  // The Market: every rate this player has, port rates first.
  function market() {
    const p = s.who, hand = s.players[p].hand, r = rates(s, p), was = document.activeElement && document.activeElement.dataset.m;
    const go = (key, get, off, a) => { const x = document.createElement('button'); x.dataset.m = key + get; x.textContent = `1 ${get}`; x.disabled = off; x.setAttribute('aria-label', `Get 1 ${get} for ${key}`); x.onclick = () => play(a, () => { $('marketSay').textContent = log[log.length - 1]; market(); }); return x; };
    $('stalls').replaceChildren(...[...RES].sort((a, b) => r[a] - r[b]).map(give => {
      const row = document.createElement('div'); row.className = 'stall' + (r[give] < 4 ? ' port' : '');
      row.innerHTML = `<i class="${give}">${ART[give]}</i><p><b>${r[give]} ${give} for</b><br>${r[give] < 4 ? 'Your port rate' : 'Basic rate'}, you have ${hand[give]}</p>`;
      const box = document.createElement('div'); box.append(...RES.filter(g => g !== give).map(get => go(`${r[give]} ${give}`, get, hand[give] < r[give], { t: 'bank', give, get }))); row.append(box); return row;
    }));
    $('night').hidden = !r.night; $('nightOff').hidden = r.night;
    if (r.night) { const a = $('nightA').value, b = $('nightB').value; $('nightGet').replaceChildren(...RES.filter(g => g !== a && g !== b).map(get => go(`${a} and ${b}`, get, a === b || !hand[a] || !hand[b], { t: 'night', a, b, get }))); }
    if (was) { const x = [...$('market').querySelectorAll('[data-m]')].find(e => e.dataset.m === was && !e.disabled) || $('market').querySelector('[data-close]'); x.focus(); }
  }
  $('nightA').onchange = $('nightB').onchange = market;
  function openMarket() { setMode(null); $('marketSay').textContent = ''; market(); $('market').showModal(); }
  function openTrade(f) { forced = f; setMode(null); $('tradeTitle').textContent = f ? 'Hard Bargain' : 'Trade'; $('reply').textContent = `You hold ${listed(s.players[s.who].hand) || 'nothing'}.`; deals(); $('trade').showModal(); }

  // Menu. Computer players wait while it is open.
  $('menuBtn').onclick = () => { $('restart').hidden = role === 'guest'; $('wifiInfo').textContent = role ? `Wifi game code: ${gameCode}${home ? `. Address: ${home}` : ''}` : ''; $('quit').textContent = role === 'host' ? 'End this wifi game' : role ? 'Leave this wifi game' : 'Quit to start screen'; clearTimeout(timer); $('menu').showModal(); };
  $('menu').addEventListener('close', () => { if (s && !me() && s.phase !== 'over') next(); });
  $('restart').onclick = async () => {
    const game = s; if (s.phase !== 'over' && !await ask('Restart with the same players and settings? This game will be lost.', [['Restart', 1], ['Keep playing', 0]])) return;
    $('menu').close(); fresh(game);
  };
  const fresh = game => begin(newGame({ seats: game.players.map((p, i) => ({ name: p.name, color: p.color, bot: role ? i !== seat && !(slots[i] && slots[i].up) : p.bot })), mode: game.mode, size: game.size, goal: game.goal }));
  const again = () => role === 'host' ? fresh(s) : openStart();
  $('quit').onclick = () => { // the saved game stays, so "Continue last game" picks it up
    leave(); clearTimeout(timer); hideCard(); touchdown(); board.mark('v', []); s = null; mode = null; $('menu').close();
    $('top').hidden = $('log').hidden = $('panel').hidden = true; openStart();
  };

  // Start screen
  $('who').innerHTML = NAMES.map((n, i) => `<label style="--c:${COLORS[i]}">${TOWER[i]}<b>${n}</b><select id="seat${i}"><option value="p">Person</option><option value="c"${i === 1 || i === 2 ? ' selected' : ''}>Computer</option><option value=""${i > 2 ? ' selected' : ''}>Empty</option></select></label>`).join('');
  const seats = () => NAMES.map((name, color) => ({ name, color, v: $('seat' + color).value })).filter(p => p.v).map(p => ({ name: p.name, color: p.color, bot: p.v === 'c' }));
  function goals() { NAMES.forEach((_, i) => { $('seat' + i).parentNode.dataset.v = $('seat' + i).value; }); const n = seats().length, d = defaultGoal(Math.max(n, 2), $('size').value), was = $('goal').value; $('goal').innerHTML = `<option value="">Standard (${d})</option>` + [8, 10, 12, 14, 16, 18, 20, 22, 24].map(x => `<option>${x}</option>`).join(''); $('goal').value = was; $('play').disabled = n < 2; $('fail').textContent = n < 2 ? 'Pick at least two players.' : ''; }
  $('size').onchange = $('who').onchange = goals;
  function openStart() { $('resume').hidden = !load(); goals(); if (!$('start').open) { $('start').showModal(); board.view(); } }
  function begin(game) {
    clearTimeout(timer); hideCard(); touchdown(); turnSaid = -1; answering = false; due = Date.now() + IDLE; s = game; s.edges.forEach(e => { if (e.bridge) e.p = -1; }); shown = -1; log = []; $('hand').style.visibility = '';
    for (const id of ['start', 'ask', 'trade', 'got', 'market', 'menu', 'lobby']) if ($(id).open) $(id).close();
    $('top').hidden = $('log').hidden = $('panel').hidden = false; board.reset(s); save(); if (role === 'host') slots.forEach((_, i) => start(i)); next(); board.view();
  }
  $('start').addEventListener('close', () => board.view());
  $('start').addEventListener('cancel', e => { if (!s) e.preventDefault(); });
  $('play').onclick = () => begin(newGame({ seats: seats(), mode: $('mode').value, size: $('size').value, goal: +$('goal').value || undefined }));
  $('resume').onclick = () => { const x = load(); if (x) begin(x); };
  $('help').onclick = $('help2').onclick = () => $('rules').showModal(); $('played').onclick = hideCard; $('center').onclick = () => board.view();
  const showSound = () => { $('sound').classList.toggle('off', !Sound.on); $('sound').setAttribute('aria-label', Sound.on ? 'Turn sound off' : 'Turn sound on'); $('sound').title = $('sound').getAttribute('aria-label'); };
  $('sound').onclick = () => { Sound.toggle(); showSound(); }; showSound();
  addEventListener('click', e => { if (e.target.closest('button')) Sound.play('tick'); }, true);

  // ---- Several devices on one wifi ----
  function viewFor(i) { // what player i may see
    const v = JSON.parse(JSON.stringify(s)), veil = hidden(s);
    v.players.forEach((p, j) => { if (j !== i) { p.count = total(p.hand); p.hand = none(); p.cards = p.cards.map(() => ({ k: '', at: 0 })); } });
    if (veil) v.tiles.forEach(t => { t.res = null; t.n = 0; }); return v;
  }
  const tell = make => { if (role === 'host') slots.forEach((q, i) => { if (q.up) Net.send(q.id, make(i)); }); };
  const start = i => { if (slots[i].up) Net.send(slots[i].id, { view: viewFor(i), seat: i, start: 1, clock: due - Date.now() }); };
  const keepSlots = () => { try { sessionStorage.setItem('highrise-slots', JSON.stringify(slots.map(q => ({ ...q, up: false, timer: 0 })))); } catch { /* a reload ends the wifi game */ } };
  function notice(text) { $('linkSay').textContent = text; $('linkSay').hidden = !text; }
  function leave() { if (knocking) knocking.end(-1); slots.forEach(q => clearTimeout(q.timer)); if (role) Net.close(); if (waiting) clearTimeout(waiting.timer); role = ''; seat = -1; slots = []; waiting = null; deciding = false; notice(''); if ($('lobby').open) $('lobby').close(); }

  // Asks a player to agree to a trade, on whichever device they are using. No answer in 30 seconds means no.
  let question = null, asked = 0;
  function consent(i, text) {
    if (!role || i === seat) { answering = true; touch(); return ask(text, [['Accept', 1], ['Decline', 0]]).then(yes => { answering = false; touch(); return yes; }); }
    if (!slots[i].up) return Promise.resolve(false);
    if (question) question.end(false); deciding = true; const id = ++asked; $('say').textContent = `Waiting for ${s.players[i].name} to answer.`;
    return new Promise(done => { question = { id, i, end(yes) { clearTimeout(timer); question = null; deciding = false; Net.send(slots[i].id, { askEnd: id }); touch(); done(yes); } }; const timer = setTimeout(() => question && question.id === id && question.end(false), 30000); Net.send(slots[i].id, { ask: text, id }); });
  }

  function lobby(list, mine) {
    $('slots').replaceChildren(...list.map((q, i) => {
      const b = document.createElement('button'), open = q.kind === 'open' && !q.taken; b.dataset.v = q.kind === 'bot' ? 'c' : open ? '' : 'p'; b.style.setProperty('--c', COLORS[q.color]);
      b.innerHTML = `${TOWER[q.color]}<b>${NAMES[q.color]}</b><small>${i === mine ? 'You' : q.kind === 'bot' ? 'Computer' : open ? 'Open' : q.kind === 'host' ? 'Host' : 'Joined'}</small>`;
      b.disabled = role === 'host' || !open; b.onclick = () => Net.send('host', { want: i }); return b;
    }));
    const n = list.filter(q => q.taken && q.kind === 'open').length, free = list.filter(q => q.kind === 'open' && !q.taken).length;
    $('lobbyGo').hidden = role !== 'host'; $('lobbyGo').disabled = !n; $('lobbyHost').hidden = role !== 'host';
    $('lobbySay').textContent = role === 'host' ? !n ? 'Waiting for someone to join.' : free ? 'Start now and computers take the open spots.' : 'Everyone is here.' : `You're in. Tap an open tower to change color. The host starts the game.`;
    if (!$('lobby').open) $('lobby').showModal();
  }
  const brief = () => slots.map(q => ({ color: q.color, kind: q.kind, taken: !!q.id && q.up }));
  function tellLobby() { lobby(brief(), seat); slots.forEach((q, i) => { if (q.up) Net.send(q.id, { lobby: brief(), seat: i }); }); }

  // Someone new when every place is taken: only the host may hand over an away player's place, because it shows that player's goods and cards.
  let knocking = null, quiet = 0;
  function knock(id) {
    if (knocking && knocking.id === id) return;
    const away = slots.map((_, i) => i).filter(i => slots[i].kind === 'open' && !slots[i].up);
    if (!away.length || knocking || Date.now() < quiet) { Net.send(id, { full: 1 }); return; }
    const end = i => {
      if (!knocking || knocking.id !== id) return; clearTimeout(knocking.timer); knocking = null; if ($('knock').open) $('knock').close();
      if (i >= 0 && slots[i] && !slots[i].up) { slots[i].id = id; sit(id); } else { quiet = Date.now() + 15000; Net.send(id, { full: 1 }); }
    };
    knocking = { id, end, timer: setTimeout(() => end(-1), 60000) }; Net.send(id, { wait: 1 });
    $('knockBtns').replaceChildren(...[...away, -1].map(i => { const b = document.createElement('button'); b.textContent = i < 0 ? 'No' : `Let them play as ${NAMES[slots[i].color]}`; b.onclick = () => end(i); return b; }));
    $('knock').showModal();
  }
  $('knock').addEventListener('cancel', e => { e.preventDefault(); if (knocking) knocking.end(-1); });

  function sit(id) { // gives a newcomer, or someone coming back, a place
    let i = slots.findIndex(q => q.id === id); if (i < 0) i = slots.findIndex(q => q.kind === 'open' && !q.id);
    if (i < 0) { knock(id); return; }
    const q = slots[i]; clearTimeout(q.timer); q.id = id; q.up = true; keepSlots(); if (!s) { tellLobby(); return; }
    const p = s.players[i], was = p.bot; p.bot = p.away = false; save(); if (was && s.phase !== 'over') log.push(`${p.name} is here.`); start(i); slots.forEach((_, j) => { if (j !== i && slots[j].up) Net.send(slots[j].id, { view: viewFor(j) }); });
    if (s.who === i) { next(); touch(); } else draw();
  }
  function lost(id) {
    if (knocking && knocking.id === id) knocking.end(-1);
    const i = slots.findIndex(q => q.id === id); if (i < 0) return; const q = slots[i]; q.up = false; if (question && question.i === i) question.end(false);
    if (!s) { q.id = ''; tellLobby(); return; }
    const p = s.players[i]; p.away = true; tell(j => ({ view: viewFor(j) })); draw();
    q.timer = setTimeout(() => { if (!s || q.up || s.phase === 'over') return; p.bot = true; log.push(`${p.name} is away, so a computer plays for them.`); save(); tell(j => ({ view: viewFor(j), line: log[log.length - 1] })); if (s.who === i) next(); else draw(); }, 20000);
  }
  async function hostHears(m) {
    if (m.sys === 'link') { notice(m.up ? '' : 'Reconnecting to the wifi game...'); return; }
    if (m.sys === 'up') { sit(m.id); return; } if (m.sys === 'down') { lost(m.id); return; }
    const i = slots.findIndex(q => q.id === m.from), d = m.data; if (i < 0 || !d) return;
    if (!s) { const q = slots[d.want]; if (q && q.kind === 'open' && !q.id) { q.id = slots[i].id; q.up = true; slots[i].id = ''; slots[i].up = false; keepSlots(); tellLobby(); } return; }
    if (d.answer && question && question.i === i && question.id === d.answer) { question.end(!!d.yes); return; }
    if (d.busy) { if (s.who === i && !question) touch(); return; }
    if (!d.a) return; const no = text => Net.send(m.from, { no: text });
    if (d.a.t === 'skip') return no('That move is not possible'); if (s.who !== i || s.players[i].bot) return no('It is not your turn'); if (deciding) return no('Someone is still answering a trade');
    if (d.a.t === 'swap') { // a trade with a rival needs their yes, whatever the guest's page says
      const o = s.players[d.a.with], game = s; try { act(JSON.parse(JSON.stringify(s)), d.a); } catch (e) { return no(e.message); }
      const { give, get, n } = d.a, yes = o.bot ? accepts(s, d.a.with, give, n, get) : await consent(d.a.with, `${o.name}: ${s.players[i].name} offers you ${n} ${give} for 1 ${get}`);
      if (s !== game || s.who !== i) return; if (!yes) { draw(); return no(`${o.name} said no`); }
    }
    const why = move(d.a); if (why) no(why);
  }
  function guestHears(m) {
    if (m.sys === 'link') { notice(m.up ? '' : 'Connection lost. Trying again...'); return; }
    if (m.sys === 'host') { notice(m.up ? '' : 'The host is away. The game will carry on when they are back.'); return; }
    if (m.sys === 'end') { leave(); clearTimeout(timer); hideCard(); touchdown(); if ($('ask').open) $('ask').close(); for (const id of ['trade', 'got', 'market', 'menu']) if ($(id).open) $(id).close(); board.mark('v', []); s = null; mode = null; $('top').hidden = $('log').hidden = $('panel').hidden = true; openStart(); $('fail').textContent = 'The host ended the wifi game.'; return; }
    const d = m.data; if (!d) return; const done = waiting && waiting.done, clear = () => { if (waiting) clearTimeout(waiting.timer); waiting = null; };
    if (d.full) { leave(); $('fail').textContent = 'That game is full, or the host said no.'; }
    else if (d.wait) $('fail').textContent = 'Waiting for the host to let you in...';
    else if (d.lobby) { seat = d.seat; if ($('start').open) $('start').close(); lobby(d.lobby, seat); }
    else if (d.start) { clear(); seat = d.seat; notice(''); begin(d.view); due = Date.now() + d.clock; }
    else if (d.clock) { due = Date.now() + d.clock; tick(); }
    else if (d.no) { clear(); const text = d.no + '.'; $('say').textContent = text; if ($('trade').open) $('reply').textContent = text; if ($('market').open) $('marketSay').textContent = text; Sound.play('no'); }
    else if (d.ask) { const id = d.id; ask(d.ask, [['Accept', 1], ['Decline', 0]]).then(yes => Net.send('host', { answer: id, yes })); $('ask').dataset.q = id; }
    else if (d.askEnd) { if ($('ask').open && +$('ask').dataset.q === d.askEnd) $('ask').close(); }
    else if (d.view && s) {
      const mine = d.fx && d.fx.who === seat && d.fx.a.t !== 'skip' && done !== null; s = d.view; if (d.line) log.push(d.line);
      if (d.fx) { if (d.fx.who === seat) clear(); show(d.fx); next(d.fx.keep); if (mine && done) done(); } else { board.sync(s); draw(); }
    }
  }
  $('hostWifi').onclick = async () => {
    const list = NAMES.map((name, color) => ({ color, v: $('seat' + color).value })).filter(q => q.v), first = list.findIndex(q => q.v === 'p');
    if (first < 0 || list.filter(q => q.v === 'p').length < 2) { $('fail').textContent = 'Set two or more players to Person: you, and each one joining.'; return; }
    s = null; role = 'host'; seat = first; slots = list.map((q, i) => ({ color: q.color, kind: i === first ? 'host' : q.v === 'p' ? 'open' : 'bot', id: '', up: false }));
    try { const d = await Net.host(hostHears); gameCode = d.code; home = d.address; $('lobbyCode').textContent = d.code; $('lobbyAt').textContent = d.address.replace('http://', ''); keepSlots(); $('start').close(); tellLobby(); } catch (e) { role = ''; $('fail').textContent = `The wifi game could not start. ${e.message}.`; }
  };
  $('lobbyGo').onclick = () => begin(newGame({ seats: slots.map((q, i) => ({ name: NAMES[q.color], color: q.color, bot: i !== seat && !q.up })), mode: $('mode').value, size: $('size').value, goal: +$('goal').value || undefined }));
  $('lobbyLeave').onclick = () => { leave(); openStart(); }; $('lobby').addEventListener('cancel', e => e.preventDefault());
  $('lobbyCopy').hidden = !navigator.clipboard; $('lobbyCopy').onclick = async () => { try { await navigator.clipboard.writeText(`${home}/?code=${gameCode}`); $('lobbyCopy').textContent = 'Copied'; } catch { $('lobbyCopy').textContent = 'Could not copy'; } };
  async function join(code, old) {
    code = code.trim().toUpperCase(); if (!/^[A-Z]{5}$/.test(code)) { $('fail').textContent = 'Type the 5 letter code from the host\'s screen.'; return; }
    s = null; role = 'guest'; gameCode = code; $('fail').textContent = 'Joining...'; try { await Net.join(code, guestHears, old); $('fail').textContent = ''; } catch (e) { role = ''; $('fail').textContent = e.message + '.'; }
  }
  $('joinWifi').onclick = () => join($('code').value); $('code').onkeydown = e => { if (e.key === 'Enter') join($('code').value); };
  async function wifi() { // after a reload, the same seat or the same hosted game is picked up again
    const d = await Net.hello(); if (!d) return; $('wifi').hidden = false; home = d.address; const old = Net.saved(), code = new URLSearchParams(location.search).get('code');
    if (old && old.id === 'host') {
      const g = load(); let list = null; try { list = JSON.parse(sessionStorage.getItem('highrise-slots')); } catch { /* nothing to resume */ } if (!g || !list || g.n !== list.length) { sessionStorage.removeItem('highrise-link'); return; }
      role = 'host'; slots = list; seat = slots.findIndex(q => q.kind === 'host'); gameCode = old.code; begin(g); Net.host(hostHears, old).catch(() => {});
    } else if (old) join(old.code, old); else if (code) { $('code').value = code; join(code); }
  }

  document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

  // Screen room the city must leave free. The panel is taller on your turn, so its tallest size is remembered.
  let panelMax = 0, shape = '';
  function space() {
    const now = innerWidth + 'x' + innerHeight, narrow = innerWidth < 900; if (shape !== now) { shape = now; panelMax = 0; }
    panelMax = Math.max(panelMax, $('panel').offsetHeight, narrow && !(innerWidth >= 640 && innerHeight <= 760) ? 226 : 172);
    return { left: $('start').open && innerWidth >= 900 ? 500 : 0, top: s ? (narrow ? $('seats').offsetHeight + (innerWidth <= 480 ? 96 : 26) : 122) : 20, bottom: s ? Math.min(panelMax + 14, innerHeight * .5) : 20 };
  }

  const boot = d => {
    try { board = makeBoard($('view'), pick, hover, space); } catch (e) { console.error(e); $('start').showModal(); $('fail').textContent = window.THREE && THREE.OrbitControls ? 'The 3D city could not start. Check that this browser allows WebGL, then reload.' : 'The 3D graphics could not load. Check your internet connection, then reload.'; $('play').disabled = $('resume').disabled = true; return; }
    if (d && d.s) begin(d.s); else { // a city already half built, to look at behind the start screen
      const g = newGame({ seats: NAMES.map((name, color) => ({ name, color, bot: true })), goal: 24 }); for (let i = 0; i < 900 && g.phase !== 'over' && g.count < 54; i++) { const a = botStep(g); if (a.t === 'swap') g.asked = true; act(g, a); }
      board.reset(g); openStart();
    }
  };
  const live = window.claude && window.claude.hot;
  if (live && live.snapshot) live.snapshot(() => ({ s }));
  if (live && live.ready) live.ready(boot); else { boot(live && live.data); if (board) wifi(); }
}
