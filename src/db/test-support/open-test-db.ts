import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { buildContent } from '../../../tools/content/build';
import { sourceTextsFrom } from '../../../tools/content/test-support/content-fixtures';
import type { Db } from '../types';
import { migrateUserDb } from '../user-schema';

/** expo-sqlite 대신 Node 내장 SQLite로 같은 SQL을 실행한다. */
export function wrap(raw: DatabaseSync): Db {
  return {
    execAsync: async (sql) => raw.exec(sql),
    runAsync: async (sql, params) => raw.prepare(sql).run(...params),
    getFirstAsync: async <T>(sql: string, params: (string | number | null)[]) =>
      (raw.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, params: (string | number | null)[]) =>
      raw.prepare(sql).all(...params).map((row) => ({ ...row })) as T[],
    withTransactionAsync: async (task) => {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

/** 실제 content/로 만든 content.db를 붙인 빈 user.db. 앱의 구성과 같다. */
export async function openTestDb(): Promise<{ db: Db; contentPath: string; close: () => void }> {
  const dir = mkdtempSync(join(tmpdir(), 'biblelingo-'));
  const contentPath = join(dir, 'content.db');
  // 대장을 고치지 않도록 복사본으로 만든다.
  const contentDir = join(dir, 'content');
  cpSync(join(__dirname, '../../../content'), contentDir, { recursive: true, filter: (path) => !path.endsWith('/source') });
  buildContent(contentDir, contentPath, { allowUnapproved: true, sourceTexts: sourceTextsFrom(contentDir) });
  const raw = new DatabaseSync(join(dir, 'user.db'));
  const db = wrap(raw);
  await migrateUserDb(db);
  await db.runAsync('ATTACH DATABASE ? AS content', [contentPath]);
  const close = () => {
    raw.close();
    rmSync(dir, { recursive: true, force: true });
  };
  return { db, contentPath, close };
}
