import type { LessonPage } from './types';

/** 레슨의 진행 상태. 지난 구절이나 이어 읽기(있으면) → 레슨 원본의 단계 → 틀린 문제 다시 풀기 → 오늘의 말씀 순서로 나온다. */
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

/** 화면이 속한 단계. 레슨 원본의 단계와 앱이 덧붙이는 네 가지가 있다. */
export type LessonStep =
  | 'past_verse' | 'reread' | 'decode' | 'warmup' | 'grammar' | 'assemble' | 'write' | 'recall' | 'transfer'
  | 'retry' | 'today_verse';

const STEP_OF: Record<LessonPage['kind'], LessonStep> = {
  past_verse: 'past_verse',
  reread: 'reread',
  decode: 'decode',
  phrases: 'decode',
  warmup: 'warmup',
  warmup_word: 'warmup',
  find_in_verse: 'warmup',
  grammar_note: 'grammar',
  grammar: 'grammar',
  translate_ko: 'assemble',
  write: 'write',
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

/** 마친 토막의 번역. 토막 번호(1부터)로 찾는다. 틀린 토막은 없다. */
export type PartTranslations = Record<number, string>;

/** 중간에 나갔을 때 남겨 둔 것. 토막은 번역 문제에 답하면 마친 것이다. */
export interface SavedProgress {
  partsDone: number;
  translations: PartTranslations;
  /** 처음 답의 결과. 이어 해도 점수가 같아야 한다. */
  results: boolean[];
  /** 다시 풀 문제의 이름. keyOf 참고 */
  retries: string[];
}

/** 이어 할 자리 */
export interface ResumePoint {
  saved: SavedProgress;
  /** 처음 보여줄 화면의 위치 */
  start: number;
  retries: LessonPage[];
}

/** 채점하는 문제의 이름. 화면의 내용은 콘텐츠에 있으므로 이름만 저장한다. */
export function keyOf(page: LessonPage): string | null {
  if (page.kind === 'translate_ko') return `translate_ko ${page.part}`;
  // 문법과 쓰기는 레슨마다 하나뿐이다.
  if (page.kind === 'grammar' || page.kind === 'write') return page.kind;
  return 'lexemeId' in page ? `${page.kind} ${page.lexemeId}` : null;
}

/** 저장한 자리를 지금의 레슨에서 찾는다. 토막이나 문제가 달라져 맞지 않으면 null이고, 처음부터 한다. */
export function findResumePoint(pages: LessonPage[], saved: SavedProgress): ResumePoint | null {
  const last = pages.findIndex((page) => page.kind === 'translate_ko' && page.part === saved.partsDone);
  if (last < 0) return null;
  const passed = pages.slice(0, last + 1);
  const retries = saved.retries.flatMap((key) => passed.filter((page) => keyOf(page) === key).slice(0, 1));
  if (retries.length < saved.retries.length) return null;
  return { saved, start: last + 1, retries: retries.map(withoutSkip) };
}

/** 이어 할 때는 지난 구절이나 이어 읽기를 붙이지 않은 pages를 넘긴다. 위치가 그것을 기준으로 정해졌기 때문이다. */
export function startFlow(pages: LessonPage[], finale: LessonPage, resume: ResumePoint | null = null): LessonFlow {
  const done = resume?.start ?? 0;
  const [page, ...rest] = pages.slice(done);
  if (!page) throw new Error('레슨에 화면이 없음');
  return { page, isRetry: false, done, rest, retries: resume?.retries ?? [], finale };
}

/** 다시 풀 때는 이미 틀린 표현이므로 "이미 알아요"로 넘길 수 없다. */
const withoutSkip = (page: LessonPage): LessonPage => ('canSkip' in page ? { ...page, canSkip: false } : page);

/** 지금 문제를 틀렸다. 다시 풀 문제의 맨 뒤에 넣는다. */
export const markWrong = (flow: LessonFlow): LessonFlow => ({
  ...flow,
  retries: [...flow.retries, withoutSkip(flow.page)],
});

/** 토막의 번역을 이어 절마다의 번역을 만든다. 맞히지 못한 토막은 모범 번역을 넣는다. */
export function joinTranslations(pages: LessonPage[], translations: PartTranslations): Record<string, string> {
  const verses: Record<string, string> = {};
  for (const page of pages) {
    if (page.kind !== 'translate_ko') continue;
    const text = translations[page.part] ?? page.excerptKo;
    verses[page.verseId] = verses[page.verseId] ? `${verses[page.verseId]} ${text}` : text;
  }
  return verses;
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
