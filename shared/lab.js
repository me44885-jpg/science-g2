/* Ajyal Al-Mawaheb – shared lab engine: voices, sound effects, characters, confetti */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const LAB = {
  muted: false,
  voiceBase: 'voice/',          // voice/<key>.mp3  (boy + owl, recorded per line)
  sfxBase: '../shared/sfx/',
  lines: {},                     // key -> [who, text]  (filled by each lab)
  cur: null, loops: {},
};
/* ---------- sound effects ---------- */
const SFX = {};
function sfx(name, vol = .8) {
  if (LAB.muted) return;
  try { const a = (SFX[name] ||= new Audio(LAB.sfxBase + name + '.mp3')).cloneNode(); a.volume = vol; a.play().catch(() => {}); } catch (e) {}
}
function loop(name, on, vol = .7) {
  let a = LAB.loops[name];
  if (on) {
    if (LAB.muted) return;
    if (!a) { a = LAB.loops[name] = new Audio(LAB.sfxBase + name + '.mp3'); a.loop = true; }
    a.volume = 0; a.currentTime = 0; a.play().catch(() => {});
    fade(a, vol, 600);
  } else if (a) { fade(a, 0, 900, () => a.pause()); }
}
function fade(a, to, ms, done) {
  const from = a.volume, t0 = performance.now();
  (function f(t) { const k = Math.min(1, (t - t0) / ms); a.volume = Math.min(1, Math.max(0, from + (to - from) * k)); if (k < 1) requestAnimationFrame(f); else done && done(); })(t0);
}
/* ---------- character voices ---------- */
function stopVoice() {
  if (LAB.cur) { LAB.cur.pause(); LAB.cur = null; }
  try { speechSynthesis.cancel(); } catch (e) {}
  $$('.char').forEach(c => c.classList.remove('talking'));
}
function voice(key) {
  const L = LAB.lines[key]; if (!L) return Promise.resolve();
  const [who, text] = L;
  stopVoice();
  const ch = $('.char.' + who); ch && ch.classList.add('talking');
  const bub = document.querySelector(`[data-line="${key}"]`); if (bub) { $$('.bubble').forEach(b => b.classList.remove('live')); bub.classList.add('live'); }
  if (LAB.muted) { ch && ch.classList.remove('talking'); return Promise.resolve(); }
  return new Promise(res => {
    const end = () => { ch && ch.classList.remove('talking'); res(); };
    const a = new Audio(LAB.voiceBase + key + '.mp3');
    LAB.cur = a;
    a.onended = end;
    a.onerror = () => {               // fallback while recordings are not ready: the device voice
      try {
        const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US';
        u.pitch = who === 'boy' ? 1.6 : .75; u.rate = who === 'boy' ? 1.0 : .88;
        u.onend = end; speechSynthesis.speak(u);
      } catch (e) { end(); }
    };
    a.play().catch(() => a.onerror());
  });
}
async function voices(...keys) { for (const k of keys) { await voice(k); await new Promise(r => setTimeout(r, 250)); } }
/* ---------- mute + replay buttons ---------- */
document.addEventListener('click', e => {
  const r = e.target.closest('[data-replay]'); if (r) voice(r.dataset.replay);
  const m = e.target.closest('#mute');
  if (m) { LAB.muted = !LAB.muted; m.textContent = LAB.muted ? '🔇' : '🔊'; m.setAttribute('aria-label', LAB.muted ? 'Sound off' : 'Sound on');
    if (LAB.muted) { stopVoice(); Object.values(LAB.loops).forEach(a => a.pause()); } }
});
/* ---------- steps ---------- */
let STEP = 0; const onStep = {};
function go(n) {
  STEP = n; stopVoice(); sfx('whoosh', .5);
  $$('.panel').forEach(p => p.classList.toggle('on', +p.dataset.step === n));
  $$('#stepper span').forEach((s, i) => { s.classList.toggle('on', i === n); s.classList.toggle('done', i < n); });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  onStep[n] && setTimeout(onStep[n], 450);
}
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g && !g.disabled) { sfx('pop', .6); go(+g.dataset.go); } });
/* ---------- start gate (browsers need one tap before sound) ---------- */
function startGate(first) {
  const g = $('#gate'); if (!g) return first();
  g.querySelector('button').addEventListener('click', () => { g.classList.add('gone'); sfx('pop'); setTimeout(() => g.remove(), 500); first(); });
}
/* ---------- confetti ---------- */
function confetti(ms = 3500) {
  const c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c);
  const x = c.getContext('2d'); const W = c.width = innerWidth, H = c.height = innerHeight;
  const col = ['#D95D27', '#F2A541', '#2E9E6A', '#4D9DB8', '#9A3FB5', '#F6C343'];
  const P = Array.from({ length: 160 }, () => ({ x: Math.random() * W, y: -20 - Math.random() * H * .5, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, r: Math.random() * 6.28, vr: (Math.random() - .5) * .3, s: 6 + Math.random() * 8, c: col[(Math.random() * col.length) | 0] }));
  const t0 = performance.now();
  (function f(t) {
    x.clearRect(0, 0, W, H);
    P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .04; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
    if (t - t0 < ms) requestAnimationFrame(f); else c.remove();
  })(t0);
}
