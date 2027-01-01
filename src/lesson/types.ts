import type { Example } from '../slm/example-generator';

export interface LessonChunk {
  lexemeId: number;
  lemma: string;
  koMeaning: string;
  noteKo: string | null;
  tokenStart: number;
  /** 포함 범위 */
  tokenEnd: number;
  isCore: boolean;
}

export interface LessonVerse {
  id: string;
  /** 'engbsb' | 'engwebp' */
  translationId: string;
  /** 영어 원문(절 전체). 고치지 않고 그대로 표시한다. */
  text: string;
  tokens: string[];
  /** 학습할 구간. 절 전체 기준이고 끝을 포함한다. */
  excerpt: { tokenStart: number; tokenEnd: number };
  /** 구간의 자체 해석 */
  excerptKo: string;
  chunks: LessonChunk[];
}

/** 절에서 잘라 낸 학습 구간. 토큰 위치는 구간의 처음부터 센다. */
export interface LessonExcerpt {
  text: string;
  tokens: string[];
  chunks: LessonChunk[];
}

/** 화면 한 장. 4단계를 순서대로 펼친 것이다. */
export type LessonPage =
  | { kind: 'warmup'; lexemeId: number; lemma: string; speechText: string; choices: string[]; answerIndex: number; canSkip: boolean }
  | { kind: 'decode'; verse: LessonVerse; minListens: number }
  | { kind: 'word_bank'; excerpt: LessonExcerpt; promptKo: string; distractors: string[] }
  | { kind: 'cloze'; translationId: string | null; lexemeId: number; text: string; choices: string[]; answerIndex: number }
  | { kind: 'example'; lemma: string; example: Example }
  | { kind: 'transfer_check'; lexemeId: number; text: string; answerTokens: string[] };

export interface Lesson {
  id: string;
  titleKo: string;
  pages: LessonPage[];
}
