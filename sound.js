// Every sound is made here from tones and noise, so there are no audio files to load.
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
