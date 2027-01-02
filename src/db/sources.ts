import { translationName } from '../lesson/verse-reference';
import type { Db } from './types';

export interface Source {
  name: string;
  /** 출처와 이용 조건 */
  terms: string | null;
}

/** 번역본이 아니라서 content.db에 없다. 인용 형식은 cefr-j.org의 안내를 따른다. */
const WORD_LIST: Source = {
  name: 'CEFR-J Wordlist Version 1.5',
  terms:
    '東京外国語大学 投野由紀夫研究室(도쿄외국어대학 도노 유키오 연구실). 2027년 1월 내려받음.\n' +
    '저작권은 이 연구실에 있으며, 출처를 밝히면 연구·교육과 상업용으로 무료로 쓸 수 있어요.\ncefr-j.org',
};

/** 설정의 출처와 이용 조건. 번역본은 콘텐츠와 함께 바뀌므로 content.db에서 읽는다. */
export async function loadSources(db: Db): Promise<{ translations: Source[]; wordList: Source }> {
  const rows = await db.getAllAsync<{ id: string; name: string; attribution: string | null }>(
    'SELECT id, name, attribution FROM content.translation ORDER BY lang, id',
    [],
  );
  return {
    translations: rows.map(({ id, name, attribution }) => ({
      name: `${name} (${translationName(id)})`,
      terms: attribution,
    })),
    wordList: WORD_LIST,
  };
}
