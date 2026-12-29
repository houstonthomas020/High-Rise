// Every sound, and the music, is made here from tones and noise, so there are no audio files to load.
const Sound = (() => {
  const KEY = 'highrise-sound'; let ac = null, out = null, hiss = null, idle = 0, on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* private window: sound starts on */ }
  function wake() { // browsers only allow sound after a click or key press
    if (!on) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!ac) {
      ac = new A(); const soft = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = .5; out.connect(soft); soft.connect(ac.destination);
      hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }
  function shape(src, at, len, vol, attack) { const g = ac.createGain(), t = ac.currentTime + at; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.connect(out); src.start(t); src.stop(t + len + .02); return g; }
  function tone(f, at, len, vol, type = 'sine', to = f) { const o = ac.createOscillator(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(shape(o, at, len, vol, .008)); }
  function noise(at, len, vol, f, kind = 'bandpass', to = f) { const n = ac.createBufferSource(), q = ac.createBiquadFilter(), t = ac.currentTime + at; n.buffer = hiss; n.loop = true; q.type = kind; q.Q.value = kind === 'bandpass' ? 1.6 : .7; q.frequency.setValueAtTime(f, t); if (to !== f) q.frequency.exponentialRampToValueAtTime(to, t + len); n.connect(q); q.connect(shape(n, at, len, vol, .006)); }
  const bell = (f, at, len, vol) => { tone(f, at, len, vol); tone(f * 2.76, at, len * .45, vol * .3); };
  const NOTES = [523, 587, 659, 784, 880, 1047, 1175, 1319];
  const PLAY = {
    tick() { noise(0, .03, .12, 2600); },
    no() { tone(190, 0, .12, .16, 'triangle', 150); },
    dice() { [0, .13, .25, .4, .55, .68, .75].forEach((t, i) => { noise(t, .045, .5 - i * .05, 1500 + i % 3 * 500); tone(330 - i % 2 * 70, t, .05, .22, 'triangle', 180); }); },
    goods(at, n) { for (let i = 0; i < Math.min(n, 8); i++) bell(NOTES[i], at + i * .06, .28, .16); },
    road(at) { noise(at, .16, .3, 420); tone(130, at + .05, .14, .4, 'sine', 70); },
    house(at) { tone(150, at + .27, .2, .7, 'sine', 55); noise(at + .27, .12, .3, 700); bell(659, at + .36, .4, .14); bell(988, at + .45, .5, .12); },
    rise(at) { noise(at, .4, .16, 300, 'bandpass', 1800); tone(110, at + .05, .3, .5, 'sine', 60); [392, 523, 659, 784].forEach((f, i) => bell(f, at + .12 + i * .09, .55, .15)); },
    card(at) { noise(at, .22, .3, 900, 'bandpass', 3800); bell(784, at + .16, .6, .16); bell(1175, at + .25, .7, .13); },
    buy(at) { noise(at, .12, .25, 2400, 'bandpass', 1100); bell(880, at + .1, .35, .12); },
    trade(at) { bell(988, at, .16, .16); bell(1319, at + .08, .4, .16); },
    drop(at) { [440, 349, 294].forEach((f, i) => tone(f, at + i * .07, .14, .16, 'triangle')); },
    seven(at) { tone(147, at, .7, .3, 'triangle', 139); tone(208, at, .7, .2, 'triangle', 196); },
    reaper(at) { tone(80, at, .55, .9, 'sine', 32); noise(at, .3, .4, 260, 'lowpass'); bell(196, at + .04, 1.7, .24); bell(233, at + .04, 1.3, .12); },
    shuffle(at) { for (let i = 0; i < 9; i++) noise(at + i * .07, .09, .22, 700 + i * 170); },
    turn(at) { bell(659, at, .25, .1); bell(880, at + .1, .4, .1); },
    win(at) { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { bell(f, at + i * .14, .7, .2); tone(f / 2, at + i * .14, .3, .1, 'triangle'); }); },
  };
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, true);
  return {
    play(name, at = 0, n = 1) {
      if (!on || !ac || document.hidden) return; ac.resume().catch(() => {}); PLAY[name](at, n);
      clearTimeout(idle); idle = setTimeout(() => ac.suspend().catch(() => {}), 5000); // no work for the computer between sounds
    },
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ } if (on) wake(); else if (ac) ac.suspend().catch(() => {}); return on; },
  };
})();
// Late Night Lo-fi. The loop is worked out once, the first time it is turned on, and then repeats, so playing it costs almost nothing. It starts off, and each device has its own switch.
const Music = (() => {
  const KEY = 'highrise-music', RATE = 32000, BEAT = 60 / 76, BARS = 16, NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const hz = n => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return 440 * 2 ** ((NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (m[3] - 4) * 12 - 9) / 12); };
  const CHORDS = ['D2 F3 A3 C4 E4', 'G2 F3 B3 E4 A4', 'C2 E3 B3 D4 G4', 'A2 G3 C#4 E4 Bb4', 'D2 F3 A3 C4 E4', 'G2 F3 B3 D4 A4', 'E2 G3 B3 D4 F#4', 'A2 G3 C4 E4 B4'].map(x => x.split(' '));
  const TUNE = ['. . A5 . G5 . E5 . . . C5 . D5 . . .', 'E5 . . . . . D5 . B4 . . . . . . .', '. . G5 . E5 . D5 . . . B4 . D5 . . .', 'C#5 . . . E5 . . . Bb4 . A4 . . . . .', '. . A5 . C6 . A5 . . . G5 . E5 . . .', 'F5 . . . . . E5 . D5 . . . B4 . . .', '. . B4 . D5 . E5 . . . G5 . F#5 . . .', 'E5 . . . . . . . C5 . B4 . A4 . . .'].map(x => x.split(' '));
  async function render() {
    const len = BARS * 4 * BEAT, ac = new OfflineAudioContext(2, Math.ceil((len + 3) * RATE), RATE); let seed = 11; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1;
    const out = ac.createGain(), comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; out.connect(comp); comp.connect(ac.destination);
    const echo = ac.createBuffer(2, RATE * 1.8, RATE); for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = r() * (1 - i / d.length) ** 3; }
    const verb = ac.createConvolver(), wet = ac.createGain(); verb.buffer = echo; wet.gain.value = .3; verb.connect(wet); wet.connect(out);
    const hiss = ac.createBuffer(1, RATE * 2, RATE); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r(); }
    const at = b => (b + (Math.abs(b * 2 % 2 - 1) < .01 ? .09 : 0)) * BEAT + .01; // off beats land a little late
    function voice(t, vol, attack, fade, pan, send, kind, cut) { // where a note goes: filter, volume, left or right, echo
      const g = new GainNode(ac, { gain: .0001 }), p = ac.createStereoPanner(), q = ac.createBiquadFilter(); p.pan.value = pan; q.type = kind; q.frequency.value = cut; q.connect(g); g.connect(p); p.connect(out);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(.0001, t + attack, fade); if (send) { const x = ac.createGain(); x.gain.value = send; p.connect(x); x.connect(verb); } return { g, q };
    }
    const osc = (t, f, type, dur, to) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t); o.stop(t + dur); return o; };
    const noise = (t, dur, to) => { const n = ac.createBufferSource(); n.buffer = hiss; n.loop = true; n.connect(to); n.start(t, (r() + 1) * .9); n.stop(t + dur); };
    const keys = (b, n, d, vol, pan) => { const t = at(b), f = hz(n), long = d * BEAT + 1, c = osc(t, f, 'sine', long, voice(t, vol, .006, d * .32 * BEAT, pan, .3, 'lowpass', 1900).q), m = ac.createGain(); m.gain.setValueAtTime(f * 1.3, t); m.gain.setTargetAtTime(f * .12, t, .16); osc(t, f * 2, 'sine', long, m); m.connect(c.frequency); };
    const bass = (b, n, d, vol) => { const t = at(b), e = d * BEAT, { g, q } = voice(t, vol, .012, 1, 0, 0, 'lowpass', 520); g.gain.cancelScheduledValues(t + .001); g.gain.linearRampToValueAtTime(vol, t + .04); g.gain.setValueAtTime(vol, t + e * .8); g.gain.linearRampToValueAtTime(.0001, t + e); for (const w of ['triangle', 'sine']) osc(t, hz(n), w, e + .1, q); };
    const kick = (b, vol) => { const t = at(b), o = osc(t, 125, 'sine', .5, voice(t, vol, .003, .09, 0, 0, 'lowpass', 4000).q); o.frequency.setValueAtTime(125, t); o.frequency.exponentialRampToValueAtTime(45, t + .11); };
    const snare = (b, vol) => { const t = at(b); noise(t, .35, voice(t, vol, .002, .055, 0, .25, 'bandpass', 1900).q); osc(t, 190, 'triangle', .2, voice(t, vol * .5, .002, .035, 0, .1, 'lowpass', 4000).q); };
    const hat = (b, vol) => { const t = at(b); noise(t, .2, voice(t, vol, .002, .018, .15, 0, 'highpass', 7500).q); };
    { const g = ac.createGain(), q = ac.createBiquadFilter(); g.gain.value = .0045; q.type = 'bandpass'; q.frequency.value = 3200; q.Q.value = .5; q.connect(g); g.connect(out); noise(0, len, q); } // a little vinyl crackle
    for (let b = 0; b < BARS; b++) {
      const c = CHORDS[b % 8], x = b * 4; c.slice(1).forEach((n, i) => { const pan = i % 2 ? .25 : -.25; keys(x + i * .025, n, 2.3, .085, pan); keys(x + 2.5 + i * .02, n, 1.2, .055, pan); });
      bass(x, c[0], 1.6, .4); bass(x + 2.5, c[0], .9, .32); if (b % 2) bass(x + 3.5, c[0].replace(/\d/, d => +d + 1), .4, .2);
      if (b >= 4) TUNE[b % 8].forEach((n, i) => { if (n !== '.') keys(x + i / 4, n, .9, .1, .1); });
      if (b >= 2) { kick(x, .55); kick(x + 1.75, .28); kick(x + 2.5, .45); snare(x + 1, .2); snare(x + 3, .22); for (let i = 0; i < 8; i++) hat(x + i / 2, i % 2 ? .05 : .075); }
    }
    const full = await ac.startRendering(), size = Math.round(len * RATE), loop = ac.createBuffer(2, size, RATE); let peak = 0;
    for (let c = 0; c < 2; c++) { const a = full.getChannelData(c), d = loop.getChannelData(c); d.set(a.subarray(0, size)); for (let i = size; i < a.length; i++) d[i - size] += a[i]; for (let i = 0; i < size; i++) peak = Math.max(peak, Math.abs(d[i])); } // the last notes ring on into the start, so the repeat has no gap
    for (let c = 0; c < 2; c++) { const d = loop.getChannelData(c); for (let i = 0; i < size; i++) d[i] *= .45 / peak; } return loop;
  }
  let ac = null, vol = null, making = null, playing = false, on = false; try { on = localStorage.getItem(KEY) === 'on'; } catch { /* private window: music starts off */ }
  function wake() { // browsers only allow music after a click or key press
    if (!on) return; const A = window.AudioContext || window.webkitAudioContext; if (!A || !window.OfflineAudioContext) return;
    if (!ac) { ac = new A(); vol = ac.createGain(); vol.gain.value = .5; vol.connect(ac.destination); }
    if (!document.hidden && ac.state !== 'running') ac.resume().catch(() => {});
    if (!making) making = render().then(loop => { const n = ac.createBufferSource(); n.buffer = loop; n.loop = true; n.connect(vol); n.start(); playing = true; }).catch(e => { console.error(e); });
  }
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (!playing || ac.state !== 'running') wake(); }, true);
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else if (on) ac.resume().catch(() => {}); });
  return {
    get on() { return on; }, get state() { return { playing, audio: ac && ac.state }; },
    toggle() { on = !on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ } if (on) wake(); else if (ac) ac.suspend().catch(() => {}); return on; },
  };
})();
