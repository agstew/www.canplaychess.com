'use strict';

const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const { createMailer } = require('./mailer');
const { randomBytes, randomUUID, createHash } = require('node:crypto');
const path = require('node:path');
const { loadConfig } = require('./config');
const { openDatabase, withTransaction } = require('./database');
const { hashPassword, verifyPassword, validPassword } = require('./passwords');
const { chessPosition } = require('./chess');
const { registerOnlineRoutes } = require('./online');
const { createMembershipService, MembershipError } = require('./memberships');
const { PayPalError } = require('./paypal');

const digest = (value) => createHash('sha256').update(value).digest('hex');
const publicUser = (row) => ({ id: row.id, email: row.email, role: row.role });
const forgotMessage = 'If an account exists, a password reset email has been sent.';
const cookieName = 'cpcc_session';
const profileCountryCodes = `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(/\s+/);
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const profileOptions = {
  countries: profileCountryCodes.map(code => ({ code, label: regionNames.of(code) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en')),
  timeZones: ['UTC', ...Intl.supportedValuesOf('timeZone')],
  avatars: [
    { key: '', label: 'No avatar', src: '' },
    { key: 'board', label: 'Chessboard', src: '/assets/chess-board.png' },
    { key: 'knight', label: 'Opening knight', src: '/assets/opening.svg' },
    { key: 'tactics', label: 'Chess tactics', src: '/assets/tactics.svg' },
    { key: 'endgame', label: 'Endgame', src: '/assets/endgame.svg' },
    { key: 'together', label: 'Play together', src: '/assets/play-together.png' }
  ],
  flairs: [
    { key: '', label: 'No flair' }, { key: 'pawn', label: 'Pawn' },
    { key: 'knight', label: 'Knight' }, { key: 'rook', label: 'Rook' }
  ]
};
const profileFields = ['username', 'firstName', 'lastName', 'location', 'country', 'timeZone', 'aboutMe', 'avatar', 'flair'];

async function readProfile(db, user) {
  const { rows: [row] } = await db.query('SELECT * FROM player_profiles WHERE user_id = $1', [user.id]);
  return {
    username: row?.username ?? '', firstName: row?.first_name ?? '', lastName: row?.last_name ?? '',
    location: row?.location ?? '', country: row?.country ?? '', timeZone: row?.time_zone ?? 'UTC',
    aboutMe: row?.about_me ?? '', avatar: row?.avatar ?? '', flair: row?.flair ?? '',
    joinedAt: user.created_at
  };
}
const defaultSettings = {
  boardTheme: 'blue', showLegal: true, showCoordinates: false, sound: false,
  pieceStyle: 'classic', coordinatePosition: 'inside', highlightLastMove: true, moveMethod: 'both',
  backgroundTheme: 'none', pieceAnimation: 'medium', winCelebration: 'none',
  resultAnimations: false, specialThemes: false, soundTheme: 'default',
  autoQueen: false, confirmResignOrDraw: true, confirmMove: false, focusMode: false,
  whiteOnBottom: true, castlingMethod: 'normal', showTimestamps: false,
  darkMode: false, showPieceIcons: false, siteBackground: 'none'
};

async function readSettings(db, userId) {
  const { rows: [row] } = await db.query('SELECT * FROM player_settings WHERE user_id = $1', [userId]);
  return row ? {
    boardTheme: row.board_theme, showLegal: Boolean(row.show_legal),
    showCoordinates: Boolean(row.show_coordinates), sound: Boolean(row.sound),
    pieceStyle: row.piece_style, coordinatePosition: row.coordinate_position,
    highlightLastMove: Boolean(row.highlight_last_move), moveMethod: row.move_method,
    backgroundTheme: row.background_theme, pieceAnimation: row.piece_animation, winCelebration: row.win_celebration,
    resultAnimations: Boolean(row.result_animations), specialThemes: Boolean(row.special_themes), soundTheme: row.sound_theme,
    autoQueen: Boolean(row.auto_queen), confirmResignOrDraw: Boolean(row.confirm_resign_or_draw),
    confirmMove: Boolean(row.confirm_move), focusMode: Boolean(row.focus_mode),
    whiteOnBottom: Boolean(row.white_on_bottom), castlingMethod: row.castling_method, showTimestamps: Boolean(row.show_timestamps),
    darkMode: Boolean(row.dark_mode), showPieceIcons: Boolean(row.show_piece_icons), siteBackground: row.site_background
  } : { ...defaultSettings };
}

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && email.split('@')[0].length <= 64 &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email)
    ? email : null;
}

function exactBody(body, fields) {
  return body && typeof body === 'object' && !Array.isArray(body) &&
    Object.keys(body).length === fields.length && fields.every((key) => Object.hasOwn(body, key));
}

class AuthenticationError extends Error {}

async function createApp({ config = loadConfig(), db,
  mailer = createMailer(config), runChess = chessPosition,
  paypalClient, rateLimitMax = {} } = {}) {
  db ||= await openDatabase(config.database);
  const app = express();
  const memberships = createMembershipService(db, config, paypalClient);
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'script-src': ["'self'", "'wasm-unsafe-eval'"],
        'worker-src': ["'self'", 'blob:'],
        'upgrade-insecure-requests': config.production ? [] : null
      }
    },
    strictTransportSecurity: config.production ? undefined : false,
    crossOriginEmbedderPolicy: { policy: 'require-corp' }
  }));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  const limiter = (max, windowMs) => rateLimit({
    windowMs, limit: max, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: 'Too many requests; try again later.' })
  });
  app.use('/api', limiter(rateLimitMax.api ?? 200, 60000));
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('origin') !== config.origin ||
        req.get('sec-fetch-site') === 'cross-site') {
      return res.status(403).json({ error: 'Same-origin request required.' });
    }
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Content-Type must be application/json.' });
    }
    next();
  });
  app.use('/api', express.json({ limit: '16kb', strict: true }));
  const authLimiter = limiter(rateLimitMax.auth ?? 30, 15 * 60000);
  app.use('/api/auth', (req, res, next) => {
    if (req.method === 'GET' && req.path === '/me') return next();
    authLimiter(req, res, next);
  });
  const resetLimiter = limiter(rateLimitMax.reset ?? 5, 15 * 60000);
  const cookieOptions = {
    httpOnly: true, sameSite: 'lax', secure: config.production, path: '/'
  };
  const now = () => Math.floor(Date.now() / 1000);
  async function prune() {
    await db.query('DELETE FROM sessions WHERE expires_at <= $1', [now()]);
    await db.query('DELETE FROM password_resets WHERE expires_at <= $1', [now()]);
    await db.query('DELETE FROM email_changes WHERE expires_at <= $1', [now()]);
  }
  async function issueSession(res, user) {
    await prune();
    const sid = randomBytes(32).toString('hex');
    const token = jwt.sign({ sid }, config.secret, {
      algorithm: 'HS256', subject: user.id, issuer: config.origin, audience: 'cpcc',
      expiresIn: config.sessionSeconds
    });
    const issued = await withTransaction(db, async client => {
      const { rows: [current] } = await client.query(
        'SELECT password_hash, email FROM users WHERE id = $1 FOR UPDATE', [user.id]);
      if (!current || current.password_hash !== user.password_hash || current.email !== user.email) return false;
      await client.query('INSERT INTO sessions (id_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [digest(sid), user.id, now() + config.sessionSeconds]);
      return true;
    });
    if (!issued) return false;
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: config.sessionSeconds * 1000 });
    return true;
  }
  async function readSession(req) {
      const cookies = (req.get('cookie') || '').split(';').map((part) => part.trim());
      const raw = cookies.find((part) => part.startsWith(`${cookieName}=`));
      if (!raw) throw new AuthenticationError();
      let payload;
      try {
        const token = decodeURIComponent(raw.slice(cookieName.length + 1));
        payload = jwt.verify(token, config.secret, {
          algorithms: ['HS256'], issuer: config.origin, audience: 'cpcc'
        });
      } catch (error) {
        if (!(error instanceof jwt.JsonWebTokenError) && !(error instanceof URIError)) throw error;
        throw new AuthenticationError();
      }
      if (typeof payload.sid !== 'string' || !/^[a-f0-9]{64}$/.test(payload.sid) ||
          typeof payload.sub !== 'string') throw new AuthenticationError();
      const { rows: [user] } = await db.query(`SELECT users.* FROM users JOIN sessions ON users.id = sessions.user_id
        WHERE sessions.id_hash = $1 AND sessions.user_id = $2 AND sessions.expires_at > $3`,
        [digest(payload.sid), payload.sub, now()]);
      if (!user) throw new AuthenticationError();
      req.user = user;
      req.sessionHash = digest(payload.sid);
  }
  async function authenticate(req, res, next) {
    try {
      await readSession(req);
      next();
    } catch (error) {
      if (error instanceof AuthenticationError) {
        if (res.locals.authRedirect) return res.redirect(res.locals.authRedirect);
        return res.status(401).json({ error: 'Authentication required.' });
      }
      next(error);
    }
  }
  function requireAdmin(req, res, next) {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access required.' });
    next();
  }
  app.post('/api/auth/register', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!exactBody(req.body, ['email', 'password']) || !email || !validPassword(req.body.password)) {
      return res.status(400).json({ error: 'Provide a valid email and a password of 12–128 characters.' });
    }
    const passwordHash = await hashPassword(req.body.password);
    const user = { id: randomUUID(), email, role: 'user' };
    try {
      await db.query('INSERT INTO users (id, email, password_hash, created_at) VALUES ($1, $2, $3, $4)',
        [user.id, email, passwordHash, new Date().toISOString()]);
    } catch (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'An account with that email already exists.' });
      }
      throw error;
    }
    if (!await issueSession(res, { ...user, password_hash: passwordHash })) {
      return res.status(401).json({ error: 'Account changed. Please sign in again.' });
    }
    res.status(201).json({ user });
  });
  app.post('/api/auth/login', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!exactBody(req.body, ['email', 'password']) || !email ||
        typeof req.body.password !== 'string' || req.body.password.length > 128 ||
        Buffer.byteLength(req.body.password) > 512) {
      return res.status(400).json({ error: 'Provide a valid email and password.' });
    }
    const { rows: [user] } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const valid = await verifyPassword(req.body.password, user?.password_hash);
    if (!user || !valid || !await issueSession(res, user)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    res.json({ user: publicUser(user) });
  });
  app.get('/api/auth/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));
  app.post('/api/auth/logout', async (req, res) => {
    if (!exactBody(req.body, [])) return res.status(400).json({ error: 'Send an empty JSON object.' });
    // Logout is idempotent even if the browser's session already expired.
    try {
      await readSession(req);
      await db.query('DELETE FROM sessions WHERE id_hash = $1', [req.sessionHash]);
    } catch (error) {
      if (!(error instanceof AuthenticationError)) throw error;
    }
    res.clearCookie(cookieName, cookieOptions);
    res.json({ message: 'Logged out.' });
  });
  app.post('/api/auth/forgot-password', resetLimiter, async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!exactBody(req.body, ['email']) || !email) {
      return res.status(400).json({ error: 'Provide a valid email.' });
    }
    // Check SMTP even for unknown accounts so outages do not reveal account existence.
    try {
      await mailer.verify();
    } catch {
      return res.status(503).json({ error: 'Password reset email is unavailable; try again later.' });
    }
    await prune();
    const { rows: [user] } = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (!user) return res.json({ message: forgotMessage });
    const token = randomBytes(32).toString('hex');
    const tokenHash = digest(token);
    await db.query('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [tokenHash, user.id, now() + config.resetSeconds]);
    const link = `${config.origin}/#reset=${encodeURIComponent(token)}`;
    try {
      const delivery = await mailer.sendMail({
        from: config.smtpFrom, to: email, subject: 'Reset your CanPlayChess password',
        text: `Reset your password: ${link}\n\nThis link expires in ${Math.floor(config.resetSeconds / 60)} minutes and can only be used once. If you did not request this, ignore this email.`,
        disableFileAccess: true, disableUrlAccess: true
      });
      if (delivery.rejected?.length || !delivery.accepted?.length) throw new Error();
    } catch {
      await db.query('DELETE FROM password_resets WHERE token_hash = $1', [tokenHash]);
      return res.status(503).json({ error: 'Password reset email is unavailable; try again later.' });
    }
    res.json({ message: forgotMessage });
  });
  app.post('/api/auth/reset-password', resetLimiter, async (req, res) => {
    if (!exactBody(req.body, ['token', 'password']) ||
        typeof req.body.token !== 'string' || !/^[a-f0-9]{64}$/.test(req.body.token) ||
        !validPassword(req.body.password)) {
      return res.status(400).json({ error: 'Provide a valid token and a password of 12–128 characters.' });
    }
    const tokenHash = digest(req.body.token);
    const { rows: [reset] } = await db.query('SELECT user_id FROM password_resets WHERE token_hash = $1 AND expires_at > $2',
      [tokenHash, now()]);
    if (!reset) return res.status(400).json({ error: 'Invalid or expired reset token.' });
    const passwordHash = await hashPassword(req.body.password);
    const changed = await withTransaction(db, async client => {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [reset.user_id]);
      const consumed = await client.query('DELETE FROM password_resets WHERE token_hash = $1 AND expires_at > $2',
        [tokenHash, now()]);
      if (!consumed.rowCount) return false;
      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, reset.user_id]);
      await client.query('DELETE FROM sessions WHERE user_id = $1', [reset.user_id]);
      await client.query('DELETE FROM password_resets WHERE user_id = $1', [reset.user_id]);
      await client.query('DELETE FROM email_changes WHERE user_id = $1', [reset.user_id]);
      return true;
    });
    if (!changed) return res.status(400).json({ error: 'Invalid or expired reset token.' });
    res.clearCookie(cookieName, cookieOptions);
    res.json({ message: 'Password reset. Please log in.' });
  });
  app.get('/api/profile', authenticate, async (req, res) => {
    res.json({ userId: req.user.id, profile: await readProfile(db, req.user), options: profileOptions });
  });
  app.post('/api/profile', authenticate, async (req, res) => {
    if (!exactBody(req.body, profileFields) || profileFields.some(key => typeof req.body[key] !== 'string')) {
      return res.status(400).json({ error: 'Provide only the profile fields, as text.' });
    }
    const profile = Object.fromEntries(profileFields.map(key => [key, req.body[key].trim()]));
    for (const [key, limit] of [['username', 30], ['firstName', 50], ['lastName', 50], ['location', 100], ['aboutMe', 1000]]) {
      const controls = key === 'aboutMe' ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/ : /[\u0000-\u001f\u007f-\u009f]/;
      if (profile[key].length > limit || controls.test(profile[key])) {
        return res.status(400).json({ error: `${key} must be at most ${limit} characters and contain no unsupported control characters.` });
      }
    }
    if (profile.username && !/^[a-zA-Z0-9_]{3,30}$/.test(profile.username)) {
      return res.status(400).json({ error: 'Username must be 3–30 letters, numbers, or underscores, or left blank.' });
    }
    if ((profile.country && !profileCountryCodes.includes(profile.country)) ||
        !profileOptions.timeZones.includes(profile.timeZone) ||
        !profileOptions.avatars.some(option => option.key === profile.avatar) ||
        !profileOptions.flairs.some(option => option.key === profile.flair)) {
      return res.status(400).json({ error: 'Choose a listed country, timezone, avatar, and flair.' });
    }
    await db.query(`INSERT INTO player_profiles
      (user_id, username, first_name, last_name, location, country, time_zone, about_me, avatar, flair)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT(user_id) DO UPDATE SET username=excluded.username, first_name=excluded.first_name,
      last_name=excluded.last_name, location=excluded.location, country=excluded.country,
      time_zone=excluded.time_zone, about_me=excluded.about_me, avatar=excluded.avatar, flair=excluded.flair`,
      [req.user.id, ...profileFields.map(key => profile[key])]);
    res.json({ userId: req.user.id, profile: await readProfile(db, req.user) });
  });
  app.get('/api/settings', authenticate, async (req, res) => {
    res.json({ userId: req.user.id, settings: await readSettings(db, req.user.id) });
  });
  app.post('/api/settings', authenticate, async (req, res) => {
    const body = req.body;
    const required = ['userId', 'boardTheme', 'showLegal', 'showCoordinates', 'sound'];
    const choices = {
      pieceStyle: ['classic', 'outline', 'letters'], coordinatePosition: ['inside', 'outside'],
      moveMethod: ['both', 'click', 'drag'], backgroundTheme: ['none', 'mist', 'midnight'],
      pieceAnimation: ['none', 'slow', 'medium', 'fast', 'natural', 'arcade', 'dynamic', 'playful'],
      winCelebration: ['none', 'confetti'],
      castlingMethod: ['normal', 'legacy'],
      soundTheme: ['default', 'nature', 'metal', 'marble', 'space', 'beat', 'silly', 'lolz', 'newspaper', 'pebbles'],
      siteBackground: ['none', 'mist', 'chess']
    };
    const flags = ['highlightLastMove', 'resultAnimations', 'specialThemes', 'autoQueen',
      'confirmResignOrDraw', 'confirmMove', 'focusMode', 'whiteOnBottom', 'showTimestamps', 'darkMode', 'showPieceIcons'];
    const optional = [...Object.keys(choices), ...flags];
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        !required.every(key => Object.hasOwn(body, key)) ||
        !Object.keys(body).every(key => required.includes(key) || optional.includes(key)) ||
        body.userId !== req.user.id ||
        !['blue', 'green', 'gold'].includes(body.boardTheme) ||
        !['showLegal', 'showCoordinates', 'sound'].every(key => typeof body[key] === 'boolean') ||
        !Object.entries(choices).every(([key, values]) => !Object.hasOwn(body, key) || values.includes(body[key])) ||
        !flags.every(key => !Object.hasOwn(body, key) || typeof body[key] === 'boolean')) {
      return res.status(400).json({ error: 'Provide valid player settings.' });
    }
    const { userId, ...updates } = body;
    const settings = { ...await readSettings(db, userId), ...updates };
    await db.query(`INSERT INTO player_settings
      (user_id, board_theme, show_legal, show_coordinates, sound, piece_style, coordinate_position, highlight_last_move, move_method,
       background_theme, piece_animation, win_celebration, result_animations, special_themes, sound_theme,
       auto_queen, confirm_resign_or_draw, confirm_move, focus_mode, white_on_bottom, castling_method, show_timestamps,
       dark_mode, show_piece_icons, site_background)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25)
      ON CONFLICT(user_id) DO UPDATE SET board_theme = excluded.board_theme,
      show_legal = excluded.show_legal, show_coordinates = excluded.show_coordinates, sound = excluded.sound,
      piece_style = excluded.piece_style, coordinate_position = excluded.coordinate_position,
      highlight_last_move = excluded.highlight_last_move, move_method = excluded.move_method,
      background_theme = excluded.background_theme, piece_animation = excluded.piece_animation,
      win_celebration = excluded.win_celebration, result_animations = excluded.result_animations,
      special_themes = excluded.special_themes, sound_theme = excluded.sound_theme,
      auto_queen = excluded.auto_queen, confirm_resign_or_draw = excluded.confirm_resign_or_draw,
      confirm_move = excluded.confirm_move, focus_mode = excluded.focus_mode, white_on_bottom = excluded.white_on_bottom,
      castling_method = excluded.castling_method, show_timestamps = excluded.show_timestamps,
      dark_mode = excluded.dark_mode, show_piece_icons = excluded.show_piece_icons, site_background = excluded.site_background`,
      [userId, settings.boardTheme, Number(settings.showLegal), Number(settings.showCoordinates), Number(settings.sound),
        settings.pieceStyle, settings.coordinatePosition, Number(settings.highlightLastMove), settings.moveMethod,
        settings.backgroundTheme, settings.pieceAnimation, settings.winCelebration,
        Number(settings.resultAnimations), Number(settings.specialThemes), settings.soundTheme,
        Number(settings.autoQueen), Number(settings.confirmResignOrDraw), Number(settings.confirmMove), Number(settings.focusMode),
        Number(settings.whiteOnBottom), settings.castlingMethod, Number(settings.showTimestamps),
        Number(settings.darkMode), Number(settings.showPieceIcons), settings.siteBackground]);
    res.json({ userId, settings });
  });
  const accountLimiter = limiter(rateLimitMax.account ?? 10, 15 * 60000);
  const currentPasswordValid = password => typeof password === 'string' &&
    password.length <= 128 && Buffer.byteLength(password) <= 512;
  async function sessionStillValid(req, client = db) {
    const result = await client.query(`SELECT 1 FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.id_hash = $1 AND sessions.user_id = $2 AND sessions.expires_at > $3
      AND users.password_hash = $4`, [req.sessionHash, req.user.id, now(), req.user.password_hash]);
    return result.rowCount > 0;
  }
  app.post('/api/account/password', accountLimiter, authenticate, async (req, res) => {
    if (!exactBody(req.body, ['userId', 'currentPassword', 'newPassword']) || req.body.userId !== req.user.id ||
        !currentPasswordValid(req.body.currentPassword) || !validPassword(req.body.newPassword)) {
      return res.status(400).json({ error: 'Provide your current password and a new password of 12–128 characters.' });
    }
    if (!await verifyPassword(req.body.currentPassword, req.user.password_hash) || !await sessionStillValid(req)) {
      return res.status(401).json({ error: 'Current password or session is invalid.' });
    }
    const hash = await hashPassword(req.body.newPassword);
    const changed = await withTransaction(db, async client => {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      if (!await sessionStillValid(req, client)) return false;
      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
      await client.query('DELETE FROM sessions WHERE user_id = $1', [req.user.id]);
      await client.query('DELETE FROM password_resets WHERE user_id = $1', [req.user.id]);
      await client.query('DELETE FROM email_changes WHERE user_id = $1', [req.user.id]);
      return true;
    });
    if (!changed) return res.status(401).json({ error: 'Current password or session is invalid.' });
    res.clearCookie(cookieName, cookieOptions);
    res.json({ message: 'Password changed. Please sign in again.' });
  });
  app.post('/api/account/email', accountLimiter, authenticate, async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!exactBody(req.body, ['userId', 'email', 'currentPassword']) || req.body.userId !== req.user.id ||
        !email || !currentPasswordValid(req.body.currentPassword)) {
      return res.status(400).json({ error: 'Provide a valid new email and your current password.' });
    }
    if (!await verifyPassword(req.body.currentPassword, req.user.password_hash) || !await sessionStillValid(req)) {
      return res.status(401).json({ error: 'Current password or session is invalid.' });
    }
    if (email === req.user.email || (await db.query('SELECT 1 FROM users WHERE email = $1', [email])).rowCount) {
      return res.status(409).json({ error: 'That email is already in use.' });
    }
    try {
      await mailer.verify();
    } catch {
      return res.status(503).json({ error: 'Confirmation email is unavailable; try again later.' });
    }
    const token = randomBytes(32).toString('hex');
    const tokenHash = digest(token);
    const requested = await withTransaction(db, async client => {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      if (!await sessionStillValid(req, client)) return false;
      await client.query('INSERT INTO email_changes VALUES ($1, $2, $3, $4)',
        [tokenHash, req.user.id, email, now() + config.resetSeconds]);
      return true;
    });
    if (!requested) return res.status(401).json({ error: 'Current password or session is invalid.' });
    try {
      const delivery = await mailer.sendMail({
        from: config.smtpFrom, to: email, subject: 'Confirm your CanPlayChess email',
        text: `Confirm your new email: ${config.origin}/#confirm-email=${token}\n\nThis link expires in ${Math.floor(config.resetSeconds / 60)} minutes and can only be used once. If you did not request this, ignore this email.`,
        disableFileAccess: true, disableUrlAccess: true
      });
      if (delivery.rejected?.length || !delivery.accepted?.length) throw new Error();
    } catch {
      await db.query('DELETE FROM email_changes WHERE token_hash = $1', [tokenHash]);
      return res.status(503).json({ error: 'Confirmation email is unavailable; try again later.' });
    }
    res.json({ message: 'Check the new address for a confirmation link.' });
  });
  app.post('/api/account/confirm-email', accountLimiter, async (req, res) => {
    if (!exactBody(req.body, ['token']) || typeof req.body.token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(req.body.token)) {
      return res.status(400).json({ error: 'Invalid or expired confirmation link.' });
    }
    const hash = digest(req.body.token);
    const { rows: [pending] } = await db.query('SELECT user_id FROM email_changes WHERE token_hash = $1', [hash]);
    if (!pending) return res.status(400).json({ error: 'Invalid or expired confirmation link.' });
    const result = await withTransaction(db, async client => {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [pending.user_id]);
      const { rows: [change] } = await client.query(
        'DELETE FROM email_changes WHERE token_hash = $1 AND expires_at > $2 RETURNING *', [hash, now()]);
      if (!change) return 400;
      if ((await client.query('SELECT 1 FROM users WHERE email = $1', [change.email])).rowCount) return 409;
      await client.query('SAVEPOINT change_email');
      try {
        await client.query('UPDATE users SET email = $1 WHERE id = $2', [change.email, change.user_id]);
      } catch (error) {
        if (error.code !== '23505') throw error;
        await client.query('ROLLBACK TO SAVEPOINT change_email');
        return 409;
      }
      await client.query('DELETE FROM email_changes WHERE user_id = $1', [change.user_id]);
      await client.query('DELETE FROM password_resets WHERE user_id = $1', [change.user_id]);
      await client.query('DELETE FROM sessions WHERE user_id = $1', [change.user_id]);
      return 200;
    });
    if (result === 400) return res.status(400).json({ error: 'Invalid or expired confirmation link.' });
    if (result === 409) return res.status(409).json({ error: 'That email is already in use.' });
    res.json({ message: 'Email confirmed. Please sign in with your new email.' });
  });
  app.get('/api/admin/users', authenticate, requireAdmin, async (req, res) => {
    const { rows: users } = await db.query(`SELECT users.id, users.email, users.role, users.created_at AS "createdAt",
      memberships.plan_key AS "membershipPlan", memberships.status AS "membershipStatus",
      memberships.verified_at AS "membershipVerifiedAt"
      FROM users LEFT JOIN memberships ON memberships.user_id = users.id
      ORDER BY users.created_at, users.id`);
    res.json({ users });
  });
  app.get('/api/membership/plans', (_req, res) => res.json({ plans: memberships.availablePlans() }));
  app.get('/api/membership', authenticate, async (req, res) => {
    try {
      res.json(await memberships.status(req.user.id));
    } catch (error) {
      res.status(503).json({ error: error instanceof PayPalError ? error.message : 'Could not verify the subscription.' });
    }
  });
  app.post('/api/membership/checkout', authenticate, async (req, res) => {
    if (!exactBody(req.body, ['plan']) || typeof req.body.plan !== 'string') {
      return res.status(400).json({ error: 'Select a valid membership plan.' });
    }
    try {
      res.json(await memberships.checkout(req.user.id, req.body.plan));
    } catch (error) {
      const expected = error instanceof MembershipError || error instanceof PayPalError;
      res.status(expected ? error.status : 503).json({
        error: expected ? error.message : 'PayPal Sandbox is unavailable. Please try again later.'
      });
    }
  });
  let activeChess = 0;
  async function evaluateChess(moves) {
    if (activeChess >= 4) throw Object.assign(new Error('Chess service is busy.'), { status: 503 });
    activeChess++;
    try {
      return await runChess(moves, config);
    } finally {
      activeChess--;
    }
  }
  registerOnlineRoutes(app, { db, authenticate, evaluateChess, limiter, exactBody });
  app.post('/api/chess/position', authenticate, limiter(rateLimitMax.chess ?? 60, 60000), async (req, res) => {
    if (!exactBody(req.body, ['moves']) || !Array.isArray(req.body.moves) ||
        req.body.moves.length > 512 ||
        !req.body.moves.every((move) => typeof move === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))) {
      return res.status(400).json({ error: 'moves must be an array of at most 512 UCI moves.' });
    }
    try {
      res.json(await evaluateChess(req.body.moves));
    } catch (error) {
      const status = [422, 502, 503, 504].includes(error.status) ? error.status : 502;
      const messages = {
        422: 'Invalid chess position.', 502: 'Chess service failed.',
        503: 'Chess service unavailable.', 504: 'Chess service timed out.'
      };
      res.status(status).json({ error: messages[status] });
    }
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  // Only explicitly public files are served; never expose the project root.
  app.get(['/admin', '/admin.html', '/admin.js'], authenticate, requireAdmin, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(config.root, req.path === '/admin.js' ? 'admin.js' : 'admin.html'));
  });
  app.get(['/app.js', '/connect.js'], authenticate, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(config.root, req.path.slice(1)));
  });
  app.get(['/connect', '/connect.html'], (_req, res, next) => {
    res.locals.authRedirect = '/#connect';
    next();
  }, authenticate, (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(config.root, 'connect.html'));
  });
  for (const name of ['terms', 'privacy', 'cookies']) {
    app.get([`/${name}`, `/${name}.html`], (_req, res) => {
      res.sendFile(path.join(config.root, `${name}.html`));
    });
  }
  for (const name of ['index.html', 'frontend.js', 'guide.js', 'styles.css']) {
    app.get(name === 'index.html' ? ['/', '/index.html'] : `/${name}`, (_req, res) => {
      res.sendFile(path.join(config.root, name));
    });
  }
  app.get('/vendor/stockfish/COPYING.txt', (_req, res) => {
    res.sendFile(path.join(config.root, 'vendor/stockfish/COPYING.txt'));
  });
  app.use('/vendor/stockfish', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, authenticate, express.static(path.join(config.root, 'vendor/stockfish'), {
    dotfiles: 'deny', index: false, redirect: false, fallthrough: true
  }));
  app.use('/vendor', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, authenticate);
  app.use('/vendor', express.static(path.join(config.root, 'vendor'), {
    dotfiles: 'deny', index: false, redirect: false, fallthrough: true
  }));
  app.use('/assets', express.static(path.join(config.root, 'assets'), {
    dotfiles: 'deny', index: false, redirect: false, fallthrough: true
  }));
  app.use((_req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large.' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    res.status(500).json({ error: 'Internal server error.' });
  });
  app.locals.db = db;
  app.locals.mailer = mailer;
  return app;
}

module.exports = { createApp, normalizeEmail };
