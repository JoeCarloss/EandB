import type { LessonSource, PathEntry, TokenRange, Verse } from './types.ts';

/** 레슨이 배우는 범위. 적지 않으면 절 전체다. */
export const rangeOf = (verse: Verse): TokenRange =>
  verse.range ?? { token_start: 0, token_end: verse.tokens.length - 1 };

export const isInside = (outer: TokenRange, { token_start: start, token_end: end }: TokenRange) =>
  start >= outer.token_start && end <= outer.token_end;

/** 장의 마지막에 전체를 다시 읽는 완독 레슨인가 */
export const isCompletion = ({ steps }: LessonSource) => steps.some((step) => step.type === 'complete');

/** 장 레슨이 속한 장. 짧은 말씀 레슨이면 undefined */
export const chapterOf = ({ lesson }: LessonSource, paths: PathEntry[]) =>
  paths.find((path) => path.id === lesson.path_id)?.chapter;
