'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, '..', 'game.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;

  CREATE TABLE IF NOT EXISTS factions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tag TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    founder_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT DEFAULT NULL COLLATE NOCASE,
    account_type TEXT NOT NULL DEFAULT 'free',
    password_hash TEXT NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0,
    research_json TEXT NOT NULL DEFAULT '{}',
    active_research_json TEXT DEFAULT NULL,
    faction_id INTEGER DEFAULT NULL,
    is_npc INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    last_seen INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS systems (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    coord_x INTEGER NOT NULL,
    coord_y INTEGER NOT NULL,
    owner_id INTEGER NOT NULL,
    is_npc INTEGER NOT NULL DEFAULT 0,
    UNIQUE(coord_x, coord_y)
  );

  CREATE TABLE IF NOT EXISTS planets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    system_id INTEGER NOT NULL,
    slot INTEGER NOT NULL,
    name TEXT NOT NULL,
    planet_type TEXT NOT NULL,
    owner_id INTEGER DEFAULT NULL,
    is_homeworld INTEGER NOT NULL DEFAULT 0,
    metal REAL NOT NULL DEFAULT 0,
    crystal REAL NOT NULL DEFAULT 0,
    deut REAL NOT NULL DEFAULT 0,
    last_tick INTEGER NOT NULL,
    buildings_json TEXT NOT NULL DEFAULT '{}',
    defenses_json TEXT NOT NULL DEFAULT '{}',
    ships_json TEXT NOT NULL DEFAULT '{}',
    build_queue_json TEXT DEFAULT NULL,
    ship_queue_json TEXT NOT NULL DEFAULT '[]',
    defense_queue_json TEXT NOT NULL DEFAULT '[]',
    shield_until INTEGER NOT NULL DEFAULT 0,
    UNIQUE(system_id, slot)
  );

  CREATE TABLE IF NOT EXISTS missions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    origin_planet_id INTEGER NOT NULL,
    target_planet_id INTEGER NOT NULL,
    mission_type TEXT NOT NULL,
    ships_json TEXT NOT NULL DEFAULT '{}',
    cargo_json TEXT NOT NULL DEFAULT '{"metal":0,"crystal":0,"deut":0}',
    depart_time INTEGER NOT NULL,
    arrive_time INTEGER NOT NULL,
    return_time INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'outbound'
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    report_type TEXT NOT NULL,
    title TEXT NOT NULL,
    body_json TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    username TEXT NOT NULL,
    faction_tag TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL DEFAULT 'global',
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS conquest_sectors (
    id TEXT PRIMARY KEY,
    owner_type TEXT NOT NULL DEFAULT 'npc',
    npc_faction TEXT NOT NULL,
    owner_user_id INTEGER DEFAULT NULL,
    owner_faction_id INTEGER DEFAULT NULL,
    npc_ships_json TEXT NOT NULL DEFAULT '{}',
    captured_at INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS conquest_garrisons (
    sector_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    ships_json TEXT NOT NULL DEFAULT '{}',
    PRIMARY KEY (sector_id, user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_planets_system ON planets(system_id);
  CREATE INDEX IF NOT EXISTS idx_planets_owner ON planets(owner_id);
  CREATE INDEX IF NOT EXISTS idx_missions_status ON missions(status, arrive_time, return_time);
  CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel, created_at);
  CREATE INDEX IF NOT EXISTS idx_conquest_garrisons_user ON conquest_garrisons(user_id);
`);

// Migrasi aman untuk database yang sudah ada sebelumnya
const userCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
if (!userCols.includes('email')) {
  db.exec('ALTER TABLE users ADD COLUMN email TEXT DEFAULT NULL COLLATE NOCASE;');
}
if (!userCols.includes('account_type')) {
  db.exec("ALTER TABLE users ADD COLUMN account_type TEXT NOT NULL DEFAULT 'free';");
}
if (!userCols.includes('credits')) {
  db.exec('ALTER TABLE users ADD COLUMN credits REAL NOT NULL DEFAULT 0;');
}
if (!userCols.includes('antimatter')) {
  db.exec('ALTER TABLE users ADD COLUMN antimatter REAL NOT NULL DEFAULT 0;');
}
if (!userCols.includes('blueprints_json')) {
  db.exec("ALTER TABLE users ADD COLUMN blueprints_json TEXT NOT NULL DEFAULT '{}';");
}
if (!userCols.includes('void_unlocked_json')) {
  db.exec("ALTER TABLE users ADD COLUMN void_unlocked_json TEXT NOT NULL DEFAULT '[]';");
}
if (!userCols.includes('last_conquest_tick')) {
  db.exec('ALTER TABLE users ADD COLUMN last_conquest_tick INTEGER NOT NULL DEFAULT 0;');
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users(email) WHERE email IS NOT NULL;');

const facCols = db.prepare('PRAGMA table_info(factions)').all().map(c => c.name);
if (!facCols.includes('color_r')) {
  db.exec('ALTER TABLE factions ADD COLUMN color_r INTEGER NOT NULL DEFAULT 80;');
}
if (!facCols.includes('color_g')) {
  db.exec('ALTER TABLE factions ADD COLUMN color_g INTEGER NOT NULL DEFAULT 180;');
}
if (!facCols.includes('color_b')) {
  db.exec('ALTER TABLE factions ADD COLUMN color_b INTEGER NOT NULL DEFAULT 255;');
}
if (!facCols.includes('banner_json')) {
  db.exec("ALTER TABLE factions ADD COLUMN banner_json TEXT NOT NULL DEFAULT '{}';");
}

module.exports = db;
