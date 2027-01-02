'use strict';

const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { openDatabase } = require('../server/database');

async function openTestDatabase(t, options = {}) {
  if (!process.env.TEST_DATABASE_URL) {
    throw new Error('Set TEST_DATABASE_URL to a PostgreSQL test database; see BACKEND.md. Tests use isolated schemas.');
  }
  const connectionString = process.env.TEST_DATABASE_URL;
  const admin = new Pool({ connectionString, ssl: false, max: 1, connectionTimeoutMillis: 5000 });
  const schema = `cpcc_test_${randomUUID().replaceAll('-', '')}`;
  const url = new URL(connectionString);
  url.searchParams.set('options', `-c search_path=${schema}`);
  const databaseOptions = { ...options, connectionString: url.toString(), max: 2 };
  let db;
  t.after(async () => {
    try {
      if (db) await db.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    } finally {
      await admin.end();
    }
  });
  await admin.query(`CREATE SCHEMA ${schema}`);
  db = await openDatabase(databaseOptions);
  db.testOptions = databaseOptions;
  db.testConnectionString = url.toString();
  return db;
}

module.exports = { openTestDatabase };
