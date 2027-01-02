// 사람이 편집하는 원본 파일의 형식. docs/SPEC.md 5절 참고.

export interface Lexeme {
  lemma: string;
  kind: 'word' | 'chunk' | 'idiom';
  pos?: string;
  cefr?: string;
  register?: 'everyday' | 'literary' | 'biblical';
  ko_meaning: string;
  audio_url?: string | null;
  /** 소리로 읽을 말. lemma를 그대로 읽을 수 없을 때만 적는다. */
  speech_text?: string;
}

/** 토큰 위치는 절 전체 기준이고 끝을 포함한다. */
export interface TokenRange {
  token_start: number;
  token_end: number;
}

/** 절을 나눈 토막. 토큰 위치는 절 전체 기준이고 끝을 포함한다. */
export interface Part {
  token_start: number;
  token_end: number;
  /** 토막의 자체 해석 */
  excerpt_ko: string;
}

/** 카드로 배우지 않는 단어의 뜻. 본문의 단어를 누르면 보여준다. */
export interface Gloss {
  token_start: number;
  /** 포함 범위 */
  token_end: number;
  ko_meaning: string;
}

export interface Verse {
  verse_id: string;
  translation_id: string;
  text: string;
  /** 절 전체의 토큰 */
  tokens: string[];
  /** 이 레슨이 배우는 범위. 긴 절을 여러 레슨으로 나눈 장 레슨에만 적는다. */
  range?: TokenRange;
  /** 배우는 범위를 빈틈없이 나눈 토막. 짧은 절은 1개 */
  parts: Part[];
  /** 청크가 아닌 나머지 단어의 뜻 */
  glosses: Gloss[];
  /** 개역한글 본문(절 전체) */
  krv: string;
  /** 영어와 개역한글이 어긋날 때의 보충 설명 */
  ko_note?: string;
  audio_url?: string | null;
}

export interface Chunk {
  lemma: string;
  /** 구절이 2개 이상인 레슨에서는 필수. 1개면 생략할 수 있다. */
  verse_id?: string;
  surface: string;
  token_start: number;
  /** 포함 범위 */
  token_end: number;
  is_core?: boolean;
  note_ko?: string;
}

export interface WarmupCard {
  lemma: string;
  /** 소리 듣고 뜻 고르기 | 소리 듣고 단어 고르기 | 뜻을 보고 구절에서 찾기 */
  mode: 'audio_to_meaning' | 'audio_to_word' | 'find_in_verse';
  /** 어느 유형이든 적는다. 복습이 이 보기를 쓴다. */
  choices_ko: string[];
  /** audio_to_word의 영어 보기. 없으면 빌드가 다른 표현에서 고른다. */
  choices_en?: string[];
  answer_index: number;
}

export interface TranslateTask {
  mode: 'translate_ko';
  verse_id: string;
  blocks: string[];
  distractors: string[];
  /** 정답으로 인정할 다른 어순. blocks의 번호로 적는다. */
  accepted_orders?: number[][];
  /** 블록 범위(끝 포함)가 어느 표현에 해당하는지 */
  ko_chunks: { lemma: string; block_start: number; block_end: number }[];
}

export type TransferTask =
  /** 표현을 쓰기에 알맞은 상황 고르기 */
  | { mode: 'situation'; choices_ko: string[]; answer_index: number }
  /** 표현을 알맞게 쓴 문장 고르기. note_ko는 오답이 어색한 이유 */
  | { mode: 'usage'; choices: string[]; answer_index: number; note_ko: string }
  /** 현대 문장의 빈칸 채우기 */
  | { mode: 'cloze'; text_with_blank: string; answer_tokens: string[] }
  /** 예문을 따라 말하기. 채점하지 않는다. */
  | { mode: 'speak' };

/** 문법 하나. 오늘 절의 문장으로 설명하고 현대 문장으로 묻는다. */
export interface GrammarPayload {
  verse_id: string;
  /** 'make + 사람 + 동사' */
  pattern: string;
  /** 절에서 이 문법이 쓰인 곳 */
  phrase: TokenRange;
  explanation_ko: string;
  /** 문법과 별도로 짚어 줄 점 */
  points_ko?: string[];
  prompt_ko: string;
  /** 현대 영어 문장 */
  question: string;
  choices: string[];
  answer_index: number;
  /** 답한 뒤에 보여줄 설명 */
  note_ko: string;
}

/** 첫 글자를 보고 본문의 빈칸을 직접 쓴다. */
export interface WritePayload {
  verse_id: string;
  /** 빈칸으로 둘 토큰의 위치 */
  blanks: number[];
  /** 고르기로 바꿨을 때 섞을 오답 */
  distractors: string[];
}

/** 완독 레슨. 구절과 해석은 앱이 같은 장의 앞 레슨에서 모은다. 여기에는 절마다 쓸 단어 하나만 적는다. */
export interface CompletePayload {
  words: {
    verse_id: string;
    /** 빈칸으로 둘 토큰의 위치. 절 전체 기준 */
    blank: number;
    /** 고르기로 바꿨을 때 섞을 오답 */
    distractors: string[];
  }[];
}

export type Step =
  | {
      type: 'decode';
      payload: {
        verse_id: string;
        min_listens: number;
        /** 끊어 읽을 덩어리. 절 전체 기준이고 끝을 포함한다. */
        phrases?: { token_start: number; token_end: number }[];
      };
    }
  /** part는 몇 번째 토막인지(1부터). 장 레슨의 warmup은 토막으로 나누지 않으므로 적지 않는다. */
  | { type: 'warmup'; payload: { part?: number; allow_skip_known: boolean; cards: WarmupCard[] } }
  | { type: 'assemble'; payload: { part: number; tasks: TranslateTask[] } }
  | { type: 'recall'; payload: { verse_id: string } }
  /** 장 레슨에만 쓴다. */
  | { type: 'grammar'; payload: GrammarPayload }
  | { type: 'write'; payload: WritePayload }
  | { type: 'complete'; payload: CompletePayload }
  | { type: 'transfer'; payload: { target_lemma: string; idiom?: boolean; tasks: TransferTask[] } };

/** 검수와 승인 기록. 승인은 사람이 했을 때만 적는다. */
export interface Review {
  checklist_version: number;
  /** review를 뺀 레슨 내용의 해시. 승인 뒤에 내용이 바뀐 것을 찾는다. */
  content_sha256: string;
  ai: { reviewed_at: string };
  approval: { reviewer: string; approved_at: string };
}

export interface LessonSource {
  lesson: {
    id: string;
    path_id: string;
    seq: number;
    /** 1 초급 | 2 중급 | 3 상급 */
    level: number;
    title_ko: string;
    est_seconds?: number;
  };
  /** 완독 레슨에는 없다. */
  verses: Verse[];
  lexemes: Lexeme[];
  relations: { from: string; to: string; type: string }[];
  chunks: Chunk[];
  usage_examples: {
    lemma: string;
    text: string;
    ko_gloss: string;
    audio_url?: string | null;
    level?: number;
    source: 'human' | 'llm';
    status: 'draft' | 'reviewed' | 'published';
  }[];
  steps: Step[];
  review?: Review;
}

/** 주제 또는 장. 화면에는 seq 순서로 나온다. */
export interface PathEntry {
  id: string;
  title_ko: string;
  seq: number;
  /** 첫 절부터 차례로 배우는 장이면 적는다. 모든 레슨이 이 번역본을 쓴다. */
  chapter?: { book: string; number: number; translation_id: string };
}

export interface ContentMeta {
  /** 콘텐츠를 배포할 때마다 1씩 올린다. 앱은 이 값이 커졌을 때만 새로 받는다. */
  kg_version: number;
  /** 이 콘텐츠를 쓸 수 있는 가장 낮은 앱 버전 */
  min_app_version: string;
  translations: {
    id: string;
    name: string;
    lang: string;
    license_type: string;
    attribution: string | null;
  }[];
}

/** ID 대장의 한 줄. id는 한 번 발급하면 바꾸거나 재사용하지 않는다. */
export interface LexemeIdEntry {
  id: number;
  lemma: string;
  deprecated?: boolean;
}

/** 레슨 ID 대장의 한 줄. 사용자의 완료 기록이 이 ID를 참조한다. */
export interface LessonIdEntry {
  id: string;
  deprecated?: boolean;
}

/** 번역본과 절(OSIS)로 원본 본문을 찾는다. 없으면 undefined */
export type SourceTexts = (translationId: string, verseId: string) => string | undefined;
