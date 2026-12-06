import { Chess } from './vendor/chess.js';

// =========================================================
// www.canplaychess.com Frontend UI (Backend-Driven Play Arena)
// =========================================================

const TOKEN_KEY = 'canplaychess_jwt_token';

// Crisp, high-contrast SVG chess pieces (bright white with bold dark outline for White; deep charcoal with crisp rim for Black)
const PIECE_SVGS = {
  wP: `<svg viewBox="0 0 45 45"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="#ffffff" stroke="#0b1120" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  wR: `<svg viewBox="0 0 45 45"><g fill="#ffffff" stroke="#0b1120" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z"/><path d="M34 14l-3 3H14l-3-3"/><path d="M14 17h17v12.5H14z"/><path d="M14 29.5l-1.5 2.5h20l-1.5-2.5z"/></g></svg>`,
  wN: `<svg viewBox="0 0 45 45"><g fill="#ffffff" stroke="#0b1120" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><circle cx="15.5" cy="14.5" r="1.4" fill="#0b1120"/></g></svg>`,
  wB: `<svg viewBox="0 0 45 45"><g fill="#ffffff" stroke="#0b1120" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.3"/><path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" stroke="#0b1120" stroke-width="1.8"/></g></svg>`,
  wQ: `<svg viewBox="0 0 45 45"><g fill="#ffffff" stroke="#0b1120" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM24.5 7.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM41 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM16 8.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM33 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0z"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke="#0b1120" stroke-width="1.8"/></g></svg>`,
  wK: `<svg viewBox="0 0 45 45"><g fill="#ffffff" stroke="#0b1120" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/><path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0" fill="none" stroke="#0b1120" stroke-width="1.8"/></g></svg>`,
  bP: `<svg viewBox="0 0 45 45"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="#1e242b" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  bR: `<svg viewBox="0 0 45 45"><g fill="#1e242b" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12.5 32l1.5-2.5h17l1.5 2.5h-20zM12 36v-4h21v4H12z"/><path d="M14 29.5v-13h17v13H14z"/><path d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z"/></g></svg>`,
  bN: `<svg viewBox="0 0 45 45"><g fill="#1e242b" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><circle cx="15.5" cy="14.5" r="1" fill="#f8fafc"/></g></svg>`,
  bB: `<svg viewBox="0 0 45 45"><g fill="#1e242b" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.2"/></g></svg>`,
  bQ: `<svg viewBox="0 0 45 45"><g fill="#1e242b" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2"/><circle cx="14" cy="9" r="2"/><circle cx="22.5" cy="8" r="2"/><circle cx="31" cy="9" r="2"/><circle cx="39" cy="12" r="2"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/></g></svg>`,
  bK: `<svg viewBox="0 0 45 45"><g fill="#1e242b" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/></g></svg>`
};

// Pre-rendered SVG Image cache for HTML5 Canvas FIDE TV Broadcast Player so both White & Black pieces render crisply
const CANVAS_PIECE_IMAGES = {};
if (typeof Image !== 'undefined') {
  Object.entries(PIECE_SVGS).forEach(([key, svgMarkup]) => {
    const img = new Image();
    const fullSvg = svgMarkup.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" ');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(fullSvg);
    CANVAS_PIECE_IMAGES[key] = img;
  });
}

// Application State (Play Arena state is authoritative on the Backend)
const state = {
  token: localStorage.getItem(TOKEN_KEY) || null,
  user: null,
  socket: null,

  mode: 'ai', // 'ai' | 'local' | 'online'
  arenaGameId: null,
  arenaGame: null,
  chess: new Chess(), // mirrors backend FEN for display

  boardOrientation: 'w',
  playerColor: 'w',
  aiDifficulty: 5,
  aiThinking: false,

  selectedSquare: null,
  legalMovesFromSelected: [],
  lastMove: null,
  pendingPromotion: null,

  // Online Room State
  onlineRoomId: null,
  onlineStatus: 'idle',

  // Clocks (seconds)
  timeControl: '10|0',
  initialSeconds: 600,
  incrementSeconds: 0,
  whiteTime: 600,
  blackTime: 600,
  clockInterval: null
};

// =========================================================
// API & Session Helpers (With Standalone Static Fallback for GitHub Pages)
// =========================================================

const STATIC_FALLBACK_STATE = {
  users: [
    { id: 'u_seed_1', username: 'Magnus_CPC', email: 'magnus@canplaychess.com', rating: 2831, fideId: '1503014', fideVerified: true, fideTitle: 'GM (Grandmaster)', plan: 'free_ads', planName: 'Free (With Ads)', hasAds: true, wins: 24, draws: 5, losses: 3, gamesPlayed: 32 },
    { id: 'u_seed_2', username: 'Hikaru_Blitz', email: 'hikaru@canplaychess.com', rating: 2802, fideId: '2016192', fideVerified: true, fideTitle: 'GM (Grandmaster)', plan: 'free_ads', planName: 'Free (With Ads)', hasAds: true, wins: 19, draws: 2, losses: 5, gamesPlayed: 26 },
    { id: 'u_seed_3', username: 'Judit_Tactics', email: 'judit@canplaychess.com', rating: 2735, fideId: '700070', fideVerified: true, fideTitle: 'GM (Grandmaster)', plan: 'free_ads', planName: 'Free (With Ads)', hasAds: true, wins: 15, draws: 4, losses: 4, gamesPlayed: 23 },
    { id: 'u_seed_4', username: 'agstew1@gmail.com', email: 'agstew1@gmail.com', rating: 1400, fideId: 'FIDE-STD', fideVerified: true, fideTitle: 'FIDE Rated Player', plan: 'free_ads', planName: 'Free (With Ads)', hasAds: true, wins: 0, draws: 0, losses: 0, gamesPlayed: 0 }
  ],
  challenges: [],
  tournaments: [
    { id: 'fide_candidates_2026', name: 'FIDE Candidates Championship 2026', category: 'FIDE World Cycle — Classical (90+30)', format: '8-Player Double Round-Robin', minElo: 2750, prizePool: '$500,000', status: 'Open for Registration', rounds: 14, participants: ['Magnus_CPC', 'Hikaru_Blitz', 'Judit_Tactics'] },
    { id: 'fide_grand_swiss_2026', name: 'FIDE Grand Swiss Open', category: 'FIDE Rated — Swiss System (10+5)', format: '11-Round FIDE Swiss', minElo: 2000, prizePool: '$250,000', status: 'Live Now', rounds: 11, participants: ['Magnus_CPC', 'Hikaru_Blitz'] },
    { id: 'fide_world_rapid_blitz_2026', name: 'FIDE World Rapid & Blitz Championship', category: 'FIDE Official — Rapid & Blitz (3+2)', format: '21-Round Swiss Arena', minElo: 1500, prizePool: '$350,000', status: 'Open for Registration', rounds: 21, participants: ['Magnus_CPC', 'Judit_Tactics'] },
    { id: 'fide_world_cup_knockout', name: 'FIDE World Cup 3000 Super GM Knockout', category: 'FIDE Super GM — Classical + Tiebreaks', format: 'Single-Elimination Bracket', minElo: 2800, prizePool: '$1,000,000', status: 'Open for Registration', rounds: 7, participants: ['Magnus_CPC'] }
  ],
  matches: [],
  emails: [],
  adsense: { enabled: true, publisherId: 'ca-pub-1056282271', adSlotId: 'AW-1056282271' },
  arenaChess: new Chess()
};

function handleStaticFallback(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};

  if (url === '/api/leaderboard') {
    return { leaderboard: STATIC_FALLBACK_STATE.users.map((u, i) => ({ ...u, rank: i + 1 })) };
  }
  if (url === '/api/adsense') {
    return { adsense: STATIC_FALLBACK_STATE.adsense };
  }
  if (url === '/api/auth/login' || url === '/api/auth/register') {
    const uname = body.username || body.identifier || 'Magnus_CPC';
    const user = {
      id: 'u_static_1',
      username: uname,
      email: body.email || 'agstew1@gmail.com',
      rating: uname.toLowerCase().includes('magnus') ? 2831 : 1200,
      fideVerified: Boolean(body.fideId || uname.toLowerCase().includes('magnus')),
      fideId: body.fideId || (uname.toLowerCase().includes('magnus') ? '1503014' : null),
      fideTitle: uname.toLowerCase().includes('magnus') ? 'GM (Grandmaster)' : 'Unrated (FIDE)',
      plan: body.plan || 'free_ads',
      planName: body.plan && body.plan.startsWith('noads') ? 'No-Ads VIP' : 'Free (With Ads)',
      hasAds: !(body.plan && body.plan.startsWith('noads')),
      wins: 24, draws: 5, losses: 3
    };
    return { token: 'static_jwt_token', user, message: `Signed in as ${user.username}` };
  }
  if (url === '/api/auth/me') {
    return { user: state.user || STATIC_FALLBACK_STATE.users[0] };
  }
  if (url === '/api/challenges' && method === 'GET') {
    return { challenges: STATIC_FALLBACK_STATE.challenges };
  }
  if (url === '/api/challenges' && method === 'POST') {
    const ch = {
      id: 'ch_' + Date.now(),
      username: body.customName || 'Allen Stewart',
      email: body.customEmail || 'agstew1@gmail.com',
      rating: Number(body.customRating) || 1200,
      colorPref: body.colorPref || 'w',
      boardTheme: body.boardTheme || 'classic',
      timeControl: body.timeControl || '10|0',
      timeLabel: body.timeLabel || '10 min'
    };
    STATIC_FALLBACK_STATE.challenges.unshift(ch);
    return { message: `${ch.username} (${ch.email}) posted an open game challenge!`, challenge: ch, challenges: STATIC_FALLBACK_STATE.challenges };
  }
  if (url.startsWith('/api/challenges/') && method === 'DELETE') {
    const id = url.split('/').pop();
    STATIC_FALLBACK_STATE.challenges = STATIC_FALLBACK_STATE.challenges.filter((c) => c.id !== id);
    return { message: 'Deleted game seek', challenges: STATIC_FALLBACK_STATE.challenges };
  }
  if (url === '/api/arena/start' || url === '/api/challenges/accept') {
    STATIC_FALLBACK_STATE.arenaChess = new Chess();
    const c = STATIC_FALLBACK_STATE.arenaChess;
    return {
      message: 'Game started!',
      boardTheme: 'classic',
      game: {
        gameId: 'arena_static',
        mode: 'ai',
        playerColor: 'w',
        initialSeconds: 600,
        incrementSeconds: 0,
        fen: c.fen(),
        pgn: c.pgn(),
        turn: c.turn(),
        inCheck: c.inCheck(),
        isGameOver: c.isGameOver(),
        history: c.history(),
        legalMoves: c.moves({ verbose: true })
      }
    };
  }
  if (url === '/api/arena/move') {
    const c = STATIC_FALLBACK_STATE.arenaChess;
    const playerMove = c.move({ from: body.from, to: body.to, promotion: body.promotion || 'q' });
    let aiMove = null;
    if (!c.isGameOver()) {
      const moves = c.moves({ verbose: true });
      if (moves.length > 0) aiMove = c.move(moves[0]);
    }
    return {
      playerMove,
      aiMove,
      game: {
        gameId: 'arena_static',
        mode: 'ai',
        playerColor: 'w',
        fen: c.fen(),
        pgn: c.pgn(),
        turn: c.turn(),
        inCheck: c.inCheck(),
        isGameOver: c.isGameOver(),
        history: c.history(),
        legalMoves: c.moves({ verbose: true }),
        lastMove: (aiMove || playerMove) ? { from: (aiMove || playerMove).from, to: (aiMove || playerMove).to } : null
      }
    };
  }
  if (url === '/api/tournaments') {
    return { tournaments: STATIC_FALLBACK_STATE.tournaments };
  }
  if (url === '/api/matches') {
    return { matches: STATIC_FALLBACK_STATE.matches };
  }
  if (url === '/api/admin/overview') {
    return {
      stats: { totalUsers: STATIC_FALLBACK_STATE.users.length, openSeeksCount: STATIC_FALLBACK_STATE.challenges.length, totalMatches: 0, emailsSentCount: STATIC_FALLBACK_STATE.emails.length },
      adsense: STATIC_FALLBACK_STATE.adsense,
      users: STATIC_FALLBACK_STATE.users,
      emails: STATIC_FALLBACK_STATE.emails
    };
  }
  return { status: 'ok', site: 'www.canplaychess.com', endpoints: [] };
}

const RAILWAY_BACKEND_URL = 'https://canplaychesscom-production.up.railway.app';

async function apiFetch(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  // If served from a static host or custom domain where local /api returns 403/404/non-JSON,
  // automatically proxy /api requests to the live Railway backend before falling back to local static state.
  const isRailwayOrigin =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('railway.app') || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const candidateUrls = isRailwayOrigin ? [url] : [url, `${RAILWAY_BACKEND_URL}${url}`];

  let lastError = null;
  for (const targetUrl of candidateUrls) {
    try {
      const response = await fetch(targetUrl, { ...options, headers });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        continue;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `Request failed (${response.status})`);
      }
      return data;
    } catch (err) {
      lastError = err;
      if (
        err.message &&
        !err.message.includes('Failed to fetch') &&
        !err.message.includes('NetworkError') &&
        !err.message.includes('403') &&
        !err.message.includes('404') &&
        !err.message.includes('405')
      ) {
        throw err;
      }
    }
  }
  return handleStaticFallback(url, options);
}

function showBoardAfterPlayerMatched(matched) {
  const setupGrid = document.getElementById('arenaSetupGrid');
  const boardWrapper = document.getElementById('activeBoardWrapper');
  const boardFrame = document.getElementById('activeBoardFrame');
  if (setupGrid) setupGrid.classList.toggle('hidden', matched);
  if (boardWrapper) boardWrapper.classList.toggle('hidden', !matched);
  if (boardFrame) boardFrame.classList.toggle('hidden', !matched);
  if (matched) {
    setTimeout(() => {
      const boardEl = document.getElementById('chessboard');
      if (boardEl) {
        boardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
  }
}

function setSession(token, user) {
  state.token = token;
  state.user = user;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
  updateAuthUI();
  if (token) {
    connectSocket();
    loadOpenChallenges();
    showBoardAfterPlayerMatched(Boolean(state.arenaGameId));
  } else {
    state.arenaGameId = null;
    state.arenaGame = null;
    showBoardAfterPlayerMatched(false);
    if (state.clockInterval) clearInterval(state.clockInterval);
    if (state.socket) {
      state.socket.disconnect();
      state.socket = null;
    }
  }
}

async function restoreSession() {
  if (!state.token) {
    updateAuthUI();
    return;
  }
  try {
    const data = await apiFetch('/api/auth/me');
    state.user = data.user;
    updateAuthUI();
    connectSocket();
    loadOpenChallenges();
    showBoardAfterPlayerMatched(false);
  } catch (err) {
    setSession(null, null);
  }
}

const ADMIN_USER_SET = new Set([
  'agstew1@gmail.com',
  'allen stewart',
  'allen_stewart',
  'allenstewart',
  'agstew'
]);

function isCurrentUserAdmin(user) {
  if (!user) return false;
  if (user.isAdmin === true) return true;
  const uname = String(user.username || '').trim().toLowerCase();
  const uemail = String(user.email || '').trim().toLowerCase();
  return ADMIN_USER_SET.has(uname) || ADMIN_USER_SET.has(uemail);
}

function updateAuthUI() {
  const authGateScreen = document.getElementById('authGateScreen');
  const authenticatedApp = document.getElementById('authenticatedApp');
  const guestActions = document.getElementById('guestActions');
  const userActions = document.getElementById('userActions');
  const navUsername = document.getElementById('navUsername');
  const navRating = document.getElementById('navRating');
  const onlineAuthNotice = document.getElementById('onlineAuthNotice');
  const onlineLobbyControls = document.getElementById('onlineLobbyControls');
  const historyGuestNotice = document.getElementById('historyGuestNotice');
  const historyTableWrapper = document.getElementById('historyTableWrapper');
  const tabBtnAdmin = document.getElementById('tabBtnAdmin');
  const tabAdminPanel = document.getElementById('tab-admin');

  if (state.user) {
    authGateScreen.classList.add('hidden');
    authenticatedApp.classList.remove('hidden');

    const adminAllowed = isCurrentUserAdmin(state.user);
    if (tabBtnAdmin) {
      tabBtnAdmin.classList.toggle('hidden', !adminAllowed);
    }
    if (!adminAllowed && tabAdminPanel && tabAdminPanel.classList.contains('active')) {
      document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      document.getElementById('tabBtnArena')?.classList.add('active');
      document.getElementById('tab-arena')?.classList.add('active');
    }

    guestActions.classList.add('hidden');
    userActions.classList.remove('hidden');
    if (navUsername) navUsername.textContent = state.user.username;
    if (navRating) navRating.textContent = `${state.user.rating} ELO`;

    const hasAds = state.user.hasAds !== false;
    const planLabel = state.user.planName || (hasAds ? 'Free (With Ads)' : 'No-Ads VIP');
    const planBadgePill = document.getElementById('planBadgePill');
    const currentPlanStatusText = document.getElementById('currentPlanStatusText');
    const adBannerBar = document.getElementById('adBannerBar');

    if (planBadgePill) planBadgePill.textContent = planLabel;
    if (currentPlanStatusText) currentPlanStatusText.textContent = `Current Plan: ${planLabel}`;
    if (adBannerBar) {
      adBannerBar.classList.toggle('hidden', !hasAds);
      if (hasAds) {
        initGoogleAdsenseUnit();
      }
    }

    const fideStatusPill = document.getElementById('fideStatusPill');
    if (fideStatusPill) {
      if (state.user.fideVerified && state.user.fideId) {
        fideStatusPill.textContent = `🏛️ FIDE Rated (#${state.user.fideId} • ${state.user.rating} ELO)`;
      } else {
        fideStatusPill.textContent = `🏛️ Not FIDE Rated (${state.user.rating} ELO)`;
      }
    }

    const fideCertEl = document.getElementById('fideCertificateDisplay');
    const fideCurrentEloInput = document.getElementById('fideCurrentEloInput');
    const challengePlayerRating = document.getElementById('challengePlayerRating');
    const challengePlayerName = document.getElementById('challengePlayerName');
    if (fideCurrentEloInput) {
      fideCurrentEloInput.value = String(state.user.rating);
    }
    if (challengePlayerRating) {
      challengePlayerRating.value = String(state.user.rating);
    }
    if (fideCertEl) {
      if (state.user.fideVerified && state.user.fideId) {
        fideCertEl.textContent = `✅ Verified on Login: FIDE Rated | FIDE ID #${state.user.fideId} | ${state.user.fideTitle || 'FIDE Rated'} | ${state.user.fideFederation || 'USA'} | ${state.user.rating} FIDE ELO`;
      } else {
        fideCertEl.textContent = `ℹ️ Login Check: Not FIDE Rated (Unrated by FIDE) — Current Site Rating: ${state.user.rating} ELO`;
      }
    }

    onlineAuthNotice.classList.add('hidden');
    onlineLobbyControls.classList.remove('hidden');
    historyGuestNotice.classList.add('hidden');
    historyTableWrapper.classList.remove('hidden');
  } else {
    authGateScreen.classList.remove('hidden');
    authenticatedApp.classList.add('hidden');

    if (tabBtnAdmin) tabBtnAdmin.classList.add('hidden');

    guestActions.classList.remove('hidden');
    userActions.classList.add('hidden');

    onlineAuthNotice.classList.remove('hidden');
    onlineLobbyControls.classList.add('hidden');
    historyGuestNotice.classList.remove('hidden');
    historyTableWrapper.classList.add('hidden');
  }
  updatePlayerBars();
}

// =========================================================
// Backend Play Arena Synchronization
// =========================================================

function syncFromBackendArena(arenaGame) {
  state.arenaGame = arenaGame;
  state.arenaGameId = arenaGame.gameId;
  state.chess.load(arenaGame.fen);
  state.lastMove = arenaGame.lastMove || null;
  state.selectedSquare = null;
  state.legalMovesFromSelected = [];
  showBoardAfterPlayerMatched(true);
}

async function startNewBackendArenaGame() {
  state.aiDifficulty = Number(document.getElementById('aiDifficulty').value) || 5;
  const prefColor = state.mode === 'ai' ? document.getElementById('playerColorSelect').value : 'w';

  try {
    state.aiThinking = true;
    const data = await apiFetch('/api/arena/start', {
      method: 'POST',
      body: JSON.stringify({
        mode: state.mode,
        aiDifficulty: state.aiDifficulty,
        playerColor: prefColor,
        timeControl: state.timeControl || '10|0'
      })
    });
    state.aiThinking = false;
    syncFromBackendArena(data.game);
    state.playerColor = data.game.playerColor;
    state.boardOrientation = data.game.playerColor;
    state.initialSeconds = data.game.initialSeconds || state.initialSeconds;
    state.incrementSeconds = data.game.incrementSeconds || 0;

    updatePlayerBars();
    resetAndStartClocks();
    renderBoard();
  } catch (err) {
    state.aiThinking = false;
    appendChatSystemMessage(`Error starting Arena game: ${err.message}`);
  }
}

// =========================================================
// Board Rendering & Interaction
// =========================================================

function renderBoard() {
  const boardEl = document.getElementById('chessboard');
  boardEl.innerHTML = '';

  const boardData = state.chess.board();
  const isFlipped = state.boardOrientation === 'b';
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const inCheckColor = state.chess.inCheck() ? state.chess.turn() : null;

  for (let rowIdx = 0; rowIdx < 8; rowIdx++) {
    const r = isFlipped ? 7 - rowIdx : rowIdx;
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const c = isFlipped ? 7 - colIdx : colIdx;
      const sqName = `${files[c]}${8 - r}`;
      const isLight = (r + c) % 2 === 0;

      const sqDiv = document.createElement('div');
      sqDiv.className = `square ${isLight ? 'light' : 'dark'}`;
      sqDiv.dataset.square = sqName;

      if (state.selectedSquare === sqName) {
        sqDiv.classList.add('selected');
      }
      if (state.lastMove && (state.lastMove.from === sqName || state.lastMove.to === sqName)) {
        sqDiv.classList.add('last-move');
      }

      const legalTarget = state.legalMovesFromSelected.find((m) => m.to === sqName);
      if (legalTarget) {
        sqDiv.classList.add(legalTarget.captured ? 'legal-capture' : 'legal-move');
      }

      if (colIdx === 0) {
        const rankSpan = document.createElement('span');
        rankSpan.className = 'coord-rank';
        rankSpan.textContent = String(8 - r);
        sqDiv.appendChild(rankSpan);
      }
      if (rowIdx === 7) {
        const fileSpan = document.createElement('span');
        fileSpan.className = 'coord-file';
        fileSpan.textContent = files[c];
        sqDiv.appendChild(fileSpan);
      }

      const piece = boardData[r][c];
      if (piece) {
        if (piece.type === 'k' && piece.color === inCheckColor) {
          sqDiv.classList.add('in-check');
        }
        const key = `${piece.color}${piece.type.toUpperCase()}`;
        const pieceDiv = document.createElement('div');
        pieceDiv.className = 'piece';
        pieceDiv.innerHTML = PIECE_SVGS[key] || '';
        sqDiv.appendChild(pieceDiv);
      }

      sqDiv.addEventListener('click', () => onSquareClick(sqName));
      boardEl.appendChild(sqDiv);
    }
  }

  updateGameStatusUI();
  updateMoveTableUI();
  updateCapturedPiecesUI();
}

function canHumanMoveNow() {
  if (state.arenaGame?.isGameOver || state.chess.isGameOver()) return false;
  const turn = state.chess.turn();
  if (state.mode === 'ai') {
    return !state.aiThinking && turn === state.playerColor;
  }
  if (state.mode === 'local') {
    return !state.aiThinking;
  }
  if (state.mode === 'online') {
    return state.onlineStatus === 'playing' && turn === state.playerColor;
  }
  return false;
}

function getLegalMovesForSquare(sqName) {
  if (state.mode !== 'online' && state.arenaGame?.legalMoves) {
    return state.arenaGame.legalMoves.filter((m) => m.from === sqName);
  }
  return state.chess.moves({ square: sqName, verbose: true });
}

function onSquareClick(sqName) {
  if (!canHumanMoveNow()) return;

  const matchingMoves = state.legalMovesFromSelected.filter((m) => m.to === sqName);
  if (state.selectedSquare && matchingMoves.length > 0) {
    const isPromotion = matchingMoves.some((m) => m.promotion);
    if (isPromotion) {
      openPromotionModal(state.selectedSquare, sqName, state.chess.turn());
      return;
    }
    executeMove(state.selectedSquare, sqName, 'q');
    return;
  }

  const piece = state.chess.get(sqName);
  if (piece && piece.color === state.chess.turn()) {
    state.selectedSquare = sqName;
    state.legalMovesFromSelected = getLegalMovesForSquare(sqName);
  } else {
    state.selectedSquare = null;
    state.legalMovesFromSelected = [];
  }
  renderBoard();
}

function openPromotionModal(from, to, color) {
  state.pendingPromotion = { from, to };
  const overlay = document.getElementById('promotionOverlay');
  const choicesEl = document.getElementById('promotionChoices');
  choicesEl.innerHTML = '';

  ['q', 'r', 'b', 'n'].forEach((pType) => {
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    btn.innerHTML = PIECE_SVGS[`${color}${pType.toUpperCase()}`];
    btn.addEventListener('click', () => {
      overlay.classList.add('hidden');
      const pending = state.pendingPromotion;
      state.pendingPromotion = null;
      if (pending) {
        executeMove(pending.from, pending.to, pType);
      }
    });
    choicesEl.appendChild(btn);
  });

  overlay.classList.remove('hidden');
}

async function executeMove(from, to, promotion = 'q') {
  state.selectedSquare = null;
  state.legalMovesFromSelected = [];

  if (state.mode === 'online') {
    if (state.socket && state.onlineRoomId) {
      state.socket.emit('make_move', {
        roomId: state.onlineRoomId,
        from,
        to,
        promotion
      });
    }
    return;
  }

  // Send move to Backend Play Arena
  try {
    state.aiThinking = state.mode === 'ai';
    updateGameStatusUI();

    const data = await apiFetch('/api/arena/move', {
      method: 'POST',
      body: JSON.stringify({
        gameId: state.arenaGameId,
        from,
        to,
        promotion
      })
    });

    state.aiThinking = false;
    if (state.incrementSeconds > 0) {
      if (data.playerMove) {
        if (data.playerMove.color === 'w') state.whiteTime += state.incrementSeconds;
        else state.blackTime += state.incrementSeconds;
      }
      if (data.aiMove) {
        if (data.aiMove.color === 'w') state.whiteTime += state.incrementSeconds;
        else state.blackTime += state.incrementSeconds;
      }
      renderClocks();
    }
    syncFromBackendArena(data.game);

    if (state.mode === 'local' && document.getElementById('autoFlipLocal').checked) {
      state.boardOrientation = state.chess.turn();
    }

    renderBoard();

    if (data.game.isGameOver) {
      if (state.clockInterval) clearInterval(state.clockInterval);
      appendChatSystemMessage(`🏁 Game Over: ${data.game.reason || 'Finished'}`);
      if (data.user && data.token && data.match) {
        setSession(data.token, data.user);
        const sign = data.match.ratingDelta >= 0 ? `+${data.match.ratingDelta}` : data.match.ratingDelta;
        appendChatSystemMessage(`📊 Match saved! New ELO: ${data.user.rating} (${sign})`);
      }
    }
  } catch (err) {
    state.aiThinking = false;
    renderBoard();
  }
}

// =========================================================
// Game Status, Clocks, History & Captures
// =========================================================

function updateGameStatusUI() {
  const statusText = document.getElementById('statusText');
  const turnDot = document.getElementById('turnDot');
  const fenDisplay = document.getElementById('fenDisplay');

  fenDisplay.value = state.chess.fen();
  const turn = state.chess.turn();
  turnDot.className = `turn-dot ${turn === 'w' ? 'white-dot' : 'black-dot'}`;

  if (state.arenaGame?.isGameOver || state.chess.isGameOver()) {
    const reason = state.arenaGame?.reason;
    const winnerColor = state.arenaGame?.winnerColor;
    if (reason === 'Resignation') {
      statusText.textContent = `Game Over — ${winnerColor === 'w' ? 'White' : 'Black'} wins by resignation.`;
    } else if (state.chess.isCheckmate()) {
      const winner = turn === 'w' ? 'Black' : 'White';
      statusText.textContent = `Checkmate! ${winner} wins.`;
    } else if (state.chess.isStalemate()) {
      statusText.textContent = 'Draw by Stalemate.';
    } else if (state.chess.isThreefoldRepetition()) {
      statusText.textContent = 'Draw by Threefold Repetition.';
    } else if (state.chess.isInsufficientMaterial()) {
      statusText.textContent = 'Draw by Insufficient Material.';
    } else {
      statusText.textContent = 'Game Over — Draw.';
    }
    return;
  }

  if (state.aiThinking) {
    statusText.textContent = 'Backend Engine is computing move...';
    return;
  }

  const checkPrefix = state.chess.inCheck() ? '⚠️ CHECK! ' : '';
  statusText.textContent = `${checkPrefix}${turn === 'w' ? 'White' : 'Black'} to move`;
}

function updateMoveTableUI() {
  const tbody = document.getElementById('moveTableBody');
  tbody.innerHTML = '';
  const history = state.arenaGame?.history || state.chess.history();

  for (let i = 0; i < history.length; i += 2) {
    const tr = document.createElement('tr');
    const moveNum = Math.floor(i / 2) + 1;
    const whiteSan = history[i] || '';
    const blackSan = history[i + 1] || '';
    tr.innerHTML = `<td>${moveNum}.</td><td>${whiteSan}</td><td>${blackSan}</td>`;
    tbody.appendChild(tr);
  }

  const container = document.getElementById('moveListContainer');
  container.scrollTop = container.scrollHeight;
}

function updateCapturedPiecesUI() {
  const startCounts = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const current = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  const board = state.chess.board();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type !== 'k' && current[p.color][p.type] !== undefined) {
        current[p.color][p.type]++;
      }
    }
  }

  const glyphsW = { q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' };
  const glyphsB = { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

  let capturedByWhite = '';
  let capturedByBlack = '';

  ['q', 'r', 'b', 'n', 'p'].forEach((t) => {
    const missingB = Math.max(0, startCounts[t] - current.b[t]);
    const missingW = Math.max(0, startCounts[t] - current.w[t]);
    capturedByWhite += glyphsB[t].repeat(missingB);
    capturedByBlack += glyphsW[t].repeat(missingW);
  });

  const bottomIsWhite = state.boardOrientation === 'w';
  const bottomCapEl = document.getElementById('bottomCaptured');
  const topCapEl = document.getElementById('topCaptured');
  if (bottomCapEl) bottomCapEl.textContent = bottomIsWhite ? capturedByWhite : capturedByBlack;
  if (topCapEl) topCapEl.textContent = bottomIsWhite ? capturedByBlack : capturedByWhite;
}

function updatePlayerBars() {
  const topName = document.getElementById('topPlayerName');
  const topElo = document.getElementById('topPlayerElo');
  const topAvatar = document.getElementById('topAvatar');
  const bottomName = document.getElementById('bottomPlayerName');
  const bottomElo = document.getElementById('bottomPlayerElo');
  const bottomAvatar = document.getElementById('bottomAvatar');
  if (!topName || !bottomName) return;

  if (state.arenaGame?.topPlayer && state.arenaGame?.bottomPlayer && state.mode !== 'online') {
    topAvatar.textContent = state.arenaGame.topPlayer.avatar;
    topName.textContent = state.arenaGame.topPlayer.name;
    topElo.textContent = `${state.arenaGame.topPlayer.rating} FIDE`;

    bottomAvatar.textContent = state.arenaGame.bottomPlayer.avatar;
    bottomName.textContent = state.arenaGame.bottomPlayer.name;
    bottomElo.textContent = `${state.arenaGame.bottomPlayer.rating} FIDE`;
    return;
  }

  const myName = state.user ? state.user.username : 'You (Guest)';
  const myElo = state.user ? state.user.rating : 1400;

  if (state.mode === 'ai') {
    const diffSelect = document.getElementById('aiDifficulty');
    const selectedOpt = diffSelect.options[diffSelect.selectedIndex];
    const aiElo = selectedOpt ? selectedOpt.dataset.elo : '3000';
    const aiLabel = selectedOpt ? selectedOpt.textContent.split('(')[0].trim() : 'FIDE Super GM Engine';

    topAvatar.textContent = '🤖';
    topName.textContent = aiLabel;
    topElo.textContent = `${aiElo} FIDE`;

    bottomAvatar.textContent = state.playerColor === 'w' ? '♔' : '♚';
    bottomName.textContent = myName;
    bottomElo.textContent = `${myElo} FIDE`;
  } else if (state.mode === 'local') {
    topAvatar.textContent = '♚';
    topName.textContent = 'Player 2 (Black)';
    topElo.textContent = `${myElo} FIDE`;

    bottomAvatar.textContent = '♔';
    bottomName.textContent = `${myName} (White)`;
    bottomElo.textContent = `${myElo} FIDE`;
  }
}

function formatClock(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function resetAndStartClocks() {
  if (state.clockInterval) clearInterval(state.clockInterval);
  const startSec = state.initialSeconds || 600;
  state.whiteTime = startSec;
  state.blackTime = startSec;
  renderClocks();

  state.clockInterval = setInterval(() => {
    if (state.arenaGame?.isGameOver || state.chess.isGameOver()) {
      clearInterval(state.clockInterval);
      return;
    }
    if (state.mode === 'online' && state.onlineStatus !== 'playing') return;

    // Wait to start ticking the clock until at least one move has been made
    const movesMade = (state.arenaGame?.history?.length ?? state.chess.history().length) || 0;
    if (movesMade === 0) return;

    const turn = state.chess.turn();
    if (turn === 'w') {
      state.whiteTime = Math.max(0, state.whiteTime - 1);
      if (state.whiteTime === 0) handleTimeout('b');
    } else {
      state.blackTime = Math.max(0, state.blackTime - 1);
      if (state.blackTime === 0) handleTimeout('w');
    }
    renderClocks();
  }, 1000);
}

function renderClocks() {
  const bottomIsWhite = state.boardOrientation === 'w';
  const topClock = document.getElementById('topClock');
  const bottomClock = document.getElementById('bottomClock');
  if (!topClock || !bottomClock) return;

  topClock.textContent = formatClock(bottomIsWhite ? state.blackTime : state.whiteTime);
  bottomClock.textContent = formatClock(bottomIsWhite ? state.whiteTime : state.blackTime);

  const turn = state.chess.turn();
  const bottomActive = (bottomIsWhite && turn === 'w') || (!bottomIsWhite && turn === 'b');
  bottomClock.classList.toggle('active-clock', bottomActive);
  topClock.classList.toggle('active-clock', !bottomActive);
}

function handleTimeout(winnerColor) {
  if (state.clockInterval) clearInterval(state.clockInterval);
  appendChatSystemMessage(`⏰ Time out! ${winnerColor === 'w' ? 'White' : 'Black'} wins on time.`);
}

// =========================================================
// Real-Time Online Multiplayer (Socket.IO)
// =========================================================

function connectSocket() {
  if (state.socket) {
    state.socket.disconnect();
  }
  if (!state.token || typeof window.io === 'undefined') return;

  const socket = window.io({
    auth: { token: state.token }
  });
  state.socket = socket;

  socket.on('online_count', ({ count }) => {
    const badge = document.getElementById('onlineCountBadge');
    if (badge) badge.textContent = `● ${count} Online`;
  });

  socket.on('queue_joined', ({ message }) => {
    showRoomStatus(message);
  });

  socket.on('room_created', (room) => {
    state.onlineRoomId = room.roomId;
    state.onlineStatus = 'waiting';
    showRoomStatus(`Room Created! Share Code: ${room.roomId} — Waiting for opponent...`);
  });

  socket.on('room_error', ({ error }) => {
    showRoomStatus(`Error: ${error}`);
  });

  socket.on('match_started', (room) => {
    state.mode = 'online';
    state.onlineRoomId = room.roomId;
    state.onlineStatus = 'playing';
    state.arenaGame = null;
    state.chess.load(room.fen);
    state.lastMove = null;
    state.selectedSquare = null;
    state.legalMovesFromSelected = [];
    showBoardAfterPlayerMatched(true);

    const isWhite = room.white?.id === state.user?.id && room.white?.socketId === socket.id;
    state.playerColor = isWhite ? 'w' : 'b';
    state.boardOrientation = state.playerColor;

    const opp = isWhite ? room.black : room.white;
    const topAvatar = document.getElementById('topAvatar');
    const topPlayerName = document.getElementById('topPlayerName');
    const topPlayerElo = document.getElementById('topPlayerElo');
    const bottomAvatar = document.getElementById('bottomAvatar');
    const bottomPlayerName = document.getElementById('bottomPlayerName');
    const bottomPlayerElo = document.getElementById('bottomPlayerElo');

    if (topAvatar) topAvatar.textContent = isWhite ? '♚' : '♔';
    if (topPlayerName) topPlayerName.textContent = opp?.username || 'Opponent';
    if (topPlayerElo) topPlayerElo.textContent = String(opp?.rating || 1200);

    if (bottomAvatar) bottomAvatar.textContent = isWhite ? '♔' : '♚';
    if (bottomPlayerName) bottomPlayerName.textContent = state.user?.username || 'You';
    if (bottomPlayerElo) bottomPlayerElo.textContent = String(state.user?.rating || 1200);

    showRoomStatus(`Live Match in Room ${room.roomId} — You play ${isWhite ? 'White' : 'Black'}`);
    appendChatSystemMessage(`🌐 Online match started! Room: ${room.roomId}`);
    resetAndStartClocks();
    renderBoard();
  });

  socket.on('move_made', ({ move, room }) => {
    state.chess.load(room.fen);
    state.lastMove = { from: move.from, to: move.to };
    renderBoard();
  });

  socket.on('game_over', (payload) => {
    state.onlineStatus = 'finished';
    if (state.clockInterval) clearInterval(state.clockInterval);
    const msg =
      payload.winner === 'draw'
        ? `Match drawn (${payload.reason})`
        : `${payload.winner === 'w' ? 'White' : 'Black'} wins by ${payload.reason}!`;
    showRoomStatus(msg);
    appendChatSystemMessage(`🏁 ${msg}`);
    restoreSession();
    renderBoard();
  });

  socket.on('chat_message', ({ sender, text }) => {
    appendChatUserMessage(sender, text);
  });

  socket.on('challenges_updated', ({ challenges }) => {
    renderOpenChallenges(challenges || []);
  });
}

function showRoomStatus(text) {
  const box = document.getElementById('roomStatusBox');
  box.textContent = text;
  box.classList.remove('hidden');
}

function appendChatSystemMessage(text) {
  const box = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'chat-system-msg';
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function appendChatUserMessage(sender, text) {
  const box = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'chat-user-msg';
  const strong = document.createElement('strong');
  strong.textContent = `${sender}: `;
  div.appendChild(strong);
  div.appendChild(document.createTextNode(text));
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// =========================================================
// Leaderboard & Match History Loaders
// =========================================================

async function loadLeaderboard() {
  try {
    const data = await apiFetch('/api/leaderboard');
    const tbody = document.getElementById('leaderboardBody');
    const homePreviewBody = document.getElementById('homeLeaderboardPreviewBody');
    if (tbody) tbody.innerHTML = '';
    if (homePreviewBody) homePreviewBody.innerHTML = '';

    data.leaderboard.forEach((row, idx) => {
      const medal = row.rank === 1 ? '🥇 ' : row.rank === 2 ? '🥈 ' : row.rank === 3 ? '🥉 ' : '';
      if (tbody) {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${medal}#${row.rank}</strong></td>
          <td><strong>${row.username}</strong></td>
          <td><span class="elo-tag">${row.rating}</span></td>
          <td class="badge-win">${row.wins}</td>
          <td class="badge-draw">${row.draws}</td>
          <td class="badge-loss">${row.losses}</td>
          <td>${row.gamesPlayed}</td>
        `;
        tbody.appendChild(tr);
      }
      if (homePreviewBody && idx < 4) {
        const ptr = document.createElement('tr');
        ptr.innerHTML = `
          <td>${medal}#${row.rank}</td>
          <td><strong>${row.username}</strong></td>
          <td><span class="elo-tag">${row.rating}</span></td>
          <td>${row.wins} / ${row.draws} / ${row.losses}</td>
        `;
        homePreviewBody.appendChild(ptr);
      }
    });
  } catch (err) {
    // ignore
  }
}

const FIDE_BROADCAST_GAMES = {
  candidates: {
    title: 'FIDE Candidates Championship — Caruana vs Nepomniachtchi',
    white: 'GM Fabiano Caruana (2805)',
    black: 'GM Ian Nepomniachtchi (2795)',
    event: 'FIDE Candidates Round 14',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Na5', 'Bc2', 'c5', 'd4', 'Qc7', 'Nbd2', 'cxd4', 'cxd4', 'Nc6']
  },
  grand_swiss: {
    title: 'FIDE Grand Swiss — Vidit vs Nakamura',
    white: 'GM Vidit Gujrathi (2737)',
    black: 'GM Hikaru Nakamura (2802)',
    event: 'FIDE Grand Swiss Top Board',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'd5', 'Nc3', 'Be7', 'Bf4', 'O-O', 'e3', 'Nbd7', 'c5', 'c6', 'Bd3', 'b6', 'b4', 'a5', 'a3', 'Ba6']
  },
  rapid_blitz: {
    title: 'FIDE World Blitz — Magnus Carlsen vs Hikaru Nakamura',
    white: 'GM Magnus Carlsen (2831)',
    black: 'GM Hikaru Nakamura (2802)',
    event: 'FIDE World Blitz Championship',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'a5', 'Re1', 'Ba7', 'Na3', 'h6', 'Nc2', 'O-O', 'Be3', 'Bxe3', 'Nxe3', 'Re8']
  },
  world_cup: {
    title: 'FIDE World Cup Final — Magnus Carlsen vs Praggnanandhaa',
    white: 'GM Magnus Carlsen (2831)',
    black: 'GM R. Praggnanandhaa (2747)',
    event: 'FIDE World Cup Final',
    moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2', 'Nb6', 'O-O', 'Be7', 'a3', 'O-O', 'b4', 'Be6', 'Rb1', 'f6']
  }
};

let fideBroadcastState = {
  gameKey: 'candidates',
  chess: new Chess(),
  moveIdx: 0,
  playing: true,
  timer: null
};

const UNICODE_PIECES = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟'
};

function drawFideBroadcastCanvas() {
  const canvas = document.getElementById('fideBroadcastCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // Studio background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0b1019');
  grad.addColorStop(1, '#192538');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const gameMeta = FIDE_BROADCAST_GAMES[fideBroadcastState.gameKey] || FIDE_BROADCAST_GAMES.candidates;

  // Top LIVE FIDE TV banner
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(24, 18, 92, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('● LIVE TV', 34, 36);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(gameMeta.event + ' — Official FIDE Broadcast', 128, 36);

  // Draw 8x8 Chessboard on left side of video frame
  const boardSize = 352;
  const sqSize = boardSize / 8;
  const startX = 28;
  const startY = 64;

  const board = fideBroadcastState.chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const isLight = (r + c) % 2 === 0;
      ctx.fillStyle = isLight ? '#f0d9b5' : '#b58863';
      ctx.fillRect(startX + c * sqSize, startY + r * sqSize, sqSize, sqSize);

      const piece = board[r][c];
      if (piece) {
        const key = `${piece.color}${piece.type.toUpperCase()}`;
        const pieceImg = CANVAS_PIECE_IMAGES[key];
        const sx = startX + c * sqSize;
        const sy = startY + r * sqSize;
        if (pieceImg && pieceImg.complete && pieceImg.naturalWidth > 0) {
          ctx.drawImage(pieceImg, sx + 2, sy + 2, sqSize - 4, sqSize - 4);
        } else {
          // Solid silhouette fallback with thick dark outline for White pieces
          const solidGlyph = {
            K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟'
          }[piece.type.toUpperCase()] || '♟';
          ctx.font = 'bold 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const px = sx + sqSize / 2;
          const py = sy + sqSize / 2 + 2;
          if (piece.color === 'w') {
            ctx.lineWidth = 4;
            ctx.strokeStyle = '#0f172a';
            ctx.strokeText(solidGlyph, px, py);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(solidGlyph, px, py);
          } else {
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#f8fafc';
            ctx.strokeText(solidGlyph, px, py);
            ctx.fillStyle = '#111827';
            ctx.fillText(solidGlyph, px, py);
          }
        }
      }
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Right-side Broadcast HUD (Players, Eval Bar, Live Move Ticker)
  const hudX = 405;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(hudX, 64, 368, 72);
  ctx.strokeStyle = '#334155';
  ctx.strokeRect(hudX, 64, 368, 72);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('BLACK', hudX + 14, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(gameMeta.black, hudX + 14, 112);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(hudX, 152, 368, 72);
  ctx.strokeRect(hudX, 152, 368, 72);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('WHITE', hudX + 14, 174);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(gameMeta.white, hudX + 14, 200);

  // Move Ticker Box inside video canvas
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(hudX, 240, 368, 176);
  ctx.strokeRect(hudX, 240, 368, 176);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`🎥 LIVE BROADCAST STREAM (Move ${fideBroadcastState.moveIdx}/${gameMeta.moves.length})`, hudX + 14, 266);

  const hist = fideBroadcastState.chess.history();
  const lastSan = hist.length > 0 ? hist[hist.length - 1] : 'Starting Position';
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`Latest Move: ${lastSan}`, hudX + 14, 304);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '13px monospace';
  const pgnPreview = hist.slice(-8).join(' ');
  ctx.fillText(pgnPreview || 'Players ready at the board...', hudX + 14, 342);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px sans-serif';
  ctx.fillText('www.canplaychess.com • Official FIDE TV', hudX + 14, 395);
}

function stepFideBroadcastVideo() {
  const gameMeta = FIDE_BROADCAST_GAMES[fideBroadcastState.gameKey] || FIDE_BROADCAST_GAMES.candidates;
  if (fideBroadcastState.moveIdx >= gameMeta.moves.length) {
    fideBroadcastState.chess.reset();
    fideBroadcastState.moveIdx = 0;
  } else {
    const san = gameMeta.moves[fideBroadcastState.moveIdx];
    fideBroadcastState.chess.move(san);
    fideBroadcastState.moveIdx++;
  }
  drawFideBroadcastCanvas();

  const box = document.getElementById('fideReplayMovesText');
  if (box) {
    const hist = fideBroadcastState.chess.history();
    let formatted = '';
    for (let i = 0; i < hist.length; i += 2) {
      formatted += `${Math.floor(i / 2) + 1}. ${hist[i]} ${hist[i + 1] || ''}  `;
    }
    box.textContent = formatted || 'Broadcast starting...';
  }
}

function switchFideVideoStream(gameKey, title) {
  fideBroadcastState.gameKey = FIDE_BROADCAST_GAMES[gameKey] ? gameKey : 'candidates';
  const gameMeta = FIDE_BROADCAST_GAMES[fideBroadcastState.gameKey];
  fideBroadcastState.chess.reset();
  fideBroadcastState.moveIdx = 0;
  fideBroadcastState.playing = true;

  const titleEl = document.getElementById('fideVideoTitle');
  const labelEl = document.getElementById('fideReplayMatchLabel');
  if (titleEl) titleEl.textContent = title || gameMeta.title;
  if (labelEl) labelEl.textContent = `${gameMeta.white} vs ${gameMeta.black}`;

  drawFideBroadcastCanvas();
  if (fideBroadcastState.timer) clearInterval(fideBroadcastState.timer);
  fideBroadcastState.timer = setInterval(() => {
    if (fideBroadcastState.playing) {
      stepFideBroadcastVideo();
    }
  }, 1100);
}

async function loadTournaments() {
  if (!state.token) return;
  try {
    const data = await apiFetch('/api/tournaments');
    renderTournamentsGrid(data.tournaments || []);
  } catch (err) {
    // ignore
  }
}

async function loadApiSpecification() {
  try {
    const data = await apiFetch('/api');
    const tbody = document.getElementById('apiEndpointsTableBody');
    const out = document.getElementById('apiResponseOutput');
    if (out && out.textContent.startsWith('Click')) {
      out.textContent = JSON.stringify(data, null, 2);
    }
    if (!tbody) return;
    tbody.innerHTML = '';
    (data.endpoints || []).forEach((ep) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span class="elo-tag">${ep.method}</span></td>
        <td><code>${ep.path}</code></td>
        <td>${ep.description}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    // ignore
  }
}

async function initGoogleAdsenseUnit() {
  try {
    const data = await apiFetch('/api/adsense');
    const cfg = data.adsense;
    if (!cfg) return;
    const insEl = document.getElementById('adsenseUnitIns');
    if (insEl) {
      insEl.setAttribute('data-ad-client', cfg.publisherId);
      insEl.setAttribute('data-ad-slot', cfg.adSlotId);
    }
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (e) {
      // AdSense script already initialized or blocked in local dev
    }
  } catch (err) {
    // ignore
  }
}

async function loadAdminOverview() {
  if (!state.token) return;
  try {
    const data = await apiFetch('/api/admin/overview');
    document.getElementById('adminStatUsers').textContent = String(data.stats?.totalUsers || 0);
    document.getElementById('adminStatSeeks').textContent = String(data.stats?.openSeeksCount || 0);
    document.getElementById('adminStatMatches').textContent = String(data.stats?.totalMatches || 0);
    document.getElementById('adminStatEmails').textContent = String(data.stats?.emailsSentCount || 0);

    if (data.adsense) {
      const pubInput = document.getElementById('adminAdsensePubId');
      const slotInput = document.getElementById('adminAdsenseSlotId');
      if (pubInput) pubInput.value = data.adsense.publisherId || 'ca-pub-1056282271';
      if (slotInput) slotInput.value = data.adsense.adSlotId || 'AW-1056282271';
    }

    const usersBody = document.getElementById('adminUsersTableBody');
    if (usersBody) {
      usersBody.innerHTML = '';
      (data.users || []).forEach((u) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${u.username}</strong></td>
          <td>${u.email || ''}</td>
          <td>
            <input type="number" class="input-text admin-elo-input" data-uid="${u.id}" value="${u.rating || 1200}" min="100" max="3000" style="width:85px;padding:0.25rem 0.4rem;" />
          </td>
          <td>
            <input type="text" class="input-text admin-fide-input" data-uid="${u.id}" value="${u.fideId || ''}" placeholder="Unrated" style="width:95px;padding:0.25rem 0.4rem;" />
          </td>
          <td>
            <select class="input-select admin-plan-select" data-uid="${u.id}" style="padding:0.25rem 0.4rem;">
              <option value="free_ads" ${(!u.plan || u.plan === 'free_ads') ? 'selected' : ''}>Free (Ads)</option>
              <option value="inside_yearly" ${u.plan === 'inside_yearly' ? 'selected' : ''}>$19/yr Inside</option>
              <option value="inside_monthly" ${u.plan === 'inside_monthly' ? 'selected' : ''}>$25/mo Inside</option>
              <option value="noads_yearly" ${u.plan === 'noads_yearly' ? 'selected' : ''}>$30/yr No-Ads</option>
              <option value="noads_monthly" ${u.plan === 'noads_monthly' ? 'selected' : ''}>$45/mo No-Ads</option>
            </select>
          </td>
          <td>
            <div class="seek-actions-cell">
              <button type="button" class="btn btn-xs btn-primary admin-save-user-btn" data-uid="${u.id}">Save</button>
              <button type="button" class="btn btn-xs btn-danger admin-del-user-btn" data-uid="${u.id}">Delete</button>
            </div>
          </td>
        `;
        usersBody.appendChild(tr);
      });

      usersBody.querySelectorAll('.admin-save-user-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const uid = btn.dataset.uid;
          const rating = Number(usersBody.querySelector(`.admin-elo-input[data-uid="${uid}"]`)?.value || 1200);
          const fideId = usersBody.querySelector(`.admin-fide-input[data-uid="${uid}"]`)?.value.trim() || '';
          const plan = usersBody.querySelector(`.admin-plan-select[data-uid="${uid}"]`)?.value || 'free_ads';
          const notice = document.getElementById('adminNoticeBox');
          try {
            const res = await apiFetch(`/api/admin/users/${uid}`, {
              method: 'PUT',
              body: JSON.stringify({
                rating,
                fideId: fideId || null,
                fideVerified: Boolean(fideId),
                plan
              })
            });
            if (notice) {
              notice.textContent = `✅ ${res.message}`;
              notice.classList.remove('hidden');
            }
            if (state.user && state.user.id === uid) {
              state.user = res.user;
              updateAuthUI();
            }
            loadAdminOverview();
          } catch (err) {
            // ignore
          }
        });
      });

      usersBody.querySelectorAll('.admin-del-user-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const uid = btn.dataset.uid;
          const notice = document.getElementById('adminNoticeBox');
          try {
            const res = await apiFetch(`/api/admin/users/${uid}`, { method: 'DELETE' });
            if (notice) {
              notice.textContent = `🗑️ ${res.message}`;
              notice.classList.remove('hidden');
            }
            loadAdminOverview();
          } catch (err) {
            // ignore
          }
        });
      });
    }

    const emailsBody = document.getElementById('adminEmailsTableBody');
    if (emailsBody) {
      emailsBody.innerHTML = '';
      const emails = data.emails || [];
      if (emails.length === 0) {
        emailsBody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">No emails sent yet.</td></tr>`;
      } else {
        emails.forEach((em) => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td>${new Date(em.sentAt).toLocaleTimeString()}</td>
            <td><strong>${em.to}</strong></td>
            <td>${em.subject}</td>
            <td>${em.text}</td>
          `;
          emailsBody.appendChild(tr);
        });
      }
    }
  } catch (err) {
    // ignore
  }
}

async function loadOpenChallenges() {
  if (!state.token) return;
  try {
    const data = await apiFetch('/api/challenges');
    renderOpenChallenges(data.challenges || []);
  } catch (err) {
    // ignore
  }
}

function renderOpenChallenges(challenges) {
  const listEl = document.getElementById('openChallengesList');
  if (!listEl) return;
  listEl.innerHTML = '';

  if (!challenges || challenges.length === 0) {
    listEl.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:0.75rem;">No open games yet. Click "+ Seek Game" above to add a game to the list.</td></tr>`;
    return;
  }

  const colorIcon = (pref) => (pref === 'w' ? '⚪ W' : pref === 'b' ? '⚫ B' : '🌓 R');
  const boardIcon = (theme) => (theme === 'emerald' ? '🟢 Emerald' : theme === 'midnight' ? '🌑 Midnight' : '🪵 Classic');

  challenges.forEach((ch) => {
    const tr = document.createElement('tr');
    tr.className = 'seek-row';
    tr.innerHTML = `
      <td>
        <div class="seek-player-cell">
          <span class="seek-live-dot">●</span>
          <div>
            <strong>${ch.username}</strong>
            <small class="seek-wants-tag">wants a game</small>
          </div>
        </div>
      </td>
      <td><span class="elo-tag">${ch.rating}</span></td>
      <td>${colorIcon(ch.colorPref)}</td>
      <td>${boardIcon(ch.boardTheme)}</td>
      <td>${ch.timeControl || '10|0'}</td>
      <td>
        <div class="seek-actions-cell">
          <button type="button" class="btn btn-xs btn-primary accept-challenge-btn" data-id="${ch.id}">Accept</button>
          <button type="button" class="btn btn-xs btn-danger delete-challenge-btn" data-id="${ch.id}">Delete</button>
        </div>
      </td>
    `;
    listEl.appendChild(tr);
  });

  document.querySelectorAll('.delete-challenge-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const challengeId = btn.dataset.id;
      try {
        const data = await apiFetch(`/api/challenges/${challengeId}`, {
          method: 'DELETE'
        });
        renderOpenChallenges(data.challenges || []);
        appendChatSystemMessage(`🗑️ ${data.message}`);
      } catch (err) {
        // ignore
      }
    });
  });

  document.querySelectorAll('.accept-challenge-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const challengeId = btn.dataset.id;
      try {
        state.aiThinking = true;
        const data = await apiFetch('/api/challenges/accept', {
          method: 'POST',
          body: JSON.stringify({ challengeId })
        });
        state.aiThinking = false;
        state.mode = 'ai';
        syncFromBackendArena(data.game);
        state.playerColor = data.game.playerColor;
        state.boardOrientation = data.game.playerColor;
        state.initialSeconds = data.game.initialSeconds || 600;
        state.incrementSeconds = data.game.incrementSeconds || 0;

        // Apply the challenge's board theme & color selection
        if (data.boardTheme) {
          const boardEl = document.getElementById('chessboard');
          const themeSelect = document.getElementById('boardThemeSelect');
          if (boardEl) boardEl.className = `chessboard theme-${data.boardTheme}`;
          if (themeSelect) themeSelect.value = data.boardTheme;
        }

        updatePlayerBars();
        resetAndStartClocks();
        renderBoard();
        appendChatSystemMessage(`🟢 Accepted game request! ${data.message}`);
      } catch (err) {
        state.aiThinking = false;
      }
    });
  });
}

function updateDashboardUI() {
  if (!state.user) return;
  const u = state.user;
  const wins = Number(u.wins || 0);
  const draws = Number(u.draws || 0);
  const losses = Number(u.losses || 0);
  const total = wins + draws + losses;
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;

  const welcomeTitle = document.getElementById('dashWelcomeTitle');
  const fideBadge = document.getElementById('dashFideBadge');
  const statRating = document.getElementById('dashStatRating');
  const statFide = document.getElementById('dashStatFide');
  const statGames = document.getElementById('dashStatGames');
  const statRecord = document.getElementById('dashStatRecord');
  const statWinRate = document.getElementById('dashStatWinRate');
  const statPlan = document.getElementById('dashStatPlan');

  if (welcomeTitle) welcomeTitle.textContent = `Welcome, ${u.username}`;
  if (fideBadge) {
    fideBadge.textContent =
      u.fideVerified && u.fideId
        ? `🏛️ Verified FIDE Rated (#${u.fideId} • ${u.fideTitle || 'FIDE'})`
        : '🏛️ Not FIDE Rated (Site ELO Profile)';
  }
  if (statRating) statRating.textContent = `${u.rating} ELO`;
  if (statFide) {
    statFide.textContent = u.fideVerified && u.fideId ? `Official FIDE ID #${u.fideId}` : 'Unrated by FIDE';
  }
  if (statGames) statGames.textContent = String(total);
  if (statRecord) statRecord.textContent = `${wins}W • ${draws}D • ${losses}L`;
  if (statWinRate) statWinRate.textContent = `${winRate}%`;
  if (statPlan) statPlan.textContent = u.planName || (u.hasAds !== false ? 'Free (With Ads)' : 'No-Ads VIP');

  loadMatchHistory();
}

function renderTournamentsGrid(tournaments) {
  const grid = document.getElementById('tournamentsGrid');
  if (!grid) return;
  grid.innerHTML = '';

  tournaments.forEach((t) => {
    const isJoined = state.user && t.participants.includes(state.user.username);
    const card = document.createElement('div');
    card.className = 'tournament-card';
    card.innerHTML = `
      <div class="tournament-card-header">
        <span class="fide-badge">🏛️ ${t.category}</span>
        <span class="online-pill">${t.status}</span>
      </div>
      <h3>${t.name}</h3>
      <div class="tournament-meta">
        <div><strong>Format:</strong> ${t.format}</div>
        <div><strong>Min FIDE ELO:</strong> ${t.minElo}</div>
        <div><strong>Prize Pool:</strong> ${t.prizePool}</div>
        <div><strong>Rounds:</strong> ${t.rounds} Rounds</div>
      </div>
      <div class="tournament-players">
        <strong>Registered Grandmasters (${t.participants.length}):</strong> ${t.participants.join(', ')}
      </div>
      <div class="tournament-actions">
        <button type="button" class="btn btn-secondary watch-fide-video-btn" data-game="${t.gameKey || 'candidates'}" data-title="${t.videoTitle || t.name}">
          📺 Watch Video
        </button>
        <button class="btn ${isJoined ? 'btn-outline' : 'btn-primary'} join-fide-btn" style="flex:1;" data-id="${t.id}">
          ${isJoined ? '✅ Registered' : '🏛️ Register'}
        </button>
      </div>
    `;
    grid.appendChild(card);
  });

  grid.querySelectorAll('.watch-fide-video-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gameKey = btn.dataset.game || 'candidates';
      const title = btn.dataset.title || 'Official FIDE Tournament Broadcast';
      switchFideVideoStream(gameKey, title);
      document.querySelector('.fide-video-theater')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  grid.querySelectorAll('.join-fide-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tournamentId = btn.dataset.id;
      const notice = document.getElementById('tournamentNoticeBox');
      try {
        const data = await apiFetch('/api/tournaments/join', {
          method: 'POST',
          body: JSON.stringify({ tournamentId })
        });
        if (notice) {
          notice.textContent = `🏛️ ${data.message}`;
          notice.classList.remove('hidden');
        }
        renderTournamentsGrid(data.tournaments || []);
        appendChatSystemMessage(`🏛️ ${data.message}`);
      } catch (err) {
        if (notice) {
          notice.textContent = `❌ ${err.message}`;
          notice.classList.remove('hidden');
        }
      }
    });
  });
}

async function loadMatchHistory() {
  if (!state.token) return;
  try {
    const data = await apiFetch('/api/matches');
    const tbody = document.getElementById('historyBody');
    const dashBody = document.getElementById('dashRecentMatchesBody');
    if (tbody) tbody.innerHTML = '';
    if (dashBody) dashBody.innerHTML = '';

    if (data.matches.length === 0) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);">No matches recorded yet. Complete a game in the Arena!</td></tr>`;
      }
      if (dashBody) {
        dashBody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">No recent matches played yet.</td></tr>`;
      }
      return;
    }

    data.matches.forEach((m, idx) => {
      const dateStr = new Date(m.completedAt).toLocaleString();
      const resClass = m.result === 'win' ? 'badge-win' : m.result === 'loss' ? 'badge-loss' : 'badge-draw';
      const deltaStr = m.ratingDelta > 0 ? `+${m.ratingDelta}` : String(m.ratingDelta || 0);
      if (tbody) {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${dateStr}</td>
          <td>${m.mode.toUpperCase()}</td>
          <td>${m.whiteName}</td>
          <td>${m.blackName}</td>
          <td class="${resClass}">${m.result.toUpperCase()}</td>
          <td>${m.reason}</td>
          <td>${deltaStr}</td>
          <td>${m.movesCount}</td>
        `;
        tbody.appendChild(tr);
      }
      if (dashBody && idx < 5) {
        const oppName = m.whiteName === state.user?.username ? m.blackName : m.whiteName;
        const dtr = document.createElement('tr');
        dtr.innerHTML = `
          <td><strong>${oppName}</strong></td>
          <td>${m.mode.toUpperCase()}</td>
          <td class="${resClass}">${m.result.toUpperCase()}</td>
          <td>${deltaStr}</td>
        `;
        dashBody.appendChild(dtr);
      }
    });
  } catch (err) {
    // ignore
  }
}

// =========================================================
// Event Listeners & Initialization
// =========================================================

function initEventListeners() {
  document.getElementById('homeBrandLogo')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  document.getElementById('appBrandLogo')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    document.getElementById('tabBtnArena')?.classList.add('active');
    document.getElementById('tab-arena')?.classList.add('active');
    showBoardAfterPlayerMatched(false);
  });

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tab === 'admin' && !isCurrentUserAdmin(state.user)) {
        return;
      }
      document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      const tabName = btn.dataset.tab;
      document.getElementById(`tab-${tabName}`).classList.add('active');

      if (tabName === 'tournaments') {
        loadTournaments();
        switchFideVideoStream(fideBroadcastState.gameKey);
      }
      if (tabName === 'leaderboard') loadLeaderboard();
      if (tabName === 'history') loadMatchHistory();
      if (tabName === 'admin') loadAdminOverview();
    });
  });

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.mode = btn.dataset.mode;

      document.getElementById('aiOptionsBox').classList.toggle('hidden', state.mode !== 'ai');
      document.getElementById('localOptionsBox').classList.toggle('hidden', state.mode !== 'local');
      document.getElementById('onlineOptionsBox').classList.toggle('hidden', state.mode !== 'online');
      showBoardAfterPlayerMatched(false);
    });
  });

  document.getElementById('newGameBtn')?.addEventListener('click', startNewBackendArenaGame);
  document.getElementById('newLocalGameBtn')?.addEventListener('click', startNewBackendArenaGame);
  document.getElementById('backToLobbyBtn')?.addEventListener('click', () => {
    showBoardAfterPlayerMatched(false);
  });

  // Chess.com-style Time Control Preset Buttons
  document.getElementById('timeDropdownTrigger')?.addEventListener('click', () => {
    document.getElementById('timePresetsDrawer')?.classList.toggle('hidden');
  });

  document.querySelectorAll('.time-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.id === 'toggleCustomTimeBtn') {
        document.getElementById('customTimeBox')?.classList.toggle('hidden');
        return;
      }
      document.querySelectorAll('.time-preset-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tc = btn.dataset.time || '10|0';
      const label = btn.dataset.label || '⏱️ 10 min (Rapid)';
      const [mins, inc] = tc.split('|');
      state.timeControl = tc;
      state.initialSeconds = Math.max(30, (Number(mins) || 10) * 60);
      state.incrementSeconds = Math.max(0, Number(inc) || 0);

      const labelEl = document.getElementById('selectedTimeLabel');
      if (labelEl) labelEl.textContent = label;

      if (state.mode !== 'online' && state.arenaGameId) {
        startNewBackendArenaGame();
      }
    });
  });

  document.getElementById('applyCustomTimeBtn')?.addEventListener('click', () => {
    const mins = Math.max(1, Math.min(180, Number(document.getElementById('customMinutesInput')?.value) || 10));
    const inc = Math.max(0, Math.min(180, Number(document.getElementById('customIncrementInput')?.value) || 0));
    const tc = `${mins}|${inc}`;
    const label = inc > 0 ? `⚙️ ${mins} | ${inc} (Custom)` : `⚙️ ${mins} min (Custom)`;

    document.querySelectorAll('.time-preset-btn').forEach((b) => b.classList.remove('active'));
    document.getElementById('toggleCustomTimeBtn')?.classList.add('active');

    state.timeControl = tc;
    state.initialSeconds = mins * 60;
    state.incrementSeconds = inc;

    const labelEl = document.getElementById('selectedTimeLabel');
    if (labelEl) labelEl.textContent = label;

    if (state.mode !== 'online' && state.arenaGameId) {
      startNewBackendArenaGame();
    }
  });

  document.getElementById('flipBoardBtn').addEventListener('click', () => {
    state.boardOrientation = state.boardOrientation === 'w' ? 'b' : 'w';
    renderBoard();
    renderClocks();
  });

  document.getElementById('undoMoveBtn').addEventListener('click', async () => {
    if (state.mode === 'online' || !state.arenaGameId || state.arenaGame?.isGameOver) return;
    try {
      const data = await apiFetch('/api/arena/undo', {
        method: 'POST',
        body: JSON.stringify({ gameId: state.arenaGameId })
      });
      syncFromBackendArena(data.game);
      renderBoard();
    } catch (err) {
      // ignore
    }
  });

  document.getElementById('resignBtn').addEventListener('click', async () => {
    if (state.arenaGame?.isGameOver || state.chess.isGameOver()) return;
    if (state.mode === 'online') {
      if (state.socket && state.onlineRoomId) {
        state.socket.emit('resign', { roomId: state.onlineRoomId });
      }
      return;
    }
    if (!state.arenaGameId) return;
    try {
      const data = await apiFetch('/api/arena/resign', {
        method: 'POST',
        body: JSON.stringify({ gameId: state.arenaGameId })
      });
      if (state.clockInterval) clearInterval(state.clockInterval);
      syncFromBackendArena(data.game);
      renderBoard();
      appendChatSystemMessage('🏳️ You resigned the game.');
      if (data.user && data.token) {
        setSession(data.token, data.user);
      }
    } catch (err) {
      // ignore
    }
  });

  document.getElementById('boardThemeSelect').addEventListener('change', (e) => {
    const boardEl = document.getElementById('chessboard');
    boardEl.className = `chessboard theme-${e.target.value}`;
  });

  document.getElementById('copyFenBtn').addEventListener('click', () => {
    navigator.clipboard?.writeText(state.chess.fen());
    appendChatSystemMessage('📋 Copied FEN to clipboard.');
  });

  document.getElementById('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';

    if (state.mode === 'online' && state.socket && state.onlineRoomId) {
      state.socket.emit('chat_message', { roomId: state.onlineRoomId, text });
    } else {
      const sender = state.user ? state.user.username : 'You';
      appendChatUserMessage(sender, text);
    }
  });

  document.getElementById('findMatchBtn').addEventListener('click', () => {
    if (state.socket) state.socket.emit('find_match');
  });

  document.getElementById('createRoomBtn').addEventListener('click', () => {
    if (state.socket) state.socket.emit('create_room');
  });

  document.getElementById('joinRoomBtn').addEventListener('click', () => {
    const code = document.getElementById('joinRoomInput').value.trim();
    if (code && state.socket) {
      state.socket.emit('join_room', { roomId: code });
    }
  });

  // Auth Gate Controls
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const switchLogin = document.getElementById('switchToLoginTab');
  const switchReg = document.getElementById('switchToRegisterTab');
  const authErrorBox = document.getElementById('authErrorBox');

  function showAuthForm(mode) {
    authErrorBox.classList.add('hidden');
    if (mode === 'login') {
      switchLogin.classList.add('active');
      switchReg.classList.remove('active');
      loginForm.classList.remove('hidden');
      registerForm.classList.add('hidden');
    } else {
      switchReg.classList.add('active');
      switchLogin.classList.remove('active');
      registerForm.classList.remove('hidden');
      loginForm.classList.add('hidden');
    }
  }

  document.getElementById('openLoginBtn')?.addEventListener('click', () => showAuthForm('login'));
  document.getElementById('openRegisterBtn')?.addEventListener('click', () => showAuthForm('register'));
  document.getElementById('homeNavSignInBtn')?.addEventListener('click', () => {
    showAuthForm('login');
    document.getElementById('loginIdentifier')?.focus();
  });
  document.getElementById('homeNavRegisterBtn')?.addEventListener('click', () => {
    showAuthForm('register');
    document.getElementById('regUsername')?.focus();
  });
  document.getElementById('homeQuickPlayBtn')?.addEventListener('click', () => {
    document.getElementById('tabBtnArena')?.click();
  });
  switchLogin.addEventListener('click', () => showAuthForm('login'));
  switchReg.addEventListener('click', () => showAuthForm('register'));

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authErrorBox.classList.add('hidden');
    const identifier = document.getElementById('loginIdentifier').value.trim();
    const password = document.getElementById('loginPassword').value;
    const fideId = document.getElementById('loginFideId')?.value.trim() || '';
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, fideId })
      });
      setSession(data.token, data.user);
      appendChatSystemMessage(`🏛️ ${data.message}`);
    } catch (err) {
      authErrorBox.textContent = err.message;
      authErrorBox.classList.remove('hidden');
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authErrorBox.classList.add('hidden');
    const username = document.getElementById('regUsername').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    const fideId = document.getElementById('regFideId')?.value.trim() || '';
    const plan = document.getElementById('regPlanSelect')?.value || 'free_ads';
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, email, password, plan, fideId })
      });
      setSession(data.token, data.user);
      const fideMsg = data.user.fideVerified
        ? `Verified FIDE Rated (#${data.user.fideId} — ${data.user.rating} ELO)`
        : `Not FIDE Rated (Starting at ${data.user.rating} ELO)`;
      appendChatSystemMessage(`🎉 Welcome ${data.user.username}! ${fideMsg}`);
    } catch (err) {
      authErrorBox.textContent = err.message;
      authErrorBox.classList.remove('hidden');
    }
  });

  // Plan Upgrade / Selection Buttons
  document.getElementById('removeAdsBannerBtn')?.addEventListener('click', () => {
    document.getElementById('tabBtnPlans')?.click();
  });

  document.querySelectorAll('.select-plan-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const plan = btn.dataset.plan;
      const notice = document.getElementById('planUpdateNotice');
      try {
        const data = await apiFetch('/api/subscription/select', {
          method: 'POST',
          body: JSON.stringify({ plan })
        });
        setSession(data.token, data.user);
        if (notice) {
          notice.textContent = `✅ ${data.message}`;
          notice.classList.remove('hidden');
        }
        appendChatSystemMessage(`💳 ${data.message}`);
      } catch (err) {
        if (notice) {
          notice.textContent = `❌ ${err.message}`;
          notice.classList.remove('hidden');
        }
      }
    });
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    setSession(null, null);
    appendChatSystemMessage('Signed out.');
  });

  // Dashboard Action Buttons
  document.getElementById('dashPlayAiBtn')?.addEventListener('click', () => {
    document.getElementById('tabBtnArena')?.click();
    document.getElementById('modeAiBtn')?.click();
  });
  document.getElementById('dashPlayOnlineBtn')?.addEventListener('click', () => {
    document.getElementById('tabBtnArena')?.click();
    document.getElementById('modeOnlineBtn')?.click();
  });
  document.getElementById('dashFideBtn')?.addEventListener('click', () => {
    document.getElementById('tabBtnTournaments')?.click();
  });
  document.getElementById('dashUpgradePlanBtn')?.addEventListener('click', () => {
    document.getElementById('tabBtnPlans')?.click();
  });
  document.getElementById('dashNewChallengeBtn')?.addEventListener('click', () => {
    document.getElementById('tabBtnArena')?.click();
    document.getElementById('challengePlayerName')?.focus();
  });
  document.getElementById('dashViewAllHistoryBtn')?.addEventListener('click', () => {
    document.getElementById('tabBtnHistory')?.click();
  });

  document.getElementById('challengeTimeSelect')?.addEventListener('change', (e) => {
    const customRow = document.getElementById('challengeCustomTimeRow');
    if (customRow) {
      customRow.classList.toggle('hidden', e.target.value !== 'custom');
    }
  });

  document.getElementById('postChallengeForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const customName = document.getElementById('challengePlayerName')?.value.trim() || 'Allen Stewart';
    const customEmail = document.getElementById('challengePlayerEmail')?.value.trim() || 'agstew1@gmail.com';
    const customRating = Number(document.getElementById('challengePlayerRating')?.value || 1200);
    const colorPref = document.getElementById('challengeColorSelect')?.value || 'w';
    const boardTheme = document.getElementById('challengeBoardSelect')?.value || 'classic';
    const timeSelectEl = document.getElementById('challengeTimeSelect');
    let timeControl = timeSelectEl?.value || state.timeControl || '10|0';
    let timeLabel =
      timeSelectEl?.options[timeSelectEl.selectedIndex]?.dataset.label ||
      document.getElementById('selectedTimeLabel')?.textContent ||
      '10 min';

    if (timeControl === 'custom') {
      const cMins = Math.max(1, Math.min(180, Number(document.getElementById('challengeCustomMins')?.value) || 10));
      const cInc = Math.max(0, Math.min(180, Number(document.getElementById('challengeCustomInc')?.value) || 0));
      timeControl = `${cMins}|${cInc}`;
      timeLabel = cInc > 0 ? `${cMins} | ${cInc} (Custom)` : `${cMins} min (Custom)`;
    }
    try {
      const data = await apiFetch('/api/challenges', {
        method: 'POST',
        body: JSON.stringify({
          customName,
          customEmail,
          customRating,
          colorPref,
          boardTheme,
          timeControl,
          timeLabel
        })
      });
      renderOpenChallenges(data.challenges || []);
      appendChatSystemMessage(`🟢 ${data.message}`);
    } catch (err) {
      // ignore
    }
  });

  document.getElementById('fideRateForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const federation = document.getElementById('fideFederationSelect')?.value || 'USA';
    const currentElo = Number(document.getElementById('fideCurrentEloInput')?.value || state.user?.rating || 1200);
    const notice = document.getElementById('tournamentNoticeBox');
    try {
      const data = await apiFetch('/api/fide/rate', {
        method: 'POST',
        body: JSON.stringify({ federation, currentElo })
      });
      setSession(data.token, data.user);
      if (notice) {
        notice.textContent = `🎖️ ${data.message}`;
        notice.classList.remove('hidden');
      }
      appendChatSystemMessage(`🎖️ ${data.message}`);
    } catch (err) {
      if (notice) {
        notice.textContent = `❌ ${err.message}`;
        notice.classList.remove('hidden');
      }
    }
  });

  document.getElementById('refreshAdminBtn')?.addEventListener('click', loadAdminOverview);
  document.getElementById('adminAdsenseForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const publisherId = document.getElementById('adminAdsensePubId')?.value.trim() || 'ca-pub-0000000000000000';
    const adSlotId = document.getElementById('adminAdsenseSlotId')?.value.trim() || '1234567890';
    const notice = document.getElementById('adminNoticeBox');
    try {
      const res = await apiFetch('/api/admin/adsense', {
        method: 'PUT',
        body: JSON.stringify({ publisherId, adSlotId, enabled: true })
      });
      if (notice) {
        notice.textContent = `📢 ${res.message}`;
        notice.classList.remove('hidden');
      }
      initGoogleAdsenseUnit();
    } catch (err) {
      // ignore
    }
  });
  document.getElementById('adminSendEmailForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const to = document.getElementById('adminEmailTo')?.value.trim() || 'agstew1@gmail.com';
    const subject = document.getElementById('adminEmailSubject')?.value.trim() || 'Invitation from www.canplaychess.com';
    const notice = document.getElementById('adminNoticeBox');
    try {
      const res = await apiFetch('/api/email/send', {
        method: 'POST',
        body: JSON.stringify({ to, subject })
      });
      if (notice) {
        notice.textContent = `📧 ${res.message}`;
        notice.classList.remove('hidden');
      }
      loadAdminOverview();
    } catch (err) {
      // ignore
    }
  });

  document.getElementById('refreshApiDocsBtn')?.addEventListener('click', loadApiSpecification);
  document.getElementById('runApiTestBtn')?.addEventListener('click', async () => {
    const sel = document.getElementById('apiTesterSelect')?.value || 'GET|/api';
    const [method, url] = sel.split('|');
    const out = document.getElementById('apiResponseOutput');
    if (out) out.textContent = `Sending ${method} ${url} ...`;
    try {
      const options = { method };
      if (method === 'POST' && url === '/api/engine/analyze') {
        options.body = JSON.stringify({ fen: state.chess.fen(), depth: 3 });
      }
      const data = await apiFetch(url, options);
      if (out) out.textContent = JSON.stringify(data, null, 2);
    } catch (err) {
      if (out) out.textContent = JSON.stringify({ error: err.message }, null, 2);
    }
  });

  document.querySelectorAll('.fide-stream-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.fide-stream-btn').forEach((b) => {
        b.classList.remove('btn-primary');
        b.classList.add('btn-secondary');
      });
      btn.classList.remove('btn-secondary');
      btn.classList.add('btn-primary');
      switchFideVideoStream(btn.dataset.game || 'candidates', btn.dataset.title);
    });
  });

  document.getElementById('fideReplayPlayBtn')?.addEventListener('click', () => {
    fideBroadcastState.playing = !fideBroadcastState.playing;
  });
  document.getElementById('fideReplayResetBtn')?.addEventListener('click', () => {
    switchFideVideoStream(fideBroadcastState.gameKey);
  });

  document.getElementById('refreshTournamentsBtn')?.addEventListener('click', loadTournaments);
  document.getElementById('refreshLeaderboardBtn').addEventListener('click', loadLeaderboard);
  document.getElementById('refreshHistoryBtn').addEventListener('click', loadMatchHistory);
}

// Boot application
initEventListeners();
loadLeaderboard();
restoreSession();
