// The link between devices. The game only uses host, join, send and close, so another kind of link can replace this one.
const Net = (() => {
  const KEY = 'highrise-link', hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  let me = null, stream = null, hear = null, beat = 0, retry = 0, line = Promise.resolve();
  const keep = () => { try { me ? sessionStorage.setItem(KEY, JSON.stringify(me)) : sessionStorage.removeItem(KEY); } catch { /* cannot rejoin after a reload */ } };
  async function post(path, data) { const r = await fetch('/net/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-High-Rise': '1' }, body: JSON.stringify({ ...me, ...data }) }), d = await r.json(); if (!r.ok) throw Object.assign(new Error(d.error || 'That did not work'), { code: r.status }); return d; }
  async function open() { // also used to come back after a dropout or a server restart
    clearTimeout(retry); const mine = me, d = await post(me.id === 'host' ? 'host' : 'join', {}); if (me !== mine) return d;
    me.code = d.code; keep(); if (stream) stream.close(); const es = stream = new EventSource(`/net/events?code=${me.code}&id=${me.id}&token=${me.token}`);
    es.onopen = () => hear({ sys: 'link', up: true }); es.onmessage = e => { if (stream === es) hear(JSON.parse(e.data)); };
    es.onerror = () => { if (stream !== es) return; es.close(); again(); };
    clearInterval(beat); beat = setInterval(() => post('ping', {}).catch(() => {}), 15000); return d;
  }
  function again() { if (!me) return; hear({ sys: 'link', up: false }); clearTimeout(retry); retry = setTimeout(() => open().catch(again), 2000); }
  let slept = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) slept = Date.now(); else if (me && Date.now() - slept > 10000) open().catch(again); }); // a phone that slept may hold a dead link
  return {
    // Is this page being served by the wifi server? On claude.ai it is not, and the wifi buttons stay hidden.
    async hello() { if (window.claude || !/^http/.test(location.protocol)) return null; try { const r = await fetch('/net/hello'), d = r.ok && await r.json(); return d && d.game === 'high-rise' ? d : null; } catch { return null; } },
    async host(fn, old) { hear = fn; me = old || { code: '', id: 'host', token: hex(16) }; try { return await open(); } catch (e) { if (!old) { me = null; keep(); } else again(); throw e; } },
    async join(code, fn, old) { hear = fn; me = old || { code, id: hex(6), token: hex(16) }; try { return await open(); } catch (e) { me = null; keep(); throw e; } },
    send(to, data) { if (!me) return; const mine = me; line = line.then(() => me === mine && post('send', { to, data })).catch(() => {}); }, // one at a time, so messages keep their order
    close() { const mine = me; if (!mine) return; clearInterval(beat); clearTimeout(retry); if (stream) stream.close(); stream = null; line = line.then(() => post('close', mine)).catch(() => {}); me = null; keep(); },
    saved() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } },
  };
})();
