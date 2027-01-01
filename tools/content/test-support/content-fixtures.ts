import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { CHECKLIST_VERSION, contentHash } from '../approval.ts';
import type { LessonSource, SourceTexts } from '../types.ts';

const lessonPaths = (contentDir: string) =>
  readdirSync(join(contentDir, 'lessons')).map((name) => join(contentDir, 'lessons', name));
const readLesson = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as LessonSource;

/**
 * 내려받은 원본 대신 저장소의 레슨 본문을 원본으로 쓴다. 원본 파일이 없는 환경에서도 테스트하기 위함이다.
 * 실제 원본과의 대조는 npm run build:content가 한다.
 */
export function sourceTextsFrom(contentDir: string): SourceTexts {
  const texts = new Map(
    lessonPaths(contentDir)
      .flatMap((path) => readLesson(path).verses)
      .flatMap((verse) => [
        [`${verse.translation_id} ${verse.verse_id}`, verse.text],
        [`korrv ${verse.verse_id}`, verse.krv],
      ]),
  );
  return (translationId, verseId) => texts.get(`${translationId} ${verseId}`);
}

/** 시험용 복사본에만 쓴다. 실제 content/의 승인 기록은 사람이 승인했을 때만 적는다. */
export function approve(source: LessonSource): LessonSource {
  const content: LessonSource = {
    ...source,
    usage_examples: source.usage_examples.map((example) => ({ ...example, status: 'published' })),
  };
  delete content.review;
  return {
    ...content,
    review: {
      checklist_version: CHECKLIST_VERSION,
      content_sha256: contentHash(content),
      ai: { reviewed_at: '2027-01-10' },
      approval: { reviewer: 'owner', approved_at: '2027-01-11' },
    },
  };
}

export function approveAll(contentDir: string): void {
  for (const path of lessonPaths(contentDir)) writeFileSync(path, JSON.stringify(approve(readLesson(path))));
}
