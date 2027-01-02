'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes, randomUUID } = require('node:crypto');
const net = require('node:net');
const { loadConfig } = require('../server/config');
const { createMailer } = require('../server/mailer');

function environment(overrides = {}) {
  return {
    NODE_ENV: 'production', JWT_SECRET: randomBytes(48).toString('base64'),
    APP_ORIGIN: 'https://chess.example.test', DATABASE_URL: 'postgresql://localhost/chess',
    SMTP_HOST: 'smtp.office365.com', SMTP_PORT: '587', SMTP_SECURE: 'false',
    SMTP_FROM: 'sender@example.test', SMTP_USER: 'sender@example.test',
    SMTP_AUTH_TYPE: 'microsoft-oauth2', SMTP_MICROSOFT_TENANT_ID: randomUUID(),
    SMTP_MICROSOFT_CLIENT_ID: randomUUID(), SMTP_MICROSOFT_CLIENT_SECRET: randomBytes(48).toString('base64'),
    ...overrides
  };
}

const tokenResponse = (token = 'test-access-token') =>
  new Response(JSON.stringify({ access_token: token, token_type: 'Bearer', expires_in: 3600 }));

function token(mailer, user, renew = false) {
  return new Promise((resolve, reject) => {
    mailer.get('oauth2_provision_cb')(user, renew, (error, accessToken, expires) => {
      if (error) reject(error);
      else resolve({ accessToken, expires });
    });
  });
}

test('Microsoft OAuth configuration requires its mailbox, credentials, and encrypted SMTP endpoint', () => {
  const env = environment();
  const config = loadConfig(env);
  assert.equal(config.smtp.auth.type, 'OAuth2');
  assert.equal(config.smtp.requireTLS, true);
  for (const change of [
    { SMTP_AUTH_TYPE: 'unknown' }, { SMTP_HOST: 'smtp.other.example', SMTP_PORT: '587' },
    { SMTP_PORT: '465' }, { SMTP_SECURE: 'true' }, { SMTP_USER: 'not-an-email' },
    { SMTP_MICROSOFT_TENANT_ID: '../other' }, { SMTP_MICROSOFT_CLIENT_ID: '' },
    { SMTP_MICROSOFT_CLIENT_SECRET: '' }, { SMTP_PASSWORD: 'not-used' }, { SMTP_AUTH_TYPE: 'password' }
  ]) assert.throws(() => loadConfig({ ...env, ...change }));
});

test('Microsoft token provisioning shares concurrent requests, renews tokens, and rejects other mailboxes', async t => {
  const config = loadConfig(environment());
  let calls = 0;
  const before = Date.now();
  const mailer = createMailer(config, async (url, options) => {
    calls++;
    assert.equal(url, `https://login.microsoftonline.com/${config.smtpOAuth.tenantId}/oauth2/v2.0/token`);
    assert.equal(options.method, 'POST');
    assert.equal(options.body.get('grant_type'), 'client_credentials');
    assert.equal(options.body.get('scope'), 'https://outlook.office365.com/.default');
    assert.equal(options.body.get('client_secret'), config.smtpOAuth.clientSecret);
    return tokenResponse(`test-access-token-${calls}`);
  });
  t.after(() => mailer.close());
  const user = config.smtp.auth.user;
  const first = await Promise.all([token(mailer, user), token(mailer, user)]);
  assert.equal(calls, 1);
  assert.deepEqual(first[0], first[1]);
  assert.ok(first[0].expires >= before + 3540000);
  assert.ok(first[0].expires <= Date.now() + 3540000);
  assert.equal((await token(mailer, user)).accessToken, first[0].accessToken);
  assert.equal(calls, 1);
  const now = Date.now;
  try {
    Date.now = () => first[0].expires + 1;
    assert.notEqual((await token(mailer, user)).accessToken, first[0].accessToken);
  } finally {
    Date.now = now;
  }
  assert.equal(calls, 2);
  assert.equal((await token(mailer, user, true)).accessToken, 'test-access-token-3');
  assert.equal(calls, 3);
  await assert.rejects(token(mailer, 'other@example.test'), /does not match/);
  assert.equal(calls, 3);
});

test('Microsoft authentication failures expose no provider secrets and do not prevent later retries', async t => {
  const config = loadConfig(environment());
  const failures = [
    () => new Response(JSON.stringify({ error_description: config.smtpOAuth.clientSecret }), { status: 401 }),
    () => new Response('invalid JSON'),
    () => new Response(JSON.stringify({ access_token: 'expired-token', token_type: 'Bearer', expires_in: 60 })),
    () => new Response(JSON.stringify({ access_token: 'invalid\nvalue', token_type: 'Bearer', expires_in: 3600 })),
    () => new Response(JSON.stringify({ access_token: 'invalid-token-type', token_type: 123, expires_in: 3600 })),
    () => { throw new Error(config.smtpOAuth.clientSecret); }
  ];
  const failureCount = failures.length;
  const mailer = createMailer(config, async () => failures.length ? failures.shift()() : tokenResponse());
  t.after(() => mailer.close());
  for (let i = 0; i < failureCount; i++) {
    await assert.rejects(token(mailer, config.smtp.auth.user), error => {
      assert.match(error.message, /authentication is unavailable/);
      assert.ok(!error.message.includes(config.smtpOAuth.clientSecret));
      return true;
    });
  }
  assert.equal((await token(mailer, config.smtp.auth.user)).accessToken, 'test-access-token');
});

test('Nodemailer uses XOAUTH2, renews challenged tokens, and surfaces permanent SMTP rejection', async t => {
  const sockets = new Set();
  const auth = [];
  let rejectPermanently = false;
  const smtp = net.createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.write('220 local-test ESMTP\r\n');
    let buffer = '';
    socket.on('data', chunk => {
      buffer += chunk.toString();
      let index;
      while ((index = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (/^EHLO/.test(line)) socket.write('250-local-test\r\n250 AUTH XOAUTH2\r\n');
        else if (/^AUTH XOAUTH2 /.test(line)) {
          auth.push(Buffer.from(line.slice('AUTH XOAUTH2 '.length), 'base64').toString());
          if (rejectPermanently) socket.write('535 Authentication rejected\r\n');
          else if (auth.length === 1) {
            socket.write(`334 ${Buffer.from(JSON.stringify({ status: '401', schemes: 'bearer' })).toString('base64')}\r\n`);
          } else socket.write('235 Authentication successful\r\n');
        } else if (line === '') {
          socket.write('535 Authentication rejected\r\n');
        } else if (/^QUIT/.test(line)) socket.end('221 bye\r\n');
      }
    });
  });
  smtp.listen(0, '127.0.0.1');
  await once(smtp, 'listening');
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => smtp.close(resolve));
  });
  const config = loadConfig(environment());
  let requests = 0;
  const mailer = createMailer({
    ...config, smtp: { ...config.smtp, host: '127.0.0.1', port: smtp.address().port, requireTLS: false }
  }, async () => tokenResponse(`test-access-token-${++requests}`));
  t.after(() => mailer.close());
  assert.equal(await mailer.verify(), true);
  assert.equal(requests, 2);
  assert.deepEqual(auth, [
    'user=sender@example.test\x01auth=Bearer test-access-token-1\x01\x01',
    'user=sender@example.test\x01auth=Bearer test-access-token-2\x01\x01'
  ]);
  rejectPermanently = true;
  await assert.rejects(mailer.verify(), error => error.code === 'EAUTH');
  assert.equal(requests, 2);
});
