'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createHash, timingSafeEqual } = require('node:crypto');

const adminKey = process.env.REPAIRS_ADMIN_KEY;
const dataDir = process.env.REPAIRS_DATA_DIR;
if (!adminKey || adminKey.length < 43) {
  throw new Error('REPAIRS_ADMIN_KEY must be at least 43 characters; use a random 32-byte key.');
}
if (!dataDir || !path.isAbsolute(dataDir) || !fs.statSync(dataDir).isDirectory()) {
  throw new Error('REPAIRS_DATA_DIR must be an existing absolute path on persistent storage.');
}

const statusPath = path.join(dataDir, 'repairs-status.json');
const origins = new Set([
  'https://canplaychess.com',
  'https://www.canplaychess.com',
  'https://canplaychess-website-production.up.railway.app'
]);
const expectedKeyHash = createHash('sha256').update(adminKey).digest();

function readStatus() {
  let contents;
  try {
    contents = fs.readFileSync(statusPath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { repairsNoticeEnabled: true };
  }
  const status = JSON.parse(contents);
  if (typeof status.repairsNoticeEnabled !== 'boolean') {
    throw new Error('Invalid repairs notice status file.');
  }
  return status;
}

function saveStatus(status) {
  const tempPath = `${statusPath}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(status), { mode: 0o600 });
  fs.renameSync(tempPath, statusPath);
}

function send(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

function authorized(req) {
  const header = req.headers.authorization || '';
  const supplied = header.startsWith('Bearer ') ? header.slice(7) : '';
  const suppliedHash = createHash('sha256').update(supplied).digest();
  return timingSafeEqual(expectedKeyHash, suppliedHash);
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && !origins.has(origin)) {
    return send(res, 403, { error: 'Origin not allowed.' });
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Cache-Control': 'no-store'
    });
    return res.end();
  }
  if (req.url === '/api/site-status' && req.method === 'GET') {
    try {
      return send(res, 200, { siteStatus: readStatus() });
    } catch (error) {
      console.error('Could not read repairs notice status:', error);
      return send(res, 500, { error: 'Could not read repairs notice status.' });
    }
  }
  if (req.url !== '/api/admin/site-status' || req.method !== 'PUT') {
    return send(res, 404, { error: 'Not found.' });
  }
  if (!authorized(req)) return send(res, 401, { error: 'Invalid administrator key.' });
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    return send(res, 415, { error: 'Content-Type must be application/json.' });
  }

  let body = '';
  let tooLarge = false;
  req.setEncoding('utf8');
  req.on('data', (chunk) => {
    if (tooLarge) return;
    body += chunk;
    if (Buffer.byteLength(body) > 1024) {
      tooLarge = true;
      send(res, 413, { error: 'Request body is too large.' });
    }
  });
  req.on('end', () => {
    if (tooLarge) return;
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return send(res, 400, { error: 'Invalid JSON.' });
    }
    if (!data || typeof data.repairsNoticeEnabled !== 'boolean') {
      return send(res, 400, { error: 'repairsNoticeEnabled must be a boolean.' });
    }
    const status = {
      repairsNoticeEnabled: data.repairsNoticeEnabled,
      updatedAt: new Date().toISOString()
    };
    try {
      saveStatus(status);
      return send(res, 200, { siteStatus: status });
    } catch (error) {
      console.error('Could not save repairs notice status:', error);
      return send(res, 500, { error: 'Could not save repairs notice status.' });
    }
  });
});

server.listen(process.env.PORT || 3000, '0.0.0.0', () => {
  console.log(`Repairs notice backend listening on ${server.address().port}`);
});
