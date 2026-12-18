'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtemp, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const key = 'a'.repeat(43);
const script = path.join(__dirname, 'server.js');

function startServer(dataDir) {
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, PORT: '0', REPAIRS_DATA_DIR: dataDir, REPAIRS_ADMIN_KEY: key },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return new Promise((resolve, reject) => {
    let output = '';
    child.stderr.on('data', (data) => { output += data; });
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`Server exited (${code}): ${output}`)));
    child.stdout.once('data', (data) => {
      const match = String(data).match(/listening on (\d+)/);
      if (!match) return reject(new Error(`Unexpected server output: ${data}`));
      resolve({ child, url: `http://127.0.0.1:${match[1]}` });
    });
  });
}

async function stopServer(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    child.once('exit', resolve);
    child.kill('SIGTERM');
  });
}

test('requires a valid key and persists changes across restarts', async (t) => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'repairs-backend-'));
  let running;
  t.after(async () => {
    if (running) await stopServer(running.child);
    await rm(dataDir, { recursive: true, force: true });
  });

  running = await startServer(dataDir);
  let response = await fetch(`${running.url}/api/site-status`);
  assert.equal((await response.json()).siteStatus.repairsNoticeEnabled, true);

  const update = (token, body) => fetch(`${running.url}/api/admin/site-status`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body
  });
  response = await update('wrong', JSON.stringify({ repairsNoticeEnabled: false }));
  assert.equal(response.status, 401);
  response = await update(key, JSON.stringify({ repairsNoticeEnabled: 'false' }));
  assert.equal(response.status, 400);
  response = await update(key, JSON.stringify({ repairsNoticeEnabled: false }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).siteStatus.repairsNoticeEnabled, false);

  await stopServer(running.child);
  running = await startServer(dataDir);
  response = await fetch(`${running.url}/api/site-status`);
  assert.equal((await response.json()).siteStatus.repairsNoticeEnabled, false);
});

test('allows the site origin but rejects other browser origins', async (t) => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'repairs-backend-'));
  const running = await startServer(dataDir);
  t.after(async () => {
    await stopServer(running.child);
    await rm(dataDir, { recursive: true, force: true });
  });

  const allowed = await fetch(`${running.url}/api/site-status`, {
    headers: { origin: 'https://canplaychess.com' }
  });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://canplaychess.com');
  const railway = await fetch(`${running.url}/api/site-status`, {
    headers: { origin: 'https://canplaychess-website-production.up.railway.app' }
  });
  assert.equal(railway.headers.get('access-control-allow-origin'), 'https://canplaychess-website-production.up.railway.app');
  const blocked = await fetch(`${running.url}/api/site-status`, {
    headers: { origin: 'https://example.com' }
  });
  assert.equal(blocked.status, 403);
});
