import type { KoreanChunk } from './types';

/**
 * lesson_step.payload_json의 형식. DB에는 JSON 문자열로 들어 있어 컴파일러가 검사할 수 없으므로
 * 불러올 때 확인한다.
 */
export type Step =
  /** phrases: 끊어 읽을 덩어리. 절 전체 기준이고 끝을 포함한다. 없으면 빈 배열 */
  | { type: 'decode'; verseId: string; minListens: number; phrases: { tokenStart: number; tokenEnd: number }[] }
  /** part는 몇 번째 토막인지. 1부터 센다. 장 레슨의 warmup은 토막으로 나누지 않으므로 null이다. */
  | { type: 'warmup'; part: number | null; canSkip: boolean; cards: WarmupCard[] }
  | { type: 'assemble'; part: number; tasks: TranslateTask[] }
  | { type: 'recall'; verseId: string }
  | ({ type: 'grammar' } & Grammar)
  /** blanks는 절 전체 기준의 위치 */
  | { type: 'write'; verseId: string; blanks: number[]; distractors: string[] }
  /** 완독 레슨. 절마다 쓸 단어 하나. blank는 절 전체 기준의 위치 */
  | { type: 'complete'; words: { verseId: string; blank: number; distractors: string[] }[] }
  | { type: 'transfer'; lexemeId: number; isIdiom: boolean; tasks: TransferTask[] };

interface Grammar {
  verseId: string;
  pattern: string;
  /** 문법이 쓰인 곳. 절 전체 기준이고 끝을 포함한다. */
  phrase: { tokenStart: number; tokenEnd: number };
  explanationKo: string;
  pointsKo: string[];
  promptKo: string;
  question: string;
  choices: string[];
  answerIndex: number;
  noteKo: string;
}

interface WarmupCard {
  lexemeId: number;
  mode: 'audio_to_meaning' | 'audio_to_word' | 'find_in_verse';
  /** 한국어 뜻 보기. 복습은 늘 이것을 쓴다. */
  choices: string[];
  /** 듣고 단어 고르기의 영어 보기. 다른 유형이면 빈 배열. 정답 번호는 뜻 보기와 같다. */
  wordChoices: string[];
  answerIndex: number;
}

interface TranslateTask {
  verseId: string;
  blocks: string[];
  distractors: string[];
  acceptedOrders: number[][];
  koChunks: KoreanChunk[];
}

type TransferTask =
  | { mode: 'situation'; choices: string[]; answerIndex: number }
  | { mode: 'usage'; choices: string[]; answerIndex: number; noteKo: string }
  | { mode: 'cloze'; text: string; answerTokens: string[] }
  | { mode: 'speak' };

/** 기대한 형식이 아니면 어느 항목이 문제인지 알려주는 읽기 도구 */
class Reader {
  private readonly value: Record<string, unknown>;

  constructor(value: unknown, private readonly path: string) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`${path}: 객체가 아님`);
    }
    this.value = value as Record<string, unknown>;
  }

  private read<T>(key: string, isValid: (value: unknown) => boolean): T {
    const value = this.value[key];
    if (!isValid(value)) throw new Error(`${this.path}.${key}: 값이 잘못됨 (${JSON.stringify(value)})`);
    return value as T;
  }

  string = (key: string) => this.read<string>(key, (v) => typeof v === 'string');
  integer = (key: string) => this.read<number>(key, Number.isInteger);
  boolean = (key: string) => this.read<boolean>(key, (v) => typeof v === 'boolean');
  strings = (key: string) =>
    this.read<string[]>(key, (v) => Array.isArray(v) && v.every((item) => typeof item === 'string'));
  integers = (key: string) => this.read<number[]>(key, (v) => Array.isArray(v) && v.every(Number.isInteger));
  /** 숫자 배열의 배열 */
  orders = (key: string) =>
    this.read<number[][]>(key, (v) => Array.isArray(v) && v.every((row) => Array.isArray(row) && row.every(Number.isInteger)));
  has = (key: string) => this.value[key] !== undefined;
  object = (key: string) => new Reader(this.value[key], `${this.path}.${key}`);
  objects = (key: string) =>
    this.read<unknown[]>(key, Array.isArray).map((item, i) => new Reader(item, `${this.path}.${key}[${i}]`));

  /** 보기와 정답 번호. 정답이 보기 안에 있어야 한다. */
  choices(key: string): { choices: string[]; answerIndex: number } {
    const choices = this.strings(key);
    const answerIndex = this.integer('answer_index');
    if (choices[answerIndex] === undefined) throw new Error(`${this.path}: 정답 번호가 보기 범위를 벗어남`);
    return { choices, answerIndex };
  }
}

const parseRange = (range: Reader) => ({
  tokenStart: range.integer('token_start'),
  tokenEnd: range.integer('token_end'),
});

function parseCard(card: Reader): WarmupCard {
  const mode = card.string('mode');
  if (mode !== 'audio_to_meaning' && mode !== 'audio_to_word' && mode !== 'find_in_verse') {
    throw new Error(`warmup: 알 수 없는 카드 유형 "${mode}"`);
  }
  return {
    lexemeId: card.integer('lexeme_id'),
    mode,
    ...card.choices('choices_ko'),
    wordChoices: mode === 'audio_to_word' ? card.choices('choices_en').choices : [],
  };
}

function parseTranslateTask(task: Reader): TranslateTask {
  const mode = task.string('mode');
  if (mode !== 'translate_ko') throw new Error(`assemble: 알 수 없는 문제 유형 "${mode}"`);
  return {
    verseId: task.string('verse_id'),
    blocks: task.strings('blocks'),
    distractors: task.strings('distractors'),
    acceptedOrders: task.has('accepted_orders') ? task.orders('accepted_orders') : [],
    koChunks: task.objects('ko_chunks').map((chunk) => ({
      lexemeId: chunk.integer('lexeme_id'),
      tokenStart: chunk.integer('block_start'),
      tokenEnd: chunk.integer('block_end'),
    })),
  };
}

function parseTransferTask(task: Reader): TransferTask {
  const mode = task.string('mode');
  switch (mode) {
    case 'situation':
      return { mode, ...task.choices('choices_ko') };
    case 'usage':
      return { mode, ...task.choices('choices'), noteKo: task.string('note_ko') };
    case 'cloze':
      return { mode, text: task.string('text_with_blank'), answerTokens: task.strings('answer_tokens') };
    case 'speak':
      return { mode };
    default:
      throw new Error(`transfer: 알 수 없는 문제 유형 "${mode}"`);
  }
}

export function parseStep(type: string, payloadJson: string): Step {
  const payload = new Reader(JSON.parse(payloadJson), type);
  switch (type) {
    case 'decode':
      return {
        type,
        verseId: payload.string('verse_id'),
        minListens: payload.integer('min_listens'),
        phrases: payload.has('phrases')
          ? payload.objects('phrases').map(parseRange)
          : [],
      };
    case 'warmup':
      return {
        type,
        part: payload.has('part') ? payload.integer('part') : null,
        canSkip: payload.boolean('allow_skip_known'),
        cards: payload.objects('cards').map(parseCard),
      };
    case 'assemble':
      return { type, part: payload.integer('part'), tasks: payload.objects('tasks').map(parseTranslateTask) };
    case 'recall':
      return { type, verseId: payload.string('verse_id') };
    case 'grammar':
      return {
        type,
        verseId: payload.string('verse_id'),
        pattern: payload.string('pattern'),
        phrase: parseRange(payload.object('phrase')),
        explanationKo: payload.string('explanation_ko'),
        pointsKo: payload.has('points_ko') ? payload.strings('points_ko') : [],
        promptKo: payload.string('prompt_ko'),
        question: payload.string('question'),
        ...payload.choices('choices'),
        noteKo: payload.string('note_ko'),
      };
    case 'write':
      return {
        type,
        verseId: payload.string('verse_id'),
        blanks: payload.integers('blanks'),
        distractors: payload.strings('distractors'),
      };
    case 'complete':
      return {
        type,
        words: payload.objects('words').map((word) => ({
          verseId: word.string('verse_id'),
          blank: word.integer('blank'),
          distractors: word.strings('distractors'),
        })),
      };
    case 'transfer':
      return {
        type,
        lexemeId: payload.integer('target_lexeme_id'),
        isIdiom: payload.has('idiom') && payload.boolean('idiom'),
        tasks: payload.objects('tasks').map(parseTransferTask),
      };
    default:
      throw new Error(`알 수 없는 단계 "${type}"`);
  }
}
