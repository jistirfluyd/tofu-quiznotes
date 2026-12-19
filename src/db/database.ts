import * as SQLite from 'expo-sqlite';
import {
  Concept,
  ParsedConcept,
  ParsedPage,
  QuizAttemptSummary,
  Reviewer,
  ReviewerPage,
  ThemeMode,
} from '../types';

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
      bold_terms_json TEXT NOT NULL DEFAULT '[]',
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

  const pageCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(pages)');
  const hasBoldCol = pageCols.some((c) => c.name === 'bold_terms_json');
  if (!hasBoldCol) {
    await db.execAsync(
      "ALTER TABLE pages ADD COLUMN bold_terms_json TEXT NOT NULL DEFAULT '[]';"
    );
  }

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

export async function getReviewerById(id: string): Promise<Reviewer | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<Reviewer>(
    'SELECT * FROM reviewers WHERE id = ?',
    [id]
  );
  return row ?? null;
}

export async function getReviewerPages(reviewerId: string): Promise<ReviewerPage[]> {
  const db = await getDatabase();
  return db.getAllAsync<ReviewerPage>(
    'SELECT * FROM pages WHERE reviewer_id = ? ORDER BY page_number ASC',
    [reviewerId]
  );
}

export async function getReviewerConcepts(reviewerId: string): Promise<Concept[]> {
  const db = await getDatabase();
  return db.getAllAsync<Concept>(
    'SELECT * FROM concepts WHERE reviewer_id = ? ORDER BY page_number ASC, id ASC',
    [reviewerId]
  );
}

export async function saveReviewerWithData(
  reviewer: Reviewer,
  pages: ParsedPage[],
  concepts: ParsedConcept[]
): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO reviewers (
        id, title, file_name, file_type, file_size, file_uri,
        page_count, raw_text, concept_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reviewer.id,
        reviewer.title,
        reviewer.file_name,
        reviewer.file_type,
        reviewer.file_size,
        reviewer.file_uri,
        reviewer.page_count,
        reviewer.raw_text,
        reviewer.concept_count,
        reviewer.created_at,
      ]
    );

    for (const page of pages) {
      await db.runAsync(
        `INSERT INTO pages (
          reviewer_id, page_number, label, content, speaker_notes, bold_terms_json
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          reviewer.id,
          page.pageNumber,
          page.label,
          page.content,
          page.speakerNotes,
          JSON.stringify(page.boldTerms),
        ]
      );
    }

    for (const concept of concepts) {
      await db.runAsync(
        `INSERT INTO concepts (
          reviewer_id, term, definition, short_role, source_quote, page_number
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          reviewer.id,
          concept.term,
          concept.definition,
          concept.shortRole,
          concept.sourceQuote,
          concept.pageNumber,
        ]
      );
    }
  });
}

export async function deleteReviewer(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM reviewers WHERE id = ?', [id]);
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