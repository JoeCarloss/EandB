import { loadChapterSoFar } from '../lesson/load-lesson';
import type { LessonPage } from '../lesson/types';
import { loadPastVerse } from './my-verse';
import type { Db } from './types';

/** 레슨 앞에 붙일 화면. 장 레슨은 앞 레슨까지의 절을 이어 읽고, 짧은 말씀은 지난 구절을 떠올린다. 없으면 null */
export async function loadOpening(db: Db, lessonId: string, now: Date): Promise<LessonPage | null> {
  const row = await db.getFirstAsync<{ kind: 'topic' | 'chapter' }>(
    'SELECT p.kind FROM content.lesson l JOIN content.path p ON p.id = l.path_id WHERE l.id = ?',
    [lessonId],
  );
  if (row?.kind !== 'chapter') return loadPastVerse(db, lessonId, now);
  const verses = await loadChapterSoFar(db, lessonId);
  return verses.length > 0 ? { kind: 'reread', verses } : null;
}
