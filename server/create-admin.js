'use strict';

const { randomUUID } = require('node:crypto');
const { loadConfig } = require('./config');
const { openDatabase } = require('./database');
const { normalizeEmail } = require('./app');
const { validPassword, hashPassword } = require('./passwords');

async function main() {
  const config = loadConfig();
  const email = normalizeEmail(process.argv[2]);
  if (!email) throw new Error('Usage: npm run admin:create -- admin@example.com (password on stdin)');
  if (process.stdin.isTTY) throw new Error('Read the password silently in your shell and pipe it to stdin.');
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
    if (Buffer.byteLength(input) > 1024) throw new Error('Password input too long');
  }
  const password = input.replace(/\r?\n$/, '');
  if (!validPassword(password)) throw new Error('Password must be 12–128 characters');
  const passwordHash = await hashPassword(password);
  const db = await openDatabase(config.database);
  try {
    if ((await db.query('SELECT id FROM users WHERE email = $1', [email])).rowCount) {
      throw new Error('Account already exists; choose a new, dedicated administrator email.');
    }
    try {
      await db.query("INSERT INTO users (id, email, password_hash, role, created_at) VALUES ($1, $2, $3, 'admin', $4)",
        [randomUUID(), email, passwordHash, new Date().toISOString()]);
    } catch (error) {
      if (error.code === '23505') throw new Error('Account already exists; choose a new, dedicated administrator email.');
      throw error;
    }
    console.log('Administrator created. Sign in using the normal login form.');
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
