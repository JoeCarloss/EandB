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
  /** WEB 원문. 고치지 않고 그대로 표시한다. */
  text: string;
  tokens: string[];
  koGloss: string;
  chunks: LessonChunk[];
}

/** 화면 한 장. 4단계를 순서대로 펼친 것이다. */
export type LessonPage =
  | { kind: 'warmup'; lexemeId: number; lemma: string; choices: string[]; answerIndex: number; canSkip: boolean }
  | { kind: 'decode'; verse: LessonVerse; glossHidden: boolean; minListens: number }
  | { kind: 'word_bank'; verse: LessonVerse; promptKo: string; distractors: string[] }
  | { kind: 'cloze'; lexemeId: number; text: string; choices: string[]; answerIndex: number }
  | { kind: 'example'; lemma: string; example: Example }
  | { kind: 'transfer_check'; lexemeId: number; text: string; answerTokens: string[] };

export interface Lesson {
  id: string;
  titleKo: string;
  pages: LessonPage[];
}
