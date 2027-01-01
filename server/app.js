'use strict';

const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { randomBytes, randomUUID, createHash } = require('node:crypto');
const path = require('node:path');
const { loadConfig } = require('./config');
const { openDatabase } = require('./database');
const { hashPassword, verifyPassword, validPassword } = require('./passwords');
const { chessPosition } = require('./chess');
const { createMembershipService, MembershipError } = require('./memberships');
const { PayPalError } = require('./paypal');

const digest = (value) => createHash('sha256').update(value).digest('hex');
const publicUser = (row) => ({ id: row.id, email: row.email, role: row.role });
const forgotMessage = 'If an account exists, a password reset email has been sent.';
const cookieName = 'cpcc_session';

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

function createApp({ config = loadConfig(), db = openDatabase(config.databasePath),
  mailer = nodemailer.createTransport(config.smtp), runChess = chessPosition,
  paypalClient, rateLimitMax = {} } = {}) {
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
  function prune() {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
    db.prepare('DELETE FROM password_resets WHERE expires_at <= ?').run(now());
    db.prepare('DELETE FROM email_changes WHERE expires_at <= ?').run(now());
  }
  function issueSession(res, user) {
    prune();
    const sid = randomBytes(32).toString('hex');
    const token = jwt.sign({ sid }, config.secret, {
      algorithm: 'HS256', subject: user.id, issuer: config.origin, audience: 'cpcc',
      expiresIn: config.sessionSeconds
    });
    db.prepare('INSERT INTO sessions (id_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(digest(sid), user.id, now() + config.sessionSeconds);
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: config.sessionSeconds * 1000 });
  }
  function readSession(req) {
      const cookies = (req.get('cookie') || '').split(';').map((part) => part.trim());
      const raw = cookies.find((part) => part.startsWith(`${cookieName}=`));
      if (!raw) throw new Error();
      const token = decodeURIComponent(raw.slice(cookieName.length + 1));
      const payload = jwt.verify(token, config.secret, {
        algorithms: ['HS256'], issuer: config.origin, audience: 'cpcc'
      });
      if (typeof payload.sid !== 'string' || !/^[a-f0-9]{64}$/.test(payload.sid) ||
          typeof payload.sub !== 'string') throw new Error();
      const user = db.prepare(`SELECT users.* FROM users JOIN sessions ON users.id = sessions.user_id
        WHERE sessions.id_hash = ? AND sessions.user_id = ? AND sessions.expires_at > ?`)
        .get(digest(payload.sid), payload.sub, now());
      if (!user) throw new Error();
      req.user = user;
      req.sessionHash = digest(payload.sid);
  }
  function authenticate(req, res, next) {
    try {
      readSession(req);
      next();
    } catch {
      res.status(401).json({ error: 'Authentication required.' });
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
      db.prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
        .run(user.id, email, passwordHash, new Date().toISOString());
    } catch (error) {
      if (error.code === 'ERR_SQLITE_ERROR' && error.errcode === 2067) {
        return res.status(409).json({ error: 'An account with that email already exists.' });
      }
      throw error;
    }
    issueSession(res, user);
    res.status(201).json({ user });
  });
  app.post('/api/auth/login', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!exactBody(req.body, ['email', 'password']) || !email ||
        typeof req.body.password !== 'string' || req.body.password.length > 128 ||
        Buffer.byteLength(req.body.password) > 512) {
      return res.status(400).json({ error: 'Provide a valid email and password.' });
    }
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const valid = await verifyPassword(req.body.password, user?.password_hash);
    const current = user && db.prepare('SELECT password_hash, email FROM users WHERE id = ?').get(user.id);
    if (!user || !valid || current?.password_hash !== user.password_hash || current?.email !== user.email) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    issueSession(res, user);
    res.json({ user: publicUser(user) });
  });
  app.get('/api/auth/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));
  app.post('/api/auth/logout', (req, res) => {
    if (!exactBody(req.body, [])) return res.status(400).json({ error: 'Send an empty JSON object.' });
    // Logout is idempotent even if the browser's session already expired.
    try {
      readSession(req);
      db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(req.sessionHash);
    } catch {}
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
    prune();
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (!user) return res.json({ message: forgotMessage });
    const token = randomBytes(32).toString('hex');
    const tokenHash = digest(token);
    db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(tokenHash, user.id, now() + config.resetSeconds);
    const link = `${config.origin}/#reset=${encodeURIComponent(token)}`;
    try {
      const delivery = await mailer.sendMail({
        from: config.smtpFrom, to: email, subject: 'Reset your CanPlayChess password',
        text: `Reset your password: ${link}\n\nThis link expires in ${Math.floor(config.resetSeconds / 60)} minutes and can only be used once. If you did not request this, ignore this email.`,
        disableFileAccess: true, disableUrlAccess: true
      });
      if (delivery.rejected?.length || !delivery.accepted?.length) throw new Error();
    } catch {
      db.prepare('DELETE FROM password_resets WHERE token_hash = ?').run(tokenHash);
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
    const reset = db.prepare('SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?')
      .get(tokenHash, now());
    if (!reset) return res.status(400).json({ error: 'Invalid or expired reset token.' });
    const passwordHash = await hashPassword(req.body.password);
    db.exec('BEGIN IMMEDIATE');
    try {
      const consumed = db.prepare('DELETE FROM password_resets WHERE token_hash = ? AND expires_at > ?')
        .run(tokenHash, now());
      if (!consumed.changes) {
        db.exec('ROLLBACK');
        return res.status(400).json({ error: 'Invalid or expired reset token.' });
      }
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, reset.user_id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(reset.user_id);
      db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(reset.user_id);
      db.prepare('DELETE FROM email_changes WHERE user_id = ?').run(reset.user_id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.clearCookie(cookieName, cookieOptions);
    res.json({ message: 'Password reset. Please log in.' });
  });
  app.get('/api/settings', authenticate, (req, res) => {
    const row = db.prepare('SELECT * FROM player_settings WHERE user_id = ?').get(req.user.id);
    res.json({ userId: req.user.id, settings: row ? {
      boardTheme: row.board_theme, showLegal: Boolean(row.show_legal),
      showCoordinates: Boolean(row.show_coordinates), sound: Boolean(row.sound)
    } : { boardTheme: 'blue', showLegal: true, showCoordinates: false, sound: false } });
  });
  app.post('/api/settings', authenticate, (req, res) => {
    const settings = req.body;
    if (!exactBody(settings, ['userId', 'boardTheme', 'showLegal', 'showCoordinates', 'sound']) ||
        settings.userId !== req.user.id ||
        !['blue', 'green', 'gold'].includes(settings.boardTheme) ||
        !['showLegal', 'showCoordinates', 'sound'].every(key => typeof settings[key] === 'boolean')) {
      return res.status(400).json({ error: 'Provide valid player settings.' });
    }
    db.prepare(`INSERT INTO player_settings VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET board_theme = excluded.board_theme,
      show_legal = excluded.show_legal, show_coordinates = excluded.show_coordinates, sound = excluded.sound`)
      .run(req.user.id, settings.boardTheme, Number(settings.showLegal), Number(settings.showCoordinates), Number(settings.sound));
    const { userId, ...saved } = settings;
    res.json({ userId, settings: saved });
  });
  const accountLimiter = limiter(rateLimitMax.account ?? 10, 15 * 60000);
  const currentPasswordValid = password => typeof password === 'string' &&
    password.length <= 128 && Buffer.byteLength(password) <= 512;
  function sessionStillValid(req) {
    return Boolean(db.prepare(`SELECT 1 FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.id_hash = ? AND sessions.user_id = ? AND sessions.expires_at > ?
      AND users.password_hash = ?`).get(req.sessionHash, req.user.id, now(), req.user.password_hash));
  }
  app.post('/api/account/password', accountLimiter, authenticate, async (req, res) => {
    if (!exactBody(req.body, ['userId', 'currentPassword', 'newPassword']) || req.body.userId !== req.user.id ||
        !currentPasswordValid(req.body.currentPassword) || !validPassword(req.body.newPassword)) {
      return res.status(400).json({ error: 'Provide your current password and a new password of 12–128 characters.' });
    }
    if (!await verifyPassword(req.body.currentPassword, req.user.password_hash) || !sessionStillValid(req)) {
      return res.status(401).json({ error: 'Current password or session is invalid.' });
    }
    const hash = await hashPassword(req.body.newPassword);
    if (!sessionStillValid(req)) return res.status(401).json({ error: 'Current password or session is invalid.' });
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user.id);
      db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(req.user.id);
      db.prepare('DELETE FROM email_changes WHERE user_id = ?').run(req.user.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.clearCookie(cookieName, cookieOptions);
    res.json({ message: 'Password changed. Please sign in again.' });
  });
  app.post('/api/account/email', accountLimiter, authenticate, async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!exactBody(req.body, ['userId', 'email', 'currentPassword']) || req.body.userId !== req.user.id ||
        !email || !currentPasswordValid(req.body.currentPassword)) {
      return res.status(400).json({ error: 'Provide a valid new email and your current password.' });
    }
    if (!await verifyPassword(req.body.currentPassword, req.user.password_hash) || !sessionStillValid(req)) {
      return res.status(401).json({ error: 'Current password or session is invalid.' });
    }
    if (email === req.user.email || db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      return res.status(409).json({ error: 'That email is already in use.' });
    }
    try {
      await mailer.verify();
    } catch {
      return res.status(503).json({ error: 'Confirmation email is unavailable; try again later.' });
    }
    if (!sessionStillValid(req)) return res.status(401).json({ error: 'Current password or session is invalid.' });
    const token = randomBytes(32).toString('hex');
    const tokenHash = digest(token);
    db.prepare('INSERT INTO email_changes VALUES (?, ?, ?, ?)').run(tokenHash, req.user.id, email, now() + config.resetSeconds);
    try {
      const delivery = await mailer.sendMail({
        from: config.smtpFrom, to: email, subject: 'Confirm your CanPlayChess email',
        text: `Confirm your new email: ${config.origin}/#confirm-email=${token}\n\nThis link expires in ${Math.floor(config.resetSeconds / 60)} minutes and can only be used once. If you did not request this, ignore this email.`,
        disableFileAccess: true, disableUrlAccess: true
      });
      if (delivery.rejected?.length || !delivery.accepted?.length) throw new Error();
    } catch {
      db.prepare('DELETE FROM email_changes WHERE token_hash = ?').run(tokenHash);
      return res.status(503).json({ error: 'Confirmation email is unavailable; try again later.' });
    }
    res.json({ message: 'Check the new address for a confirmation link.' });
  });
  app.post('/api/account/confirm-email', accountLimiter, (req, res) => {
    if (!exactBody(req.body, ['token']) || typeof req.body.token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(req.body.token)) {
      return res.status(400).json({ error: 'Invalid or expired confirmation link.' });
    }
    const hash = digest(req.body.token);
    db.exec('BEGIN IMMEDIATE');
    try {
      const change = db.prepare('SELECT * FROM email_changes WHERE token_hash = ? AND expires_at > ?').get(hash, now());
      if (!change) {
        db.exec('ROLLBACK');
        return res.status(400).json({ error: 'Invalid or expired confirmation link.' });
      }
      if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(change.email)) {
        db.prepare('DELETE FROM email_changes WHERE token_hash = ?').run(hash);
        db.exec('COMMIT');
        return res.status(409).json({ error: 'That email is already in use.' });
      }
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(change.email, change.user_id);
      db.prepare('DELETE FROM email_changes WHERE user_id = ?').run(change.user_id);
      db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(change.user_id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(change.user_id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json({ message: 'Email confirmed. Please sign in with your new email.' });
  });
  app.get('/api/admin/users', authenticate, requireAdmin, (req, res) => {
    const users = db.prepare(`SELECT users.id, users.email, users.role, users.created_at AS createdAt,
      memberships.plan_key AS membershipPlan, memberships.status AS membershipStatus,
      memberships.verified_at AS membershipVerifiedAt
      FROM users LEFT JOIN memberships ON memberships.user_id = users.id
      ORDER BY users.created_at, users.id`).all();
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
  app.post('/api/chess/position', authenticate, limiter(rateLimitMax.chess ?? 60, 60000), async (req, res) => {
    if (!exactBody(req.body, ['moves']) || !Array.isArray(req.body.moves) ||
        req.body.moves.length > 512 ||
        !req.body.moves.every((move) => typeof move === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))) {
      return res.status(400).json({ error: 'moves must be an array of at most 512 UCI moves.' });
    }
    if (activeChess >= 4) return res.status(503).json({ error: 'Chess service is busy; try again later.' });
    activeChess++;
    try {
      res.json(await runChess(req.body.moves, config));
    } catch (error) {
      const status = [422, 502, 503, 504].includes(error.status) ? error.status : 502;
      const messages = {
        422: 'Invalid chess position.', 502: 'Chess service failed.',
        503: 'Chess service unavailable.', 504: 'Chess service timed out.'
      };
      res.status(status).json({ error: messages[status] });
    } finally {
      activeChess--;
    }
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  // Only explicitly public files are served; never expose the project root.
  app.get(['/admin', '/admin.html', '/admin.js'], authenticate, requireAdmin, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(config.root, req.path === '/admin.js' ? 'admin.js' : 'admin.html'));
  });
  app.get('/app.js', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, authenticate, (_req, res) => {
    res.sendFile(path.join(config.root, 'app.js'));
  });
  for (const name of ['index.html', 'frontend.js', 'guide.js', 'styles.css']) {
    app.get(name === 'index.html' ? ['/', '/index.html'] : `/${name}`, (_req, res) => {
      res.sendFile(path.join(config.root, name));
    });
  }
  app.get('/vendor/stockfish/COPYING.txt', (_req, res) => {
    res.sendFile(path.join(config.root, 'vendor/stockfish/COPYING.txt'));
  });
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
