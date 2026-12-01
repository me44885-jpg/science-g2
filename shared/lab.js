/* Ajyal Al-Mawaheb – shared lab engine: voices, sound effects, characters, confetti */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const LAB = {
  muted: false,
  voiceBase: 'voice/',          // voice/<key>.mp3  (boy + owl, recorded per line)
  sfxBase: '../shared/sfx/',
  lines: {},                     // key -> [who, text]  (filled by each lab)
  cur: null, loops: {},
};
/* ---------- audio engine (Web Audio: preloaded, no robotic fallback) ---------- */
const AC = new (window.AudioContext || window.webkitAudioContext)();
const BUF = {};                       // url -> Promise<AudioBuffer>
function load(url) {
  return BUF[url] ||= fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); })
    .then(b => new Promise((ok, no) => AC.decodeAudioData(b, ok, no))).catch(e => { delete BUF[url]; console.warn('audio', e); return null; });
}
function preloadAll() {
  Object.keys(LAB.lines).forEach(k => load(LAB.voiceBase + k + '.mp3'));
  ['pop', 'whoosh', 'correct', 'wrong', 'award', 'tick', 'splash', 'rain', 'wind'].forEach(n => load(LAB.sfxBase + n + '.mp3'));
}
function unlock() { if (AC.state !== 'running') AC.resume(); }
document.addEventListener('pointerdown', unlock, { capture: true });
async function playBuf(url, vol = 1, loopIt = false) {
  const b = await load(url); if (!b || LAB.muted) return null;
  unlock();
  const src = AC.createBufferSource(), g = AC.createGain(); src.buffer = b; src.loop = loopIt; g.gain.value = vol;
  src.connect(g).connect(AC.destination); src.start(); return { src, g };
}
function sfx(name, vol = .8) { if (!LAB.muted) playBuf(LAB.sfxBase + name + '.mp3', vol); }
async function loop(name, on, vol = .7) {
  const cur = LAB.loops[name];
  if (on) {
    if (LAB.muted || cur) return;
    LAB.loops[name] = 'starting';
    const n = await playBuf(LAB.sfxBase + name + '.mp3', 0, true); if (!n) { delete LAB.loops[name]; return; }
    LAB.loops[name] = n; n.g.gain.linearRampToValueAtTime(vol, AC.currentTime + .6);
  } else if (cur && cur !== 'starting') {
    delete LAB.loops[name]; cur.g.gain.setValueAtTime(cur.g.gain.value, AC.currentTime);
    cur.g.gain.linearRampToValueAtTime(0, AC.currentTime + .9); cur.src.stop(AC.currentTime + 1);
  } else if (cur === 'starting') { setTimeout(() => loop(name, false), 300); }
}
/* ---------- character voices (recorded ElevenLabs voices only) ---------- */
let VTOKEN = 0;
function stopVoice() {
  VTOKEN++;
  if (LAB.cur) { try { LAB.cur.src.onended = null; LAB.cur.src.stop(); } catch (e) {} LAB.cur = null; }
  $$('.char').forEach(c => c.classList.remove('talking'));
}
function voice(key) {
  const L = LAB.lines[key]; if (!L) return Promise.resolve();
  const who = L[0]; stopVoice(); const my = VTOKEN;
  const ch = $('.panel.on .char.' + who) || $('.char.' + who);
  const bub = document.querySelector(`.panel.on [data-line="${key}"]`) || document.querySelector(`[data-line="${key}"]`);
  if (bub) { $$('.bubble').forEach(b => b.classList.remove('live')); bub.classList.add('live'); }
  if (LAB.muted) return Promise.resolve();
  return new Promise(async res => {
    const n = await playBuf(LAB.voiceBase + key + '.mp3', 1);
    if (!n) return res();
    if (my !== VTOKEN) { try { n.src.stop(); } catch (e) {} return res(); }   // a newer line started meanwhile
    LAB.cur = n; ch && ch.classList.add('talking');
    n.src.onended = () => { if (LAB.cur === n) LAB.cur = null; ch && ch.classList.remove('talking'); res(); };
  });
}
async function voices(...keys) { const my = VTOKEN + 1; for (const k of keys) { await voice(k); if (VTOKEN !== my + keys.indexOf(k)) return; await new Promise(r => setTimeout(r, 250)); } }
/* ---------- mute + replay buttons ---------- */
document.addEventListener('click', e => {
  const r = e.target.closest('[data-replay]'); if (r) voice(r.dataset.replay);
  const m = e.target.closest('#mute');
  if (m) { LAB.muted = !LAB.muted; m.textContent = LAB.muted ? '🔇' : '🔊'; m.setAttribute('aria-label', LAB.muted ? 'Sound off' : 'Sound on');
    if (LAB.muted) { stopVoice(); Object.keys(LAB.loops).forEach(k => loop(k, false)); } }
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
  preloadAll();
  const g = $('#gate'); if (!g) return first();
  g.querySelector('button').addEventListener('click', () => { unlock(); g.classList.add('gone'); sfx('pop'); setTimeout(() => g.remove(), 500); first(); });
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
