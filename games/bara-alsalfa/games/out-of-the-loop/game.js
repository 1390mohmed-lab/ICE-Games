/* "برا السالفة" game logic. Self-contained: registers itself with the platform. */
(function () {
  const { render, esc, pick, shuffle, createPlayers, defaultName, Timer, MIN_PLAYERS: MIN, MAX_PLAYERS: MAX } = Party;
  const DATA = OOTL_DATA;
  const usedWords = {};   // category id -> words used this session (no repeats)
  let S;                  // current game state

  /** Random word; no repeats until the category is exhausted */
  function pickWord(cat) {
    const used = usedWords[cat.id] = usedWords[cat.id] || [];
    let pool = cat.items.filter(w => !used.includes(w));
    if (!pool.length) { used.length = 0; pool = cat.items.slice(); }
    const w = pick(pool); used.push(w); return w;
  }

  const fmt = {
    qTime: v => v + ' ثانية', discussTime: v => v + ' ثانية',
    rounds: v => v === 1 ? 'مرة واحدة' : v + ' مرات'
  };
  const LABELS = { qTime: 'وقت كل سؤال', rounds: 'كل لاعب يسأل', discussTime: 'وقت النقاش الحر' };

  /* ---------- Setup: players + settings ---------- */
  function setup() {
    const n = S.names.length;
    const rows = S.names.map((v, i) => `
      <div class="pill c-${i}"><span class="dot"></span>
        <input class="name" maxlength="14" placeholder="${esc(defaultName(i))}" value="${esc(v)}" aria-label="اسم اللاعب ${i + 1}">
        <span class="edit">✏️</span>
        ${n > MIN ? `<button class="icon-btn" data-del="${i}" aria-label="حذف اللاعب">✕</button>` : ''}
      </div>`).join('');
    const steppers = Object.keys(LABELS).map(k => `
      <div class="stepper"><span>${LABELS[k]}</span><div class="ctrl">
        <button class="icon-btn" data-step="${k}" data-dir="1" aria-label="زيادة">+</button>
        <b>${fmt[k](S.settings[k])}</b>
        <button class="icon-btn" data-step="${k}" data-dir="-1" aria-label="نقصان">−</button>
      </div></div>`).join('');

    const el = render(`<h2>اللاعبون (${n})</h2><p>من ${MIN} إلى ${MAX} لاعبين. اكتب الاسم داخل الخانة.</p>
      <div class="btn-row">${rows}</div>
      ${n < MAX ? '<button class="btn btn-ghost" id="add">+ إضافة لاعب</button>' : ''}
      <div class="card settings">${steppers}</div>
      <button class="btn btn-block" id="next">التالي</button>`);

    const sync = () => { S.names = [...el.querySelectorAll('input.name')].map(i => i.value); };
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.id === 'add') { sync(); S.names.push(''); return setup(); }
      if (t.dataset.del !== undefined) { sync(); S.names.splice(+t.dataset.del, 1); return setup(); }
      if (t.dataset.step) {
        sync();
        const opts = DATA.options[t.dataset.step], cur = opts.indexOf(S.settings[t.dataset.step]);
        const next = Math.min(opts.length - 1, Math.max(0, cur + +t.dataset.dir));
        S.settings[t.dataset.step] = opts[next];
        return setup();
      }
      if (t.id === 'next') { sync(); S.players = createPlayers(S.names); chooseCategory(); }
    });
  }

  function chooseCategory() {
    const el = render(`<h2>اختر الفئة</h2><div class="btn-row">
      ${DATA.categories.map(c => `<button class="btn cat-btn" data-cat="${c.id}"><span>${c.icon}</span>${c.label}</button>`).join('')}
      </div><div class="grow"></div><button class="btn btn-ghost btn-block" id="back">تعديل اللاعبين والإعدادات</button>`);
    el.addEventListener('click', e => {
      if (e.target.id === 'back') return setup();
      const b = e.target.closest('[data-cat]'); if (b) newRound(b.dataset.cat);
    });
  }

  function newRound(catId) {
    S.cat = DATA.categories.find(c => c.id === catId);
    S.word = pickWord(S.cat);
    S.outId = pick(S.players).id;
    S.votes = {};
    S.turn = 0;
    passScreen();
  }

  /* ---------- Reveal: pass screen (hides secret) -> role screen -> next ---------- */
  function passScreen() {
    const p = S.players[S.turn];
    const el = render(`<div class="grow"></div>
      <div class="stack-center"><p>سلّم الجهاز إلى</p><div class="big-avatar ${p.cls}">${S.turn + 1}</div>
        <h1>${esc(p.name)}</h1><p>لا تنظر إلى الشاشة إلا إذا كنت أنت.</p></div><div class="grow"></div>
      <button class="btn btn-pc btn-block" id="show">أنا ${esc(p.name)}، أظهر دوري</button>`, p.cls);
    el.querySelector('#show').onclick = () => roleScreen(p);
  }

  function roleScreen(p) {
    const out = p.id === S.outId;
    const el = render(`<div class="card role-card ${out ? 'out' : ''}">
        ${out ? `<span style="font-size:3rem">🕵️</span><div class="secret">أنت برا السالفة!</div><p>لا تعرف الكلمة. حاول اكتشافها من كلام الآخرين.</p>`
              : `<p>الكلمة السرية</p><div class="secret">${esc(S.word)}</div><p>الفئة: ${S.cat.label}</p>`}
      </div><div class="grow"></div>
      <button class="btn btn-block" id="hide">إخفاء وتسليم الجهاز</button>`);
    el.querySelector('#hide').onclick = () => { S.turn++; S.turn < S.players.length ? passScreen() : startQuestions(); };
  }

  /* ---------- Shared timer ring ---------- */
  const RING = 2 * Math.PI * 90;
  const ringHTML = `<div class="timer-ring"><svg width="200" height="200" viewBox="0 0 200 200">
      <circle class="ring-bg" cx="100" cy="100" r="90"/>
      <circle class="ring-fg" cx="100" cy="100" r="90" stroke-dasharray="${RING}" stroke-dashoffset="0"/></svg>
      <div class="num"></div></div>`;

  /** Starts a timer bound to the ring inside `el`. `onEnd` runs when time is up. */
  function runTimer(el, seconds, onEnd) {
    const fg = el.querySelector('.ring-fg'), num = el.querySelector('.num'), ring = el.querySelector('.timer-ring');
    if (S.timer) S.timer.stop();
    S.timer = new Timer(seconds, (left, total) => {
      num.textContent = Math.max(left, 0);
      fg.style.strokeDashoffset = RING * (1 - Math.max(left, 0) / total);
      ring.classList.toggle('low', left <= 5);
    }, () => { if (navigator.vibrate) navigator.vibrate(250); onEnd(); });
    Party.cleanup = () => S && S.timer && S.timer.stop();
    S.timer.start();
    return S.timer;
  }

  function pauseButton(el, timer) {
    const b = el.querySelector('#pause'); let paused = false;
    b.onclick = () => { paused = !paused; paused ? timer.stop() : timer.start(); b.textContent = paused ? '▶ متابعة' : '⏸ إيقاف مؤقت'; };
  }

  /* ---------- Question phase: "X asks Y", with a timer per question ---------- */
  function buildQuestions() {
    const list = []; let last = null;
    for (let r = 0; r < S.settings.rounds; r++) {
      let order = shuffle(S.players);
      // avoid the same player asking twice in a row across rounds
      if (last !== null && order[0].id === last && order.length > 1) order.push(order.shift());
      order.forEach(asker => {
        let targets = S.players.filter(p => p.id !== asker.id);
        const prev = list[list.length - 1];
        const fresh = targets.filter(t => !prev || t.id !== prev.target.id);
        const target = pick(fresh.length ? fresh : targets);
        list.push({ asker, target }); last = asker.id;
      });
    }
    return list;
  }

  function startQuestions() { S.questions = buildQuestions(); S.q = 0; questionScreen(); }

  function questionScreen() {
    const { asker, target } = S.questions[S.q];
    const el = render(`<div class="center qcount">سؤال ${S.q + 1} من ${S.questions.length}</div>
      <div class="duel">
        <div class="who ${asker.cls}"><div class="big-avatar">${asker.id + 1}</div>${esc(asker.name)}</div>
        <div class="ask">يسأل</div>
        <div class="who ${target.cls}"><div class="big-avatar">${target.id + 1}</div>${esc(target.name)}</div>
      </div>
      <p class="center">اسأل سؤالاً عن الكلمة دون أن تكشفها، وعلى المسؤول أن يجيب.</p>
      ${ringHTML}
      <div class="grow"></div>
      <div class="btn-row"><button class="btn" id="nextQ">${S.q + 1 < S.questions.length ? 'السؤال التالي' : 'ابدأ النقاش'}</button>
      <button class="btn btn-ghost" id="pause">⏸ إيقاف مؤقت</button></div>`);
    const next = () => { S.timer.stop(); ++S.q < S.questions.length ? questionScreen() : discuss(); };
    pauseButton(el, runTimer(el, S.settings.qTime, next));
    el.querySelector('#nextQ').onclick = next;
  }

  /* ---------- Free discussion ---------- */
  function discuss() {
    const el = render(`<div class="center"><h2>النقاش الحر</h2><p>تكلموا بحرية، ومن تشكّون فيه؟</p></div>
      ${ringHTML}
      <div class="grow"></div>
      <div class="btn-row"><button class="btn" id="done">ابدأ التصويت</button>
      <button class="btn btn-ghost" id="plus">+30 ثانية</button>
      <button class="btn btn-ghost" id="pause">⏸ إيقاف مؤقت</button></div>`);
    const t = runTimer(el, S.settings.discussTime, voteStart);
    pauseButton(el, t);
    el.querySelector('#plus').onclick = () => t.add(30);
    el.querySelector('#done').onclick = voteStart;
  }

  /* ---------- Voting: each player votes privately in turn ---------- */
  function voteStart() { if (S.timer) S.timer.stop(); S.voter = 0; voteScreen(); }

  function voteScreen() {
    const v = S.players[S.voter];
    const others = S.players.filter(p => p.id !== v.id);
    const el = render(`<div class="stack-center"><div class="big-avatar sm ${v.cls}">${S.voter + 1}</div>
      <h2>${esc(v.name)}</h2><p>من تظن أنه برا السالفة؟</p></div>
      <div class="btn-row">${others.map(o => `<button class="btn vote-btn ${o.cls}" data-id="${o.id}"><span class="dot white"></span>${esc(o.name)}</button>`).join('')}</div>`, v.cls);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      S.votes[v.id] = +b.dataset.id; S.voter++;
      S.voter < S.players.length ? voteHandoff() : result();
    });
  }

  function voteHandoff() {   // hides the previous vote before the next player votes
    const n = S.players[S.voter];
    const el = render(`<div class="grow"></div><div class="stack-center">
      <p>تم تسجيل الصوت. سلّم الجهاز إلى</p><h1>${esc(n.name)}</h1></div><div class="grow"></div>
      <button class="btn btn-pc btn-block" id="go">أنا ${esc(n.name)}، ابدأ التصويت</button>`, n.cls);
    el.querySelector('#go').onclick = voteScreen;
  }

  /* ---------- Result ---------- */
  function result() {
    const tally = S.players.map(p => ({ p, n: Object.values(S.votes).filter(id => id === p.id).length }));
    const max = Math.max(...tally.map(t => t.n));
    const top = tally.filter(t => t.n === max);
    const caught = top.length === 1 && top[0].p.id === S.outId;
    const out = S.players[S.outId];
    const el = render(`<div class="card center ${caught ? 'win' : 'lose'}">
        <div class="result-banner">${caught ? '🎉 كشفتم برا السالفة!' : '🕵️ برا السالفة نجا!'}</div>
        <p>${top.length > 1 ? 'تعادلت الأصوات، فلم يُكشف أحد.' : caught ? 'فاز اللاعبون.' : 'فاز برا السالفة.'}</p></div>
      <div class="card"><p>الكلمة كانت</p><h2>${esc(S.word)}</h2>
        <p style="margin-top:10px">برا السالفة كان</p>
        <div class="pill ${out.cls}" style="margin-top:6px"><span class="dot white"></span>${esc(out.name)}</div></div>
      <div class="tally">${tally.map(t => `<span class="pill ${t.p.cls}">${esc(t.p.name)}: ${t.n}</span>`).join('')}</div>
      <div class="grow"></div>
      <div class="btn-row"><button class="btn" id="again">جولة جديدة (نفس الفئة)</button>
      <button class="btn btn-ghost" id="cat">تغيير الفئة</button>
      <button class="btn btn-ghost" id="home">القائمة الرئيسية</button></div>`);
    el.querySelector('#again').onclick = () => newRound(S.cat.id);
    el.querySelector('#cat').onclick = chooseCategory;
    el.querySelector('#home').onclick = S.exit;
  }

  Party.registerGame({
    id: 'out-of-the-loop', title: 'برا السالفة', icon: '🕵️',
    desc: 'واحد منكم ما يعرف الكلمة. اكتشفوه!',
    mount(api) { S = { names: ['', '', '', ''], settings: { ...DATA.defaults }, players: [], exit: api.exit }; setup(); }
  });
})();
