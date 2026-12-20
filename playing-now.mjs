const boardUrl = 'https://chess-matchmaking-production.up.railway.app/';
const view = document.getElementById('tab-playing-now');
const status = document.getElementById('playingNowStatus');
const waitingList = document.getElementById('playingNowWaiting');
const gameList = document.getElementById('playingNowGames');
let timer;
let generation = 0;

function renderList(list, entries, action, emptyMessage) {
  const rows = entries.map(entry => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entry.id)) {
      throw new Error('The board returned an invalid game.');
    }
    const row = document.createElement('li');
    const description = action === 'join'
      ? `⏳ ${entry.player}${Number.isFinite(entry.rating) ? ` · Rating ${entry.rating}${entry.provisional ? ' provisional' : ''}` : ''}`
      : `${entry.white} vs ${entry.black}`;
    row.append(document.createTextNode(`${description} · ${entry.timeControl} · ${entry.rated ? 'Rated' : 'Casual'} `));
    const link = document.createElement('a');
    link.className = 'btn btn-secondary';
    link.href = window.onlineBoardUrl(action, entry.id);
    link.textContent = action === 'join' ? 'Go' : 'Watch';
    row.append(link);
    return row;
  });
  if (!rows.length) {
    const row = document.createElement('li');
    row.textContent = emptyMessage;
    rows.push(row);
  }
  list.replaceChildren(...rows);
}

async function refresh() {
  const current = ++generation;
  try {
    const response = await fetch(`${boardUrl}api/playing-now`, { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error(`Request failed (${response.status}).`);
    const data = await response.json();
    if (!Array.isArray(data.waiting) || !Array.isArray(data.playing)) throw new Error('Invalid list response.');
    if (current !== generation || view.hidden) return;
    renderList(waitingList, data.waiting, 'join', 'No players waiting.');
    renderList(gameList, data.playing, 'watch', 'No public games in progress.');
    status.textContent = 'Lists update every 10 seconds.';
  } catch (error) {
    if (current !== generation || view.hidden) return;
    waitingList.replaceChildren();
    gameList.replaceChildren();
    status.textContent = `Could not load players and games: ${error.message}`;
  }
  if (current === generation && !view.hidden) timer = setTimeout(refresh, 10000);
}

window.addEventListener('cpc:react-nav-sync', () => {
  clearTimeout(timer);
  generation++;
  if (!view.hidden) {
    document.getElementById('playingNowOpenBoard').href = window.onlineBoardUrl();
    status.textContent = 'Loading players and games…';
    refresh();
  }
});
if (!view.hidden) refresh();
