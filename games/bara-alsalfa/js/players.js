/* Shared player system: up to 8 fixed colours (first 4 are the brand colours), reused by every game */
window.Party = window.Party || {};
Party.MIN_PLAYERS = 2;
Party.MAX_PLAYERS = 8;
Party.COLORS = ['cyan', 'green', 'yellow', 'coral', 'purple', 'orange', 'pink', 'blue'];
Party.defaultName = i => 'لاعب ' + (i + 1);

Party.createPlayers = names => names.map((n, i) => ({
  id: i,
  name: (n || '').trim() || Party.defaultName(i),
  color: Party.COLORS[i],
  cls: 'c-' + i
}));

Party.esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
Party.pick = a => a[Math.floor(Math.random() * a.length)];
Party.shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
