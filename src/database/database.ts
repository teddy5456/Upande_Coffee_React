import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;
  db = await SQLite.openDatabaseAsync('kahawa_trail.db');
  await runMigrations(db);
  return db;
}

async function runMigrations(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS harvest_log_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      block TEXT NOT NULL DEFAULT '',
      harvester_id TEXT NOT NULL DEFAULT '',
      bucket_id TEXT NOT NULL DEFAULT '',
      bucket_count INTEGER NOT NULL DEFAULT 1,
      date TEXT NOT NULL DEFAULT (date('now')),
      remote_name TEXT NOT NULL DEFAULT '',
      synced INTEGER NOT NULL DEFAULT 0,
      error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_hl_synced ON harvest_log_entries(synced);
    CREATE INDEX IF NOT EXISTS idx_hl_date ON harvest_log_entries(date);

    CREATE TABLE IF NOT EXISTS moisture_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      drying_table TEXT NOT NULL DEFAULT '',
      batch TEXT NOT NULL DEFAULT '',
      reading_date TEXT NOT NULL DEFAULT (date('now')),
      moisture_percentage REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      remote_name TEXT NOT NULL DEFAULT '',
      synced INTEGER NOT NULL DEFAULT 0,
      error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_mr_synced ON moisture_readings(synced);

    CREATE TABLE IF NOT EXISTS payment_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL DEFAULT (date('now')),
      harvester_id TEXT NOT NULL DEFAULT '',
      total_buckets INTEGER NOT NULL DEFAULT 0,
      rate REAL NOT NULL DEFAULT 100,
      total_payment REAL NOT NULL DEFAULT 0,
      remark TEXT NOT NULL DEFAULT '',
      remote_name TEXT NOT NULL DEFAULT '',
      synced INTEGER NOT NULL DEFAULT 0,
      error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_pd_synced ON payment_drafts(synced);
  `);

  // ── Migrations for existing installs ────────────────────────────────────
  // Add bucket_id to harvest_log_entries if it's missing (devices that
  // installed v1.0.0 before the bucket-QR feature).
  try {
    await database.execAsync(
      `ALTER TABLE harvest_log_entries ADD COLUMN bucket_id TEXT NOT NULL DEFAULT ''`
    );
  } catch {
    // Column already exists — safe to ignore.
  }
}

export async function resetDatabase(): Promise<void> {
  const database = await getDatabase();
  await database.execAsync(`
    DELETE FROM harvest_log_entries;
    DELETE FROM moisture_readings;
    DELETE FROM payment_drafts;
  `);
}
