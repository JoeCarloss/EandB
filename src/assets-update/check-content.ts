import { CONTENT_SCHEMA_VERSION } from '../db/content-schema-version';
import type { ContentFiles } from './content-files';

// 하나라도 비어 있으면 레슨을 진행할 수 없는 테이블
const REQUIRED_TABLES = ['lexeme', 'verse_text', 'chunk', 'usage_example', 'path', 'lesson', 'lesson_verse', 'lesson_step'];

export function readKgVersion(files: ContentFiles, name: string): Promise<number> {
  return files.read(name, async (db) => {
    const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'kg_version'", []);
    return Number(row?.value);
  });
}

/**
 * 스모크 테스트. 문제가 없으면 null, 있으면 이유를 돌려준다.
 * learnedIds는 사용자가 학습한 표현이다. 새 콘텐츠에 없으면 학습 기록을 쓸 수 없게 된다.
 */
export async function findContentProblem(
  files: ContentFiles,
  name: string,
  expectedVersion: number,
  learnedIds: number[],
): Promise<string | null> {
  try {
    return await files.read(name, async (db) => {
      const meta = new Map(
        (await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM meta', [])).map(
          ({ key, value }) => [key, Number(value)],
        ),
      );
      if (meta.get('schema_version') !== CONTENT_SCHEMA_VERSION) return '스키마 버전이 앱과 다름';
      if (meta.get('kg_version') !== expectedVersion) return '콘텐츠 버전이 매니페스트와 다름';
      for (const table of REQUIRED_TABLES) {
        if (!(await db.getFirstAsync(`SELECT 1 FROM ${table} LIMIT 1`, []))) return `${table} 테이블이 비어 있음`;
      }
      const ids = new Set((await db.getAllAsync<{ id: number }>('SELECT id FROM lexeme', [])).map(({ id }) => id));
      const missing = learnedIds.filter((id) => !ids.has(id));
      return missing.length > 0 ? `학습한 표현이 없음: ${missing.join(', ')}` : null;
    });
  } catch (error) {
    return `열 수 없음: ${(error as Error).message}`;
  }
}
