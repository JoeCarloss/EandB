import type { LessonPage } from './types';

/** 레슨의 진행 상태. 지난 구절(있으면) → 다섯 단계 → 틀린 문제 다시 풀기 → 오늘의 말씀 순서로 나온다. */
export interface LessonFlow {
  page: LessonPage;
  /** 다시 푸는 문제이면 점수와 복습에 반영하지 않는다. */
  isRetry: boolean;
  /** 지나온 화면 수 */
  done: number;
  rest: LessonPage[];
  retries: LessonPage[];
  finale: LessonPage | null;
}

/** 화면이 속한 단계. 레슨 원본의 다섯 단계와 앱이 덧붙이는 세 가지가 있다. */
export type LessonStep =
  | 'past_verse' | 'decode' | 'warmup' | 'assemble' | 'recall' | 'transfer' | 'retry' | 'today_verse';

const STEP_OF: Record<LessonPage['kind'], LessonStep> = {
  past_verse: 'past_verse',
  decode: 'decode',
  phrases: 'decode',
  warmup: 'warmup',
  warmup_word: 'warmup',
  find_in_verse: 'warmup',
  translate_ko: 'assemble',
  recall: 'recall',
  example: 'transfer',
  situation: 'transfer',
  usage: 'transfer',
  transfer_check: 'transfer',
  speak: 'transfer',
  today_verse: 'today_verse',
};

export const stepOf = ({ page, isRetry }: Pick<LessonFlow, 'page' | 'isRetry'>): LessonStep =>
  isRetry ? 'retry' : STEP_OF[page.kind];

/** "소리 없이 학습"이면 소리 내어 말하기를 뺀다. */
export const pagesFor = (pages: LessonPage[], silentMode: boolean): LessonPage[] =>
  silentMode ? pages.filter((page) => page.kind !== 'speak') : pages;

export function startFlow(pages: LessonPage[], finale: LessonPage): LessonFlow {
  const [page, ...rest] = pages;
  if (!page) throw new Error('레슨에 화면이 없음');
  return { page, isRetry: false, done: 0, rest, retries: [], finale };
}

/** 지금 문제를 틀렸다. 다시 풀 문제의 맨 뒤에 넣는다. */
export function markWrong(flow: LessonFlow): LessonFlow {
  // 다시 풀 때는 이미 틀린 표현이므로 "이미 알아요"로 넘길 수 없다.
  const page = 'canSkip' in flow.page ? { ...flow.page, canSkip: false } : flow.page;
  return { ...flow, retries: [...flow.retries, page] };
}

/** 다음 화면. 모두 마쳤으면 null */
export function advance(flow: LessonFlow): LessonFlow | null {
  const { rest, retries, finale } = flow;
  const done = flow.done + 1;
  if (rest.length > 0) return { ...flow, page: rest[0]!, rest: rest.slice(1), done };
  if (retries.length > 0) return { ...flow, page: retries[0]!, isRetry: true, retries: retries.slice(1), done };
  if (finale) return { ...flow, page: finale, isRetry: false, finale: null, done };
  return null;
}

/** 진행 바의 값. 틀리면 남은 화면이 늘지만 바가 뒤로 가지는 않는다. */
export function flowProgress({ done, rest, retries, finale }: LessonFlow): { current: number; total: number } {
  const current = done + 1;
  return { current, total: current + rest.length + retries.length + (finale ? 1 : 0) };
}
