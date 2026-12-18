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
  <a href="https://lichess.org/broadcast" target="_blank" rel="noopener noreferrer">Browse live broadcasts ↗</a>
  <p>Choose an event to replay games by round. Boards open on Lichess in a new tab.</p>
  <input type="search" aria-label="Search tournament replays" placeholder="Search events or years">
  <p role="status"></p>`;
const search = directory.querySelector('input');
const status = directory.querySelector('[role="status"]');
for (const [category, events] of Object.entries(groups)) {
  const group = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = `${category} (${events.length})`;
  const grid = document.createElement('div');
  for (const [name, path] of events) {
    const link = document.createElement('a');
    link.href = `https://lichess.org/broadcast/${path}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = `📺 ${name} ↗`;
    grid.append(link);
  }
  group.append(summary, grid);
  directory.append(group);
}

function filterEvents() {
  const query = search.value.trim().toLowerCase().replaceAll("'", '’');
  let total = 0;
  for (const group of directory.querySelectorAll('details')) {
    let matches = 0;
    for (const link of group.querySelectorAll('a')) {
      link.hidden = !link.textContent.toLowerCase().includes(query);
      if (!link.hidden) matches++;
    }
    group.hidden = !matches;
    group.open = query ? !!matches : group === directory.querySelector('details');
    total += matches;
  }
  status.textContent = total ? `${total} ${total === 1 ? 'event' : 'events'}` : 'No matches. Try another name or year.';
}
search.addEventListener('input', filterEvents);
filterEvents();
