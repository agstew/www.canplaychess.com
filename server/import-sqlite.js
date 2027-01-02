'use strict';

const { DatabaseSync } = require('node:sqlite');
const { withTransaction } = require('./database');

const tables = ['users', 'sessions', 'password_resets', 'player_profiles', 'player_settings', 'email_changes', 'memberships'];

async function importSqlite(filename, db) {
  const source = new DatabaseSync(filename, { readOnly: true });
  try {
    source.exec('BEGIN');
    const sourceTables = new Set(source.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
      .map(row => row.name));
    if (!sourceTables.has('users')) throw new Error('The SQLite source is not an account database.');
    return await withTransaction(db, async client => {
      await client.query(`LOCK TABLE ${tables.join(', ')} IN SHARE ROW EXCLUSIVE MODE`);
      for (const table of tables) {
        const { rows: [row] } = await client.query(`SELECT EXISTS (SELECT 1 FROM ${table}) AS populated`);
        if (row.populated) throw new Error('Import requires an empty PostgreSQL account database; nothing was overwritten.');
      }
      const counts = {};
      for (const table of tables) {
        counts[table] = 0;
        if (!sourceTables.has(table)) continue;
        const { rows: targetColumns } = await client.query(
          'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1',
          [table]);
        const allowed = new Set(targetColumns.map(row => row.column_name));
        const columns = source.prepare(`PRAGMA table_info(${table})`).all().map(row => row.name);
        if (columns.some(column => !allowed.has(column))) {
          throw new Error(`Unsupported SQLite columns in ${table}; import was rolled back.`);
        }
        const names = columns.map(column => `"${column.replaceAll('"', '""')}"`).join(', ');
        const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
        for (const row of source.prepare(`SELECT * FROM ${table}`).iterate()) {
          await client.query(`INSERT INTO ${table} (${names}) VALUES (${placeholders})`, columns.map(column => row[column]));
          counts[table]++;
        }
      }
      return counts;
    });
  } finally {
    source.close();
  }
}

module.exports = { importSqlite };
