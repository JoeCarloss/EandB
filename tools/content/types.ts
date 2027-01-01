// 사람이 편집하는 원본 파일의 형식. docs/SPEC.md 5절 참고.

export interface Lexeme {
  lemma: string;
  kind: 'word' | 'chunk' | 'idiom';
  pos?: string;
  cefr?: string;
  register?: 'everyday' | 'literary' | 'biblical';
  ko_meaning: string;
  audio_url?: string | null;
}

export interface Verse {
  verse_id: string;
  text: string;
  tokens: string[];
  ko_gloss?: string;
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

export interface Step {
  type: 'warmup' | 'decode' | 'assemble' | 'transfer';
  payload: Record<string, unknown>;
}

export interface LessonSource {
  lesson: {
    id: string;
    translation_id: string;
    path_id: string;
    seq: number;
    title_ko: string;
    est_seconds?: number;
  };
  verses: Verse[];
  lexemes: Lexeme[];
  relations: { from: string; to: string; type: string }[];
  chunks: Chunk[];
  usage_examples: {
    lemma: string;
    text: string;
    ko_gloss: string;
    audio_url?: string | null;
    source: 'human' | 'llm';
    status: 'draft' | 'reviewed' | 'published';
  }[];
  steps: Step[];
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
