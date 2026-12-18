import { Chess } from '/vendor/chess.js';

// Lichess broadcast paths for events with at least one completed round.
const groups = {
  'World events': [
    ['Candidates 2026', 'fide-candidates-2026-open/BLA70Vds'],
    ['World Championship 2026', 'fide-world-chess-championship-2026/qfkdt8mn'],
    ['World Championship 2024', 'fide-world-championship-2024/n3yHJI5Y'],
    ['Chess Olympiad 2026', '46th-fide-chess-olympiad-samarkand-2026-open-matches-1-12/n1pPI5Q0'],
    ['Grand Swiss 2025', 'fide-grand-swiss-2025-open/vSyxclHS'],
    ['World Rapid 2025', 'fide-world-rapid-blitz-championships-2025-rapid-open-1-30/eh5vhBX4'],
    ['World Blitz 2025', 'fide-world-rapid-blitz-championships-2025-blitz-open-knockout/YqSZq8XJ'],
    ['World Cup Finals 2025', 'fide-world-cup-2025-finals/DqmmnYSq'],
    ['World Team Blitz 2026', 'fide-world-team-rapid-blitz-chess-championships-2026-blitz-knockout/AbN0a0LQ'],
    ['World Championship for People with Disabilities', '4th-fide-world-championship-for-people-with-disabilities/v7mGd83O']
  ],
  'Masters & tours': [
    ['Norway Chess 2026', 'norway-chess-2026-open/kDQUxYbE'],
    ['Tata Steel Masters 2026', 'tata-steel-chess-2026-masters/3COxSfdj'],
    ['Tata Steel Challengers 2026', 'tata-steel-chess-2026-challengers/Ee0xddnN'],
    ['Sinquefield Cup 2026', 'gct-sinquefield-cup-2026/2sMqschv'],
    ['London Chess Classic 2026', 'london-chess-classic-2026-masters/wCiCBmw1'],
    ['Grand Chess Tour Finals 2026', '2026-grand-chess-tour-finals-finals/e5GlrSdz'],
    ['Prague Masters 2024', 'prague-chess-festival-2024-masters/9Puuvp2c'],
    ['Qatar Masters 2024', 'qatar-masters-2024-open-a/7LPoOenG'],
    ['Chennai Grand Masters 2026', 'chennai-grand-masters-2026/41LetKY0'],
    ['Shenzhen Nanshan Masters 2026', 'shenzhen-nanshan-masters-2026-main-event/T9eMnL3X']
  ],
  'Women & girls': [
    ['Women’s Candidates 2026', 'fide-candidates-2026-women/xj4qM8Nw'],
    ['Women’s Chess Olympiad 2026', '46th-fide-chess-olympiad-samarkand-2026-women-matches-1-25/HtMn014k'],
    ['Women’s Grand Swiss 2025', 'fide-grand-swiss-2025-women/NPYDsod4'],
    ['Women’s World Rapid 2025', 'fide-world-rapid-blitz-championships-2025-rapid-women/GybFd02o'],
    ['Women’s World Blitz 2025', 'fide-world-rapid-blitz-championships-2025-blitz-women/NQorGmV3'],
    ['Norway Chess Women 2026', 'norway-chess-2026-women/NjcX8cBn'],
    ['U.S. Women’s Championship 2026', 'us-chess-championships-2026-women/Lqf5DE6M'],
    ['German Women’s Bundesliga 2026/27', 'german-womens-bundesliga-202627-1-frauenbundesliga/XoBds6h9'],
    ['Austrian Women’s Bundesliga 2026/27', '1-frauenbundesliga-austria-20262027/wVE2Fg9a'],
    ['Indian Junior Girls 2026', '55th-indian-national-junior-championship-2026-girls/g2C6YINA']
  ],
  'Rapid, blitz & freestyle': [
    ['Croatia Rapid 2026', 'gct-super-rapid-blitz-croatia-2026-rapid/SzMDpnpF'],
    ['Croatia Blitz 2026', 'gct-super-rapid-blitz-croatia-2026-blitz/TgUDRrvC'],
    ['Poland Rapid 2026', 'gct-super-rapid-blitz-poland-2026-rapid/80nj8Ryn'],
    ['Poland Blitz 2026', 'gct-super-rapid-blitz-poland-2026-blitz/aOIR4BIM'],
    ['Biel Chess960', 'grandmaster-chess960-biel-chess-festival/68DRFI49'],
    ['Freestyle Friday Finals', 'freestyle-friday-finals-open/S8vEG6tw'],
    ['Grenke Freestyle Open 2026', 'grenke-chess-festival-2026-freestyle-open-a/CfVBNmjh']
  ],
  'Opens & festivals': [
    ['Grenke Open 2026', 'grenke-chess-festival-2026-grenke-open-a/7JpOWLFi'],
    ['Sunway Sitges 2026', 'sunway-sitges-2026-group-a/XksmkCyx'],
    ['Wroclaw Chess Festival 2026', 'bonabanco-wroclaw-chess-festival-2026-open-a/LS9bWpHy'],
    ['Dubrovnik Advent 2026', '4th-international-chess-tournament-dubrovnik-advent-2026/x0MQmksN'],
    ['Riga Christmas Festival 2026', 'riga-christmas-chess-festival-2026-im-tournament/yN3ewQm0'],
    ['Penang Heritage City Open 2026', '18th-penang-heritage-city-international-chess-open-2026-open/fCfQLNDS'],
    ['Ibero-American Championship 2026', 'xi-campeonato-iberoamericano-2026/2J9ZWCLb']
  ],
  'National championships & leagues': [
    ['U.S. Championship 2026', 'us-chess-championships-2026-open/Bkg9PAup'],
    ['Bulgarian Championship 2026', 'bulgarian-chess-championship-2026/4L2Tnn2j'],
    ['Indian Junior Open 2026', '55th-indian-national-junior-championship-2026-open/b2iR162C'],
    ['German Bundesliga 2026/27', 'german-bundesliga-202627-schachbundesliga/jJzJv14g'],
    ['Austrian Bundesliga 2026/27', '1-bundesliga-austria-20262027/IjDgZVUR'],
    ['Swedish Team Championship 2026/27', 'allsvenskan-2627-swedish-team-championship/opexfzXj'],
    ['Norwegian Eliteserien 2026/27', 'norwegian-team-league-eliteserien-202627/0vioyebY'],
    ['4NCL Division 1 2026/27', '4ncl-2026-2027-division-1/a7q0D7Sh'],
    ['Bangladesh First Division 2026', 'bangladesh-1st-division-chess-league-2026/WIB2hwTg']
  ]
};

const directory = document.getElementById('tournament-tv');
directory.innerHTML = `
  <h2>📺 Tournament broadcasts &amp; replays</h2>
  <p>Choose an event, round and game to watch here. <a href="./fair-play-policy.html#replay-source">Replay data source</a></p>
  <div id="tv-events">
    <button id="tv-current">Current broadcasts</button>
    <div id="tv-tools">
      <input type="search" aria-label="Search tournament replays" placeholder="Search events or years">
      <button id="tv-expand">Expand all</button>
      <button id="tv-clear" hidden>Clear search</button>
    </div>
    <p role="status"></p>
  </div>
  <div id="tv-viewer" hidden>
    <button id="tv-back">← All events</button>
    <h3 id="tv-title"></h3>
    <div><button id="tv-watch" disabled>📺 Watch Board TV</button></div>
    <label>Round<select id="tv-round"></select></label>
    <label>Game<select id="tv-game"></select></label>
    <p id="tv-status" role="status"></p>
    <button id="tv-retry" hidden>Retry</button>
    <div id="tv-position" hidden>
      <div>
        <strong id="tv-black"></strong>
        <div id="tv-board" role="img"></div>
        <strong id="tv-white"></strong>
      </div>
      <div>
        <aside id="tv-why">
          <strong>Why this move?</strong>
          <p id="tv-reason"></p>
        </aside>
        <input id="tv-timeline" type="range" aria-label="Replay position" min="0" value="0">
        <div id="tv-controls">
          <button id="tv-first" aria-label="Starting position">|◀</button>
          <button id="tv-prev" aria-label="Previous move">◀</button>
          <button id="tv-play">Play</button>
          <button id="tv-next" aria-label="Next move">▶</button>
          <button id="tv-last" aria-label="Latest position">▶|</button>
          <button id="tv-follow">Follow live</button>
        </div>
        <p id="tv-progress"></p>
        <div id="tv-notation" aria-label="Move list"></div>
      </div>
    </div>
  </div>`;
const tv = id => document.getElementById(`tv-${id}`);
const search = tv('events').querySelector('input');
const status = tv('events').querySelector('[role="status"]');
function eventButton(name, id) {
  const button = document.createElement('button');
  button.textContent = `📺 ${name}`;
  button.onclick = () => selectEvent(name, id);
  return button;
}
for (const [category, events] of Object.entries(groups)) {
  const group = document.createElement('details');
  const summary = document.createElement('summary');
  const count = document.createElement('span');
  summary.append(category, ' ', count);
  const grid = document.createElement('div');
  for (const [name, path] of events) {
    grid.append(eventButton(name, path.split('/').pop()));
  }
  group.append(summary, grid);
  group.ontoggle = updateExpandButton;
  tv('events').append(group);
}

function updateExpandButton() {
  tv('expand').textContent = directory.querySelector('details:not([hidden]):not([open])')
    ? 'Expand all' : 'Collapse all';
}
tv('expand').onclick = () => {
  const expand = !!directory.querySelector('details:not([hidden]):not([open])');
  for (const group of directory.querySelectorAll('details:not([hidden])')) group.open = expand;
};
tv('clear').onclick = () => {
  search.value = '';
  filterEvents();
  search.focus();
};

function filterEvents() {
  const query = search.value.trim().toLowerCase().replaceAll("'", '’');
  let total = 0;
  for (const group of directory.querySelectorAll('details')) {
    let matches = 0;
    for (const button of group.querySelectorAll('button')) {
      button.hidden = !button.textContent.toLowerCase().includes(query);
      if (!button.hidden) matches++;
    }
    group.hidden = !matches;
    group.querySelector('summary span').textContent = matches;
    group.open = query ? !!matches : group === directory.querySelector('details');
    total += matches;
  }
  tv('clear').hidden = !query;
  tv('expand').hidden = !total;
  updateExpandButton();
  status.textContent = total ? `${total} ${total === 1 ? 'event' : 'events'}` : 'No matches. Try another name or year.';
}
search.addEventListener('input', filterEvents);
filterEvents();

let request;
let retryAfter = 0;
let games = [];
let moves = [];
let ply = 0;
let playback;
let refresh;
let following = false;
const eventCache = new Map();
let previousRound;

function pause() {
  clearInterval(playback);
  playback = null;
  tv('play').textContent = 'Play';
}

function stopFollowing() {
  clearTimeout(refresh);
  following = false;
  tv('follow').textContent = 'Follow live';
}

function resetViewer() {
  request?.abort();
  pause();
  stopFollowing();
  tv('position').hidden = tv('retry').hidden = true;
  tv('status').textContent = '';
}

async function load(path, render, retry) {
  request?.abort();
  const controller = new AbortController();
  request = controller;
  const timeout = setTimeout(() => controller.abort('timeout'), 30000);
  tv('retry').hidden = true;
  try {
    if (Date.now() < retryAfter) throw new Error('Please wait a minute before retrying.');
    const response = await fetch(`https://lichess.org/api/broadcast/${path}`, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer'
    });
    if (response.status === 429) {
      retryAfter = Date.now() + 60000;
      throw new Error('Broadcast request limit reached. Please retry in a minute.');
    }
    if (!response.ok) throw new Error(`Broadcast unavailable (${response.status}).`);
    const data = path.endsWith('.pgn') ? await response.text() : await response.json();
    if (!controller.signal.aborted) render(data);
  } catch (error) {
    if (controller !== request || controller.signal.reason?.name === 'AbortError') return;
    stopFollowing();
    tv('status').textContent = controller.signal.aborted ? 'Broadcast timed out.' : `Could not load broadcast: ${error.message}`;
    tv('retry').hidden = false;
    tv('retry').onclick = retry;
  } finally {
    clearTimeout(timeout);
  }
}

tv('back').onclick = () => {
  resetViewer();
  tv('events').hidden = false;
  tv('viewer').hidden = true;
  search.focus();
};

const currentList = document.createElement('div');
tv('current').after(currentList);
tv('current').onclick = () => {
  const button = tv('current');
  if (currentList.childElementCount) {
    currentList.hidden = !currentList.hidden;
    return;
  }
  button.disabled = true;
  status.textContent = 'Checking broadcasts…';
  load('top', ({ active }) => {
    for (const { tour } of active) currentList.append(eventButton(tour.name, tour.id));
    status.textContent = active.length ? 'Current events include breaks between rounds.' : 'No current broadcasts.';
  }, button.onclick).finally(() => {
    button.disabled = false;
    if (!tv('retry').hidden && tv('viewer').hidden) status.textContent = tv('status').textContent;
  });
};

function selectEvent(name, id) {
  resetViewer();
  tv('watch').disabled = true;
  tv('events').hidden = true;
  tv('viewer').hidden = false;
  tv('title').textContent = name;
  tv('round').replaceChildren();
  tv('game').replaceChildren();
  tv('status').textContent = 'Loading rounds…';
  tv('back').focus();
  function showRounds({ rounds }) {
    if (!rounds?.length) throw new Error('No rounds are available yet.');
    if (rounds.every(round => round.finished)) eventCache.set(id, { rounds });
    tv('round').add(new Option('Choose a round', ''));
    for (const round of rounds) {
      const state = round.finished ? 'Replay' : round.ongoing ? 'In progress' : 'Scheduled';
      tv('round').add(new Option(`${round.name} · ${state}`, round.id));
    }
    const featured = rounds.find(r => r.ongoing) || rounds.find(r => r.finished);
    tv('watch').disabled = false;
    tv('watch').onclick = () => {
      if (!tv('round').value) {
        if (!featured) {
          tv('status').textContent = 'No broadcast has started yet. Choose a round to check for games.';
          return;
        }
        tv('round').value = featured.id;
      }
      if (tv('game').options.length) watchBoard();
      else loadRound(true);
    };
    tv('status').textContent = 'Watch Board TV or choose a round and game.';
    tv('round').focus();
  }
  if (eventCache.has(id)) showRounds(eventCache.get(id));
  else load(id, showRounds, () => selectEvent(name, id));
}

function readGames(pgn) {
  return pgn.trim().split(/(?=^\[Event )/m).filter(part => part.startsWith('[Event ')).map(part => {
    const tags = Object.fromEntries([...part.matchAll(/^\[(\w+) "(.*)"\]\r?$/gm)].map(m => [m[1], m[2]]));
    const key = tags.GameURL || `${tags.Round}:${tags.White}:${tags.Black}`;
    return { tags, key, part };
  });
}

tv('round').onchange = () => loadRound(false);

function loadRound(autoplay) {
  resetViewer();
  tv('game').replaceChildren();
  const round = tv('round').value;
  if (!round) return;
  tv('status').textContent = 'Loading games…';
  function showGames(rows) {
    games = rows;
    if (!games.length) throw new Error('No games posted for this round yet.');
    if (games.every(g => g.tags.Result && g.tags.Result !== '*')) previousRound = { round, games };
    tv('game').add(new Option('Choose a game', ''));
    games.forEach(({ tags }, index) => tv('game').add(new Option(
      `${index + 1}. ${tags.White} vs ${tags.Black}`, String(index))));
    tv('status').textContent = `${games.length} games available.`;
    if (autoplay && !panel.hidden) watchBoard();
    else if (!panel.hidden) tv('game').focus();
  }
  if (previousRound?.round === round) showGames(previousRound.games);
  else load(`round/${round}.pgn`, pgn => showGames(readGames(pgn)), () => loadRound(autoplay));
}

function watchBoard() {
  if (!tv('game').value) {
    const live = games.findIndex(game => game.tags.Result === '*');
    tv('game').value = String(live < 0 ? 0 : live);
  }
  if (tv('position').hidden) tv('game').onchange();
  if (tv('position').hidden) return;
  if (!tv('follow').hidden) {
    if (!following) tv('follow').click();
  } else if (!playback && moves.length) {
    tv('play').click();
  } else if (!moves.length) {
    tv('status').textContent = 'No moves recorded. Choose another game.';
  }
  tv('board').scrollIntoView({ block: 'center' });
}

// chess.js assumes standard rook and king files. For a published Chess960
// castle, move both pieces to the prescribed destination files before resuming.
function freestyleMoves(chess, notation) {
  const san = notation.split(/\r?\n\r?\n/).slice(1).join(' ')
    .replace(/\d+\.+|\$\d+/g, ' ').trim().split(/\s+/);
  const history = [];
  for (const token of san) {
    if (!token || ['*', '1-0', '0-1', '1/2-1/2'].includes(token)) break;
    if (!/^O-O(-O)?[+#]?[!?]*$/.test(token)) {
      history.push(chess.move(token));
      continue;
    }
    const before = chess.fen();
    const color = chess.turn();
    const rank = color === 'w' ? '1' : '8';
    const row = chess.board()[color === 'w' ? 7 : 0];
    const king = row.findIndex(p => p?.type === 'k' && p.color === color);
    const long = token.startsWith('O-O-O');
    const rook = row.findIndex((p, i) => p?.type === 'r' && p.color === color && (long ? i < king : i > king));
    if (king < 0 || rook < 0) throw new Error('Missing castling pieces');
    const from = 'abcdefgh'[king] + rank;
    const to = (long ? 'c' : 'g') + rank;
    chess.remove(from);
    chess.remove('abcdefgh'[rook] + rank);
    chess.put({ type: 'k', color }, to);
    chess.put({ type: 'r', color }, (long ? 'd' : 'f') + rank);
    const fields = before.split(' ');
    chess.load(`${chess.fen().split(' ')[0]} ${color === 'w' ? 'b' : 'w'} - - ${Number(fields[4]) + 1} ${Number(fields[5]) + (color === 'b' ? 1 : 0)}`);
    history.push({ before, after: chess.fen(), from, to, color, san: token });
  }
  return history;
}

function showGame(game, latest) {
  const chess = new Chess();
  try {
    // The feed can contain consecutive clock and evaluation comments.
    const notation = game.part.replace(/\{[^}]*\}/g, ' ');
    if (game.tags.Variant === 'Chess960') {
      chess.load(game.tags.FEN.replace(/^(\S+ [wb]) \S+/, '$1 -'));
      moves = freestyleMoves(chess, notation);
    } else {
      chess.loadPgn(notation);
      moves = chess.history({ verbose: true });
    }
  } catch (error) {
    console.error('Cannot replay broadcast notation:', error);
    throw new Error(`Unsupported or invalid ${game.tags.Variant || 'chess'} notation. Choose another game.`);
  }
  const { tags } = game;
  const finished = tags.Result && tags.Result !== '*';
  for (const color of ['White', 'Black']) {
    const card = tv(color.toLowerCase());
    const name = document.createElement('span');
    name.textContent = tags[color];
    const rating = document.createElement('small');
    rating.textContent = tags[color + 'Elo'] || '';
    rating.hidden = !rating.textContent;
    card.replaceChildren(color, name, rating);
  }
  tv('timeline').max = moves.length;
  tv('timeline').disabled = !moves.length;
  tv('position').hidden = false;
  tv('follow').hidden = !!finished;
  tv('play').disabled = !moves.length;
  if (finished) stopFollowing();
  tv('status').textContent = finished ? `Final result: ${tags.Result}` :
    following ? 'Following the broadcast · updates every 30 seconds' : 'Game not marked finished.';
  tv('notation').replaceChildren(...moves.map((move, i) => {
    const button = document.createElement('button');
    button.textContent = `${move.before.split(' ')[5]}${move.color === 'w' ? '.' : '…'} ${move.san}`;
    button.onclick = () => seek(i + 1);
    return button;
  }));
  draw(latest ? moves.length : 0, chess.fen());
}

tv('game').onchange = () => {
  resetViewer();
  if (!tv('game').value) return;
  try {
    const game = games[Number(tv('game').value)];
    showGame(game, game.tags.Result === '*');
  } catch (error) {
    tv('status').textContent = error.message;
  }
};

function explainMove(move, position) {
  if (!move) return 'Select a move or press Play to see what changes on the board.';
  const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const { from, to, color, san } = move;
  const side = color === 'w' ? 'White' : 'Black';
  const opponent = color === 'w' ? 'b' : 'w';
  const before = new Chess(move.before);
  const piece = names[position.get(to).type];
  const effects = [];
  if (position.isCheckmate()) return `${side} plays ${san}. Checkmate! The opposing king is in check and no legal move can save it.`;
  if (before.isCheck()) effects.push('This gets the king out of check.');
  if (position.isCheck()) effects.push('The opposing king is in check, so the next move must deal with it.');
  if (san.startsWith('O-O')) {
    effects.push('Castling moves the king and rook together, bringing the rook toward the center.');
  } else {
    if (move.captured) effects.push(`This captures the opposing ${names[move.captured]}${move.flags.includes('e') ? ' en passant' : ''}.`);
    if (move.promotion) effects.push(`The pawn becomes a ${piece}.`);
    const center = ['d4', 'e4', 'd5', 'e5'];
    const gains = [];
    const guards = [];
    const targets = [];
    for (const [i, occupant] of position.board().flat().entries()) {
      const square = 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));
      if (!position.attackers(square, color).includes(to) || before.attackers(square, color).includes(from)) continue;
      if (occupant && occupant.type !== 'k') {
        if (occupant.color === opponent) targets.push(occupant);
        else if (position.isAttacked(square, opponent)) guards.push(occupant);
      }
      if (!occupant) gains.push(square);
    }
    const describe = p => `${names[p.type]} on ${p.square}`;
    if (targets.length) {
      effects.push(`The ${piece} now attacks the ${targets.slice(0, 2).map(describe).join(' and the ')}.`);
    }
    if (guards.length) effects.push(`The ${piece} adds protection to the threatened ${describe(guards[0])}.`);
    const central = gains.filter(square => center.includes(square));
    if (central.length) effects.push(`The ${piece} helps control the center by covering ${central.join(' and ')}.`);
    if (move.piece === 'p' && center.includes(to)) effects.push(`The pawn claims space in the center on ${to}.`);
    if (!effects.length && before.isAttacked(from, opponent) && !position.isAttacked(to, opponent)) {
      effects.push(`The ${piece} leaves an attacked square for one the opponent does not attack.`);
    }
    if (!effects.length && gains.length) effects.push(`The ${piece} now covers ${gains.slice(0, 2).join(' and ')}.`);
  }
  if (!effects.length) return `${side} moves the ${piece} from ${from} to ${to}. No clear tactical reason stands out from this move alone.`;
  return `${side} plays ${san}. ${effects.slice(0, 2).join(' ')}`;
}

function draw(index, emptyFen) {
  ply = index;
  const last = moves[ply - 1];
  const fen = last?.after || moves[0]?.before || emptyFen;
  const board = tv('board');
  const glyph = { p: '♟︎', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
  board.replaceChildren();
  const position = new Chess(fen);
  tv('reason').textContent = explainMove(last, position);
  for (const [i, piece] of position.board().flat().entries()) {
    const square = document.createElement('span');
    const name = 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));
    square.className = (Math.floor(i / 8) + i) % 2 ? 'tv-dark' : 'tv-light';
    if (name === last?.from || name === last?.to) square.classList.add('tv-highlight');
    if (piece) {
      square.textContent = glyph[piece.type];
      if (piece.color === 'w') square.classList.add('tv-white');
    }
    board.append(square);
  }
  const progress = `${ply} / ${moves.length} · ${last?.san || 'Starting position'}`;
  board.setAttribute('aria-label', `Chessboard: ${progress}`);
  tv('progress').textContent = progress;
  tv('timeline').value = ply;
  tv('timeline').setAttribute('aria-valuetext', progress);
  tv('first').disabled = tv('prev').disabled = !ply;
  tv('next').disabled = tv('last').disabled = ply === moves.length;
  const list = tv('notation');
  list.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const selected = list.children[ply - 1];
  selected?.setAttribute('aria-current', 'step');
  list.scrollTop = selected ? selected.offsetTop - list.clientHeight / 2 : 0;
  if (ply === moves.length) pause();
}

function seek(index) {
  pause();
  if (following) {
    request?.abort();
    stopFollowing();
    tv('status').textContent = 'Live updates paused.';
  }
  draw(index);
}
tv('timeline').oninput = () => seek(tv('timeline').valueAsNumber);
tv('first').onclick = () => seek(0);
tv('prev').onclick = () => seek(ply - 1);
tv('next').onclick = () => seek(ply + 1);
tv('last').onclick = () => seek(moves.length);
tv('play').onclick = () => {
  if (playback) return pause();
  seek(ply === moves.length ? 0 : ply);
  tv('play').textContent = 'Pause';
  playback = setInterval(() => draw(ply + 1), 1100);
};

function updateLive() {
  const game = games[Number(tv('game').value)];
  load(`round/${tv('round').value}.pgn`, pgn => {
    const next = readGames(pgn).find(g => g.key === game.key);
    if (!next) throw new Error('The selected board is no longer listed.');
    showGame(next, true);
    games[Number(tv('game').value)] = next;
    if (following) refresh = setTimeout(updateLive, 30000);
  }, tv('follow').onclick);
}
tv('follow').onclick = () => {
  if (following) return seek(ply);
  pause();
  following = true;
  tv('follow').textContent = 'Stop following';
  updateLive();
};

const panel = directory.closest('.view, #watch');
new MutationObserver(() => {
  if (panel.hidden && (following || playback)) seek(ply);
}).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
