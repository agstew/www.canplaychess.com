// December 2026 schedule. Each row is a start day, event and optional featured players.
const schedule = [
  [1, '52nd Indian National Women’s Chess Championship 2026', 'Rakshitta · Padmini · Sarayu · Gupta'],
  [1, 'TCEC GPU Competition 1'],
  [1, '2026 Chinese Chess League Division A', 'Ding · Tabatabaei · Wang · Murzin · Lei · Tan'],
  [1, '5th International President Cup Uzbekistan 2026', 'Aravindh · Svane F · Hakobyan · Korobov · Bacrot'],
  [1, 'Bangladesh Premier Division Chess League 2026', 'Daneshvar · Ahmadzada · Krasenkow · Savchenko'],
  [1, 'Kazakhstan Chess Cup 2026 — Finals', 'Martirosyan · Esipenko · Sarana · Karthikeyan'],
  [1, '63rd Indian National Chess Championship 2026', 'Iniyan · Adhiban · Ganguly · Ghosh'],
  [1, 'Campionato Italiano 2026 (Italian Championship)'],
  [1, 'FINAL DEPARTAMENTAL RIONEGRO ANT. 2026'],
  [1, 'XXIII Gran Hotel Bali Festival 2026', 'Pranav Anand · Kamsky · Gurevich'],
  [1, 'Funchal Chess Open 2026', 'Demchenko · Peng · Laurent-Paoli · Narayanan S.L.'],
  [1, 'Campeonato da Cidade de Bauru 2026'],
  [2, 'Shymkent Open 2026'],
  [2, 'FIDE World Chess Championship 2026', 'Gukesh Dommaraju vs Javokhir Sindarov'],
  [2, '101 Final Campeonato Argentino Superior (Argentine Championship)', 'Flores · Oro · Mareco · Perez Ponsa'],
  [3, 'Premier Bet Rwabushenyi Memorial 2026'],
  [3, 'V Copa Campo Mourão de Xadrez'],
  [3, 'XXII Festival Sudamericano de la Juventud'],
  [4, '110th Annual Edward Lasker Memorial and Marshall Chess Club Championship'],
  [4, "Kazakhstan Children's Chess Cup Final 2026"],
  [4, '2026 Box Hill Open'],
  [4, '8th Yerevan Open Tournament'],
  [4, '2026 Türkiye Satranç Şampiyonası (Turkish Championship)'],
  [4, 'XXII Juegos Deportivos Nacionales Juveniles Venezuela 2026'],
  [4, 'MEGA BIG NORMS WARSAW WINTER ‘26'],
  [4, 'IRT CLÁSSICO LIGA DO ENXADRISTA – CTC SMEL CATANDUVA-SP'],
  [4, 'KARPOSH SKOPJE OPEN 2026 A - BALKAN CHAMPIONSHIP'],
  [4, 'IRT COAHUILA 2026'],
  [5, 'Penang Closed Chess Tournament 2026'],
  [5, 'XV TORNEO "A RITMO LENTO-VILLA DE LA ZUBIA"'],
  [5, 'IV Torneo Internacional Vega De San Mateo'],
  [5, '10th National Games, Nepal'],
  [5, 'XXIV Turniej szachów szybkich Markach'],
  [5, 'London Chess Classic 2026', 'Carlsen · Giri · Abdusattorov · Aronian · Niemann · Vachier-Lagrave · Nihal'],
  [5, 'Hungarian Superleague 2026/27'],
  [5, 'Campeonatos Argentinos Amateur 2026'],
  [5, 'Checkmate Festival Genova - II Edizione'],
  [5, 'European Rapid & Blitz Chess & Fischer Random Championships 2026', 'Jobava · Dardha · Mamedov · Lazavik · Santos Latasa · Sargsyan · Ivanchuk · Grandelius'],
  [5, '6º Torneo internazionale Hotel Donatello Imola'],
  [5, '1er Torneo FIDE Abierto Campeche 2026'],
  [5, 'Campeonato Nacional por Equipos Modalidad Standard 2026'],
  [5, 'Final Argentina de Ajedrez Blitz La Plata, Buenos Aires'],
  [5, '92o Campeonato Brasileiro Absoluto de Xadrez - Final'],
  [6, 'Late Supriya Chandrashekhar Joshi Memorial Open Chess Tournament 2026'],
  [6, 'Harry Nelson Pillsbury Memorial 2026'],
  [6, '7º Festival Internazionale Roma Città Aperta', 'Petriashvili · Deuer · Martinovici'],
  [6, 'IRT Standar "COPA CENTRO ESPAÑOL"'],
  [7, 'Vienna Advent Open', 'Stanec · Leisch · Balinov'],
  [7, 'Lag dm 2026'],
  [7, 'Final Argentina de Ajedrez Rápido'],
  [8, 'Rudar Round-Robin Events 2026'],
  [8, 'Næstved Høst EMT 2026', 'FM Strange · IM Hagen · CM Lindholdt · FM Olsen'],
  [9, 'Ukrainian Chess Championship 2026'],
  [9, 'Tyresö SK KM 2026'],
  [10, '1st International Aral Chess'],
  [10, '2.Crikvenica Open 2026-advent chess festival', 'GM Peng Li Min · GM Bogdanov Egor · IM Larkin Vladislav · IM Plenča Jadranko'],
  [11, '2026 Australian University Chess League'],
  [11, '55th Indian National Junior Championship 2026'],
  [11, 'sachy.cz Extraliga 2026/27', 'Van Foreest · Nihal · Eljanov · Wojtaszek'],
  [11, 'Reserve Bank Of India West Zone Sports Meet 2026'],
  [11, 'FIDE Freestyle Chess World Championship 2027 - Qualifiers', 'Duda · Nepomniachtchi · Niemann · Yakubboev'],
  [11, 'CD Porto 2026-27'],
  [11, '2026 Halifax Christmas Chess Festival - Open Championship'],
  [12, '“2026年辽宁国际棋牌文化节”辽宁国际象棋公开赛'],
  [12, 'Carla Lopez Pichay International Chess Championship', 'IM Garcia Jan Emmanuel · IM Bersamina Paulo · IM Concio Michael Jr. · GM Quizon Daniel'],
  [12, 'Bihar State Rating Chess Championship - 2026'],
  [12, 'Australasian Masters 2026'],
  [12, "87th Armenian Men's Championship (1st League)"],
  [12, 'Dutch Meesterklasse 2026-2027'],
  [12, 'Friðriksmót Landsbankans – Íslandsmótið í hraðskák 2026'],
  [12, 'Estonian Chess Championship 2026'],
  [12, 'Oberliga Baden-Württemberg 2026/27'],
  [12, 'German 2nd Bundesliga North'],
  [12, 'ЈУНИОРСКА ЛИГА СРБИЈЕ ЗА 2026'],
  [12, 'Sunway Sitges 2026', 'Jacobson · Moussard · Lagarde · Vetoshko · Gavrilescu'],
  [12, 'Campeonato de Liga por Equipos de Madrid 2026/2027 - División de Honor'],
  [12, '2026 US National Grade Championships'],
  [12, 'II Torneo Ing. Ricardo Charpentier García In Memorian 2026'],
  [13, 'Open Santa Lucia under 1800'],
  [13, 'FIDE World Rapid and Blitz U7-U17 Chess Championships 2026'],
  [13, 'XI Campeonato Iberoamericano 2026'],
  [13, 'Magistral Szmetan-Giardelli 2026', 'Tari · Cheparinov · Granda · Shirov · Oro · Flores'],
  [13, 'Hyper Challenge Chess Championships 2026', '[GMAHCF] [VII HCC] patchwork-ach225 · [VIII HCC] Janeczek5 · [AHCF] [IX HCC] koperek_1233 · [AHCF] [X HCC] gryzbartkiem250'],
  [13, 'COPA MERCOSUR 2026'],
  [14, '18th Penang Heritage City International Chess Open 2026'],
  [14, 'Държавно Индивидуално Първенство за Мъже (Bulgarian Chess Championship 2026)', 'Georgiev · Dimitrov · Nikolov · Spasov'],
  [14, 'Riga Christmas Chess Festival 2026'],
  [14, 'II. FORINTOS GYŐZŐ MEMORIAL TOURNAMENT'],
  [14, 'bonabanco Wroclaw Chess Festival 2026', 'Maurizzi · Malek · Gumularz · Aditya'],
  [15, 'XXI Campeonato Sudamericano de Ajedrez Sub-20', 'IM Marrujo · Paris · FM Caceres · FM De Siqueira'],
  [17, 'Karen Asrian Memorial Rapid Chess Championship (Final)'],
  [17, 'Bangladesh 1st Division Chess League 2026'],
  [17, 'Velmistrovský šachový festival 2026', 'David Navara · Václav Finěk'],
  [17, '4th International Chess Tournament Dubrovnik Advent 2026'],
  [17, 'Campeonato Nacional Senior FECODAZ 80 años 2026'],
  [17, 'TCEC Leagues Season 30'],
  [17, 'Tunisian Youth Chess Championship 2027'],
  [17, 'Torneio Nacional de Mestres 2026'],
  [18, 'Türkiye Hızlı ve Yıldırım Satranç Şampiyonası 2026'],
  [18, 'German Chess Amateur Championship 2026/2027 - Bonn (DSAM)'],
  [18, 'I Open Internacional Ciudad de Almeria'],
  [18, '2º Memorial "Dario Cecaro"', "Lettieri Giuseppe · Brunetti Alessandro · D'auria Giuseppe"],
  [18, '33º Festival Internazionale di Scacchi GH', 'AGlek · Zimina · Petcu'],
  [18, 'Cabo Verde - X Campeonato Nacional Individual Absoluto'],
  [18, '2026 North American Junior Championship'],
  [18, 'Charlotte Winter 2026 GM Norm Invitational'],
  [19, '4th SCC Standard Tournament'],
  [19, '2026 Marshall Monthly U2400'],
  [19, 'Slovenská šachová extraliga 2026/2027 (Slovak League)'],
  [19, 'Czech Blitz Championship 2026'],
  [19, 'I Torneo Ajedrez Freestyle Toledo'],
  [19, 'Vugar Gashimov Memorial 2026', 'Niemann · Sadhwani · Suleymanli · Tabatabaei · Muradli · Erdogmus'],
  [19, 'IRT Centro Comercial AV. Chile 2026'],
  [19, 'Attica Chess Tournament 2026'],
  [19, 'Chessfestival Groningen 2026', 'Van Foreest L · Sethuraman · Beerdsen · Putnam · Grover · Vignesh · Hamitevici'],
  [26, 'V Festival de Navidad Diagonal Alcorcón'],
  [26, 'FIDE World Rapid & Blitz Championship 2026'],
  [26, '8th U1800 Christmas Standard Tournament 2026, by SOXalandriou (Group A)'],
  [26, 'Basel Xmas Festival 2026', 'Raja Rithvik · Vignesh · Nikhil · Riff'],
  [27, '11th Corinth Open Tournament 2026'],
  [27, 'XLV Memoriał Szachowy Ludwika Zamenhofa 2026', 'Kazakouski · Klimkowski · Licznerski']
];

const calendar = document.getElementById('broadcast-calendar');
const grid = calendar.querySelector('.calendar-days');
const search = calendar.querySelector('input');
const list = calendar.querySelector('ol');
const status = calendar.querySelector('[role="status"]');
const reset = calendar.querySelector('#calendar-all');
const todayButton = calendar.querySelector('#calendar-today');
let today;
let midnightTimer;
let selected = null;

for (let day = 1; day <= 31; day++) {
  const button = document.createElement('button');
  button.type = 'button';
  button.append(String(day), document.createElement('small'));
  button.onclick = () => {
    selected = selected === day ? null : day;
    render();
  };
  grid.append(button);
}

function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function countLabel(count) {
  return `${count} event${count === 1 ? '' : 's'}`;
}

function render() {
  const query = normalize(search.value.trim());
  const matches = schedule.filter(([, title, players = '']) => normalize(`${title} ${players}`).includes(query));
  const counts = Array(32).fill(0);
  for (const [day] of matches) counts[day]++;
  grid.querySelectorAll('button').forEach((button, index) => {
    const day = index + 1;
    button.disabled = counts[day] === 0 && day !== today;
    if (day === today) button.setAttribute('aria-current', 'date');
    else button.removeAttribute('aria-current');
    button.lastChild.textContent = counts[day] || '';
    button.setAttribute('aria-pressed', String(day === selected));
    button.setAttribute('aria-label', `December ${day}, ${countLabel(counts[day])}`);
  });
  const visible = matches.filter(([day]) => !selected || day === selected);
  reset.disabled = !selected && !search.value;
  const dateLabel = selected ? `${selected === today ? 'Today · ' : ''}Dec ${selected}` : 'December';
  status.textContent = visible.length ? `${dateLabel} · ${countLabel(visible.length)}`
    : query ? 'No matches. Try another name.' : `${dateLabel} · No events scheduled`;
  list.replaceChildren();
  for (const [day, title, players] of visible) {
    const item = document.createElement('li');
    const date = document.createElement('time');
    date.dateTime = `2026-12-${String(day).padStart(2, '0')}`;
    date.textContent = `Dec ${day}`;
    const info = document.createElement('div');
    info.textContent = title;
    if (players) {
      const names = document.createElement('small');
      names.textContent = players;
      info.append(names);
    }
    item.append(date, info);
    list.append(item);
  }
  list.scrollTop = 0;
}

search.oninput = () => {
  selected = null;
  render();
};
reset.onclick = () => {
  search.value = '';
  selected = null;
  render();
  search.focus();
};

function showToday() {
  search.value = '';
  selected = today;
  render();
}

function refreshDate() {
  const now = new Date();
  const day = now.getFullYear() === 2026 && now.getMonth() === 11 ? now.getDate() : null;
  if (day !== today) {
    today = day;
    todayButton.hidden = today === null;
    showToday();
  }
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  clearTimeout(midnightTimer);
  midnightTimer = setTimeout(refreshDate, midnight - now);
}

todayButton.onclick = showToday;
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshDate();
});
refreshDate();
