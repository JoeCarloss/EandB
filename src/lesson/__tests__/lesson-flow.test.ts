import { advance, flowProgress, markWrong, pagesFor, startFlow, stepOf, type LessonFlow } from '../lesson-flow';
import type { LessonPage } from '../types';

const warmup = (lexemeId: number): LessonPage => ({
  kind: 'warmup', lexemeId, lemma: `${lexemeId}`, speechText: '', register: 'everyday', choices: ['a'], answerIndex: 0, canSkip: true,
});
const finale: LessonPage = { kind: 'today_verse', verses: [] };

/** 화면을 끝까지 넘긴다. wrong(이름, 몇 번째로 나왔는지)이 true이면 틀린 것으로 한다. */
function play(wrong: (name: string, attempt: number) => boolean) {
  const seen: string[] = [];
  const bars: number[] = [];
  const attempts = new Map<string, number>();
  let flow: LessonFlow | null = startFlow([warmup(1), warmup(2), warmup(3)], finale);
  while (flow && seen.length < 20) {
    const name: string = flow.page.kind === 'warmup' ? `${flow.page.lexemeId}` : '말씀';
    const attempt = (attempts.get(name) ?? 0) + 1;
    attempts.set(name, attempt);
    seen.push(flow.isRetry ? `다시 ${name}` : name);
    const { current, total } = flowProgress(flow);
    bars.push(current / total);
    if (wrong(name, attempt)) flow = markWrong(flow);
    flow = advance(flow);
  }
  return { seen, bars };
}

test('모두 맞히면 다시 풀기 없이 오늘의 말씀으로 끝난다', () => {
  expect(play(() => false).seen).toEqual(['1', '2', '3', '말씀']);
});

test('틀린 문제는 다섯 단계가 끝난 뒤 맞힐 때까지 다시 나온다', () => {
  const { seen } = play((name, attempt) => (name === '1' && attempt < 3) || (name === '3' && attempt < 2));
  expect(seen).toEqual(['1', '2', '3', '다시 1', '다시 3', '다시 1', '말씀']);
});

test('진행 바는 틀려도 뒤로 가지 않고 마지막에 가득 찬다', () => {
  const { bars } = play((name, attempt) => name !== '말씀' && attempt < 3);
  expect(bars).toEqual([...bars].sort((a, b) => a - b));
  expect(bars.at(-1)).toBe(1);
});

test('다시 풀 때는 "이미 알아요"로 넘길 수 없다', () => {
  const retry = advance(markWrong(startFlow([warmup(1)], finale)))!;
  expect(retry).toMatchObject({ isRetry: true, page: { canSkip: false } });
});

test('"소리 없이 학습"이면 소리 내어 말하기를 내지 않는다', () => {
  const speak: LessonPage = { kind: 'speak', text: 'a' };
  expect(pagesFor([warmup(1), speak], true)).toEqual([warmup(1)]);
  expect(pagesFor([warmup(1), speak], false)).toEqual([warmup(1), speak]);
});

test('화면이 속한 단계를 알려주고, 다시 풀 때는 retry다', () => {
  const flow = startFlow([warmup(1)], finale);
  expect(stepOf(flow)).toBe('warmup');
  const retry = advance(markWrong(flow))!;
  expect(stepOf(retry)).toBe('retry');
  expect(stepOf(advance(retry)!)).toBe('today_verse');
});

test('같은 상태에서 두 번 넘겨도 한 화면만 넘어간다', () => {
  const flow = startFlow([warmup(1), warmup(2)], finale);
  expect(advance(flow)).toEqual(advance(flow));
});
