import type { KoreanChunk } from './types';

/**
 * lesson_step.payload_json의 형식. DB에는 JSON 문자열로 들어 있어 컴파일러가 검사할 수 없으므로
 * 불러올 때 확인한다.
 */
export type Step =
  | { type: 'warmup'; canSkip: boolean; cards: WarmupCard[] }
  | { type: 'decode'; verseId: string; minListens: number }
  | { type: 'assemble'; tasks: AssembleTask[] }
  | { type: 'transfer'; lexemeId: number; isIdiom: boolean; text: string; answerTokens: string[] };

interface WarmupCard {
  lexemeId: number;
  choices: string[];
  answerIndex: number;
}

type AssembleTask =
  | {
      mode: 'translate_ko';
      verseId: string;
      blocks: string[];
      distractors: string[];
      acceptedOrders: number[][];
      koChunks: KoreanChunk[];
    }
  | { mode: 'word_bank'; verseId: string; distractors: string[] }
  | { mode: 'cloze'; lexemeId: number; text: string; choices: string[]; answerIndex: number };

/** 콘텐츠에는 있지만 아직 화면이 없는 문제. M5c-2에서 화면을 만들 때까지 건너뛴다. */
const UPCOMING_TASKS = ['listen_build'];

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

export function parseStep(type: string, payloadJson: string): Step {
  const payload = new Reader(JSON.parse(payloadJson), type);
  switch (type) {
    case 'warmup':
      return {
        type,
        canSkip: payload.boolean('allow_skip_known'),
        cards: payload.objects('cards').map((card) => ({
          lexemeId: card.integer('lexeme_id'),
          ...card.choices('choices_ko'),
        })),
      };
    case 'decode':
      return {
        type,
        verseId: payload.string('verse_id'),
        minListens: payload.integer('min_listens'),
      };
    case 'assemble':
      return {
        type,
        tasks: payload.objects('tasks').flatMap((task): AssembleTask[] => {
          const mode = task.string('mode');
          if (UPCOMING_TASKS.includes(mode)) return [];
          if (mode === 'translate_ko') {
            return [
              {
                mode,
                verseId: task.string('verse_id'),
                blocks: task.strings('blocks'),
                distractors: task.strings('distractors'),
                acceptedOrders: task.has('accepted_orders') ? task.orders('accepted_orders') : [],
                koChunks: task.objects('ko_chunks').map((chunk) => ({
                  lexemeId: chunk.integer('lexeme_id'),
                  tokenStart: chunk.integer('block_start'),
                  tokenEnd: chunk.integer('block_end'),
                })),
              },
            ];
          }
          if (mode === 'word_bank') {
            return [{ mode, verseId: task.string('verse_id'), distractors: task.strings('distractors') }];
          }
          if (mode === 'cloze') {
            return [
              {
                mode,
                lexemeId: task.integer('target_lexeme_id'),
                text: task.string('text_with_blank'),
                ...task.choices('choices'),
              },
            ];
          }
          throw new Error(`assemble: 알 수 없는 문제 유형 "${mode}"`);
        }),
      };
    case 'transfer': {
      const check = payload.object('check');
      return {
        type,
        lexemeId: payload.integer('target_lexeme_id'),
        isIdiom: payload.has('idiom') && payload.boolean('idiom'),
        text: check.string('text_with_blank'),
        answerTokens: check.strings('answer_tokens'),
      };
    }
    default:
      throw new Error(`알 수 없는 단계 "${type}"`);
  }
}
