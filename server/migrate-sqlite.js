'use strict';

const { loadConfig } = require('./config');
const { openDatabase } = require('./database');
const { importSqlite } = require('./import-sqlite');

async function main() {
  const filename = process.argv[2];
  if (!filename || process.argv.length !== 3) {
    throw new Error('Usage: npm run db:import-sqlite -- /absolute/path/to/accounts.sqlite');
  }
  const db = await openDatabase(loadConfig().database);
  try {
    await importSqlite(filename, db);
    console.log('Imported accounts and related records into PostgreSQL. The original SQLite database is unchanged.');
  } finally {
    await db.end();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
