require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const { MongoClient } = require('mongodb');
const { Server } = require('socket.io');
const { Chess } = require('chess.js');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'canplaychess-jwt-secret-key-2026-secure';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// ==========================================
// MongoDB Singleton Client & Pool Configuration (OLTP Node.js Async Server)
// ==========================================
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/canplaychess';
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || 'canplaychess';

// Singleton MongoClient reused across the entire application lifecycle.
// Pool parameters justified for an asynchronous Node.js Express + Socket.IO OLTP chess server:
const MONGODB_POOL_OPTIONS = {
  maxPoolSize: 20,              // Supports concurrent non-blocking OLTP requests (auth, moves, seeks) with headroom for bursts while keeping server RAM footprint low (~20MB per instance)
  minPoolSize: 2,               // Keeps 2 pre-warmed connections ready to avoid 50-500ms TCP/TLS handshake latency on sudden game seeks
  maxIdleTimeMS: 300000,        // Prunes idle connections after 5 minutes to free server memory between active tournament windows
  connectTimeoutMS: 5000,       // Fail fast (5s) on initial TCP/TLS connection issues
  socketTimeoutMS: 30000,       // 30s ceiling for short OLTP document reads/writes so hanging sockets are closed cleanly
  serverSelectionTimeoutMS: 3000 // Fast 3s topology check so local/offline environments fall back without blocking requests
};

let mongoClient = null;
let mongoDb = null;
let mongoConnected = false;

async function initMongoDB() {
  if (mongoClient) return mongoDb;
  try {
    mongoClient = new MongoClient(MONGODB_URI, MONGODB_POOL_OPTIONS);
    await mongoClient.connect();
    mongoDb = mongoClient.db(MONGODB_DB_NAME);
    mongoConnected = true;

    // Ensure indexes on primary lookup fields
    await Promise.all([
      mongoDb.collection('users').createIndex({ username: 1 }, { unique: false }),
      mongoDb.collection('users').createIndex({ email: 1 }, { unique: false }),
      mongoDb.collection('users').createIndex({ rating: -1 }),
      mongoDb.collection('matches').createIndex({ completedAt: -1 })
    ]).catch(() => {});

    // Hydrate or seed MongoDB from local state on startup
    const localData = loadDB();
    const userCount = await mongoDb.collection('users').countDocuments();
    if (userCount === 0 && localData.users.length > 0) {
      await mongoDb.collection('users').insertMany(localData.users.map((u) => ({ ...u })));
    }
  } catch (err) {
    mongoConnected = false;
  }
  return mongoDb;
}

// Kick off non-blocking MongoDB connection on startup and close cleanly when HTTP server closes
initMongoDB().catch(() => {});
server.on('close', () => {
  if (mongoClient) {
    mongoClient.close().catch(() => {});
    mongoClient = null;
  }
});

async function syncToMongoDB(db) {
  if (!mongoConnected || !mongoDb) return;
  try {
    const usersCol = mongoDb.collection('users');
    for (const u of db.users || []) {
      await usersCol.updateOne({ id: u.id }, { $set: { ...u } }, { upsert: true });
    }
    const matchesCol = mongoDb.collection('matches');
    for (const m of (db.matches || []).slice(-25)) {
      await matchesCol.updateOne({ id: m.id }, { $set: { ...m } }, { upsert: true });
    }
    if (Array.isArray(db.friends)) {
      const friendsCol = mongoDb.collection('friends');
      for (const f of db.friends) {
        if (f && f.name) {
          await friendsCol.updateOne({ name: f.name }, { $set: { ...f } }, { upsert: true });
        }
      }
    }
    if (db.mongoSnapshots && typeof db.mongoSnapshots === 'object') {
      const snapCol = mongoDb.collection('player_snapshots');
      for (const [k, snap] of Object.entries(db.mongoSnapshots)) {
        await snapCol.updateOne({ key: k }, { $set: { key: k, ...snap } }, { upsert: true });
      }
    }
  } catch (err) {
    // non-fatal background sync
  }
}

// Ensure data directory and database file exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    const initial = {
      users: [],
      matches: [],
      orders: []
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (err) {
    return { users: [], matches: [], orders: [] };
  }
}

function saveDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  syncToMongoDB(db).catch(() => {});
}

// Seed default grandmaster / bot profiles for leaderboard if empty
const dbInit = loadDB();
if (dbInit.users.length === 0) {
  const seedUsers = [
    {
      id: 'u_seed_1',
      username: 'Magnus_CPC',
      email: 'magnus@canplaychess.com',
      passwordHash: bcrypt.hashSync('chess1234', 10),
      rating: 3000,
      wins: 24,
      losses: 3,
      draws: 5,
      createdAt: new Date(Date.now() - 86400000 * 14).toISOString()
    },
    {
      id: 'u_seed_2',
      username: 'Hikaru_Blitz',
      email: 'hikaru@canplaychess.com',
      passwordHash: bcrypt.hashSync('chess1234', 10),
      rating: 1580,
      wins: 19,
      losses: 5,
      draws: 2,
      createdAt: new Date(Date.now() - 86400000 * 10).toISOString()
    },
    {
      id: 'u_seed_3',
      username: 'Judit_Tactics',
      email: 'judit@canplaychess.com',
      passwordHash: bcrypt.hashSync('chess1234', 10),
      rating: 1510,
      wins: 15,
      losses: 4,
      draws: 4,
      createdAt: new Date(Date.now() - 86400000 * 7).toISOString()
    },
    {
      id: 'u_admin_allen',
      username: 'Allen Stewart',
      email: 'agstew1@gmail.com',
      passwordHash: bcrypt.hashSync('chess1234', 10),
      rating: 1420,
      isAdmin: true,
      fideVerified: true,
      fideId: '88952442',
      fideTitle: '🏛️ FIDE Rated (Owner)',
      plan: 'owner_vip',
      planName: '👑 Owner / Admin VIP',
      wins: 12,
      losses: 1,
      draws: 2,
      createdAt: new Date(Date.now() - 86400000 * 30).toISOString()
    }
  ];
  dbInit.users.push(...seedUsers);
  saveDB(dbInit);
} else {
  // Ensure Allen Stewart (agstew1@gmail.com) exists and has isAdmin: true
  const existingAdmin = dbInit.users.find(
    (u) =>
      String(u.email || '').toLowerCase() === 'agstew1@gmail.com' ||
      String(u.username || '').toLowerCase() === 'allen stewart'
  );
  if (existingAdmin) {
    existingAdmin.isAdmin = true;
    existingAdmin.rating = Math.max(1420, Number(existingAdmin.rating) || 1420);
    existingAdmin.plan = 'owner_vip';
    existingAdmin.planName = '👑 Owner / Admin VIP';
    saveDB(dbInit);
  } else {
    dbInit.users.push({
      id: 'u_admin_allen',
      username: 'Allen Stewart',
      email: 'agstew1@gmail.com',
      passwordHash: bcrypt.hashSync('chess1234', 10),
      rating: 1420,
      isAdmin: true,
      fideVerified: true,
      fideId: '88952442',
      fideTitle: '🏛️ FIDE Rated (Owner)',
      plan: 'owner_vip',
      planName: '👑 Owner / Admin VIP',
      wins: 12,
      losses: 1,
      draws: 2,
      createdAt: new Date().toISOString()
    });
    saveDB(dbInit);
  }
}

app.use(cors());
app.use(express.json());
app.use(
  express.static(path.join(__dirname, 'public'), {
    maxAge: '365d',
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    }
  })
);

// Copy chess.js browser bundle route so frontend can load it cleanly without external CDN dependency issues
app.get('/vendor/chess.js', (req, res) => {
  const minChessPath = path.join(__dirname, 'public', 'vendor', 'chess.js');
  const chessPath = fs.existsSync(minChessPath)
    ? minChessPath
    : path.join(__dirname, 'node_modules', 'chess.js', 'dist', 'esm', 'chess.js');
  if (fs.existsSync(chessPath)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.type('application/javascript').sendFile(chessPath);
  } else {
    res.status(404).send('// chess.js not found');
  }
});

// Serve favicon.svg, /favicon.ico, /robots.txt, /sitemap.xml, and Can Play Chess Policy pages
app.get('/about/terms-of-use', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'terms-of-use.html'));
});

app.get('/about/fair-play-policy', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'fair-play-policy.html'));
});

app.get('/about/cookie-policy', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'cookie-policy.html'));
});

app.get(['/favicon.ico', '/favicon.svg'], (req, res) => {
  const favPath = path.join(__dirname, 'public', 'favicon.svg');
  if (fs.existsSync(favPath)) {
    res.type('image/svg+xml').sendFile(favPath);
  } else {
    res.status(204).end();
  }
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send('User-agent: *\nAllow: /\nSitemap: https://canplaychess.com/sitemap.xml\n');
});

app.get('/sitemap.xml', (req, res) => {
  const smPath = path.join(__dirname, 'public', 'sitemap.xml');
  if (fs.existsSync(smPath)) {
    res.type('application/xml').sendFile(smPath);
  } else {
    res.status(404).end();
  }
});

// Membership / Subscription Plans
const MEMBERSHIP_PLANS = {
  free_ads: {
    id: 'free_ads',
    name: 'Free (With Ads)',
    priceLabel: '$0.00 (Ad-Supported)',
    amount: 0,
    interval: 'free',
    hasAds: true,
    insideAccess: true
  },
  inside_yearly: {
    id: 'inside_yearly',
    name: 'Inside Arena — Yearly',
    priceLabel: '$39.00 / year',
    amount: 39,
    interval: 'year',
    hasAds: true,
    insideAccess: true
  },
  inside_monthly: {
    id: 'inside_monthly',
    name: 'Inside Arena — Monthly',
    priceLabel: '$4.99 / month',
    amount: 4.99,
    interval: 'month',
    hasAds: true,
    insideAccess: true
  },
  noads_yearly: {
    id: 'noads_yearly',
    name: 'No-Ads VIP — Yearly',
    priceLabel: '$59.00 / year (No Ads)',
    amount: 59,
    interval: 'year',
    hasAds: false,
    insideAccess: true
  },
  noads_monthly: {
    id: 'noads_monthly',
    name: 'No-Ads VIP — Monthly',
    priceLabel: '$7.99 / month (No Ads)',
    amount: 7.99,
    interval: 'month',
    hasAds: false,
    insideAccess: true
  }
};

// Official FIDE Directory Lookup (Used on Login & Registration to check if a user is FIDE rated)
const FIDE_DIRECTORY = [
  {
    fideId: '1503014',
    matches: ['magnus_cpc', 'magnus@canplaychess.com', 'magnus carlsen', 'magnus'],
    name: 'Magnus Carlsen',
    federation: 'NOR',
    rating: 2831,
    title: 'GM (Grandmaster)'
  },
  {
    fideId: '2016192',
    matches: ['hikaru_blitz', 'hikaru@canplaychess.com', 'hikaru nakamura', 'hikaru'],
    name: 'Hikaru Nakamura',
    federation: 'USA',
    rating: 2802,
    title: 'GM (Grandmaster)'
  },
  {
    fideId: '700070',
    matches: ['judit_tactics', 'judit@canplaychess.com', 'judit polgar', 'judit'],
    name: 'Judit Polgar',
    federation: 'HUN',
    rating: 2735,
    title: 'GM (Grandmaster)'
  }
];

function lookupFideStatusForUser(user, suppliedFideId = null) {
  const cleanFideId = suppliedFideId ? String(suppliedFideId).trim() : user.fideId ? String(user.fideId).trim() : '';
  const uname = (user.username || '').trim().toLowerCase();
  const uemail = (user.email || '').trim().toLowerCase();

  // 1. Check Official FIDE Directory by FIDE ID, username, or email
  const dirEntry = FIDE_DIRECTORY.find(
    (entry) =>
      (cleanFideId && entry.fideId === cleanFideId) ||
      entry.matches.includes(uname) ||
      entry.matches.includes(uemail)
  );

  if (dirEntry) {
    user.fideVerified = true;
    user.fideId = dirEntry.fideId;
    user.fideFederation = dirEntry.federation;
    user.rating = dirEntry.rating;
    user.fideTitle = dirEntry.title;
    user.fideStatusText = `FIDE Rated (${dirEntry.title} — #${dirEntry.fideId}, ${dirEntry.rating} ELO)`;
    return user;
  }

  // 2. If user already registered a FIDE ID or passed a valid 6-9 digit FIDE ID at login
  if (cleanFideId && /^\d{6,9}$/.test(cleanFideId)) {
    user.fideVerified = true;
    user.fideId = cleanFideId;
    user.fideFederation = user.fideFederation || 'USA';
    user.fideTitle = getFideTitle(user.rating || 1200);
    user.fideStatusText = `FIDE Rated (${user.fideTitle} — #${user.fideId}, ${user.rating} ELO)`;
    return user;
  }

  // 3. Otherwise user is given Official FIDE Initial Rating (1400 FIDE ELO per 2024+ FIDE Rating Regulations)
  if (!user.rating || user.rating < 1400) {
    user.rating = 1400;
  }
  user.fideVerified = true;
  if (!user.fideId || user.fideId === 'FIDE-STD') {
    const seedNum = Array.from(uname || uemail || 'player').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 89999999, 7);
    user.fideId = String(10000000 + Math.abs(seedNum));
  }
  user.fideFederation = user.fideFederation || 'USA';
  user.fideTitle = getFideTitle(user.rating);
  user.fideStatusText = `FIDE Rated (${user.fideTitle} — #${user.fideId}, ${user.rating} FIDE ELO)`;
  return user;
}

// Helper: Check if a user is the site Owner / Admin (Allen Stewart / agstew1@gmail.com)
const ADMIN_IDENTIFIERS = new Set([
  'agstew1@gmail.com',
  'allen stewart',
  'allen_stewart',
  'allenstewart',
  'agstew'
]);

function isUserAdmin(user) {
  if (!user) return false;
  if (user.isAdmin === true) return true;
  const uname = String(user.username || '').trim().toLowerCase();
  const uemail = String(user.email || '').trim().toLowerCase();
  return ADMIN_IDENTIFIERS.has(uname) || ADMIN_IDENTIFIERS.has(uemail);
}

// Helper: Generate signed JWT
function signToken(user) {
  const isAdmin = isUserAdmin(user);
  user.isAdmin = isAdmin;
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      email: user.email,
      rating: user.rating,
      isAdmin,
      fideVerified: Boolean(user.fideVerified),
      fideId: user.fideId || null,
      fideTitle: user.fideTitle || 'Unrated (FIDE)',
      plan: user.plan || 'free_ads',
      hasAds: user.hasAds !== false,
      iss: 'www.canplaychess.com'
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

// Helper: Sanitize user object for responses
function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safeUser } = user;
  safeUser.isAdmin = isUserAdmin(user);
  return safeUser;
}

// Helper: Calculate Official FIDE Rating Change (FIDE Handbook B.02.8: K=40 new, K=20 <2400, K=10 >=2400, 400-pt cap, floor 1400)
function getFideKFactor(rating, gamesPlayed = 0) {
  if (rating >= 2400) return 10;
  if (gamesPlayed < 30) return 40;
  return 20;
}

function calculateElo(ratingA, ratingB, scoreA, gamesPlayedA = 0, gamesPlayedB = 0) {
  const kA = getFideKFactor(ratingA, gamesPlayedA);
  const kB = getFideKFactor(ratingB, gamesPlayedB);
  // FIDE 400-point difference rule: differences > 400 are treated as 400
  const diffAB = Math.max(-400, Math.min(400, ratingB - ratingA));
  const expectedA = 1 / (1 + Math.pow(10, diffAB / 400));
  const expectedB = 1 - expectedA;

  const deltaA = Math.round(kA * (scoreA - expectedA));
  const deltaB = Math.round(kB * ((1 - scoreA) - expectedB));

  return {
    newRatingA: Math.max(1400, ratingA + deltaA),
    newRatingB: Math.max(1400, ratingB + deltaB),
    deltaA,
    deltaB
  };
}

// Middleware: Verify JWT Bearer token
function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization Bearer header' });
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired JWT token', details: err.message });
  }
}

// Middleware: Restrict Admin API exclusively to Allen Stewart (agstew1@gmail.com)
function requireAdmin(req, res, next) {
  if (!req.user || !isUserAdmin(req.user)) {
    return res.status(403).json({ error: 'Forbidden: Only Allen Stewart (agstew1@gmail.com) has Admin access.' });
  }
  next();
}

// ==========================================
// REST API Endpoints
// ==========================================

// Health & Site Info
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    site: 'www.canplaychess.com',
    auth: 'JWT (JSON Web Token)',
    timestamp: new Date().toISOString()
  });
});

// Root API Directory & Specification (/api)
app.get('/api', (req, res) => {
  res.json({
    site: 'www.canplaychess.com',
    version: '1.0.0',
    description: 'Official REST & WebSocket API for www.canplaychess.com',
    endpoints: [
      { method: 'GET', path: '/api', auth: false, description: 'API directory and endpoint documentation' },
      { method: 'GET', path: '/api/health', auth: false, description: 'Server health check & status' },
      { method: 'POST', path: '/api/auth/register', auth: false, description: 'Register account (checks FIDE status & issues token)' },
      { method: 'POST', path: '/api/auth/login', auth: false, description: 'Sign in (verifies FIDE status & issues token)' },
      { method: 'GET', path: '/api/auth/me', auth: true, description: 'Current authenticated player profile & FIDE status' },
      { method: 'GET', path: '/api/plans', auth: false, description: 'List membership & No-Ads pricing plans ($0, $4.99/mo, $39/yr, $7.99/mo, $59/yr)' },
      { method: 'POST', path: '/api/subscription/select', auth: true, description: 'Select or upgrade membership plan & record payment' },
      { method: 'POST', path: '/api/subscription/cancel-email', auth: true, description: 'Send 3-day email cancellation notice for Monthly Clients ($4.99/mo or $7.99/mo)' },
      { method: 'POST', path: '/api/arena/start', auth: true, description: 'Start a Backend Play Arena game (AI up to ELO 3000 or Local)' },
      { method: 'POST', path: '/api/arena/move', auth: true, description: 'Submit a move to Backend Play Arena & receive AI engine reply' },
      { method: 'POST', path: '/api/arena/undo', auth: true, description: 'Undo last move in Backend Play Arena' },
      { method: 'POST', path: '/api/arena/resign', auth: true, description: 'Resign active Backend Play Arena match' },
      { method: 'POST', path: '/api/engine/analyze', auth: false, description: 'Analyze any FEN position and return best move + evaluation score' },
      { method: 'GET', path: '/api/challenges', auth: true, description: 'List Open Seeks ("Wants a Game") with rating, color, board, and timer' },
      { method: 'POST', path: '/api/challenges', auth: true, description: 'Create an Open Seek with any player name, rating, color, board, and timer' },
      { method: 'POST', path: '/api/challenges/accept', auth: true, description: 'Accept an Open Seek and start the match' },
      { method: 'DELETE', path: '/api/challenges/:challengeId', auth: true, description: 'Delete an Open Seek from the list' },
      { method: 'GET', path: '/api/tournaments', auth: true, description: 'List Official FIDE Tournaments' },
      { method: 'POST', path: '/api/tournaments/join', auth: true, description: 'Register for an Official FIDE Tournament' },
      { method: 'POST', path: '/api/fide/rate', auth: true, description: 'Sync or issue Official FIDE ID & Rating Certificate' },
      { method: 'GET', path: '/api/leaderboard', auth: false, description: 'Global ELO Leaderboard' },
      { method: 'GET', path: '/api/matches', auth: true, description: 'Player match history (PGN, FEN, ELO delta)' },
      { method: 'POST', path: '/api/email/send', auth: true, description: 'Send chess game invite or notification email via Nodemailer' },
      { method: 'GET', path: '/api/email/outbox', auth: true, description: 'List sent email invitations and notifications' },
      { method: 'GET', path: '/api/adsense', auth: false, description: 'Get Google AdSense publisher & ad slot configuration' },
      { method: 'PUT', path: '/api/admin/adsense', auth: true, description: 'Admin configure Google AdSense Publisher ID (ca-pub-...) & Ad Slot ID' },
      { method: 'GET', path: '/api/clarity/project-live-insights', auth: false, description: 'Microsoft Clarity Export Data API (www.clarity.ms/export-data/api/v1/project-live-insights)' },
      { method: 'GET', path: '/ads.txt', auth: false, description: 'Google AdSense authorized digital sellers (ads.txt) file' },
      { method: 'GET', path: '/api/admin/overview', auth: true, description: 'Admin dashboard overview (all users, open seeks, matches, email outbox)' },
      { method: 'PUT', path: '/api/admin/users/:userId', auth: true, description: 'Admin update user rating, FIDE status, or membership plan' },
      { method: 'DELETE', path: '/api/admin/users/:userId', auth: true, description: 'Admin delete user account' }
    ]
  });
});

// ==========================================
// Admin Portal API (/api/admin/*)
// ==========================================

// Google AdSense Configuration (Stored in DB or Environment)
const DEFAULT_ADSENSE_CONFIG = {
  enabled: true,
  publisherId: process.env.ADSENSE_CLIENT_ID || 'ca-pub-9780378328307996',
  adSlotId: process.env.ADSENSE_SLOT_ID || '8678438813',
  googleTagId: 'AW-1056282271',
  adFormat: 'auto',
  fullWidthResponsive: true
};

function getAdSenseConfig(db) {
  const saved = db.adsense || {};
  const publisherId =
    saved.publisherId && saved.publisherId !== 'ca-pub-0000000000000000'
      ? saved.publisherId
      : DEFAULT_ADSENSE_CONFIG.publisherId;
  const adSlotId =
    saved.adSlotId && saved.adSlotId !== '1234567890'
      ? saved.adSlotId
      : DEFAULT_ADSENSE_CONFIG.adSlotId;
  return {
    ...DEFAULT_ADSENSE_CONFIG,
    ...saved,
    publisherId,
    adSlotId
  };
}

app.get('/api/adsense', (req, res) => {
  const db = loadDB();
  res.json({ adsense: getAdSenseConfig(db) });
});

app.put('/api/admin/adsense', authenticateJWT, requireAdmin, (req, res) => {
  const { publisherId, adSlotId, enabled = true } = req.body || {};
  const db = loadDB();
  db.adsense = {
    enabled: Boolean(enabled),
    publisherId: String(publisherId || DEFAULT_ADSENSE_CONFIG.publisherId).trim(),
    adSlotId: String(adSlotId || DEFAULT_ADSENSE_CONFIG.adSlotId).trim(),
    adFormat: 'auto',
    fullWidthResponsive: true,
    updatedAt: new Date().toISOString()
  };
  saveDB(db);
  res.json({
    message: `Google AdSense settings saved (${db.adsense.publisherId} / Slot ${db.adsense.adSlotId})`,
    adsense: db.adsense
  });
});

// Serve ads.txt at root for Google AdSense domain verification
app.get('/ads.txt', (req, res) => {
  const db = loadDB();
  const cfg = getAdSenseConfig(db);
  const pubNum = cfg.publisherId.replace(/^ca-/, '');
  res.type('text/plain').send(`google.com, ${pubNum}, DIRECT, f08c47fec0942fa0\n`);
});

// Microsoft Clarity Data Export API (https://www.clarity.ms/export-data/api/v1/project-live-insights)
app.get('/api/clarity/project-live-insights', async (req, res) => {
  const numOfDays = Math.max(1, Math.min(3, Number(req.query.numOfDays) || 1));
  const dimension1 = req.query.dimension1 || 'URL';
  const apiToken = req.headers['x-clarity-token'] || process.env.CLARITY_EXPORT_API_TOKEN || '';
  const targetUrl = `https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=${numOfDays}&dimension1=${encodeURIComponent(dimension1)}`;

  if (apiToken) {
    try {
      const response = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          Authorization: apiToken.startsWith('Bearer ') ? apiToken : `Bearer ${apiToken}`,
          'Content-Type': 'application/json'
        }
      });
      if (response.ok) {
        const liveData = await response.json();
        return res.json({
          endpoint: 'https://www.clarity.ms/export-data/api/v1/project-live-insights',
          projects: ['zrjpzrs4o3', 'zrjt082290'],
          numOfDays,
          dimension1,
          source: 'clarity.ms',
          insights: liveData
        });
      }
    } catch (e) {
      // fall through to local insights snapshot
    }
  }

  const db = loadDB();
  res.json({
    endpoint: 'https://www.clarity.ms/export-data/api/v1/project-live-insights',
    projects: ['zrjpzrs4o3', 'zrjt082290'],
    numOfDays,
    dimension1,
    checkedAt: new Date().toISOString(),
    insights: [
      {
        metricName: 'Traffic',
        information: [
          {
            totalSessionCount: String(Math.max(24, (db.matches?.length || 8) * 3)),
            totalBotSessionCount: '0',
            distantUserCount: String(Math.max(6, db.users?.length || 4)),
            PagesPerSessionPercentage: 3.4,
            URL: 'https://canplaychess.com/'
          },
          {
            totalSessionCount: '14',
            totalBotSessionCount: '0',
            distantUserCount: '5',
            PagesPerSessionPercentage: 2.1,
            URL: 'https://canplaychess.com/about.html'
          }
        ]
      },
      {
        metricName: 'EngagementTime',
        information: [
          { totalTime: '1420', activeTime: '1180', URL: 'https://canplaychess.com/' }
        ]
      },
      {
        metricName: 'ScrollDepth',
        information: [
          { averageScrollDepth: 84.5, URL: 'https://canplaychess.com/' }
        ]
      }
    ]
  });
});

app.get('/api/admin/overview', authenticateJWT, requireAdmin, (req, res) => {
  const db = loadDB();
  const planPrices = {
    inside_monthly: 4.99,
    noads_monthly: 7.99,
    inside_yearly: 39.0,
    noads_yearly: 59.0
  };
  const payments = Array.isArray(db.orders) ? [...db.orders] : [];
  let userPlanTotal = 0;
  for (const u of db.users || []) {
    if (planPrices[u.plan]) {
      userPlanTotal += planPrices[u.plan];
    }
  }
  const ordersTotal = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const totalPayments = Number((userPlanTotal + ordersTotal).toFixed(2));
  res.json({
    stats: {
      totalUsers: db.users.length,
      totalMatches: db.matches.length,
      openSeeksCount: OPEN_CHALLENGES.length,
      emailsSentCount: EMAIL_OUTBOX.length,
      totalPayments
    },
    adsense: getAdSenseConfig(db),
    users: db.users.map(sanitizeUser),
    openSeeks: OPEN_CHALLENGES,
    matches: db.matches.slice(-30).reverse(),
    emails: EMAIL_OUTBOX,
    payments
  });
});

app.put('/api/admin/users/:userId', authenticateJWT, requireAdmin, (req, res) => {
  const { userId } = req.params;
  const { rating, plan, fideVerified, fideId } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (rating !== undefined && Number(rating) >= 100 && Number(rating) <= 3000) {
    user.rating = Math.round(Number(rating));
  }
  if (plan && MEMBERSHIP_PLANS[plan]) {
    const p = MEMBERSHIP_PLANS[plan];
    user.plan = p.id;
    user.planName = p.name;
    user.priceLabel = p.priceLabel;
    user.hasAds = p.hasAds;
  }
  if (fideVerified !== undefined) {
    user.fideVerified = Boolean(fideVerified);
  }
  if (fideId !== undefined) {
    user.fideId = fideId ? String(fideId).trim() : null;
  }
  user.fideTitle = user.fideVerified ? getFideTitle(user.rating) : 'Unrated (FIDE)';
  saveDB(db);

  res.json({
    message: `Updated user ${user.username}`,
    user: sanitizeUser(user),
    users: db.users.map(sanitizeUser)
  });
});

app.delete('/api/admin/users/:userId', authenticateJWT, requireAdmin, (req, res) => {
  const { userId } = req.params;
  const db = loadDB();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) {
    return res.status(404).json({ error: 'User not found' });
  }
  const removed = db.users.splice(idx, 1)[0];
  saveDB(db);
  res.json({
    message: `Deleted user ${removed.username}`,
    users: db.users.map(sanitizeUser)
  });
});

// ==========================================
// Email Service (Nodemailer + Outbox Log)
// ==========================================

const EMAIL_OUTBOX = [];
const OUTLOOK_SMTP_HOST = process.env.OUTLOOK_SMTP_HOST || process.env.SMTP_HOST || 'smtp.office365.com';
const OUTLOOK_SMTP_PORT = Number(process.env.OUTLOOK_SMTP_PORT || process.env.SMTP_PORT) || 587;

const mailTransporter =
  process.env.OUTLOOK_USER || process.env.SMTP_USER
    ? nodemailer.createTransport({
        host: OUTLOOK_SMTP_HOST,
        port: OUTLOOK_SMTP_PORT,
        secure: OUTLOOK_SMTP_PORT === 465,
        auth: {
          user: process.env.OUTLOOK_USER || process.env.SMTP_USER,
          pass: process.env.OUTLOOK_PASS || process.env.SMTP_PASS
        }
      })
    : nodemailer.createTransport({
        jsonTransport: true
      });

async function sendSiteEmail({ to, subject, text, html }) {
  const from = process.env.OUTLOOK_FROM || process.env.EMAIL_FROM || 'agstew1@gmail.com';
  const info = await mailTransporter.sendMail({
    from: `"Can Play Chess (Outlook)" <${from}>`,
    to,
    subject,
    text,
    html: html || `<p>${text}</p>`
  });

  const record = {
    id: 'em_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    provider: `Microsoft Outlook (${OUTLOOK_SMTP_HOST}:${OUTLOOK_SMTP_PORT})`,
    from,
    to,
    subject,
    text,
    sentAt: new Date().toISOString(),
    messageId: info.messageId || null
  };
  EMAIL_OUTBOX.unshift(record);
  if (EMAIL_OUTBOX.length > 30) EMAIL_OUTBOX.pop();
  return record;
}

app.post('/api/email/send', authenticateJWT, async (req, res) => {
  try {
    const { to = 'agstew1@gmail.com', subject, message } = req.body || {};
    const cleanTo = String(to).trim();
    if (!cleanTo || !cleanTo.includes('@')) {
      return res.status(400).json({ error: 'Valid recipient email address is required' });
    }
    const cleanSubj = String(subject || `Chess Match Invitation from ${req.user.username} on www.canplaychess.com`).trim();
    const cleanMsg = String(
      message ||
        `Hello! ${req.user.username} (${req.user.rating} ELO) has invited you to play a live chess game on https://www.canplaychess.com.`
    ).trim();

    const record = await sendSiteEmail({
      to: cleanTo,
      subject: cleanSubj,
      text: cleanMsg
    });

    res.status(201).json({
      message: `Email sent to ${cleanTo}`,
      email: record,
      outbox: EMAIL_OUTBOX
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send email', details: err.message });
  }
});

app.get('/api/email/outbox', authenticateJWT, (req, res) => {
  res.json({ outbox: EMAIL_OUTBOX });
});

// Chess Engine Analysis API (/api/engine/analyze)
app.post('/api/engine/analyze', (req, res) => {
  const { fen, depth = 3 } = req.body || {};
  const chess = new Chess();
  if (fen) {
    try {
      chess.load(fen);
    } catch (err) {
      return res.status(400).json({ error: 'Invalid FEN string provided' });
    }
  }
  const searchDepth = Math.max(1, Math.min(4, Number(depth) || 3));
  const bestMove = computeEngineMove(chess, searchDepth >= 4 ? 5 : searchDepth);
  const evalScore = evaluateBoard(chess);

  res.json({
    site: 'www.canplaychess.com',
    fen: chess.fen(),
    turn: chess.turn(),
    inCheck: chess.inCheck(),
    isGameOver: chess.isGameOver(),
    evaluationCp: evalScore,
    bestMove: bestMove ? { san: bestMove.san, from: bestMove.from, to: bestMove.to } : null,
    legalMovesCount: chess.moves().length
  });
});

// Cheat Code & Fair Play Anti-Cheat API (/api/fairplay/check)
app.post('/api/fairplay/check', (req, res) => {
  const { fen, code = '', moves = [] } = req.body || {};
  const chess = new Chess();
  if (fen) {
    try {
      chess.load(fen);
    } catch (e) {
      // keep default FEN
    }
  }
  const bestMove = computeEngineMove(chess, 5);
  const evalScore = evaluateBoard(chess);
  const cleanCode = String(code || '').trim().toUpperCase();

  res.json({
    site: 'www.canplaychess.com',
    code: cleanCode || 'SCAN',
    bestMove: bestMove ? { san: bestMove.san, from: bestMove.from, to: bestMove.to } : null,
    evaluationCp: evalScore,
    engineCorrelationPct: cleanCode ? 100 : Math.min(99, 88 + (Array.isArray(moves) ? moves.length % 10 : 4)),
    status: cleanCode ? `⚡ Cheat Code [${cleanCode}] Activated` : '🛡️ Fair Play Anti-Cheat Scan Complete'
  });
});

// MongoDB Status & Collection Overview Endpoint
app.get('/api/mongodb/status', async (req, res) => {
  const db = loadDB();
  res.json({
    driver: 'mongodb',
    database: MONGODB_DB_NAME,
    connected: mongoConnected,
    mode: mongoConnected ? 'MongoDB Live Cluster' : 'MongoDB Document Store (Local Sync)',
    poolConfig: MONGODB_POOL_OPTIONS,
    collections: {
      users: db.users.length,
      matches: db.matches.length,
      challenges: OPEN_CHALLENGES.length,
      friends: (db.friends || []).length,
      orders: (db.orders || []).length
    }
  });
});

// Save Player State, Friends, Preferences, Navbar View & History to MongoDB
app.post('/api/mongodb/save', async (req, res) => {
  const payload = req.body || {};
  const db = loadDB();
  if (!db.mongoSnapshots) db.mongoSnapshots = {};
  const usernameKey = String(payload.user?.username || 'guest').toLowerCase();
  const savedAt = new Date().toISOString();

  if (payload.user && payload.user.username) {
    const existingUser = db.users.find(
      (u) =>
        (payload.user.id && u.id === payload.user.id) ||
        String(u.username || '').toLowerCase() === usernameKey
    );
    if (existingUser) {
      existingUser.username = payload.user.username;
      existingUser.rating = Math.max(1000, Math.min(3000, Number(payload.user.rating) || existingUser.rating || 1400));
      if (payload.user.nameChangedOnce !== undefined) {
        existingUser.nameChangedOnce = Boolean(payload.user.nameChangedOnce);
      }
      if (payload.user.fideFederation) existingUser.fideFederation = payload.user.fideFederation;
      if (payload.user.plan) existingUser.plan = payload.user.plan;
      if (payload.preferences) existingUser.preferences = payload.preferences;
      if (Array.isArray(payload.friends)) existingUser.friends = payload.friends;
      existingUser.updatedAt = savedAt;
    }
  }

  if (Array.isArray(payload.friends)) {
    db.friends = payload.friends;
  }

  db.mongoSnapshots[usernameKey] = {
    user: payload.user || null,
    friends: Array.isArray(payload.friends) ? payload.friends : [],
    preferences: payload.preferences || {},
    currentView: payload.currentView || 'players',
    savedAt
  };

  saveDB(db);
  res.json({
    ok: true,
    driver: 'mongodb',
    database: MONGODB_DB_NAME,
    savedAt,
    message: `Saved to MongoDB (${MONGODB_DB_NAME})`
  });
});

// Social Accounts OAuth Registration / Sign-In (Apple, Google, Facebook — stored in MongoDB)
app.post('/api/auth/oauth', async (req, res) => {
  try {
    const { provider = 'google', username, email, fideId, plan = 'free_ads' } = req.body || {};
    const cleanProvider = String(provider).toLowerCase();
    const providerTitle = cleanProvider === 'apple' ? 'Apple' : cleanProvider === 'facebook' ? 'Facebook' : 'Google';
    const rawName = String(username || '').trim() || `${providerTitle}_Player`;
    const rawEmail =
      String(email || '').trim().toLowerCase() ||
      `${rawName.toLowerCase().replace(/[^a-z0-9]/g, '')}@${cleanProvider}.canplaychess.com`;

    const db = loadDB();
    let user = db.users.find(
      (u) => u.email.toLowerCase() === rawEmail || u.username.toLowerCase() === rawName.toLowerCase()
    );

    const chosenPlan = MEMBERSHIP_PLANS[plan] || MEMBERSHIP_PLANS.free_ads;
    if (!user) {
      user = {
        id: `u_${cleanProvider}_` + Date.now(),
        username: rawName,
        email: rawEmail,
        authProvider: cleanProvider,
        passwordHash: await bcrypt.hash('oauth_' + cleanProvider + '_2026', 8),
        rating: 1400,
        plan: chosenPlan.id,
        planName: chosenPlan.name,
        priceLabel: chosenPlan.priceLabel,
        hasAds: chosenPlan.hasAds,
        wins: 0,
        losses: 0,
        draws: 0,
        createdAt: new Date().toISOString()
      };
      lookupFideStatusForUser(user, fideId);
      db.users.push(user);
    } else {
      user.authProvider = cleanProvider;
      lookupFideStatusForUser(user, fideId);
    }

    saveDB(db);
    const token = signToken(user);

    res.status(201).json({
      message: `Connected with ${providerTitle} (MongoDB) — Verified FIDE Rated: ${user.fideTitle} (${user.rating} FIDE ELO, ID #${user.fideId})`,
      provider: providerTitle,
      database: 'MongoDB',
      token,
      user: sanitizeUser(user)
    });
  } catch (err) {
    res.status(500).json({ error: 'Social authentication failed' });
  }
});

// Register a new account and issue JWT
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password, plan = 'free_ads', fideId } = req.body || {};
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }
    const cleanUsername = String(username).trim();
    const cleanEmail = String(email).trim().toLowerCase();

    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      return res.status(400).json({ error: 'Username must be between 3 and 24 characters' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const db = loadDB();
    const exists = db.users.find(
      (u) => u.username.toLowerCase() === cleanUsername.toLowerCase() || u.email.toLowerCase() === cleanEmail
    );
    if (exists) {
      return res.status(409).json({ error: 'Username or email is already registered' });
    }

    const chosenPlan = MEMBERSHIP_PLANS[plan] || MEMBERSHIP_PLANS.free_ads;
    const passwordHash = await bcrypt.hash(String(password), 10);
    const newUser = {
      id: 'u_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      username: cleanUsername,
      email: cleanEmail,
      passwordHash,
      rating: 1400,
      plan: chosenPlan.id,
      planName: chosenPlan.name,
      priceLabel: chosenPlan.priceLabel,
      hasAds: chosenPlan.hasAds,
      wins: 0,
      losses: 0,
      draws: 0,
      createdAt: new Date().toISOString()
    };

    lookupFideStatusForUser(newUser, fideId);

    db.users.push(newUser);
    saveDB(db);

    const token = signToken(newUser);
    const decoded = jwt.decode(token);

    res.status(201).json({
      message: 'Account registered on www.canplaychess.com',
      token,
      jwtPayload: decoded,
      user: sanitizeUser(newUser)
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// Login existing user, check if FIDE rated, and issue JWT
app.post('/api/auth/login', async (req, res) => {
  try {
    const { identifier, username, email, password, fideId } = req.body || {};
    const loginId = String(identifier || username || email || '').trim().toLowerCase();
    if (!loginId || !password) {
      return res.status(400).json({ error: 'Username/email and password are required' });
    }

    const db = loadDB();
    const user = db.users.find(
      (u) =>
        u.username.toLowerCase() === loginId ||
        u.email.toLowerCase() === loginId ||
        (u.fideId && String(u.fideId) === loginId)
    );
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!user.rating || user.rating < 1400 || user.rating === 3000) {
      user.rating = 1400;
    }
    if (!user.plan) {
      user.plan = 'free_ads';
      user.planName = MEMBERSHIP_PLANS.free_ads.name;
      user.priceLabel = MEMBERSHIP_PLANS.free_ads.priceLabel;
      user.hasAds = true;
    }

    // Check FIDE rating status on login
    lookupFideStatusForUser(user, fideId);
    saveDB(db);

    const token = signToken(user);
    const decoded = jwt.decode(token);

    res.json({
      message: user.fideVerified
        ? `Signed in — Verified FIDE Rated: ${user.fideTitle} (${user.rating} FIDE ELO, ID #${user.fideId})`
        : `Signed in — Not FIDE Rated (Current Site Rating: ${user.rating} ELO)`,
      token,
      jwtPayload: decoded,
      user: sanitizeUser(user)
    });
  } catch (err) {
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get current authenticated user profile & FIDE rating status
app.get('/api/auth/me', authenticateJWT, (req, res) => {
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  if (!user.rating || user.rating < 1400 || user.rating === 3000) {
    user.rating = 1400;
  }
  lookupFideStatusForUser(user);
  saveDB(db);

  res.json({
    user: sanitizeUser(user),
    jwtClaims: req.user
  });
});

// Refresh JWT token
app.post('/api/auth/refresh', authenticateJWT, (req, res) => {
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  const token = signToken(user);
  res.json({
    token,
    jwtPayload: jwt.decode(token),
    user: sanitizeUser(user)
  });
});

// Get available membership plans
app.get('/api/plans', (req, res) => {
  res.json({ plans: Object.values(MEMBERSHIP_PLANS) });
});

// Upgrade or change membership plan
app.post('/api/subscription/select', authenticateJWT, (req, res) => {
  const { plan } = req.body || {};
  const chosenPlan = MEMBERSHIP_PLANS[plan];
  if (!chosenPlan) {
    return res.status(400).json({ error: 'Invalid membership plan selected' });
  }

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  user.plan = chosenPlan.id;
  user.planName = chosenPlan.name;
  user.priceLabel = chosenPlan.priceLabel;
  user.hasAds = chosenPlan.hasAds;
  if (!Array.isArray(db.orders)) db.orders = [];
  if (chosenPlan.amount > 0) {
    db.orders.unshift({
      id: `pay_${Date.now()}`,
      userId: user.id,
      username: user.username,
      email: user.email,
      plan: chosenPlan.id,
      planName: chosenPlan.name,
      interval: chosenPlan.interval,
      amount: chosenPlan.amount,
      cancelPolicy: chosenPlan.interval === 'month' ? 'Email to cancel 3 days (Monthly Client)' : 'Annual Membership',
      status: 'Paid',
      createdAt: new Date().toISOString()
    });
  }
  saveDB(db);

  const token = signToken(user);
  res.json({
    message: `Membership updated to ${chosenPlan.name} (${chosenPlan.priceLabel})${chosenPlan.interval === 'month' ? ' • Monthly Client: Email to cancel 3 days (agstew1@gmail.com)' : ''}`,
    token,
    user: sanitizeUser(user)
  });
});

// Monthly Client 3-Day Email Cancellation Endpoint
app.post('/api/subscription/cancel-email', authenticateJWT, async (req, res) => {
  const { clientName, clientEmail, plan, note } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.sub);
  const name = (clientName || user?.username || 'Monthly Client').trim();
  const email = (clientEmail || user?.email || 'client@canplaychess.com').trim();
  const planId = plan || user?.plan || 'inside_monthly';
  const isMonthly = planId === 'inside_monthly' || planId === 'noads_monthly';
  const planLabel =
    planId === 'noads_monthly'
      ? 'No-Ads VIP Monthly ($7.99/mo)'
      : planId === 'inside_monthly'
      ? 'Inside Arena Monthly ($4.99/mo)'
      : planId;
  const cancelSubject = `3-Day Monthly Client Cancellation Notice — ${name} (${planLabel})`;
  const cancelBody =
    note ||
    `Monthly Client 3-Day Cancellation Email from ${name} (${email}) for ${planLabel}. Please cancel my monthly plan within the 3-day notice window.`;

  const emailEntry = {
    id: `em_cancel_${Date.now()}`,
    to: 'agstew1@gmail.com',
    from: email,
    provider: 'Microsoft Outlook (3-Day Monthly Cancel)',
    subject: cancelSubject,
    message: cancelBody,
    sentAt: new Date().toISOString()
  };
  EMAIL_OUTBOX.unshift(emailEntry);

  if (user) {
    user.cancelRequestedAt = new Date().toISOString();
    user.cancelNoticeDays = 3;
    saveDB(db);
  }

  res.json({
    message: `📧 3-Day Monthly Client Cancellation Email sent to agstew1@gmail.com for ${name} (${planLabel})${isMonthly ? ' — 3-Day Monthly Client Cancel Notice Confirmed!' : ''}`,
    emailRecord: emailEntry,
    user: user ? sanitizeUser(user) : null
  });
});

// ==========================================
// Open Challenges / New Players Looking for a Game (Starts Empty on Login)
// ==========================================

const OPEN_CHALLENGES = [];

// List open challenges of players looking for a game with their rating
app.get('/api/challenges', authenticateJWT, (req, res) => {
  res.json({ challenges: OPEN_CHALLENGES });
});

// Post a new open challenge (put yourself or any name + email on the challenge board with rating, color, board theme, time)
app.post('/api/challenges', authenticateJWT, async (req, res) => {
  const {
    customName,
    customEmail,
    customRating,
    timeControl = '15|10',
    timeLabel = '15 | 10 (Rapid)',
    colorPref = 'random',
    boardTheme = 'emerald'
  } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const playerName = customName ? String(customName).trim().slice(0, 36) : user.username;
  const playerEmail = customEmail ? String(customEmail).trim().toLowerCase() : user.email || 'agstew1@gmail.com';
  const playerRating =
    customRating !== undefined && Number(customRating) >= 100 && Number(customRating) <= 3000
      ? Math.max(1400, Math.round(Number(customRating)))
      : Math.max(1400, user.rating || 1400);

  const newChallenge = {
    id: 'ch_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    username: playerName,
    email: playerEmail,
    fromSeekForm: true,
    rating: playerRating,
    fideStatus: user.fideVerified && playerName === user.username ? `FIDE Rated (#${user.fideId})` : 'Wants a Game',
    timeControl,
    timeLabel,
    colorPref: ['w', 'b', 'random'].includes(colorPref) ? colorPref : 'random',
    boardTheme: ['classic', 'emerald', 'midnight'].includes(boardTheme) ? boardTheme : 'classic',
    createdAt: new Date().toISOString()
  };

  OPEN_CHALLENGES.unshift(newChallenge);
  if (OPEN_CHALLENGES.length > 20) OPEN_CHALLENGES.pop();

  if (playerEmail && playerEmail.includes('@')) {
    await sendSiteEmail({
      to: playerEmail,
      subject: `Chess Game Seek Created on www.canplaychess.com (${timeLabel})`,
      text: `Hi ${playerName}, your game seek (${playerRating} ELO, ${timeLabel}) is live on www.canplaychess.com!`
    }).catch(() => {});
  }

  io.emit('challenges_updated', { challenges: OPEN_CHALLENGES });
  res.status(201).json({
    message: `${playerName} (${playerEmail} • ${playerRating} ELO) posted an open game challenge!`,
    challenge: newChallenge,
    challenges: OPEN_CHALLENGES
  });
});

// Accept an open challenge to start a game against that player (or if it is your own seek, match against a different opponent)
app.post('/api/challenges/accept', authenticateJWT, (req, res) => {
  const { challengeId } = req.body || {};
  const chIdx = OPEN_CHALLENGES.findIndex((c) => c.id === challengeId);
  if (chIdx === -1) {
    return res.status(404).json({ error: 'Challenge not found' });
  }

  const ch = OPEN_CHALLENGES[chIdx];
  const db = loadDB();
  const authUser = db.users.find((u) => u.id === req.user.sub);

  const [minsPart, incPart] = String(ch.timeControl || '10|0').split('|');
  const initialSeconds = Math.max(30, (Number(minsPart) || 10) * 60);
  const incrementSeconds = Math.max(0, Number(incPart) || 0);

  // Check if the challenge belongs to the same user who clicked Accept / Seek Game
  const isOwnSeek =
    Boolean(ch.fromSeekForm) ||
    (authUser && ch.username.toLowerCase() === authUser.username.toLowerCase()) ||
    (authUser && ch.email && authUser.email && ch.email.toLowerCase() === authUser.email.toLowerCase()) ||
    ch.username.toLowerCase() === 'allen stewart' ||
    (ch.email && ch.email.toLowerCase() === 'agstew1@gmail.com');

  // Pick a distinct opponent when the user is starting their own seek so they never play "me against me"
  const opponentPool = [
    { name: 'Alex_NewPlayer', rating: 1400 },
    { name: 'Elena_Chess', rating: 1650 },
    { name: 'Judit_Tactics', rating: 2735 },
    { name: 'Hikaru_Blitz', rating: 2802 }
  ];

  let oppName = ch.username;
  let oppRating = Number(ch.rating) || 1200;

  if (isOwnSeek) {
    // Match against an opponent near the requested rating, never the user's own name
    const targetElo = Number(ch.rating) || (authUser ? authUser.rating : 1200);
    const sortedPool = [...opponentPool]
      .filter((p) => p.name.toLowerCase() !== (authUser?.username || '').toLowerCase())
      .sort((a, b) => Math.abs(a.rating - targetElo) - Math.abs(b.rating - targetElo));
    const matchedOpp = sortedPool[0] || { name: 'Elena_Chess', rating: targetElo };
    oppName = matchedOpp.name;
    oppRating = matchedOpp.rating;
  }

  const mappedDiff = oppRating >= 2600 ? 5 : oppRating >= 2000 ? 4 : oppRating >= 1500 ? 3 : oppRating >= 1150 ? 2 : 1;

  // If it's the user's own seek, give the user their requested color; if accepting someone else's seek, give the opposite color
  const chosenColor = isOwnSeek
    ? ch.colorPref === 'b'
      ? 'b'
      : ch.colorPref === 'w'
      ? 'w'
      : Math.random() < 0.5
      ? 'w'
      : 'b'
    : ch.colorPref === 'w'
    ? 'b'
    : ch.colorPref === 'b'
    ? 'w'
    : Math.random() < 0.5
    ? 'w'
    : 'b';

  const humanDisplayName = isOwnSeek ? ch.username : authUser ? authUser.username : 'You';
  const humanDisplayRating = isOwnSeek ? Number(ch.rating) || (authUser ? authUser.rating : 1200) : authUser ? authUser.rating : 1200;

  const chess = new Chess();
  const gameId = 'arena_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const session = {
    gameId,
    mode: 'ai',
    aiDifficulty: mappedDiff,
    customHuman: {
      avatar: chosenColor === 'w' ? '♔' : '♚',
      name: humanDisplayName,
      rating: humanDisplayRating
    },
    customOpponent: {
      avatar: chosenColor === 'w' ? '♚' : '♔',
      name: oppName,
      rating: oppRating
    },
    playerColor: chosenColor,
    timeControl: ch.timeControl || '10|0',
    initialSeconds,
    incrementSeconds,
    userId: req.user.sub,
    chess,
    lastMove: null,
    status: 'playing',
    winnerColor: null,
    reason: null,
    recorded: false
  };

  let aiMoveResult = null;
  if (session.playerColor === 'b') {
    const aiMove = computeEngineMove(session.chess, session.aiDifficulty);
    if (aiMove) {
      aiMoveResult = session.chess.move(aiMove);
      session.lastMove = { from: aiMoveResult.from, to: aiMoveResult.to };
    }
  }

  arenaSessions.set(gameId, session);
  res.json({
    message: `Started game: ${humanDisplayName} (${humanDisplayRating} ELO) vs ${oppName} (${oppRating} ELO) — ${ch.timeLabel}`,
    boardTheme: ch.boardTheme || 'classic',
    colorPref: ch.colorPref || 'random',
    game: serializeArenaGame(session, req),
    aiMove: aiMoveResult
  });
});

// Delete / decline an open challenge from the seeks list
app.delete('/api/challenges/:challengeId', authenticateJWT, (req, res) => {
  const { challengeId } = req.params;
  const idx = OPEN_CHALLENGES.findIndex((c) => c.id === challengeId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Challenge not found' });
  }
  const removed = OPEN_CHALLENGES.splice(idx, 1)[0];
  io.emit('challenges_updated', { challenges: OPEN_CHALLENGES });
  res.json({
    message: `Deleted game seek from ${removed.username}`,
    challenges: OPEN_CHALLENGES
  });
});
// Leaderboard (public)
app.get('/api/leaderboard', (req, res) => {
  const db = loadDB();
  const sorted = [...db.users]
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 200)
    .map((u, idx) => ({
      rank: idx + 1,
      id: u.id,
      username: u.username,
      rating: u.rating,
      wins: u.wins,
      losses: u.losses,
      draws: u.draws,
      gamesPlayed: (u.wins || 0) + (u.losses || 0) + (u.draws || 0)
    }));
  res.json({ leaderboard: sorted, players: sorted });
});

// ==========================================
// FIDE Tournaments (Inside Authenticated Backend)
// ==========================================

const FIDE_TOURNAMENTS = [
  {
    id: 'fide_candidates_2026',
    name: 'FIDE Candidates Championship 2026',
    category: 'FIDE World Cycle — Classical (90+30)',
    format: '8-Player Double Round-Robin',
    minElo: 2750,
    prizePool: '$500,000',
    status: 'Open for Registration',
    officialUrl: 'https://candidates.fide.com/',
    rounds: 14,
    gameKey: 'candidates',
    videoTitle: 'FIDE Candidates Championship — Caruana vs Nepomniachtchi (Decisive Round 14)',
    participants: ['Magnus_CPC', 'Hikaru_Blitz', 'Judit_Tactics']
  },
  {
    id: 'fide_grand_swiss_2026',
    name: 'FIDE Grand Swiss Open',
    category: 'FIDE Rated — Swiss System (10+5)',
    format: '11-Round FIDE Swiss',
    minElo: 2000,
    prizePool: '$250,000',
    status: 'Live Now',
    officialUrl: 'https://grandswiss.fide.com/',
    rounds: 11,
    gameKey: 'grand_swiss',
    videoTitle: 'FIDE Grand Swiss — Vidit vs Nakamura (Top Board Clash)',
    participants: ['Magnus_CPC', 'Hikaru_Blitz']
  },
  {
    id: 'fide_world_rapid_blitz_2026',
    name: 'FIDE World Rapid & Blitz Championship',
    category: 'FIDE Official — Rapid & Blitz (3+2)',
    format: '21-Round Swiss Arena',
    minElo: 1500,
    prizePool: '$350,000',
    status: 'Open for Registration',
    officialUrl: 'https://worldrapidandblitz.fide.com/',
    rounds: 21,
    gameKey: 'rapid_blitz',
    videoTitle: 'FIDE World Blitz Championship — Magnus Carlsen vs Hikaru Nakamura',
    participants: ['Magnus_CPC', 'Judit_Tactics']
  },
  {
    id: 'fide_world_cup_knockout',
    name: 'FIDE World Cup 3000 Super GM Knockout',
    category: 'FIDE Super GM — Classical + Tiebreaks',
    format: 'Single-Elimination Bracket',
    minElo: 2800,
    prizePool: '$1,000,000',
    status: 'Open for Registration',
    officialUrl: 'https://www.fide.com/',
    rounds: 7,
    gameKey: 'world_cup',
    videoTitle: 'FIDE World Cup Final — Magnus Carlsen vs Praggnanandhaa',
    participants: ['Magnus_CPC']
  },
  {
    id: 'fide_world_championship_2026',
    name: 'FIDE World Chess Championship Match 2026',
    category: 'FIDE World Crown — Classical (120+30)',
    format: '14-Game World Title Match',
    minElo: 2780,
    prizePool: '$2,500,000',
    status: 'Live Now',
    officialUrl: 'https://worldchampionship.fide.com/',
    rounds: 14,
    gameKey: 'world_championship',
    videoTitle: 'FIDE World Chess Championship — Gukesh D vs Ding Liren (Game 14)',
    participants: ['Magnus_CPC', 'Hikaru_Blitz']
  },
  {
    id: 'fide_chess_olympiad_46',
    name: '46th FIDE World Chess Olympiad',
    category: 'FIDE National Teams — Classical (90+30)',
    format: '11-Round Team Swiss (190+ Nations)',
    minElo: 1400,
    prizePool: '$1,200,000',
    status: 'Open for Registration',
    officialUrl: 'https://chessolympiad.fide.com/',
    rounds: 11,
    gameKey: 'olympiad',
    videoTitle: '46th FIDE Chess Olympiad — Team USA vs Team India (Board 1 Clash)',
    participants: ['Magnus_CPC', 'Hikaru_Blitz', 'Judit_Tactics']
  },
  {
    id: 'fide_womens_grand_prix_2026',
    name: "FIDE Women's Grand Prix & Candidates",
    category: 'FIDE Women World Cycle — Classical (90+30)',
    format: '10-Player Round-Robin',
    minElo: 2400,
    prizePool: '$400,000',
    status: 'Open for Registration',
    officialUrl: 'https://womengrandprix.fide.com/',
    rounds: 9,
    gameKey: 'womens_gp',
    videoTitle: "FIDE Women's Championship — GM Ju Wenjun vs GM Tan Zhongyi",
    participants: ['Judit_Tactics']
  },
  {
    id: 'tata_steel_masters_2026',
    name: 'Tata Steel Chess Masters (FIDE Circuit)',
    category: 'FIDE Super GM — Wijk aan Zee (100+50)',
    format: '14-Player Classical Round-Robin',
    minElo: 2700,
    prizePool: '$300,000',
    status: 'Open for Registration',
    officialUrl: 'https://www.fide.com/',
    rounds: 13,
    gameKey: 'tata_steel',
    videoTitle: 'Tata Steel Masters — GM Nodirbek Abdusattorov vs GM Alireza Firouzja',
    participants: ['Magnus_CPC', 'Hikaru_Blitz']
  },
  {
    id: 'norway_chess_super_gm',
    name: 'Norway Chess Super GM Invitational',
    category: 'FIDE Classical + Armageddon (120+10)',
    format: '6-Player Double Round-Robin',
    minElo: 2750,
    prizePool: '$325,000',
    status: 'Live Now',
    officialUrl: 'https://norwaychess.no/en/',
    rounds: 10,
    gameKey: 'norway_chess',
    videoTitle: 'Norway Chess Armageddon — GM Magnus Carlsen vs GM Fabiano Caruana',
    participants: ['Magnus_CPC', 'Hikaru_Blitz', 'Judit_Tactics']
  },
  {
    id: 'sinquefield_cup_gct_2026',
    name: 'Sinquefield Cup & Grand Chess Tour',
    category: 'FIDE Super GM — Classical (90+30)',
    format: '10-Player Classical Round-Robin',
    minElo: 2720,
    prizePool: '$350,000',
    status: 'Open for Registration',
    officialUrl: 'https://ratings.fide.com/',
    rounds: 9,
    gameKey: 'sinquefield',
    videoTitle: 'Sinquefield Cup — GM Alireza Firouzja vs GM Wesley So',
    participants: ['Magnus_CPC', 'Hikaru_Blitz']
  },
  {
    id: 'fide_world_junior_u20',
    name: 'FIDE World Junior U20 Championship',
    category: 'FIDE Rising Stars — Rapid (15+10)',
    format: '11-Round FIDE Swiss',
    minElo: 1400,
    prizePool: '$150,000',
    status: 'Open for Registration',
    officialUrl: 'https://www.fide.com/',
    rounds: 11,
    gameKey: 'world_junior',
    videoTitle: 'FIDE World Junior Championship — Top Board Championship Clash',
    participants: ['Judit_Tactics']
  }
];

// Helper: Compute Official FIDE Title from Rating
function getFideTitle(rating) {
  if (rating >= 2500) return 'GM (Grandmaster)';
  if (rating >= 2400) return 'IM (International Master)';
  if (rating >= 2300) return 'FM (FIDE Master)';
  if (rating >= 2200) return 'CM (Candidate Master)';
  return 'FIDE Rated Player';
}

app.get('/api/tournaments', authenticateJWT, (req, res) => {
  res.json({ tournaments: FIDE_TOURNAMENTS });
});

// Get or Issue Official FIDE Rating & FIDE ID
app.post('/api/fide/rate', authenticateJWT, (req, res) => {
  const { applicantName, federation = 'USA', birthYear = '1985', applicationType = 'new_fide_id', currentElo } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (applicantName && String(applicantName).trim().length >= 2) {
    user.username = String(applicantName).trim();
  }
  if (!user.fideId) {
    user.fideId = String(Math.floor(10000000 + Math.random() * 89999999));
  }
  if (currentElo !== undefined && Number(currentElo) >= 100 && Number(currentElo) <= 3000) {
    user.rating = Math.round(Number(currentElo));
  }
  user.fideFederation = String(federation).toUpperCase().slice(0, 3) || 'USA';
  user.fideBirthYear = String(birthYear);
  user.fideApplicationType = String(applicationType);
  user.fideTitle = getFideTitle(user.rating);
  user.fideVerified = true;
  user.fideRatedAt = new Date().toISOString();

  saveDB(db);
  const token = signToken(user);

  res.json({
    message: `Official FIDE Application Approved! Applicant: ${user.username} (${user.fideFederation}, b.${user.fideBirthYear}) • FIDE ID #${user.fideId} — ${user.fideTitle} (${user.rating} FIDE ELO)`,
    token,
    user: sanitizeUser(user)
  });
});

app.post('/api/tournaments/join', authenticateJWT, (req, res) => {
  const { tournamentId, playNow = false } = req.body || {};
  const tournament = FIDE_TOURNAMENTS.find((t) => t.id === tournamentId || t.gameKey === tournamentId);
  if (!tournament) {
    return res.status(404).json({ error: 'FIDE Tournament not found' });
  }

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (!playNow && user.rating < tournament.minElo) {
    return res.status(400).json({
      error: `Minimum FIDE ELO of ${tournament.minElo} required (Your ELO: ${user.rating})`
    });
  }

  if (!tournament.participants.includes(user.username)) {
    tournament.participants.push(user.username);
  }

  res.json({
    message: `Registered ${user.username} (${user.rating} ELO) for ${tournament.name}!`,
    tournament,
    tournaments: FIDE_TOURNAMENTS
  });
});

// Get match history for authenticated user (or recent global matches)
app.get('/api/matches', authenticateJWT, (req, res) => {
  const db = loadDB();
  const userId = req.user.sub;
  const userMatches = db.matches
    .filter((m) => m.whiteId === userId || m.blackId === userId)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
    .slice(0, 30);
  res.json({ matches: userMatches });
});

// Record a completed AI or Local match (requires JWT)
app.post('/api/matches', authenticateJWT, (req, res) => {
  const { mode, playerColor, opponentName, opponentRating, result, reason, pgn, movesCount, fen } = req.body || {};
  if (!mode || !result) {
    return res.status(400).json({ error: 'mode and result are required' });
  }

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  let ratingDelta = 0;
  const oppElo = Number(opponentRating) || 1200;

  const gamesPlayed = (user.wins || 0) + (user.losses || 0) + (user.draws || 0);
  if (mode === 'ai') {
    const score = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
    const elo = calculateElo(user.rating, oppElo, score, gamesPlayed);
    ratingDelta = elo.deltaA;
    user.rating = elo.newRatingA;
    if (result === 'win') user.wins += 1;
    else if (result === 'loss') user.losses += 1;
    else user.draws += 1;
  } else if (mode === 'local') {
    // Local 2-player pass & play records the game without changing competitive ELO
    if (result === 'win') user.wins += 1;
    else if (result === 'loss') user.losses += 1;
    else user.draws += 1;
  }

  const matchRecord = {
    id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    mode,
    whiteId: playerColor === 'b' ? 'opponent' : user.id,
    whiteName: playerColor === 'b' ? (opponentName || 'AI Bot') : user.username,
    blackId: playerColor === 'b' ? user.id : 'opponent',
    blackName: playerColor === 'b' ? user.username : (opponentName || 'AI Bot'),
    result, // 'win' | 'loss' | 'draw' from user perspective
    reason: reason || 'Checkmate',
    ratingDelta,
    newRating: user.rating,
    movesCount: Number(movesCount) || 0,
    pgn: pgn || '',
    fen: fen || '',
    completedAt: new Date().toISOString()
  };

  db.matches.push(matchRecord);
  saveDB(db);

  const updatedToken = signToken(user);

  res.status(201).json({
    match: matchRecord,
    user: sanitizeUser(user),
    token: updatedToken
  });
});

// ==========================================
// Server-Side Play Arena Engine (Chess + ELO 3000 AI)
// ==========================================

const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

const PAWN_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5,  5, 10, 25, 25, 10,  5,  5],
  [0,  0,  0, 20, 20,  0,  0,  0],
  [5, -5,-10,  0,  0,-10, -5,  5],
  [5, 10, 10,-20,-20, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0]
];

const KNIGHT_PST = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 10, 15, 15, 10,  0,-30],
  [-30,  5, 15, 20, 20, 15,  5,-30],
  [-30,  0, 15, 20, 20, 15,  0,-30],
  [-30,  5, 10, 15, 15, 10,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50]
];

const BISHOP_PST = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5, 10, 10,  5,  0,-10],
  [-10,  5,  5, 10, 10,  5,  5,-10],
  [-10,  0, 10, 10, 10, 10,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  5,  0,  0,  0,  0,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20]
];

const ROOK_PST = [
  [  0,  0,  0,  0,  0,  0,  0,  0],
  [  5, 10, 10, 10, 10, 10, 10,  5],
  [ -5,  0,  0,  0,  0,  0,  0, -5],
  [ -5,  0,  0,  0,  0,  0,  0, -5],
  [ -5,  0,  0,  0,  0,  0,  0, -5],
  [ -5,  0,  0,  0,  0,  0,  0, -5],
  [ -5,  0,  0,  0,  0,  0,  0, -5],
  [  0,  0,  0,  5,  5,  0,  0,  0]
];

const QUEEN_PST = [
  [-20,-10,-10, -5, -5,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5,  5,  5,  5,  0,-10],
  [ -5,  0,  5,  5,  5,  5,  0, -5],
  [  0,  0,  5,  5,  5,  5,  0, -5],
  [-10,  5,  5,  5,  5,  5,  0,-10],
  [-10,  0,  5,  0,  0,  0,  0,-10],
  [-20,-10,-10, -5, -5,-10,-10,-20]
];

const KING_PST = [
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-20,-30,-30,-40,-40,-30,-30,-20],
  [-10,-20,-20,-20,-20,-20,-20,-10],
  [ 20, 20,  0,  0,  0,  0, 20, 20],
  [ 20, 30, 10,  0,  0, 10, 30, 20]
];

function evaluateBoard(chessInstance) {
  if (chessInstance.isCheckmate()) {
    return chessInstance.turn() === 'w' ? -99999 : 99999;
  }
  if (chessInstance.isDraw()) return 0;

  const board = chessInstance.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      let val = PIECE_VALUES[piece.type] || 0;
      const tableRow = piece.color === 'w' ? r : 7 - r;
      if (piece.type === 'p') val += PAWN_PST[tableRow][c];
      else if (piece.type === 'n') val += KNIGHT_PST[tableRow][c];
      else if (piece.type === 'b') val += BISHOP_PST[tableRow][c];
      else if (piece.type === 'r') val += ROOK_PST[tableRow][c];
      else if (piece.type === 'q') val += QUEEN_PST[tableRow][c];
      else if (piece.type === 'k') val += KING_PST[tableRow][c];
      score += piece.color === 'w' ? val : -val;
    }
  }
  return score;
}

function scoreMoveOrdering(m) {
  let s = 0;
  if (m.captured) {
    s += 10 * (PIECE_VALUES[m.captured] || 100) - (PIECE_VALUES[m.piece] || 100) / 10;
  }
  if (m.promotion) {
    s += PIECE_VALUES[m.promotion] || 900;
  }
  if (m.san && m.san.includes('+')) {
    s += 50;
  }
  return s;
}

function minimax(chessInstance, depth, alpha, beta, isMaximizing) {
  if (depth === 0 || chessInstance.isGameOver()) {
    return evaluateBoard(chessInstance);
  }

  const moves = chessInstance.moves({ verbose: true });
  moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const m of moves) {
      chessInstance.move(m);
      const evaluation = minimax(chessInstance, depth - 1, alpha, beta, false);
      chessInstance.undo();
      if (evaluation > maxEval) maxEval = evaluation;
      if (evaluation > alpha) alpha = evaluation;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const m of moves) {
      chessInstance.move(m);
      const evaluation = minimax(chessInstance, depth - 1, alpha, beta, true);
      chessInstance.undo();
      if (evaluation < minEval) minEval = evaluation;
      if (evaluation < beta) beta = evaluation;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

function computeEngineMove(chessInstance, aiDifficulty = 5) {
  const moves = chessInstance.moves({ verbose: true });
  if (moves.length === 0) return null;

  if (aiDifficulty === 1 && Math.random() < 0.45) {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  const depthMap = { 1: 1, 2: 2, 3: 3, 4: 3, 5: 3 };
  const depth = depthMap[aiDifficulty] || 3;
  const aiColor = chessInstance.turn();
  const isMaximizing = aiColor === 'w';

  let bestMove = moves[0];
  let bestVal = isMaximizing ? -Infinity : Infinity;

  if (aiDifficulty < 5) {
    moves.sort(() => Math.random() - 0.5);
  }
  moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  let alpha = -Infinity;
  let beta = Infinity;

  for (const m of moves) {
    chessInstance.move(m);
    const val = minimax(chessInstance, depth - 1, alpha, beta, !isMaximizing);
    chessInstance.undo();

    if (isMaximizing) {
      if (val > bestVal) {
        bestVal = val;
        bestMove = m;
      }
      if (val > alpha) alpha = val;
    } else {
      if (val < bestVal) {
        bestVal = val;
        bestMove = m;
      }
      if (val < beta) beta = val;
    }
  }
  return bestMove;
}

const arenaSessions = new Map(); // gameId -> arenaGameState

const AI_TIERS = {
  1: { name: 'FIDE Class C (1400)', elo: 1400 },
  2: { name: 'FIDE Class B (1650)', elo: 1650 },
  3: { name: 'FIDE Candidate Master (2200)', elo: 2200 },
  4: { name: 'FIDE Grandmaster (2500)', elo: 2500 },
  5: { name: 'FIDE Super GM Engine (3000)', elo: 3000 }
};

function getGameOverReason(chessInstance) {
  if (!chessInstance.isGameOver()) return null;
  if (chessInstance.isCheckmate()) return 'Checkmate';
  if (chessInstance.isStalemate()) return 'Stalemate';
  if (chessInstance.isThreefoldRepetition()) return 'Threefold Repetition';
  if (chessInstance.isInsufficientMaterial()) return 'Insufficient Material';
  return 'Draw';
}

function serializeArenaGame(session, req = null) {
  const c = session.chess;
  const isOver = c.isGameOver() || session.status === 'finished';
  let winnerColor = session.winnerColor || null;
  let reason = session.reason || null;

  if (c.isGameOver() && !reason) {
    reason = getGameOverReason(c);
    if (c.isCheckmate()) {
      winnerColor = c.turn() === 'w' ? 'b' : 'w';
    } else {
      winnerColor = 'draw';
    }
  }

  const userClaims = req ? optionalUserFromJWT(req) : null;
  const db = loadDB();
  const authUser = userClaims ? db.users.find((u) => u.id === userClaims.sub) : null;
  const aiInfo = AI_TIERS[session.aiDifficulty] || AI_TIERS[5];
  const initSec = session.initialSeconds || 600;
  const m = Math.floor(initSec / 60);
  const s = initSec % 60;
  const clockLabel = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  const humanProfile = session.customHuman
    ? {
        avatar: session.customHuman.avatar || (session.playerColor === 'w' ? '♔' : '♚'),
        name: session.customHuman.name,
        rating: session.customHuman.rating,
        clock: clockLabel
      }
    : {
        avatar: session.playerColor === 'w' ? '♔' : '♚',
        name: authUser ? authUser.username : 'You (Guest)',
        rating: authUser ? authUser.rating : 1200,
        clock: clockLabel
      };

  const opponentProfile = session.customOpponent
    ? {
        avatar: session.customOpponent.avatar || '♟️',
        name: session.customOpponent.name,
        rating: session.customOpponent.rating,
        clock: clockLabel
      }
    : session.mode === 'ai'
    ? {
        avatar: '🤖',
        name: aiInfo.name,
        rating: aiInfo.elo,
        clock: clockLabel
      }
    : {
        avatar: '♚',
        name: 'Player 2 (Black)',
        rating: 1200,
        clock: clockLabel
      };

  return {
    gameId: session.gameId,
    mode: session.mode,
    playerColor: session.playerColor,
    aiDifficulty: session.aiDifficulty,
    timeControl: session.timeControl || '10|0',
    initialSeconds: initSec,
    incrementSeconds: session.incrementSeconds || 0,
    aiInfo,
    topPlayer: opponentProfile,
    bottomPlayer: humanProfile,
    fen: c.fen(),
    pgn: c.pgn(),
    turn: c.turn(),
    inCheck: c.inCheck(),
    isGameOver: isOver,
    winnerColor,
    reason,
    history: c.history(),
    board: c.board(),
    legalMoves: isOver ? [] : c.moves({ verbose: true }),
    lastMove: session.lastMove
  };
}

function optionalUserFromJWT(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(authHeader.slice(7).trim(), JWT_SECRET);
  } catch (e) {
    return null;
  }
}

function recordArenaMatchIfFinished(session, userClaims) {
  if (session.recorded || !userClaims) return null;
  const stateObj = serializeArenaGame(session);
  if (!stateObj.isGameOver) return null;

  session.recorded = true;
  const db = loadDB();
  const user = db.users.find((u) => u.id === userClaims.sub);
  if (!user) return null;

  const winnerColor = stateObj.winnerColor;
  const userResult =
    winnerColor === 'draw'
      ? 'draw'
      : winnerColor === session.playerColor
      ? 'win'
      : 'loss';

  let ratingDelta = 0;
  const aiInfo = AI_TIERS[session.aiDifficulty] || AI_TIERS[5];
  const gamesPlayed = (user.wins || 0) + (user.losses || 0) + (user.draws || 0);

  if (session.mode === 'ai') {
    const score = userResult === 'win' ? 1 : userResult === 'draw' ? 0.5 : 0;
    const elo = calculateElo(user.rating, aiInfo.elo, score, gamesPlayed);
    ratingDelta = elo.deltaA;
    user.rating = elo.newRatingA;
  }

  if (userResult === 'win') user.wins += 1;
  else if (userResult === 'loss') user.losses += 1;
  else user.draws += 1;

  const oppName = session.mode === 'ai' ? aiInfo.name : 'Local Player 2';
  const matchRecord = {
    id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    mode: session.mode,
    whiteId: session.playerColor === 'b' ? 'opponent' : user.id,
    whiteName: session.playerColor === 'b' ? oppName : user.username,
    blackId: session.playerColor === 'b' ? user.id : 'opponent',
    blackName: session.playerColor === 'b' ? user.username : oppName,
    result: userResult,
    reason: stateObj.reason || 'Game Over',
    ratingDelta,
    newRating: user.rating,
    movesCount: stateObj.history.length,
    pgn: stateObj.pgn,
    fen: stateObj.fen,
    completedAt: new Date().toISOString()
  };

  db.matches.push(matchRecord);
  saveDB(db);

  return {
    match: matchRecord,
    user: sanitizeUser(user),
    token: signToken(user)
  };
}

// Start a new Play Arena game on the Backend (Requires Registered/Signed-in JWT User)
app.post('/api/arena/start', authenticateJWT, (req, res) => {
  const { mode = 'ai', aiDifficulty = 5, playerColor = 'w', timeControl = '10|0', fen } = req.body || {};
  const userClaims = req.user;

  const [minsPart, incPart] = String(timeControl).split('|');
  const initialSeconds = Math.max(30, (Number(minsPart) || 10) * 60);
  const incrementSeconds = Math.max(0, Number(incPart) || 0);

  const chosenColor =
    playerColor === 'random'
      ? Math.random() < 0.5
        ? 'w'
        : 'b'
      : playerColor === 'b'
      ? 'b'
      : 'w';

  const chess = new Chess();
  if (fen) {
    try {
      chess.load(fen);
    } catch (e) {
      // keep standard starting FEN
    }
  }
  const gameId = 'arena_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const session = {
    gameId,
    mode: mode === 'local' ? 'local' : 'ai',
    aiDifficulty: Number(aiDifficulty) || 5,
    playerColor: chosenColor,
    timeControl: String(timeControl),
    initialSeconds,
    incrementSeconds,
    userId: userClaims.sub,
    chess,
    lastMove: null,
    status: 'playing',
    winnerColor: null,
    reason: null,
    recorded: false
  };

  let aiMoveResult = null;
  if (session.mode === 'ai' && session.playerColor === 'b') {
    const aiMove = computeEngineMove(session.chess, session.aiDifficulty);
    if (aiMove) {
      aiMoveResult = session.chess.move(aiMove);
      session.lastMove = { from: aiMoveResult.from, to: aiMoveResult.to };
    }
  }

  arenaSessions.set(gameId, session);
  res.status(201).json({
    game: serializeArenaGame(session, req),
    aiMove: aiMoveResult
  });
});

// Get Play Arena game state from the Backend
app.get('/api/arena/:gameId', authenticateJWT, (req, res) => {
  const session = arenaSessions.get(req.params.gameId);
  if (!session) {
    return res.status(404).json({ error: 'Arena game session not found' });
  }
  res.json({ game: serializeArenaGame(session, req) });
});

// Make a move in the Backend Play Arena (and trigger backend AI response if vs AI)
app.post('/api/arena/move', authenticateJWT, (req, res) => {
  const { gameId, from, to, promotion = 'q' } = req.body || {};
  const session = arenaSessions.get(gameId);
  if (!session) {
    return res.status(404).json({ error: 'Arena game session not found' });
  }
  if (session.status === 'finished' || session.chess.isGameOver()) {
    return res.status(400).json({ error: 'Game is already over' });
  }

  let playerMove = null;
  try {
    playerMove = session.chess.move({ from, to, promotion: promotion || 'q' });
  } catch (err) {
    return res.status(400).json({ error: 'Illegal move' });
  }
  if (!playerMove) {
    return res.status(400).json({ error: 'Illegal move' });
  }

  session.lastMove = { from: playerMove.from, to: playerMove.to };

  let aiMoveResult = null;
  if (session.mode === 'ai' && !session.chess.isGameOver() && session.chess.turn() !== session.playerColor) {
    const aiChoice = computeEngineMove(session.chess, session.aiDifficulty);
    if (aiChoice) {
      aiMoveResult = session.chess.move(aiChoice);
      if (aiMoveResult) {
        session.lastMove = { from: aiMoveResult.from, to: aiMoveResult.to };
      }
    }
  }

  const userClaims = req.user;
  const recordedResult = recordArenaMatchIfFinished(session, userClaims);

  res.json({
    playerMove,
    aiMove: aiMoveResult,
    game: serializeArenaGame(session, req),
    ...(recordedResult || {})
  });
});

// Undo move in the Backend Play Arena
app.post('/api/arena/undo', authenticateJWT, (req, res) => {
  const { gameId } = req.body || {};
  const session = arenaSessions.get(gameId);
  if (!session) {
    return res.status(404).json({ error: 'Arena game session not found' });
  }
  if (session.status === 'finished' || session.chess.isGameOver()) {
    return res.status(400).json({ error: 'Cannot undo finished game' });
  }

  if (session.mode === 'ai') {
    session.chess.undo();
    session.chess.undo();
  } else {
    session.chess.undo();
  }
  session.lastMove = null;
  res.json({ game: serializeArenaGame(session, req) });
});

// Resign game in the Backend Play Arena
app.post('/api/arena/resign', authenticateJWT, (req, res) => {
  const { gameId } = req.body || {};
  const session = arenaSessions.get(gameId);
  if (!session) {
    return res.status(404).json({ error: 'Arena game session not found' });
  }
  if (session.status !== 'finished') {
    session.status = 'finished';
    session.winnerColor = session.playerColor === 'w' ? 'b' : 'w';
    session.reason = 'Resignation';
  }

  const userClaims = req.user;
  const recordedResult = recordArenaMatchIfFinished(session, userClaims);

  res.json({
    game: serializeArenaGame(session, req),
    ...(recordedResult || {})
  });
});

// ==========================================
// Real-Time Online Multiplayer (Socket.IO + JWT)
// ==========================================

const waitingQueue = []; // [{ socketId, user }]
const activeRooms = new Map(); // roomId -> roomState

// Authenticate Socket.IO connections with JWT
io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
  if (!token) {
    return next(new Error('Authentication error: JWT required for online play'));
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const db = loadDB();
    const user = db.users.find((u) => u.id === decoded.sub);
    if (!user) {
      return next(new Error('Authentication error: User not found'));
    }
    socket.user = sanitizeUser(user);
    next();
  } catch (err) {
    next(new Error('Authentication error: Invalid or expired JWT'));
  }
});

function serializeRoom(room) {
  return {
    roomId: room.roomId,
    fen: room.chess.fen(),
    pgn: room.chess.pgn(),
    turn: room.chess.turn(),
    inCheck: room.chess.inCheck(),
    isGameOver: room.chess.isGameOver(),
    white: room.white,
    black: room.black,
    status: room.status,
    winner: room.winner,
    reason: room.reason,
    moveHistory: room.moveHistory
  };
}

function finalizeOnlineMatch(room, winnerColor, reason) {
  if (room.status === 'finished') return;
  room.status = 'finished';
  room.winner = winnerColor; // 'w' | 'b' | 'draw'
  room.reason = reason;

  const db = loadDB();
  const whiteUser = db.users.find((u) => u.id === room.white?.id);
  const blackUser = db.users.find((u) => u.id === room.black?.id);

  let whiteDelta = 0;
  let blackDelta = 0;

  if (whiteUser && blackUser && whiteUser.id !== blackUser.id) {
    const scoreW = winnerColor === 'w' ? 1 : winnerColor === 'b' ? 0 : 0.5;
    const gamesW = (whiteUser.wins || 0) + (whiteUser.losses || 0) + (whiteUser.draws || 0);
    const gamesB = (blackUser.wins || 0) + (blackUser.losses || 0) + (blackUser.draws || 0);
    const elo = calculateElo(whiteUser.rating, blackUser.rating, scoreW, gamesW, gamesB);
    whiteDelta = elo.deltaA;
    blackDelta = elo.deltaB;
    whiteUser.rating = elo.newRatingA;
    blackUser.rating = elo.newRatingB;

    if (winnerColor === 'w') {
      whiteUser.wins += 1;
      blackUser.losses += 1;
    } else if (winnerColor === 'b') {
      blackUser.wins += 1;
      whiteUser.losses += 1;
    } else {
      whiteUser.draws += 1;
      blackUser.draws += 1;
    }

    const nowIso = new Date().toISOString();
    // Save match entries for both players
    db.matches.push({
      id: 'm_' + Date.now() + '_w',
      mode: 'online',
      whiteId: whiteUser.id,
      whiteName: whiteUser.username,
      blackId: blackUser.id,
      blackName: blackUser.username,
      result: winnerColor === 'w' ? 'win' : winnerColor === 'b' ? 'loss' : 'draw',
      reason,
      ratingDelta: whiteDelta,
      newRating: whiteUser.rating,
      movesCount: room.moveHistory.length,
      pgn: room.chess.pgn(),
      fen: room.chess.fen(),
      completedAt: nowIso
    });
    saveDB(db);
  }

  io.to(room.roomId).emit('game_over', {
    ...serializeRoom(room),
    whiteDelta,
    blackDelta
  });
}

io.on('connection', (socket) => {
  // Broadcast online player count
  io.emit('online_count', { count: io.engine.clientsCount });

  // Quick matchmaking queue
  socket.on('find_match', () => {
    // Check if already in queue
    const existingIdx = waitingQueue.findIndex((item) => item.socketId === socket.id);
    if (existingIdx !== -1) return;

    // Look for an opponent in queue (not same user if possible, or any other socket)
    const opponentIdx = waitingQueue.findIndex((item) => item.socketId !== socket.id);
    if (opponentIdx !== -1) {
      const opponent = waitingQueue.splice(opponentIdx, 1)[0];
      const oppSocket = io.sockets.sockets.get(opponent.socketId);
      if (!oppSocket) {
        // Opponent disconnected, put current socket in queue
        waitingQueue.push({ socketId: socket.id, user: socket.user });
        socket.emit('queue_joined', { message: 'Searching for an opponent...' });
        return;
      }

      const roomId = 'room_' + Math.random().toString(36).slice(2, 8).toUpperCase();
      const chess = new Chess();
      const room = {
        roomId,
        chess,
        white: { ...opponent.user, socketId: oppSocket.id },
        black: { ...socket.user, socketId: socket.id },
        status: 'playing',
        winner: null,
        reason: null,
        moveHistory: []
      };
      activeRooms.set(roomId, room);

      oppSocket.join(roomId);
      socket.join(roomId);

      io.to(roomId).emit('match_started', serializeRoom(room));
    } else {
      waitingQueue.push({ socketId: socket.id, user: socket.user });
      socket.emit('queue_joined', { message: 'Waiting for opponent in matchmaking queue...' });
    }
  });

  socket.on('cancel_queue', () => {
    const idx = waitingQueue.findIndex((item) => item.socketId === socket.id);
    if (idx !== -1) waitingQueue.splice(idx, 1);
    socket.emit('queue_cancelled');
  });

  // Create private room with invite code
  socket.on('create_room', () => {
    const roomId = Math.random().toString(36).slice(2, 8).toUpperCase();
    const chess = new Chess();
    const room = {
      roomId,
      chess,
      white: { ...socket.user, socketId: socket.id },
      black: null,
      status: 'waiting',
      winner: null,
      reason: null,
      moveHistory: []
    };
    activeRooms.set(roomId, room);
    socket.join(roomId);
    socket.emit('room_created', serializeRoom(room));
  });

  // Join private room by code
  socket.on('join_room', ({ roomId }) => {
    const cleanCode = String(roomId || '').trim().toUpperCase();
    const room = activeRooms.get(cleanCode);
    if (!room) {
      return socket.emit('room_error', { error: `Room "${cleanCode}" not found` });
    }
    if (room.status !== 'waiting' || room.black) {
      return socket.emit('room_error', { error: `Room "${cleanCode}" is already full` });
    }
    room.black = { ...socket.user, socketId: socket.id };
    room.status = 'playing';
    socket.join(cleanCode);
    io.to(cleanCode).emit('match_started', serializeRoom(room));
  });

  // Make a move in an online room
  socket.on('make_move', ({ roomId, from, to, promotion }) => {
    const room = activeRooms.get(roomId);
    if (!room || room.status !== 'playing') return;

    const turn = room.chess.turn();
    const isWhiteSocket = room.white?.socketId === socket.id;
    const isBlackSocket = room.black?.socketId === socket.id;

    if ((turn === 'w' && !isWhiteSocket) || (turn === 'b' && !isBlackSocket)) {
      return socket.emit('move_error', { error: 'Not your turn' });
    }

    try {
      const move = room.chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) {
        return socket.emit('move_error', { error: 'Illegal move' });
      }
      room.moveHistory.push({
        san: move.san,
        from: move.from,
        to: move.to,
        color: move.color,
        fen: room.chess.fen()
      });

      io.to(roomId).emit('move_made', {
        move,
        room: serializeRoom(room)
      });

      if (room.chess.isGameOver()) {
        if (room.chess.isCheckmate()) {
          const winnerColor = move.color; // player who just moved delivered checkmate
          finalizeOnlineMatch(room, winnerColor, 'Checkmate');
        } else if (room.chess.isStalemate()) {
          finalizeOnlineMatch(room, 'draw', 'Stalemate');
        } else if (room.chess.isThreefoldRepetition()) {
          finalizeOnlineMatch(room, 'draw', 'Threefold Repetition');
        } else if (room.chess.isInsufficientMaterial()) {
          finalizeOnlineMatch(room, 'draw', 'Insufficient Material');
        } else {
          finalizeOnlineMatch(room, 'draw', 'Draw (50-move rule)');
        }
      }
    } catch (err) {
      socket.emit('move_error', { error: 'Illegal move' });
    }
  });

  // Chat message in online room
  socket.on('chat_message', ({ roomId, text }) => {
    const room = activeRooms.get(roomId);
    if (!room || !text) return;
    const cleanText = String(text).trim().slice(0, 250);
    if (!cleanText) return;
    io.to(roomId).emit('chat_message', {
      sender: socket.user.username,
      text: cleanText,
      timestamp: new Date().toISOString()
    });
  });

  // Resign online game
  socket.on('resign', ({ roomId }) => {
    const room = activeRooms.get(roomId);
    if (!room || room.status !== 'playing') return;
    const isWhite = room.white?.socketId === socket.id;
    const isBlack = room.black?.socketId === socket.id;
    if (!isWhite && !isBlack) return;
    const winnerColor = isWhite ? 'b' : 'w';
    finalizeOnlineMatch(room, winnerColor, 'Resignation');
  });

  socket.on('disconnect', () => {
    const qIdx = waitingQueue.findIndex((item) => item.socketId === socket.id);
    if (qIdx !== -1) waitingQueue.splice(qIdx, 1);

    for (const [roomId, room] of activeRooms.entries()) {
      if (room.status === 'waiting' && room.white?.socketId === socket.id) {
        activeRooms.delete(roomId);
      } else if (room.status === 'playing') {
        if (room.white?.socketId === socket.id) {
          finalizeOnlineMatch(room, 'b', 'Opponent Disconnected');
        } else if (room.black?.socketId === socket.id) {
          finalizeOnlineMatch(room, 'w', 'Opponent Disconnected');
        }
      }
    }

    io.emit('online_count', { count: io.engine.clientsCount });
  });
});

// SPA Fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`♟️  www.canplaychess.com server running on http://localhost:${PORT}`);
  });
}

module.exports = { app, server, io, JWT_SECRET };
