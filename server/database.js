'use strict';

const { Pool } = require('pg');

async function withTransaction(db, action) {
  const client = await db.connect();
  let releaseError;
  try {
    await client.query('BEGIN');
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      releaseError = rollbackError;
      throw new AggregateError([error, rollbackError], 'Database transaction and rollback failed.');
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}

async function openDatabase(options) {
  if (!options?.connectionString) throw new Error('An explicit PostgreSQL connection URL is required.');
  const db = new Pool({ connectionTimeoutMillis: 5000, ...options });
  db.on('error', error => {
    console.error(`PostgreSQL idle connection failed (${error.code || 'unknown error'}).`);
  });
  try {
    await withTransaction(db, async client => {
      await client.query('SELECT pg_advisory_xact_lock(170617)');
      await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin')),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS password_resets (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS resets_user ON password_resets(user_id);
    CREATE TABLE IF NOT EXISTS player_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      username TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      location TEXT NOT NULL,
      country TEXT NOT NULL,
      time_zone TEXT NOT NULL,
      about_me TEXT NOT NULL,
      avatar TEXT NOT NULL,
      flair TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS player_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      board_theme TEXT NOT NULL,
      show_legal INTEGER NOT NULL,
      show_coordinates INTEGER NOT NULL,
      sound INTEGER NOT NULL,
      piece_style TEXT NOT NULL DEFAULT 'classic',
      coordinate_position TEXT NOT NULL DEFAULT 'inside',
      highlight_last_move INTEGER NOT NULL DEFAULT 1,
      move_method TEXT NOT NULL DEFAULT 'both',
      background_theme TEXT NOT NULL DEFAULT 'none',
      piece_animation TEXT NOT NULL DEFAULT 'medium',
      win_celebration TEXT NOT NULL DEFAULT 'none',
      result_animations INTEGER NOT NULL DEFAULT 0,
      special_themes INTEGER NOT NULL DEFAULT 0,
      sound_theme TEXT NOT NULL DEFAULT 'default',
      auto_queen INTEGER NOT NULL DEFAULT 0,
      confirm_resign_or_draw INTEGER NOT NULL DEFAULT 1,
      confirm_move INTEGER NOT NULL DEFAULT 0,
      focus_mode INTEGER NOT NULL DEFAULT 0,
      white_on_bottom INTEGER NOT NULL DEFAULT 1,
      castling_method TEXT NOT NULL DEFAULT 'normal',
      show_timestamps INTEGER NOT NULL DEFAULT 0,
      dark_mode INTEGER NOT NULL DEFAULT 0,
      show_piece_icons INTEGER NOT NULL DEFAULT 0,
      site_background TEXT NOT NULL DEFAULT 'none'
    );
    CREATE TABLE IF NOT EXISTS email_changes (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      expires_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS email_changes_user ON email_changes(user_id);
    CREATE TABLE IF NOT EXISTS memberships (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      plan_key TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      request_id TEXT NOT NULL UNIQUE,
      subscription_id TEXT UNIQUE,
      approval_url TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      verified_at TEXT
    );
    CREATE TABLE IF NOT EXISTS online_games (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL CHECK(mode IN ('invite', 'match')),
      status TEXT NOT NULL CHECK(status IN ('waiting', 'active', 'finished', 'cancelled')),
      white_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      black_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      moves JSONB NOT NULL DEFAULT '[]',
      position JSONB NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0,
      result TEXT CHECK(result IN ('white', 'black', 'draw')),
      draw_offer TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK(white_id <> black_id)
    );
    CREATE INDEX IF NOT EXISTS online_games_white ON online_games(white_id, status);
    CREATE INDEX IF NOT EXISTS online_games_black ON online_games(black_id, status);
    CREATE INDEX IF NOT EXISTS online_games_waiting ON online_games(mode, status, created_at);
      `);
      for (const [name, definition] of [
        ['piece_style', "TEXT NOT NULL DEFAULT 'classic'"],
        ['coordinate_position', "TEXT NOT NULL DEFAULT 'inside'"],
        ['highlight_last_move', 'INTEGER NOT NULL DEFAULT 1'],
        ['move_method', "TEXT NOT NULL DEFAULT 'both'"],
        ['background_theme', "TEXT NOT NULL DEFAULT 'none'"],
        ['piece_animation', "TEXT NOT NULL DEFAULT 'medium'"],
        ['win_celebration', "TEXT NOT NULL DEFAULT 'none'"],
        ['result_animations', 'INTEGER NOT NULL DEFAULT 0'],
        ['special_themes', 'INTEGER NOT NULL DEFAULT 0'],
        ['sound_theme', "TEXT NOT NULL DEFAULT 'default'"],
        ['auto_queen', 'INTEGER NOT NULL DEFAULT 0'],
        ['confirm_resign_or_draw', 'INTEGER NOT NULL DEFAULT 1'],
        ['confirm_move', 'INTEGER NOT NULL DEFAULT 0'],
        ['focus_mode', 'INTEGER NOT NULL DEFAULT 0'],
        ['white_on_bottom', 'INTEGER NOT NULL DEFAULT 1'],
        ['castling_method', "TEXT NOT NULL DEFAULT 'normal'"],
        ['show_timestamps', 'INTEGER NOT NULL DEFAULT 0'],
        ['dark_mode', 'INTEGER NOT NULL DEFAULT 0'],
        ['show_piece_icons', 'INTEGER NOT NULL DEFAULT 0'],
        ['site_background', "TEXT NOT NULL DEFAULT 'none'"]
      ]) {
        await client.query(`ALTER TABLE player_settings ADD COLUMN IF NOT EXISTS ${name} ${definition}`);
      }
    });
    return db;
  } catch (error) {
    await db.end();
    throw error;
  }
}

module.exports = { openDatabase, withTransaction };
