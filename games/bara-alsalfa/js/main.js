/* Platform core: game registry, screen rendering, home screen */
Party.games = [];
Party.cleanup = null; // a game can set this to stop timers when leaving

/** Register a game. Shape: {id, title, desc, icon, mount(api)} */
Party.registerGame = g => Party.games.push(g);

/** Replace the current screen. Returns the new element. */
Party.render = (html, cls = '') => {
  const app = document.getElementById('app');
  app.innerHTML = `<section class="screen ${cls}">${html}</section>`;
  window.scrollTo(0, 0);
  return app.firstElementChild;
};

Party.goHome = () => {
  if (Party.cleanup) { Party.cleanup(); Party.cleanup = null; }
  document.getElementById('homeBtn').hidden = true;
  const cards = Party.games.map((g, i) => `
    <button class="card game-card c-${i % 4}" data-game="${g.id}">
      <span class="icon">${g.icon}</span>
      <span><h2>${g.title}</h2><p>${g.desc}</p></span>
    </button>`).join('');
  const el = Party.render(`
    <div class="center"><h1>برا السالفة</h1><p>ألعاب جماعية على جهاز واحد</p></div>
    ${cards}
    <div class="card game-card soon"><span class="icon">🎲</span><span><h2>ألعاب جديدة قريباً</h2></span></div>`);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-game]'); if (!b) return;
    const game = Party.games.find(g => g.id === b.dataset.game);
    document.getElementById('homeBtn').hidden = false;
    game.mount({ exit: Party.goHome });
  });
};

document.getElementById('homeBtn').addEventListener('click', Party.goHome);
