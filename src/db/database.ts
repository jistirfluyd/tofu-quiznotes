import * as SQLite from 'expo-sqlite';
import { QuizAttemptSummary, Reviewer, ThemeMode } from '../types';

const DB_NAME = 'tofu_quiznotes.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviewers (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_uri TEXT NOT NULL,
      page_count INTEGER NOT NULL DEFAULT 1,
      raw_text TEXT NOT NULL DEFAULT '',
      concept_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reviewer_id TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      label TEXT NOT NULL,
      content TEXT NOT NULL,
      speaker_notes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (reviewer_id) REFERENCES reviewers (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS concepts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reviewer_id TEXT NOT NULL,
      term TEXT NOT NULL,
      definition TEXT NOT NULL,
      short_role TEXT NOT NULL DEFAULT '',
      source_quote TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      FOREIGN KEY (reviewer_id) REFERENCES reviewers (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY NOT NULL,
      reviewer_id TEXT NOT NULL,
      reviewer_title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      total_items INTEGER NOT NULL,
      score INTEGER NOT NULL,
      types_json TEXT NOT NULL,
      timer_mode TEXT NOT NULL DEFAULT 'none',
      created_at TEXT NOT NULL,
      FOREIGN KEY (reviewer_id) REFERENCES reviewers (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS quiz_attempt_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attempt_id TEXT NOT NULL,
      item_index INTEGER NOT NULL,
      question_type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      scenario TEXT NOT NULL DEFAULT '',
      options_json TEXT NOT NULL DEFAULT '[]',
      correct_answer TEXT NOT NULL,
      user_answer TEXT NOT NULL DEFAULT '',
      is_correct INTEGER NOT NULL DEFAULT 0,
      is_timeout INTEGER NOT NULL DEFAULT 0,
      source_quote TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      FOREIGN KEY (attempt_id) REFERENCES quiz_attempts (id) ON DELETE CASCADE
    );
  `);
  return db;
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = initDatabase().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function getThemePreference(): Promise<ThemeMode | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    ['theme_mode']
  );
  if (row?.value === 'light' || row?.value === 'dark') {
    return row.value;
  }
  return null;
}

export async function setThemePreference(mode: ThemeMode): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ['theme_mode', mode]
  );
}

export async function getReviewers(): Promise<Reviewer[]> {
  const db = await getDatabase();
  return db.getAllAsync<Reviewer>(
    'SELECT * FROM reviewers ORDER BY created_at DESC'
  );
}

export async function getQuizAttempts(): Promise<QuizAttemptSummary[]> {
  const db = await getDatabase();
  return db.getAllAsync<QuizAttemptSummary>(
    'SELECT * FROM quiz_attempts ORDER BY created_at DESC'
  );
}

export async function getDatabaseStats(): Promise<{
  reviewerCount: number;
  attemptCount: number;
}> {
  const db = await getDatabase();
  const reviewerRow = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM reviewers'
  );
  const attemptRow = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM quiz_attempts'
  );
  return {
    reviewerCount: reviewerRow?.count ?? 0,
    attemptCount: attemptRow?.count ?? 0,
  };
}

export async function clearAllData(): Promise<void> {
  const db = await getDatabase();
  await db.execAsync(`
    DELETE FROM quiz_attempt_items;
    DELETE FROM quiz_attempts;
    DELETE FROM concepts;
    DELETE FROM pages;
    DELETE FROM reviewers;
  `);
}