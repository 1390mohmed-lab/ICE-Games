'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

/* ---------- Dartboard geometry (real board proportions, mm) ---------- */
const C = 250, K = 1.1;                                   // SVG centre, mm -> px scale
const ORDER = [20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5]; // clockwise from top
const R = { ib: 6.35, ob: 15.9, ti: 99, to: 107, di: 162, dout: 170 };
const NAMES = ['Player 1', 'Player 2'], COLORS = ['#ffb71b', '#e8484f'];

const pt = (r, a) => { a *= Math.PI / 180; return [C + r * K * Math.sin(a), C - r * K * Math.cos(a)]; };
function seg(r1, r2, a1, a2, fill) {
  const p = [pt(r2, a1), pt(r2, a2), pt(r1, a2), pt(r1, a1)];
  return `<path d="M${p[0]}A${r2*K} ${r2*K} 0 0 1 ${p[1]}L${p[2]}A${r1*K} ${r1*K} 0 0 0 ${p[3]}Z" fill="${fill}" stroke="#0007" stroke-width=".8"/>`;
}
function buildBoard() {
  let h = `<circle cx="${C}" cy="${C}" r="224" fill="#141414"/>`;
  ORDER.forEach((n, i) => {
    const a1 = i * 18 - 9, a2 = a1 + 18, ring = i % 2 ? '#1fd1a5' : '#8e5bb0', base = i % 2 ? '#fff' : '#141414';
    h += seg(R.ob, R.ti, a1, a2, base) + seg(R.ti, R.to, a1, a2, ring)
       + seg(R.to, R.di, a1, a2, base) + seg(R.di, R.dout, a1, a2, ring);
    const [x, y] = pt(186.5, i * 18);
    h += `<text x="${x}" y="${y}" fill="#fff" font-size="27" font-weight="900" font-family="Arial Black,Arial" text-anchor="middle" dominant-baseline="central">${n}</text>`;
  });
  h += `<circle cx="${C}" cy="${C}" r="${R.ob*K}" fill="#fff" stroke="#111" stroke-width="2"/>`
     + `<circle cx="${C}" cy="${C}" r="${R.ib*K}" fill="#e5242b" stroke="#111" stroke-width="2"/>`;
  $('#face').innerHTML = h;
}

/* Score from the landing position (SVG coords) */
function scoreAt(p) {
  const dx = p.x - C, dy = p.y - C, r = Math.hypot(dx, dy) / K;
  if (r <= R.ib) return { pts: 50, dbl: true, label: 'BULLSEYE' };
  if (r <= R.ob) return { pts: 25, dbl: false, label: 'OUTER BULL' };
  if (r > R.dout) return { pts: 0, dbl: false, label: 'MISS' };
  const ang = (Math.atan2(dx, -dy) * 180 / Math.PI + 360 + 9) % 360;
  const n = ORDER[Math.floor(ang / 18)];
  const m = (r >= R.ti && r <= R.to) ? 3 : (r >= R.di ? 2 : 1);
  return { pts: n * m, dbl: m === 2, label: ['', 'S', 'D', 'T'][m] + n };
}

/* ---------- Game state ---------- */
const S = { sc: [301, 301], turnStart: 301, cur: 0, left: 3, total: 0, last: '—',
            dbl: true, snd: true, run: false, busy: false, v: { x: .5, y: .5 }, ph: 'y', t0: 0 };
const PERIOD = 1200; // ms for one sweep

function render() {
  $$('.panel').forEach(p => {
    p.querySelector('.sc').textContent = S.sc[p.dataset.p];
    p.classList.toggle('active', S.run && +p.dataset.p === S.cur);
  });
  const t = $('#turn');
  t.textContent = S.run ? `${NAMES[S.cur]}'s turn` : 'Press Start';
  t.style.setProperty('--tc', COLORS[S.cur]);
  $$('#dots u').forEach((u, i) => u.classList.toggle('on', i < S.left));
  $('#last').textContent = S.last;
  $('#total').textContent = S.total;
  $('#throw').disabled = !S.run || S.busy;
  $('#throw').textContent = S.ph === 'x' ? 'THROW' : 'STOP';
  $('#vs').classList.toggle('on', S.run && S.ph === 'y');
  $('#hs').classList.toggle('on', S.run && S.ph === 'x');
  $$('.dbl').forEach(b => b.textContent = 'Double-Out: ' + (S.dbl ? 'On' : 'Off'));
  $('#sound').textContent = 'Sound: ' + (S.snd ? 'On' : 'Off');
}
function resetGame() {
  Object.assign(S, { sc: [301, 301], turnStart: 301, cur: 0, left: 3, total: 0, last: '—', busy: false });
  nextAim(); $('#darts').innerHTML = '';
}
function startGame() { resetGame(); S.run = true; $('#start').classList.add('hidden'); $('#win').classList.add('hidden'); render(); }
function newGame() { resetGame(); S.run = false; $('#win').classList.add('hidden'); $('#start').classList.remove('hidden'); render(); }

/* ---------- Throw flow ---------- */
const aimPos = () => ({ x: C + (S.v.x - .5) * 430, y: C + (S.v.y - .5) * 430 });
function nextAim() { S.ph = 'y'; S.t0 = performance.now(); S.v = { x: .5, y: 0 }; }
function tick(t) {                       // ping-pong sweep: y starts at top, x starts at right
  if (!S.run || S.ph === 'fly') return;
  const u = Math.max(0, (t - S.t0) / PERIOD), w = 1 - Math.abs((u % 2) - 1);
  if (S.ph === 'y') S.v.y = w; else S.v.x = 1 - w;
}

function doThrow() {
  if (!S.run || S.busy) return;
  if (S.ph === 'y') { S.ph = 'x'; S.t0 = performance.now(); sfx('hit'); render(); return; } // lock height
  S.busy = true; S.ph = 'fly'; render(); sfx('throw');                                       // lock direction + throw
  const p = aimPos();
  const g = mkDart(), t0 = performance.now(), sx = C + (p.x - C) * .4;
  $('#darts').append(g);
  (function step(now) {
    const t = Math.min(1, (now - t0) / 450), e = 1 - Math.pow(1 - t, 3);
    const x = sx + (p.x - sx) * e, y = 640 + (p.y - 640) * e, s = 1.9 - .9 * e;
    g.setAttribute('transform', `translate(${x} ${y}) rotate(${(p.x - C) / 40}) scale(${s})`);
    t < 1 ? requestAnimationFrame(step) : land(p);
  })(t0);
}
function land(p) {
  sfx('hit');
  $('#fx').insertAdjacentHTML('beforeend', `<circle class="ring" cx="${p.x}" cy="${p.y}" r="14"/>`);
  const ring = $('#fx').lastChild; setTimeout(() => ring.remove(), 650);
  const w = $('#wrap'); w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
  applyScore(scoreAt(p));
}
function applyScore(h) {
  const ns = S.sc[S.cur] - h.pts, fin = ns === 0;
  const bust = ns < 0 || (S.dbl && (ns === 1 || (fin && !h.dbl)));
  S.last = `${h.label}${h.pts ? ' (' + h.pts + ')' : ''}`;
  if (bust) {                                      // restore score from start of turn
    S.sc[S.cur] = S.turnStart; S.total = 0;
    pop('BUST!', 'bust'); sfx('bust'); render();
    return void setTimeout(endTurn, 1200);
  }
  S.sc[S.cur] = ns; S.total += h.pts; S.left--;
  pop(h.pts ? `${h.label}  +${h.pts}` : 'MISS'); render();
  if (fin) return win(S.cur);
  if (S.left === 0) setTimeout(endTurn, 1200); else { S.busy = false; nextAim(); render(); }
}
function endTurn() {
  $('#darts').innerHTML = '';
  S.cur ^= 1; S.left = 3; S.total = 0; S.turnStart = S.sc[S.cur]; S.busy = false; nextAim(); render();
}
function win(p) {
  S.busy = true; S.run = false; sfx('win'); render();
  $('#winner').textContent = `${NAMES[p]} wins!`;
  setTimeout(() => $('#win').classList.remove('hidden'), 900);
}

/* ---------- Visual helpers ---------- */
function mkDart() {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'), c = COLORS[S.cur];
  g.innerHTML = `<path d="M0 0L-2 14H2Z" fill="#ddd"/>
    <rect x="-3.5" y="14" width="7" height="16" rx="2" fill="${c}" stroke="#111" stroke-width="1.5"/>
    <path d="M0 28L-11 48L0 43L11 48Z" fill="${c}" stroke="#111" stroke-width="1.5"/>`;
  return g;
}
function pop(txt, cls = '') {
  const e = $('#popup'); e.className = 'popup'; void e.offsetWidth;
  e.textContent = txt; e.className = 'popup show ' + cls;
}
let ac;
function sfx(type) {
  if (!S.snd) return;
  ac = ac || new (window.AudioContext || window.webkitAudioContext)();
  const [f0, f1, d, w] = { throw: [700, 200, .18, 'sawtooth'], hit: [160, 60, .14, 'square'],
    bust: [220, 70, .6, 'sawtooth'], win: [440, 1200, .7, 'triangle'] }[type];
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = w; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(ac.destination); o.start(); o.stop(t + d);
}

/* ---------- Aim sliders (mouse + touch via pointer events) ---------- */
function place(el, axis, v) { el.firstElementChild.style[axis === 'x' ? 'left' : 'top'] = v * 100 + '%'; }
function slider(el, axis) {
  const set = e => {
    const b = el.getBoundingClientRect();
    const v = axis === 'x' ? (e.clientX - b.left) / b.width : (e.clientY - b.top) / b.height;
    S.v[axis] = Math.min(1, Math.max(0, v)); place(el, axis, S.v[axis]);
  };
  const stop = () => el.onpointermove = null;
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); set(e); el.onpointermove = set; });
  el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
}

/* ---------- Init ---------- */
buildBoard();
$('#throw').onclick = doThrow;
$('#startBtn').onclick = startGame;
$('#again').onclick = startGame;
$('#restart').onclick = () => { if (S.run || S.sc.some(s => s !== 301)) startGame(); };
$('#newgame').onclick = newGame;
$('#sound').onclick = () => { S.snd = !S.snd; render(); };
$$('.dbl').forEach(b => b.onclick = () => { S.dbl = !S.dbl; render(); });
addEventListener('keydown', e => {
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); doThrow(); }
});
(function loop(t) {
  tick(t); const p = aimPos();
  $('#aim').setAttribute('transform', `translate(${p.x} ${p.y})`);
  place($('#hs'), 'x', S.v.x); place($('#vs'), 'y', S.v.y);
  requestAnimationFrame(loop);
})(0);
render();
