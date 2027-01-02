import type { Example } from '../slm/example-generator';

/** 표현의 쓰임새. 일상, 글, 성경 */
export type Register = 'everyday' | 'literary' | 'biblical';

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

/** 카드로 배우지 않는 단어의 뜻. 점수와 복습에 쓰지 않는다. */
export interface Gloss {
  koMeaning: string;
  tokenStart: number;
  /** 포함 범위 */
  tokenEnd: number;
}

/** 절을 나눈 토막. 절 전체 기준이고 끝을 포함한다. */
export interface VerseRange {
  tokenStart: number;
  tokenEnd: number;
}

export interface LessonVerse {
  id: string;
  /** 'engbsb' | 'engwebp' */
  translationId: string;
  /** 영어 원문(절 전체). 고치지 않고 그대로 표시한다. */
  text: string;
  tokens: string[];
  /** 이 레슨이 배우는 범위. 나누지 않은 절이면 절 전체다. */
  range: VerseRange;
  /** 배우는 범위의 자체 해석 */
  excerptKo: string;
  /** 차례로 배울 토막과 그 해석 */
  parts: (VerseRange & { excerptKo: string })[];
  chunks: LessonChunk[];
  /** 청크와 합치면 모든 단어의 뜻이 있다. */
  glosses: Gloss[];
}

/** 절 전체 또는 토막 하나. 토큰 위치는 text의 처음부터 센다. */
export interface LessonExcerpt {
  /** before + text + after는 절의 원문과 같다. */
  before: string;
  text: string;
  after: string;
  /** 절의 일부인가 */
  isPartial: boolean;
  tokens: string[];
  chunks: LessonChunk[];
  glosses: Gloss[];
}

/** 한국어 블록의 범위가 어느 표현의 번역인가. 위치는 blocks 기준이고 끝을 포함한다. */
export interface KoreanChunk {
  lexemeId: number;
  tokenStart: number;
  tokenEnd: number;
}

/** 오늘의 말씀에 보여줄 절. 개역한글은 여기에만 둔다. 문제를 푸는 동안 보이면 안 되기 때문이다. */
export interface TodayVerse {
  id: string;
  translationId: string;
  excerpt: LessonExcerpt;
  excerptKo: string;
  /** 나눈 절에서 앞 레슨이 배운 부분의 번역. 없으면 null */
  earlierKo: string | null;
  /** 개역한글 절 전체. 나눈 절의 나머지를 다음 레슨에서 배우면 null이고, 그때 보여준다. */
  koreanText: string | null;
  /** 영어와 개역한글이 어긋날 때의 설명 */
  koNote: string | null;
  /** 완독 레슨에서, 아직 마치지 않은 레슨이 있어 excerptKo가 내 번역이 아닌 절 */
  isModel?: boolean;
}

/** 배울 표현 하나 */
interface Word {
  lexemeId: number;
  lemma: string;
  speechText: string;
  register: Register;
}

/** 보기에서 하나를 고르는 문제. 순서는 화면에서 섞는다. */
interface Choices {
  choices: string[];
  answerIndex: number;
}

/** 구절을 보여주는 화면 */
export interface VersePart {
  verseId: string;
  translationId: string;
  excerpt: LessonExcerpt;
}

/** 직접 쓸 빈칸. 카드로 배운 표현에 속하지 않는 단어이면 lexemeId가 null이다. */
export interface WriteBlank {
  /** excerpt.tokens에서의 위치 */
  position: number;
  lexemeId: number | null;
}

/** 이 화면을 마치면 레슨의 몇 번째 부분까지 마친 것인가(1부터). 나갔다 들어오면 그다음부터 한다. */
interface Checkpoint {
  endsPart?: number;
}

/** 화면 한 장. 단계를 순서대로 펼친 것이다. past_verse, reread, today_verse는 앱이 앞뒤에 붙인다. */
export type LessonPage =
  /** 지난 구절 떠올리기. lessonId는 그 구절을 배운 레슨이다. */
  | ({ kind: 'past_verse'; lessonId: string; myTranslation: string } & VersePart)
  /** 이어 읽기. 장의 첫 절부터 앞 레슨까지 배운 곳 */
  | { kind: 'reread'; verses: VersePart[] }
  // 만나기
  | ({ kind: 'decode'; minListens: number } & VersePart)
  /** 이으면 절의 원문과 같다. */
  | ({ kind: 'phrases'; phrases: string[] } & VersePart)
  // 알아가기
  | ({ kind: 'warmup'; canSkip: boolean } & Word & Choices)
  | ({ kind: 'warmup_word'; koMeaning: string; canSkip: boolean } & Word & Choices)
  | ({ kind: 'find_in_verse'; koMeaning: string; canSkip: boolean } & Word & VersePart)
  // 옮기기
  /** part는 몇 번째 토막인지(1부터). excerpt와 excerptKo는 그 토막의 것이다. */
  | ({ kind: 'translate_ko'; part: number; excerptKo: string; blocks: string[]; distractors: string[]; acceptedOrders: number[][]; koChunks: KoreanChunk[] } & VersePart)
  // 문법 (장 레슨)
  /** excerpt는 이 문법이 쓰인 곳을 가리킨다. */
  | ({ kind: 'grammar_note'; pattern: string; explanationKo: string; pointsKo: string[] } & VersePart)
  | ({ kind: 'grammar'; pattern: string; promptKo: string; question: string; noteKo: string } & Choices)
  // 쓰기 (장 레슨)
  | ({ kind: 'write'; excerptKo: string; blanks: WriteBlank[]; distractors: string[] } & VersePart & Checkpoint)
  // 완독 레슨. 가운데에 절마다 write가 들어간다.
  | ({ kind: 'read_chapter'; verses: VersePart[] } & Checkpoint)
  /** isModel이면 translation은 내 번역이 아니라 모범 번역이다. */
  | ({ kind: 'compare'; translation: string; isModel: boolean } & VersePart & Checkpoint)
  // 새기기
  | ({ kind: 'recall'; excerptKo: string } & VersePart)
  // 써 보기
  | { kind: 'example'; lemma: string; idiomMeaning: string | null; example: Example }
  | ({ kind: 'situation'; lexemeId: number; lemma: string } & Choices)
  | ({ kind: 'usage'; lexemeId: number; lemma: string; noteKo: string } & Choices)
  | { kind: 'transfer_check'; lexemeId: number; text: string; answerTokens: string[] }
  | { kind: 'speak'; text: string }
  // 마무리
  /** 완독 레슨에서는 장의 모든 절이다. chapterTitle은 그때의 제목 */
  | { kind: 'today_verse'; verses: TodayVerse[]; chapterTitle?: string };

export interface Lesson {
  id: string;
  titleKo: string;
  pages: LessonPage[];
  todayVerse: Extract<LessonPage, { kind: 'today_verse' }>;
}
