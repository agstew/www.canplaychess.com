'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes, randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const jwt = require('jsonwebtoken');
const { createApp } = require('../server/app');
const { loadConfig, root } = require('../server/config');
const { openDatabase } = require('../server/database');
const { openTestDatabase } = require('./database-fixture');
const { importSqlite } = require('../server/import-sqlite');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('../server/passwords');
const { chessPosition } = require('../server/chess');

const password = 'Test-password-strong-123!';
function config(overrides = {}) {
  return loadConfig({
    JWT_SECRET: randomBytes(48).toString('base64'),
    APP_ORIGIN: 'http://localhost:3000',
    SMTP_HOST: '127.0.0.1', SMTP_FROM: 'chess@canplaychess.local',
    DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgresql://localhost/canplaychess_test', ...overrides
  });
}

async function fixture(t, options = {}) {
  const cfg = options.config || config();
  const db = await openTestDatabase(t, cfg.database);
  const sent = [];
  const mailer = options.mailer || {
    verify: async () => true,
    sendMail: async (mail) => { sent.push(mail); return { accepted: [mail.to], rejected: [] }; },
    close: () => {}
  };
  const app = await createApp({ config: cfg, db, mailer, ...options });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    mailer.close();
  });
  async function request(route, body, cookie, headers = {}) {
    const response = await fetch(url + route, {
      method: body === undefined ? 'GET' : 'POST',
      redirect: 'manual',
      headers: { Origin: cfg.origin, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(cookie ? { Cookie: cookie } : {}), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: response.status, data, headers: response.headers,
      cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  return { app, db, sent, request, cfg };
}

test('registration, strong hashes, login, identity, revocation, and admin permissions', async (t) => {
  const { request, db, cfg } = await fixture(t);
  assert.equal((await request('/api/auth/me')).status, 401);
  assert.equal((await request('/api/auth/register', { email: 'bad', password })).status, 400);
  assert.equal((await request('/api/auth/register', { email: 'a@example.com', password: 'short' })).status, 400);
  assert.equal((await request('/api/auth/register', { email: 'a@example.com', password, role: 'admin' })).status, 400);
  assert.equal((await request('/api/auth/register', { email: 'a,b@example.com', password })).status, 400);
  const registered = await request('/api/auth/register', { email: ' Alice@Example.com ', password });
  assert.equal(registered.status, 201);
  assert.deepEqual(Object.keys(registered.data.user).sort(), ['email', 'id', 'role']);
  assert.equal(registered.data.user.email, 'alice@example.com');
  assert.equal(registered.data.user.role, 'user');
  assert.match(registered.headers.get('set-cookie'), /HttpOnly/);
  assert.match(registered.headers.get('set-cookie'), /SameSite=Lax/);
  const stored = (await db.query('SELECT * FROM users')).rows[0];
  assert.match(stored.password_hash, /^scrypt\$/);
  assert.ok(!stored.password_hash.includes(password));
  assert.equal((await request('/api/auth/register', { email: 'alice@example.com', password })).status, 409);
  assert.equal((await request('/api/auth/login', { email: 'alice@example.com', password: 'wrong' })).status, 401);
  assert.equal((await request('/api/auth/login', { email: 'unknown@example.com', password })).status, 401);
  assert.deepEqual((await request('/api/auth/me', undefined, registered.cookie)).data, registered.data);
  assert.equal((await request('/api/admin/users', undefined, registered.cookie)).status, 403);
  assert.equal((await request('/api/admin/users')).status, 401);
  const forged = jwt.sign({ sid: randomBytes(32).toString('hex') }, cfg.secret, {
    subject: stored.id, issuer: cfg.origin, audience: 'cpcc', expiresIn: 60
  });
  assert.equal((await request('/api/auth/me', undefined, `cpcc_session=${forged}`)).status, 401);
  assert.equal((await request('/api/auth/logout', {}, registered.cookie)).status, 200);
  assert.equal((await request('/api/auth/me', undefined, registered.cookie)).status, 401);
  assert.equal((await request('/api/auth/logout', {})).status, 200);
  const adminId = randomUUID();
  await db.query("INSERT INTO users VALUES ($1, $2, $3, 'admin', $4)",
    [adminId, 'admin@example.com', await hashPassword(password), new Date().toISOString()]);
  const admin = await request('/api/auth/login', { email: 'admin@example.com', password });
  const users = await request('/api/admin/users', undefined, admin.cookie);
  assert.equal(users.status, 200);
  assert.equal(users.data.users.length, 2);
  assert.deepEqual(Object.keys(users.data.users[0]).sort(),
    ['createdAt', 'email', 'id', 'membershipPlan', 'membershipStatus', 'membershipVerifiedAt', 'role']);
  const player = await request('/api/auth/login', { email: 'alice@example.com', password });
  for (const route of ['/admin', '/admin.js']) {
    assert.equal((await request(route)).status, 401);
    assert.equal((await request(route, undefined, player.cookie)).status, 403);
    assert.equal((await request(route, undefined, admin.cookie)).status, 200);
  }
});

test('private profiles persist per account without public access or changing account credentials', async (t) => {
  const { request, db } = await fixture(t);
  assert.equal((await request('/api/profile')).status, 401);
  const player = await request('/api/auth/register', { email: 'profile@example.test', password });
  const other = await request('/api/auth/register', { email: 'other-profile@example.test', password });
  const initial = await request('/api/profile', undefined, player.cookie);
  assert.equal(initial.status, 200);
  assert.equal(initial.data.userId, player.data.user.id);
  assert.equal(initial.data.profile.username, '');
  assert.equal(initial.data.profile.timeZone, 'UTC');
  assert.equal(initial.data.profile.joinedAt,
    (await db.query('SELECT created_at FROM users WHERE id=$1', [player.data.user.id])).rows[0].created_at);
  assert.equal(initial.data.options.countries.length, 249);
  assert.ok(initial.data.options.timeZones.includes('UTC'));
  const { joinedAt, ...blank } = initial.data.profile;
  const profile = { ...blank, username: ' test_player ', firstName: 'Test', country: 'US',
    timeZone: 'America/Los_Angeles', avatar: 'board', flair: 'knight', aboutMe: 'Chess\npractice' };
  assert.equal((await request('/api/profile', profile)).status, 401);
  assert.equal((await request('/api/profile', profile, player.cookie, { Origin: 'https://example.test' })).status, 403);
  assert.equal((await request('/api/profile', { ...profile, userId: other.data.user.id }, player.cookie)).status, 400);
  const saved = await request('/api/profile', profile, player.cookie);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.data.profile, { ...profile, username: 'test_player', joinedAt });
  assert.deepEqual((await request('/api/profile', undefined, player.cookie)).data.profile, saved.data.profile);
  assert.equal((await request('/api/profile', undefined, other.cookie)).data.profile.username, '');
  assert.equal((await request(`/api/profile?userId=${other.data.user.id}`, undefined, player.cookie)).data.userId, player.data.user.id);
  assert.equal((await request(`/api/profile/${player.data.user.id}`)).status, 404);
  assert.deepEqual((await request('/api/auth/me', undefined, player.cookie)).data, player.data);
  assert.equal((await request('/api/settings', undefined, player.cookie)).data.settings.boardTheme, 'blue');
  await request('/api/auth/logout', {}, player.cookie);
  assert.equal((await request('/api/profile', undefined, player.cookie)).status, 401);
});

test('profile validation enforces text limits and original choices without overwriting saved data', async (t) => {
  const { request } = await fixture(t);
  const player = await request('/api/auth/register', { email: 'profile-limits@example.test', password });
  const { joinedAt, ...defaults } = (await request('/api/profile', undefined, player.cookie)).data.profile;
  const profile = { ...defaults, username: 'a'.repeat(30), firstName: 'n'.repeat(50),
    lastName: 'n'.repeat(50), location: 'x'.repeat(100), aboutMe: 'x'.repeat(1000) };
  assert.equal((await request('/api/profile', profile, player.cookie)).status, 200);
  for (const change of [
    { username: 'aa' }, { username: 'a'.repeat(31) }, { firstName: 'n'.repeat(51) },
    { lastName: 'n'.repeat(51) }, { location: 'x'.repeat(101) }, { aboutMe: 'x'.repeat(1001) },
    { firstName: 'bad\nname' }, { aboutMe: 'bad\u0000text' }, { country: 'ZZ' },
    { timeZone: 'Moon/Base' }, { avatar: 'https://example.test/avatar.png' },
    { flair: 'diamond' }, { country: null }, { role: 'admin' }
  ]) {
    const response = await request('/api/profile', { ...profile, ...change }, player.cookie);
    assert.equal(response.status, 400, JSON.stringify(change));
    assert.equal(typeof response.data.error, 'string');
  }
  assert.deepEqual((await request('/api/profile', undefined, player.cookie)).data.profile, { ...profile, joinedAt });
  const cleared = await request('/api/profile', { ...defaults, aboutMe: '<b>Plain text</b>\nSecond line' }, player.cookie);
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.profile.avatar, '');
  assert.equal(cleared.data.profile.aboutMe, '<b>Plain text</b>\nSecond line');
});

test('membership checkout requires an account and configured Sandbox plan', async (t) => {
  const { request } = await fixture(t);
  assert.equal((await request('/api/membership')).status, 401);
  assert.equal((await request('/api/membership/checkout', { plan: 'ruby_monthly' })).status, 401);
  const player = await request('/api/auth/register', { email: 'member@example.com', password });
  assert.deepEqual((await request('/api/membership', undefined, player.cookie)).data, { membership: null });
  assert.equal((await request('/api/membership/checkout', { plan: '__proto__' }, player.cookie)).status, 400);
  assert.equal((await request('/api/membership/checkout', { plan: 'ruby_monthly' }, player.cookie)).status, 503);
  const plans = await request('/api/membership/plans');
  assert.equal(plans.data.plans.length, 6);
  assert.ok(plans.data.plans.every(plan => !plan.available));
});

test('authenticated checkout uses the configured Sandbox plan', async (t) => {
  const planId = `P-${'A'.repeat(24)}`;
  const cfg = config({ PAYPAL_SANDBOX_CLIENT_ID: 'client', PAYPAL_SANDBOX_CLIENT_SECRET: 'secret',
    PAYPAL_RUBY_MONTHLY_PLAN_ID: planId });
  let created;
  const paypalClient = {
    getPlan: async () => ({ id: planId, status: 'ACTIVE', billing_cycles: [{
      tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
      frequency: { interval_unit: 'MONTH', interval_count: 1 },
      pricing_scheme: { fixed_price: { currency_code: 'USD', value: '30.00' } }
    }] }),
    createSubscription: async body => {
      created = { id: 'I-ABC123', plan_id: body.plan_id, custom_id: body.custom_id,
        status: 'APPROVAL_PENDING', links: [{ rel: 'approve', href: 'https://www.sandbox.paypal.com/checkoutnow' }] };
      return created;
    },
    getSubscription: async () => created
  };
  const { request } = await fixture(t, { config: cfg, paypalClient });
  const player = await request('/api/auth/register', { email: 'checkout@example.com', password });
  const checkout = await request('/api/membership/checkout', { plan: 'ruby_monthly' }, player.cookie);
  assert.equal(checkout.status, 200);
  assert.equal(checkout.data.approvalUrl, 'https://www.sandbox.paypal.com/checkoutnow');
  created.status = 'ACTIVE';
  assert.equal((await request('/api/membership', undefined, player.cookie)).data.membership.status, 'ACTIVE');
  assert.equal((await request('/api/membership/checkout', { plan: 'ruby_monthly' }, player.cookie)).status, 409);
});

test('password resets use emailed hashed expiring single-use tokens and revoke sessions', async (t) => {
  const { request, db, sent, cfg } = await fixture(t, { rateLimitMax: { reset: 20 } });
  const user = await request('/api/auth/register', { email: 'reset@example.com', password });
  const unknown = await request('/api/auth/forgot-password', { email: 'unknown@example.com' });
  const known = await request('/api/auth/forgot-password', { email: 'reset@example.com' });
  assert.deepEqual(known.data, unknown.data);
  assert.equal(sent.length, 1);
  const token = sent[0].text.match(/#reset=([a-f0-9]{64})/)[1];
  assert.ok(sent[0].text.includes(`${cfg.origin}/#reset=${token}`));
  const stored = (await db.query('SELECT * FROM password_resets')).rows[0];
  assert.notEqual(stored.token_hash, token);
  assert.equal(stored.token_hash, createHash('sha256').update(token).digest('hex'));
  assert.equal((await request('/api/auth/reset-password', { token, password: 'short' })).status, 400);
  const newPassword = 'Updated-password-strong-456!';
  const resets = await Promise.all([
    request('/api/auth/reset-password', { token, password: newPassword }),
    request('/api/auth/reset-password', { token, password: newPassword })
  ]);
  assert.deepEqual(resets.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await request('/api/auth/me', undefined, user.cookie)).status, 401);
  assert.equal((await request('/api/auth/login', { email: 'reset@example.com', password })).status, 401);
  assert.equal((await request('/api/auth/login', { email: 'reset@example.com', password: newPassword })).status, 200);
  await request('/api/auth/forgot-password', { email: 'reset@example.com' });
  const expiredToken = sent[1].text.match(/#reset=([a-f0-9]{64})/)[1];
  await db.query('UPDATE password_resets SET expires_at = 0');
  assert.equal((await request('/api/auth/reset-password', { token: expiredToken, password })).status, 400);
});

test('SMTP failures are explicit, generic, and do not leave usable reset tokens', async (t) => {
  let failVerify = false;
  const mailer = {
    verify: async () => { if (failVerify) throw new Error('secret SMTP credentials'); },
    sendMail: async () => { throw new Error('secret SMTP credentials'); }, close: () => {}
  };
  const { request, db } = await fixture(t, { mailer });
  await request('/api/auth/register', { email: 'mail@example.com', password });
  const failed = await request('/api/auth/forgot-password', { email: 'mail@example.com' });
  assert.equal(failed.status, 503);
  assert.ok(!JSON.stringify(failed.data).includes('secret'));
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM password_resets')).rows[0].count, 0);
  failVerify = true;
  assert.deepEqual((await request('/api/auth/forgot-password', { email: 'nobody@example.com' })).data, failed.data);
});

test('different reset links for one account cannot both change its password concurrently', async t => {
  const { request, sent, db } = await fixture(t);
  await request('/api/auth/register', { email: 'concurrent-reset@example.test', password });
  for (let i = 0; i < 2; i++) {
    await request('/api/auth/forgot-password', { email: 'concurrent-reset@example.test' });
  }
  const responses = await Promise.all(sent.map(mail => request('/api/auth/reset-password', {
    token: mail.text.match(/#reset=([a-f0-9]{64})/)[1], password: 'Changed-password-strong-789!'
  })));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 400]);
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM sessions')).rows[0].count, 0);
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM password_resets')).rows[0].count, 0);
});

test('player preferences are validated and isolated by account', async (t) => {
  const { request } = await fixture(t);
  const one = await request('/api/auth/register', { email: 'settings-one@example.com', password });
  const two = await request('/api/auth/register', { email: 'settings-two@example.com', password });
  const defaults = { boardTheme: 'blue', showLegal: true, showCoordinates: false, sound: false,
    pieceStyle: 'classic', coordinatePosition: 'inside', highlightLastMove: true, moveMethod: 'both',
    backgroundTheme: 'none', pieceAnimation: 'medium', winCelebration: 'none',
    resultAnimations: false, specialThemes: false, soundTheme: 'default',
    autoQueen: false, confirmResignOrDraw: true, confirmMove: false, focusMode: false,
    whiteOnBottom: true, castlingMethod: 'normal', showTimestamps: false,
    darkMode: false, showPieceIcons: false, siteBackground: 'none' };
  assert.equal((await request('/api/settings')).status, 401);
  assert.deepEqual((await request('/api/settings', undefined, one.cookie)).data.settings, defaults);
  const changed = { boardTheme: 'green', showLegal: false, showCoordinates: true, sound: true,
    pieceStyle: 'letters', coordinatePosition: 'outside', highlightLastMove: false, moveMethod: 'drag',
    backgroundTheme: 'midnight', pieceAnimation: 'playful', winCelebration: 'confetti',
    resultAnimations: true, specialThemes: true, soundTheme: 'metal',
    autoQueen: true, confirmResignOrDraw: false, confirmMove: true, focusMode: true,
    whiteOnBottom: false, castlingMethod: 'legacy', showTimestamps: true,
    darkMode: true, showPieceIcons: true, siteBackground: 'chess' };
  assert.equal((await request('/api/settings', { userId: two.data.user.id, ...changed }, one.cookie)).status, 400);
  assert.equal((await request('/api/settings', { userId: one.data.user.id, ...changed, sound: 'yes' }, one.cookie)).status, 400);
  for (const invalid of [{ pieceStyle: 'invalid' }, { coordinatePosition: 'invalid' }, { highlightLastMove: 'yes' }, { moveMethod: 'invalid' },
    { backgroundTheme: 'invalid' }, { pieceAnimation: 'invalid' }, { winCelebration: 'invalid' },
    { resultAnimations: 'yes' }, { specialThemes: 'yes' }, { soundTheme: 'invalid' },
    { autoQueen: 'yes' }, { confirmResignOrDraw: 'yes' }, { confirmMove: 'yes' }, { focusMode: 'yes' },
    { whiteOnBottom: 'yes' }, { castlingMethod: 'invalid' }, { showTimestamps: 'yes' },
    { darkMode: 'yes' }, { showPieceIcons: 'yes' }, { siteBackground: 'invalid' }, { extra: true }]) {
    assert.equal((await request('/api/settings', { userId: one.data.user.id, ...changed, ...invalid }, one.cookie)).status, 400);
  }
  assert.equal((await request('/api/settings', { userId: one.data.user.id, ...changed }, one.cookie)).status, 200);
  const secondSession = await request('/api/auth/login', { email: 'settings-one@example.com', password });
  assert.deepEqual((await request('/api/settings', undefined, secondSession.cookie)).data.settings, changed);
  assert.deepEqual((await request('/api/settings', undefined, two.cookie)).data.settings, defaults);
  const legacy = { userId: one.data.user.id, boardTheme: 'gold', showLegal: true, showCoordinates: false, sound: false };
  assert.equal((await request('/api/settings', legacy, one.cookie)).status, 200);
  assert.deepEqual((await request('/api/settings', undefined, one.cookie)).data.settings,
    { ...changed, boardTheme: 'gold', showLegal: true, showCoordinates: false, sound: false });
});

test('SQLite import preserves old settings, credentials, and security records without overwriting data', async t => {
  const directory = path.join(root, 'server', `test-data-${randomUUID()}`);
  const filename = path.join(directory, 'accounts.sqlite');
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(directory, { mode: 0o700 });
  const source = new DatabaseSync(filename);
  const hash = await hashPassword(password);
  source.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
      role TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE player_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      board_theme TEXT NOT NULL, show_legal INTEGER NOT NULL,
      show_coordinates INTEGER NOT NULL, sound INTEGER NOT NULL
    );
    CREATE TABLE sessions (id_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
  `);
  source.prepare("INSERT INTO users VALUES ('legacy', 'legacy@example.test', ?, 'user', '2027-01-01')").run(hash);
  source.exec(`
    INSERT INTO player_settings VALUES ('legacy', 'green', 0, 1, 1);
    INSERT INTO sessions VALUES ('session-hash', 'legacy', 2000000000);
  `);
  source.close();
  const original = fs.readFileSync(filename);
  const db = await openTestDatabase(t);
  const imported = await importSqlite(filename, db);
  assert.equal(imported.users, 1);
  assert.equal(imported.sessions, 1);
  assert.equal((await db.query('SELECT password_hash FROM users')).rows[0].password_hash, hash);
  assert.equal((await db.query('SELECT expires_at FROM sessions')).rows[0].expires_at, '2000000000');
  const saved = (await db.query("SELECT * FROM player_settings WHERE user_id = 'legacy'")).rows[0];
  assert.equal(saved.board_theme, 'green');
  assert.equal(saved.show_legal, 0);
  assert.equal(saved.show_coordinates, 1);
  assert.equal(saved.sound, 1);
  assert.equal(saved.piece_style, 'classic');
  assert.equal(saved.coordinate_position, 'inside');
  assert.equal(saved.highlight_last_move, 1);
  assert.equal(saved.move_method, 'both');
  assert.equal(saved.background_theme, 'none');
  assert.equal(saved.piece_animation, 'medium');
  assert.equal(saved.win_celebration, 'none');
  assert.equal(saved.result_animations, 0);
  assert.equal(saved.special_themes, 0);
  assert.equal(saved.sound_theme, 'default');
  assert.equal(saved.auto_queen, 0);
  assert.equal(saved.confirm_resign_or_draw, 1);
  assert.equal(saved.confirm_move, 0);
  assert.equal(saved.focus_mode, 0);
  assert.equal(saved.white_on_bottom, 1);
  assert.equal(saved.dark_mode, 0);
  assert.equal(saved.show_piece_icons, 0);
  assert.equal(saved.site_background, 'none');
  assert.equal(saved.castling_method, 'normal');
  assert.equal(saved.show_timestamps, 0);
  await assert.rejects(importSqlite(filename, db), /requires an empty PostgreSQL/);
  assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM player_settings")).rows[0].count, 1);
  assert.deepEqual(fs.readFileSync(filename), original);
});

test('a failed SQLite import rolls back all previously inserted PostgreSQL records', async t => {
  const directory = path.join(root, 'server', `test-data-${randomUUID()}`);
  fs.mkdirSync(directory, { mode: 0o700 });
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const filename = path.join(directory, 'accounts.sqlite');
  const source = new DatabaseSync(filename);
  source.exec(`
    CREATE TABLE users (id TEXT, email TEXT, password_hash TEXT, role TEXT, created_at TEXT);
    INSERT INTO users VALUES ('legacy', 'legacy@example.test', 'hash', 'user', 'date');
    CREATE TABLE sessions (id_hash TEXT, user_id TEXT, expires_at INTEGER);
    INSERT INTO sessions VALUES ('hash', 'missing-user', 2000000000);
  `);
  source.close();
  const db = await openTestDatabase(t);
  await assert.rejects(importSqlite(filename, db), { code: '23503' });
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM users')).rows[0].count, 0);
});

test('database failures during session checks and logout are not reported as missing authentication or success', async t => {
  const { request, db } = await fixture(t);
  const registered = await request('/api/auth/register', { email: 'db-errors@example.test', password });
  const query = db.query.bind(db);
  db.query = (sql, ...args) => {
    if (sql.includes('SELECT users.*')) return Promise.reject(new Error('Database connection failed.'));
    return query(sql, ...args);
  };
  try {
    assert.equal((await request('/api/auth/me', undefined, registered.cookie)).status, 500);
    const logout = await request('/api/auth/logout', {}, registered.cookie);
    assert.equal(logout.status, 500);
    assert.equal(logout.headers.get('set-cookie'), null);
  } finally {
    db.query = query;
  }
  assert.equal((await request('/api/auth/me', undefined, registered.cookie)).status, 200);
});

test('email confirmation and direct password changes protect and revoke account sessions', async (t) => {
  const { request, sent, db } = await fixture(t, { rateLimitMax: { account: 30 } });
  const user = await request('/api/auth/register', { email: 'before@example.com', password });
  const userId = user.data.user.id;
  const session = await request('/api/auth/login', { email: 'before@example.com', password });
  const emailBody = { userId, email: 'after@example.com', currentPassword: password };
  assert.equal((await request('/api/account/email', { ...emailBody, currentPassword: 'wrong' }, user.cookie)).status, 401);
  assert.equal((await request('/api/account/email', emailBody, user.cookie)).status, 200);
  assert.equal((await request('/api/auth/me', undefined, user.cookie)).data.user.email, 'before@example.com');
  const token = sent[0].text.match(/#confirm-email=([a-f0-9]{64})/)[1];
  assert.notEqual((await db.query('SELECT token_hash FROM email_changes')).rows[0].token_hash, token);
  assert.equal((await request('/api/account/confirm-email', { token })).status, 200);
  assert.equal((await request('/api/account/confirm-email', { token })).status, 400);
  assert.equal((await request('/api/auth/me', undefined, user.cookie)).status, 401);
  assert.equal((await request('/api/auth/me', undefined, session.cookie)).status, 401);
  assert.equal((await request('/api/auth/login', { email: 'before@example.com', password })).status, 401);
  const updated = await request('/api/auth/login', { email: 'after@example.com', password });
  const newPassword = 'New-password-strong-456!';
  assert.equal((await request('/api/account/password', { userId, currentPassword: 'wrong', newPassword }, updated.cookie)).status, 401);
  assert.equal((await request('/api/account/password', { userId, currentPassword: password, newPassword }, updated.cookie)).status, 200);
  assert.equal((await request('/api/auth/me', undefined, updated.cookie)).status, 401);
  assert.equal((await request('/api/auth/login', { email: 'after@example.com', password: newPassword })).status, 200);
});

test('email changes reject expired links and remove tokens when delivery fails', async (t) => {
  let fail = false;
  const sent = [];
  const mailer = { verify: async () => true, close() {}, sendMail: async mail => {
    if (fail) throw new Error('SMTP failed');
    sent.push(mail);
    return { accepted: [mail.to], rejected: [] };
  } };
  const { request, db } = await fixture(t, { mailer });
  const user = await request('/api/auth/register', { email: 'old@example.com', password });
  const body = { userId: user.data.user.id, email: 'new@example.com', currentPassword: password };
  assert.equal((await request('/api/account/email', body, user.cookie)).status, 200);
  const token = sent[0].text.match(/#confirm-email=([a-f0-9]{64})/)[1];
  await db.query('UPDATE email_changes SET expires_at = 0');
  assert.equal((await request('/api/account/confirm-email', { token })).status, 400);
  fail = true;
  assert.equal((await request('/api/account/email', body, user.cookie)).status, 503);
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM email_changes WHERE expires_at > 0')).rows[0].count, 0);
  assert.equal((await request('/api/auth/me', undefined, user.cookie)).data.user.email, 'old@example.com');
});

test('concurrent email confirmations keep addresses unique and consume conflicting links', async t => {
  const { request, sent, db } = await fixture(t);
  for (const email of ['first-email@example.test', 'second-email@example.test']) {
    const user = await request('/api/auth/register', { email, password });
    assert.equal((await request('/api/account/email', {
      userId: user.data.user.id, email: 'shared-email@example.test', currentPassword: password
    }, user.cookie)).status, 200);
  }
  const responses = await Promise.all(sent.map(mail => request('/api/account/confirm-email', {
    token: mail.text.match(/#confirm-email=([a-f0-9]{64})/)[1]
  })));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM email_changes')).rows[0].count, 0);
  assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM users WHERE email = 'shared-email@example.test'"))
    .rows[0].count, 1);
});
test('CSRF, JSON validation, authentication throttling, and static source isolation', async (t) => {
  const { request } = await fixture(t, { rateLimitMax: { auth: 3 } });
  const body = { email: 'csrf@example.com', password };
  assert.equal((await request('/api/auth/register', body, null, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await request('/api/auth/register', body, null, { Origin: '' })).status, 403);
  assert.equal((await request('/api/auth/register', body, null, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await request('/api/auth/register', body, null, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  const registered = await request('/api/auth/register', body);
  assert.equal(registered.status, 201);
  await request('/api/auth/login', { email: body.email, password: 'wrong' });
  await request('/api/auth/login', { email: body.email, password: 'wrong' });
  assert.equal((await request('/api/auth/login', { email: body.email, password })).status, 429);
  for (const route of ['/', '/index.html', '/styles.css', '/frontend.js',
    '/vendor/stockfish/COPYING.txt']) {
    const response = await request(route);
    assert.equal(response.status, 200, route);
    assert.match(response.headers.get('content-security-policy'), /script-src 'self' 'wasm-unsafe-eval'/);
    assert.match(response.headers.get('content-security-policy'), /worker-src 'self' blob:/);
    assert.equal(response.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(response.headers.get('cross-origin-embedder-policy'), 'require-corp');
  }
  for (const route of ['/app.js', '/connect.js', '/vendor/stockfish/stockfish-19-lite-single.js',
    '/vendor/stockfish/stockfish-19-lite-single.wasm']) {
    assert.equal((await request(route)).status, 401, route);
    const response = await request(route, undefined, registered.cookie);
    assert.equal(response.status, 200, route);
    assert.match(response.headers.get('cache-control'), /no-store/);
  }
  for (const route of ['/connect', '/connect.html']) {
    const anonymous = await request(route);
    assert.equal(anonymous.status, 302, route);
    assert.equal(anonymous.headers.get('location'), '/#connect');
    assert.equal((await request(route, undefined, registered.cookie)).status, 200, route);
  }
  for (const route of ['/server/app.js', '/server/.env', '/server/data/accounts.sqlite',
    '/.env', '/.env.example', '/package.json', '/chess_service.py', '/Stockfish/README.md',
    '/vendor/../server/app.js', '/assets/../server/app.js', '/.git/config']) {
    assert.equal((await request(route)).status, 404, route);
  }
});

test('legal policy pages and HTML aliases are public without setting cookies', async (t) => {
  const { request } = await fixture(t);
  for (const [name, title] of [['terms', 'Terms of Use'], ['privacy', 'Privacy Policy'], ['cookies', 'Cookie Policy']]) {
    for (const route of [`/${name}`, `/${name}.html`]) {
      const response = await request(route);
      assert.equal(response.status, 200, route);
      assert.match(response.headers.get('content-type'), /text\/html/);
      assert.match(response.data, new RegExp(`<h1>${title}</h1>`));
      assert.equal(response.headers.get('set-cookie'), null);
    }
  }
});

test('JSON parser rejects malformed and oversized API bodies', async (t) => {
  const { app, cfg } = await fixture(t);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  for (const [body, status] of [['{', 400], [JSON.stringify({ moves: ['x'.repeat(17000)] }), 413]]) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/chess/position`, {
      method: 'POST', headers: { Origin: cfg.origin, 'Content-Type': 'application/json' }, body
    });
    assert.equal(response.status, status);
    await response.text();
  }
});

test('session checks during play do not consume the login rate limit', async (t) => {
  const { request } = await fixture(t, { rateLimitMax: { auth: 1 } });
  const registered = await request('/api/auth/register', { email: 'player@example.com', password });
  assert.equal(registered.status, 201);
  for (let i = 0; i < 35; i++) {
    assert.equal((await request('/api/auth/me', undefined, registered.cookie)).status, 200);
  }
  assert.equal((await request('/api/auth/login', { email: 'player@example.com', password })).status, 429);
});

test('chess API validates UCI payloads and propagates explicit worker failures', async (t) => {
  let calls = 0;
  const position = { fen: 'example', turn: 'white', check: false, status: 'active',
    legalMoves: ['e2e4'], notation: [] };
  const { request } = await fixture(t, { runChess: async (moves) => {
    calls++;
    if (moves.length) throw Object.assign(new Error('private trace'), { status: 422 });
    return position;
  } });
  assert.equal((await request('/api/chess/position', { moves: [] })).status, 401);
  assert.equal(calls, 0);
  const registered = await request('/api/auth/register', { email: 'chess@example.com', password });
  assert.deepEqual((await request('/api/chess/position', { moves: [] }, registered.cookie)).data, position);
  assert.equal((await request('/api/chess/position', { moves: ['e2e4'] }, registered.cookie)).status, 422);
  for (const moves of [null, 'e2e4', ['e2e9'], ['$(id)'], Array(513).fill('e2e4')]) {
    assert.equal((await request('/api/chess/position', { moves }, registered.cookie)).status, 400);
  }
  await request('/api/auth/logout', {}, registered.cookie);
  assert.equal((await request('/api/chess/position', { moves: [] }, registered.cookie)).status, 401);
  assert.equal((await request('/app.js', undefined, registered.cookie)).status, 401);
  assert.equal((await request('/vendor/stockfish/stockfish-19-lite-single.wasm', undefined, registered.cookie)).status, 401);
  assert.equal((await request('/connect', undefined, registered.cookie)).status, 302);
  assert.equal(calls, 2);
});

test('registered chess requests retain origin checks and per-IP throttling', async (t) => {
  const { request } = await fixture(t, {
    rateLimitMax: { chess: 1 }, runChess: async () => ({ status: 'in_progress' })
  });
  assert.equal((await request('/api/chess/position', { moves: [] }, null, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await request('/api/chess/position', { moves: [] })).status, 401);
  const registered = await request('/api/auth/register', { email: 'limits@example.com', password });
  assert.equal((await request('/api/chess/position', { moves: [] }, registered.cookie)).status, 200);
  assert.equal((await request('/api/chess/position', { moves: [] }, registered.cookie)).status, 429);
  assert.equal((await request('/api/settings')).status, 401);
  assert.equal((await request('/api/profile')).status, 401);
});

test('online invitations enforce two players, legal turns, atomic moves, and mutual draw agreement', async t => {
  const { request, db } = await fixture(t, { config: config({ PYTHON_PATH: process.env.PYTHON_PATH || 'python3' }) });
  const players = [];
  for (const email of ['online-white@example.com', 'online-black@example.com', 'online-third@example.com']) {
    players.push(await request('/api/auth/register', { email, password }));
  }
  assert.equal((await request('/api/online/games', { mode: 'invite' })).status, 401);
  const white = players[0];
  const created = await request('/api/online/games', { mode: 'invite' }, white.cookie);
  assert.equal(created.status, 200);
  const id = created.data.game.id;
  const base = `/api/online/games/${id}`;
  assert.equal((await request(base, undefined, players[1].cookie)).status, 404);
  assert.equal((await request(`${base}/action`, { action: 'move', revision: 0, uci: 'e2e4' }, white.cookie)).status, 409);
  const joins = await Promise.all(players.slice(1).map(player => request(`${base}/join`, {}, player.cookie)));
  assert.deepEqual(joins.map(result => result.status).sort(), [200, 409]);
  const black = players[joins[0].status === 200 ? 1 : 2];
  const outsider = players[joins[0].status === 200 ? 2 : 1];
  assert.equal((await request(`${base}/join`, {}, white.cookie)).data.game.color, 'white');
  assert.equal((await request(`${base}/action`, { action: 'move', revision: 1, uci: 'e7e5' }, black.cookie)).status, 409);
  assert.equal((await request(`${base}/action`, { action: 'move', revision: 1, uci: 'e2e5' }, white.cookie)).status, 422);
  const moves = await Promise.all(['e2e4', 'd2d4'].map(uci =>
    request(`${base}/action`, { action: 'move', revision: 1, uci }, white.cookie)));
  assert.deepEqual(moves.map(result => result.status).sort(), [200, 409]);
  let game = (await request(base, undefined, black.cookie)).data.game;
  assert.equal(game.moves.length, 1);
  assert.equal(game.position.turn, 'black');
  game = (await request(`${base}/action`, { action: 'move', revision: game.revision, uci: 'e7e5' }, black.cookie)).data.game;
  assert.equal(game.moves.length, 2);
  assert.equal((await request(base, undefined, outsider.cookie)).status, 404);
  assert.equal((await request(`${base}/action`, { action: 'resign', revision: game.revision }, outsider.cookie)).status, 404);
  assert.deepEqual((await db.query('SELECT moves FROM online_games WHERE id = $1', [id])).rows[0].moves, game.moves);
  game = (await request(`${base}/action`, { action: 'draw', revision: game.revision }, white.cookie)).data.game;
  assert.equal(game.drawOffer, 'white');
  assert.equal((await request(`${base}/action`, { action: 'draw', revision: game.revision }, white.cookie)).status, 409);
  assert.equal((await request(base, undefined, white.cookie)).data.game.status, 'active', 'One player cannot accept their own draw offer');
  game = (await request(`${base}/action`, { action: 'draw', revision: game.revision }, black.cookie)).data.game;
  assert.equal(game.status, 'finished');
  assert.equal(game.result, 'draw');
});

test('simultaneous matchmaking pairs once, expires abandoned queues, and supports resignation and revocation', async t => {
  const { request, db } = await fixture(t, { config: config({ PYTHON_PATH: process.env.PYTHON_PATH || 'python3' }) });
  const players = [];
  for (const email of ['match-a@example.com', 'match-b@example.com', 'match-c@example.com']) {
    players.push(await request('/api/auth/register', { email, password }));
  }
  const matched = await Promise.all(players.slice(0, 2).map(player =>
    request('/api/online/games', { mode: 'match' }, player.cookie)));
  assert.ok(matched.every(response => response.status === 200));
  assert.equal(matched[0].data.game.id, matched[1].data.game.id);
  const game = (await request('/api/online/current', undefined, players[0].cookie)).data.game;
  assert.equal(game.status, 'active');
  assert.equal((await request('/api/online/games', { mode: 'invite' }, players[0].cookie)).status, 409);
  const waiting = (await request('/api/online/games', { mode: 'match' }, players[2].cookie)).data.game;
  assert.equal(waiting.status, 'waiting');
  assert.notEqual(waiting.id, game.id);
  await db.query("UPDATE online_games SET last_seen = NOW() - INTERVAL '31 seconds' WHERE id = $1", [waiting.id]);
  const replacement = (await request('/api/online/games', { mode: 'match' }, players[2].cookie)).data.game;
  assert.notEqual(replacement.id, waiting.id);
  assert.equal((await request(`/api/online/games/${waiting.id}`, undefined, players[2].cookie)).data.game.status, 'cancelled');
  const ended = (await request(`/api/online/games/${game.id}/action`,
    { action: 'resign', revision: game.revision }, players[0].cookie)).data.game;
  assert.equal(ended.status, 'finished');
  assert.equal(ended.result, game.color === 'white' ? 'black' : 'white');
  await request('/api/auth/logout', {}, players[1].cookie);
  assert.equal((await request(`/api/online/games/${game.id}`, undefined, players[1].cookie)).status, 401);
  assert.equal((await request(`/api/online/games/${replacement.id}/join`, {}, players[1].cookie)).status, 401);
});

test('online games finish on server-validated checkmate and reject later moves', async t => {
  const { request } = await fixture(t, { config: config({ PYTHON_PATH: process.env.PYTHON_PATH || 'python3' }) });
  const white = await request('/api/auth/register', { email: 'mate-white@example.com', password });
  const black = await request('/api/auth/register', { email: 'mate-black@example.com', password });
  let game = (await request('/api/online/games', { mode: 'invite' }, white.cookie)).data.game;
  game = (await request(`/api/online/games/${game.id}/join`, {}, black.cookie)).data.game;
  for (const [index, uci] of ['f2f3', 'e7e5', 'g2g4', 'd8h4'].entries()) {
    const response = await request(`/api/online/games/${game.id}/action`,
      { action: 'move', revision: game.revision, uci }, index % 2 ? black.cookie : white.cookie);
    assert.equal(response.status, 200);
    game = response.data.game;
  }
  assert.equal(game.status, 'finished');
  assert.equal(game.position.status, 'checkmate');
  assert.equal(game.result, 'black');
  assert.equal(game.position.notation.at(-1), 'Qh4#');
  assert.equal((await request(`/api/online/games/${game.id}/action`,
    { action: 'move', revision: game.revision, uci: 'a2a3' }, white.cookie)).status, 409);
});

test('Python bridge spawns once, uses configured executable, sends JSON and bounds failures', async (t) => {
  const cfg = config({ PYTHON_PATH: process.execPath, CHESS_TIMEOUT_MS: '3000' });
  let calls = 0;
  const nodeWorker = (source) => (command, args, options) => {
    calls++;
    assert.equal(command, process.execPath);
    assert.deepEqual(args, [path.join(root, 'chess_service.py')]);
    assert.ok(!options.env.JWT_SECRET);
    return spawn(command, ['-e', source], options);
  };
  const output = await chessPosition(['e2e4'], cfg, nodeWorker(
    "process.stdin.on('data', x => { const data=JSON.parse(x); process.stdout.write(JSON.stringify({moves:data.moves})); });"
  ));
  assert.deepEqual(output, { moves: ['e2e4'] });
  assert.equal(calls, 1);
  await assert.rejects(chessPosition([], cfg, nodeWorker("console.log(JSON.stringify({error:'bad position'})); process.exitCode=1;")), { status: 422 });
  await assert.rejects(chessPosition([], cfg, nodeWorker("console.log('invalid');")), { status: 502 });
  await assert.rejects(chessPosition([], cfg, nodeWorker("process.stdout.write('x'.repeat(1048577));")), { status: 502 });
  await assert.rejects(chessPosition([], { ...cfg, chessTimeoutMs: 100 }, nodeWorker("setTimeout(()=>{},10000);")), { status: 504 });
  await assert.rejects(chessPosition([], { ...cfg, python: path.join(root, 'server/nonexistent-python') }), { status: 503 });
});

test('PostgreSQL accounts survive closing and reopening the connection pool', async (t) => {
  const fixtureDb = await openTestDatabase(t);
  const first = await openDatabase(fixtureDb.testOptions);
  try {
    await first.query("INSERT INTO users VALUES ('id', 'persistent@example.com', 'hash', 'user', 'date')");
  } finally {
    await first.end();
  }
  const reopened = await openDatabase(fixtureDb.testOptions);
  try {
    assert.equal((await reopened.query('SELECT email FROM users')).rows[0].email, 'persistent@example.com');
  } finally {
    await reopened.end();
  }
});

test('configuration fails closed and production cookies require HTTPS', async (t) => {
  for (const overrides of [{ JWT_SECRET: '' }, { JWT_SECRET: 'change-me-to-a-long-random-secret' },
    { APP_ORIGIN: 'http://localhost:3000/' }, { SMTP_HOST: '' },
    { SMTP_HOST: 'smtp.example.com' }, { NODE_ENV: 'production' },
    { DATABASE_URL: '' }, { DATABASE_URL: 'mongodb://localhost/chess' },
    { DATABASE_URL: 'postgresql://localhost/' }, { DATABASE_SSL: 'invalid' },
    { DATABASE_URL: 'postgresql://localhost/chess?sslmode=disable' }]) {
    assert.throws(() => config(overrides));
  }
  const cfg = config({ NODE_ENV: 'production', APP_ORIGIN: 'https://chess.example.com',
    DATABASE_SSL: 'false',
    SMTP_HOST: 'smtp.example.com', SMTP_PORT: '587', SMTP_USER: 'chess', SMTP_PASSWORD: 'smtp-test-password' });
  assert.equal(cfg.smtp.requireTLS, true);
  assert.deepEqual(config({ NODE_ENV: 'production', APP_ORIGIN: 'https://chess.example.com',
    SMTP_HOST: 'smtp.example.com', SMTP_USER: 'chess', SMTP_PASSWORD: 'smtp-test-password' }).database.ssl,
  { rejectUnauthorized: true });
  const { request } = await fixture(t, { config: cfg });
  const registered = await request('/api/auth/register', { email: 'secure@example.com', password });
  assert.match(registered.headers.get('set-cookie'), /Secure/);
});

test('offline admin bootstrap reads password from stdin and refuses existing accounts', async (t) => {
  const db = await openTestDatabase(t);
  const env = {
    ...process.env, NODE_ENV: 'development', JWT_SECRET: randomBytes(48).toString('base64'),
    APP_ORIGIN: 'http://localhost:3000', SMTP_HOST: '127.0.0.1',
    SMTP_FROM: 'chess@canplaychess.local', DATABASE_URL: db.testConnectionString, DATABASE_SSL: 'false'
  };
  async function bootstrap() {
    const child = spawn(process.execPath, ['server/create-admin.js', 'admin@example.com'], {
      cwd: root, env, stdio: ['pipe', 'pipe', 'pipe']
    });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.stdin.end(password + '\n');
    const [code] = await once(child, 'close');
    assert.ok(!output.includes(password));
    return code;
  }
  assert.equal(await bootstrap(), 0);
  assert.equal(await bootstrap(), 1);
  assert.equal((await db.query('SELECT role FROM users')).rows[0].role, 'admin');
});

test('configured local SMTP delivers a reset email without logging the reset link', async (t) => {
  const messages = [];
  const sockets = new Set();
  const smtp = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.write('220 local-test ESMTP\r\n');
    let buffer = '';
    let data = false;
    let message = '';
    socket.on('data', (chunk) => {
      buffer += chunk.toString();
      let index;
      while ((index = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (data) {
          if (line === '.') {
            messages.push(message);
            message = '';
            data = false;
            socket.write('250 accepted\r\n');
          } else message += line + '\r\n';
        } else if (/^EHLO|^HELO/i.test(line)) {
          socket.write('250-local-test\r\n250 PIPELINING\r\n');
        } else if (/^DATA/i.test(line)) {
          data = true;
          socket.write('354 send message\r\n');
        } else if (/^QUIT/i.test(line)) {
          socket.end('221 bye\r\n');
        } else socket.write('250 OK\r\n');
      }
    });
  });
  smtp.listen(0, '127.0.0.1');
  await once(smtp, 'listening');
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => smtp.close(resolve));
  });
  const cfg = config({ SMTP_PORT: String(smtp.address().port) });
  const nodemailer = require('nodemailer');
  const mailer = nodemailer.createTransport(cfg.smtp);
  const { request } = await fixture(t, { config: cfg, mailer });
  await request('/api/auth/register', { email: 'mailpit@example.com', password });
  assert.equal((await request('/api/auth/forgot-password', { email: 'mailpit@example.com' })).status, 200);
  assert.equal(messages.length, 1);
  assert.match(messages[0], /Reset your CanPlayChess password/);
  assert.match(messages[0].replace(/=\r\n/g, '').replace(/=3D/g, '='), /#reset=[a-f0-9]{64}/);
});
