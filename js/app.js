/* ICE GAMES — platform logic: rendering, routing, game launcher, sound */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var GAMES = window.ICE_GAMES, LOGOS = window.ICE_LOGOS || {};
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- Sound (soft pops, toggleable, remembered) ---------- */
  var soundOn = true, actx = null;
  try { soundOn = localStorage.getItem('ice-sound') !== 'off'; } catch (e) {}
  function beep(freq, start, dur, type, vol) {
    if (!actx) return;
    var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + start;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function sfx(kind) {
    if (!soundOn) return;
    try {
      if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; actx = new AC(); }
      if (actx.state === 'suspended') actx.resume();
      if (kind === 'launch') { beep(392, 0, .12); beep(523, .09, .12); beep(659, .18, .12); beep(784, .27, .22); }
      else if (kind === 'nav') { beep(520, 0, .07); beep(700, .06, .09); }
      else if (kind === 'back') { beep(700, 0, .07); beep(440, .06, .1); }
      else { beep(660, 0, .08); }
    } catch (e) {}
  }
  var SPEAKER = '<path d="M3 9h4l5-4v14l-5-4H3z" fill="#111" stroke="#111" stroke-width="2" stroke-linejoin="round"/>';
  var SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' + SPEAKER + '<path d="M16 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13" stroke="#111" stroke-width="2.4" stroke-linecap="round"/></svg>';
  var SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' + SPEAKER + '<path d="M16 9l5 6M21 9l-5 6" stroke="#111" stroke-width="2.4" stroke-linecap="round"/></svg>';
  function paintSound() {
    $('#soundIco').innerHTML = soundOn ? SOUND_ON : SOUND_OFF;
    $('#soundBtn').setAttribute('aria-pressed', String(soundOn));
    $('#soundBtn .lbl').textContent = soundOn ? 'الصوت' : 'صامت';
  }
  $('#soundBtn').addEventListener('click', function () {
    soundOn = !soundOn;
    try { localStorage.setItem('ice-sound', soundOn ? 'on' : 'off'); } catch (e) {}
    paintSound(); sfx('click');
  });
  paintSound();
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-sfx], .btn');
    if (!el || el.id === 'soundBtn' || el.disabled) return;
    sfx(el.getAttribute('data-sfx') || 'click');
  });

  /* ---------- Logo mark: a rounded ice cube ---------- */
  $('.logo-mark').innerHTML =
    '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-8 32 32)">' +
    '<rect x="9" y="9" width="48" height="48" rx="15" fill="#111" transform="translate(4 4)"/>' +
    '<rect x="9" y="9" width="48" height="48" rx="15" fill="#4FD1E8" stroke="#111" stroke-width="5"/>' +
    '<path d="M21 24q0-5 5-5h9" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/></g></svg>';

  /* ---------- Real dartboard (same geometry and colours as the darts game) ---------- */
  var ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  var R = { ib: 6.35, ob: 15.9, ti: 99, to: 107, di: 162, dout: 170 }, BC = 250, BK = 1.1;
  function bpt(r, a) { a *= Math.PI / 180; return [BC + r * BK * Math.sin(a), BC - r * BK * Math.cos(a)]; }
  function bseg(r1, r2, a1, a2, fill) {
    var p = [bpt(r2, a1), bpt(r2, a2), bpt(r1, a2), bpt(r1, a1)];
    return '<path d="M' + p[0] + 'A' + r2 * BK + ' ' + r2 * BK + ' 0 0 1 ' + p[1] + 'L' + p[2] + 'A' + r1 * BK + ' ' + r1 * BK + ' 0 0 0 ' + p[3] + 'Z" fill="' + fill + '" stroke="#0007" stroke-width=".8"/>';
  }
  function boardFace(withNumbers) {
    var h = '<circle cx="' + BC + '" cy="' + BC + '" r="224" fill="#141414"/>';
    ORDER.forEach(function (n, i) {
      var a1 = i * 18 - 9, a2 = a1 + 18, ring = i % 2 ? '#1fd1a5' : '#8e5bb0', base = i % 2 ? '#fff' : '#141414';
      h += bseg(R.ob, R.ti, a1, a2, base) + bseg(R.ti, R.to, a1, a2, ring) + bseg(R.to, R.di, a1, a2, base) + bseg(R.di, R.dout, a1, a2, ring);
      if (withNumbers) {
        var q = bpt(186.5, i * 18);
        h += '<text x="' + q[0] + '" y="' + q[1] + '" fill="#fff" font-size="27" font-weight="900" font-family="Arial Black,Arial" text-anchor="middle" dominant-baseline="central">' + n + '</text>';
      }
    });
    return h + '<circle cx="' + BC + '" cy="' + BC + '" r="' + R.ob * BK + '" fill="#fff" stroke="#111" stroke-width="2"/>' +
      '<circle cx="' + BC + '" cy="' + BC + '" r="' + R.ib * BK + '" fill="#e5242b" stroke="#111" stroke-width="2"/>';
  }
  function dart(x, y, rot, color) { /* identical shape to the game's mkDart() */
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(1.5)">' +
      '<path d="M0 0L-2 14H2Z" fill="#ddd"/>' +
      '<rect x="-3.5" y="14" width="7" height="16" rx="2" fill="' + color + '" stroke="#111" stroke-width="1.5"/>' +
      '<path d="M0 28L-11 48L0 43L11 48Z" fill="' + color + '" stroke="#111" stroke-width="1.5"/></g>';
  }
  function boardSVG(opts) {
    opts = opts || {};
    return '<svg class="board" viewBox="0 0 500 500" aria-hidden="true">' + boardFace(opts.numbers) + (opts.darts ?
      dart(250, 138, 0, '#ffb71b') + dart(318, 300, 12, '#e8484f') : '') + '</svg>';
  }

  /* ---------- Small pieces reused by thumbnails and hero decorations ---------- */
  function logoSVG(name) {
    var l = LOGOS[name]; if (!l) return '';
    return '<svg viewBox="0 0 24 24" fill="#' + l.h + '" aria-hidden="true"><path d="' + l.p + '"/></svg>';
  }
  var THUMBS = {
    darts: function () { return '<div class="art art-darts">' + boardSVG({ numbers: true, darts: true }) + '</div>'; },
    bara: function () {
      return '<div class="art art-bara">' +
        '<div class="rc"><b>؟</b><small>برا السالفة</small></div>' +
        '<div class="pill p1" style="--pc:#FFD23F"><i class="dot"></i>لاعب 1</div>' +
        '<div class="pill p2" style="--pc:#6BCB77"><i class="dot"></i>لاعب 2</div></div>';
    },
    memory: function () {
      return '<div class="art art-mem">' +
        '<div class="mt" style="background:linear-gradient(#CC000015,#CC000015),#fff">' + logoSVG('Tesla') + '<span>Tesla</span></div>' +
        '<div class="mt back" style="--bc:#FF6B5E">؟</div>' +
        '<div class="mt" style="background:linear-gradient(#0066B115,#0066B115),#fff">' + logoSVG('BMW') + '<span>BMW</span></div></div>';
    },
    numbers: function () {
      var cells = [['7'], ['1', 'p'], ['12'], ['5'], ['3', 'c'], ['9'], ['2', 'p'], ['11', 'w'], ['8'], ['6'], ['10'], ['4']];
      return '<div class="art art-num">' + cells.map(function (c) { return '<div class="nc ' + (c[1] || '') + '">' + c[0] + '</div>'; }).join('') + '</div>';
    }
  };

  /* ---------- Hero decorations: pieces taken from the games ---------- */
  var DECO = {
    board:  function () { return boardSVG({ numbers: false }); },
    num7:   function () { return '<div class="m-cell" style="--bg:#4FD1E8">7</div>'; },
    num3:   function () { return '<div class="m-cell" style="--bg:#FFA94D">3</div>'; },
    num12:  function () { return '<div class="m-cell">12</div>'; },
    back:   function () { return '<div class="m-card" style="--bg:#FF6B5E">؟</div>'; },
    back2:  function () { return '<div class="m-card" style="--bg:#B79CFF">؟</div>'; },
    tesla:  function () { return '<div class="m-card" style="background:linear-gradient(#CC000015,#CC000015),#fff">' + logoSVG('Tesla') + '</div>'; },
    bmw:    function () { return '<div class="m-card" style="background:linear-gradient(#0066B115,#0066B115),#fff">' + logoSVG('BMW') + '</div>'; },
    pill1:  function () { return '<div class="m-pill" style="--bg:#FFD23F"><i></i>لاعب 1</div>'; },
    pill2:  function () { return '<div class="m-pill" style="--bg:#6BCB77"><i></i>لاعب 2</div>'; }
  };
  /* [piece, left%, top%, size px, delay s, rotation deg] */
  var decos = [
    ['board', 4, 12, 92, 0, 0], ['back', 14, 54, 54, 1.2, -8], ['num7', 7, 80, 50, 2.4, 6],
    ['pill1', 20, 28, 120, 0.6, -6], ['tesla', 88, 14, 58, 1.8, 8], ['num3', 92, 52, 50, .4, -6],
    ['bmw', 80, 74, 52, 2.2, -8], ['pill2', 76, 30, 120, 1.4, 5], ['back2', 90, 82, 42, 3, 10], ['num12', 22, 82, 46, 1, -4]
  ];
  $('#heroDeco').innerHTML = decos.map(function (d) {
    return '<span class="deco" style="left:' + d[1] + '%;top:' + d[2] + '%;--s:' + d[3] + 'px;--dl:' + d[4] + 's;--r:' + d[5] + 'deg;--d:' + (4 + (d[3] % 3)) + 's">' + DECO[d[0]]() + '</span>';
  }).join('');

  /* ---------- Marquee ---------- */
  var real = GAMES.filter(function (g) { return !g.soon; });
  var words = ['اجتمعوا والعبوا', 'ألعاب بدون تحميل', 'مين برا السالفة؟', 'جد الرقم قبل الكل'].concat(real.map(function (g) { return g.title; }));
  var strip = words.map(function (w) { return '<span>✦ ' + esc(w) + '</span>'; }).join('');
  $('#marquee').innerHTML = strip + strip;
  $('#statGames').textContent = real.length;

  /* ---------- Game cards ---------- */
  $('#grid').innerHTML = GAMES.map(function (g, i) {
    var style = '--ac:' + g.accent + ';--i:' + i;
    if (g.soon) {
      return '<article class="gcard soon" style="' + style + '">' +
        '<div class="thumb"><span class="q" aria-hidden="true">؟</span></div>' +
        '<div class="gc-body"><h3 class="gc-title"><span class="gc-ico">🎲</span>ألعاب جديدة قريباً</h3>' +
        '<p class="gc-desc">مكان فارغ تنتظر فيه لعبة جديدة.</p>' +
        '<button class="btn gc-play" disabled>قريباً</button></div></article>';
    }
    var en = g.lang === 'EN';
    return '<article class="gcard" style="' + style + '" data-id="' + g.id + '">' +
      '<div class="thumb t-' + g.thumb + '"><span class="tag players">' + esc(g.players) + '</span><span class="tag lang">' + (en ? 'EN' : 'عربي') + '</span>' + THUMBS[g.thumb]() + '</div>' +
      '<div class="gc-body">' +
      '<h3 class="gc-title"' + (en ? ' lang="en"' : '') + '><span class="gc-ico" aria-hidden="true">' + g.icon + '</span>' + esc(g.title) + '</h3>' +
      '<p class="gc-desc">' + esc(g.desc) + '</p>' +
      '<a class="btn gc-play" href="#play/' + g.id + '" data-sfx="launch" aria-label="العب ' + esc(g.title) + '">العب الآن ◀</a>' +
      '</div></article>';
  }).join('');
  /* the whole card is tappable, not just the button */
  $('#grid').addEventListener('click', function (e) {
    var card = e.target.closest('.gcard[data-id]');
    if (!card || e.target.closest('a')) return;
    sfx('launch'); location.hash = '#play/' + card.dataset.id;
  });

  /* ---------- Launch transition ---------- */
  var wipe = $('#wipe'), wiping = false;
  function transition(change) {
    if (wiping || reduceMotion) { change(); return; }
    wiping = true; wipe.className = 'in';
    setTimeout(function () {
      change();
      wipe.className = 'out';
      setTimeout(function () { wipe.className = ''; wiping = false; }, 320);
    }, 460);
  }

  /* ---------- Game view ---------- */
  var gv = $('#gameView'), frame = $('#gvFrame'), stage = $('#gvStage'),
      loading = $('#gvLoading'), current = null;

  function loadFrame(game, fresh) {
    loading.classList.remove('done'); frame.classList.remove('ready');
    frame.src = game.entry + (fresh ? '?r=' + Date.now() : '');
  }
  frame.addEventListener('load', function () {
    if (!current || frame.getAttribute('src') === 'about:blank') return;
    loading.classList.add('done'); frame.classList.add('ready');
    try { frame.contentWindow.focus(); } catch (e) { frame.focus(); }
  });

  function showGame(game) {
    current = game;
    stage.style.setProperty('--fb', game.frameBg || '#fff');
    $('#gvTitle').textContent = game.icon + ' ' + game.title;
    frame.title = game.title;
    document.title = game.title + ' — ICE GAMES';
    gv.hidden = false; document.body.classList.add('in-game');
    loadFrame(game, false);
  }
  function hideGame() {
    current = null;
    if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) {} }
    frame.src = 'about:blank';           /* unloads the game: stops its timers, audio and listeners */
    gv.hidden = true; document.body.classList.remove('in-game');
    document.title = 'ICE GAMES — عالم من الألعاب والتحديات';
  }

  $('#gvBack').addEventListener('click', function () { location.hash = '#games'; });
  $('#gvHome').addEventListener('click', function () { location.hash = '#home'; });
  $('#gvRestart').addEventListener('click', function () { if (current) loadFrame(current, true); });
  $('#gvFull').addEventListener('click', toggleFull);
  function toggleFull() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (stage.requestFullscreen) stage.requestFullscreen();
    } catch (e) {}
  }
  document.addEventListener('keydown', function (e) {
    if (!current) return;
    if (e.key === 'Escape' && !document.fullscreenElement) location.hash = '#games';
    else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey) toggleFull();
  });

  /* ---------- Router ---------- */
  var navLinks = $('#navLinks'), burger = $('#burger'), firstRoute = true;
  function closeMenu() { navLinks.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }
  burger.addEventListener('click', function () {
    var open = navLinks.classList.toggle('open'); burger.setAttribute('aria-expanded', String(open));
  });
  navLinks.addEventListener('click', closeMenu);

  function scrollToSection(id) {
    var el = document.getElementById(id);
    if (!el) return;
    if (id === 'home') window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    else el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }
  function setActive(id) {
    $$('[data-link]').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-link') === id); });
  }

  function route() {
    closeMenu();
    var h = location.hash.replace('#', '') || 'home';
    var m = h.match(/^play\/([\w-]+)$/);
    var game = m && GAMES.filter(function (g) { return g.id === m[1] && !g.soon; })[0];

    if (game) {
      if (current && current.id === game.id) return;
      if (firstRoute && !current) { showGame(game); }
      else { transition(function () { showGame(game); }); }
    } else if (current) {
      var target = (h === 'home' || h === 'games' || h === 'about') ? h : 'games';
      transition(function () { hideGame(); scrollInstant(target); });
    } else {
      scrollToSection(h === 'home' || h === 'games' || h === 'about' ? h : 'home');
    }
    firstRoute = false;
  }
  function scrollInstant(id) {
    var el = document.getElementById(id);
    if (id === 'home' || !el) window.scrollTo(0, 0);
    else window.scrollTo(0, el.getBoundingClientRect().top + window.pageYOffset - 76);
    setActive(id);
  }
  window.addEventListener('hashchange', route);

  /* Scroll-spy for the nav highlight */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      if (current) return;
      entries.forEach(function (en) { if (en.isIntersecting) setActive(en.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('[data-section]').forEach(function (s) { io.observe(s); });
  }

  /* ---------- Boot ---------- */
  function boot() {
    var loader = $('#loader');
    setTimeout(function () { loader.classList.add('done'); }, reduceMotion ? 50 : 1000);
    route();
  }
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
})();
