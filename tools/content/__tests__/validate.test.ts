/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { validateApproval } from '../approval.ts';
import { buildGraph, pickWrongWords } from '../lexeme-graph.ts';
import { approve, sourceTextsFrom } from '../test-support/content-fixtures.ts';
import type { LessonSource, Step, TransferTask } from '../types.ts';
import { tokenize, validateLessons, type Reference } from '../validate.ts';

const CONTENT = join(__dirname, '../../../content');
const read = <T>(path: string): T => JSON.parse(readFileSync(join(CONTENT, path), 'utf8')) as T;
const genesis = () => read<LessonSource>('lessons/gen-001-01.json');
const matthew = () => read<LessonSource>('lessons/matt-005-13.json');
const PSALM = [1, 2, 3, 4, 5, 6, 7, 8].map((number) => `ps-023-0${number}`);
const psalm = () => PSALM.map((id) => read<LessonSource>(`lessons/${id}.json`));
const paths = read<Reference['paths']>('paths.json');
const reference: Reference = {
  meta: read('meta.json'),
  // 장은 레슨이 모두 있어야 하므로 따로 검사한다.
  paths: paths.filter((path) => !path.chapter),
  sourceTexts: sourceTextsFrom(CONTENT),
};

type PayloadOf<T extends Step['type']> = Extract<Step, { type: T }>['payload'];
const payload = <T extends Step['type']>(lesson: LessonSource, type: T) =>
  lesson.steps.find((step) => step.type === type)!.payload as PayloadOf<T>;
const part = (lesson: LessonSource, index = 0) => lesson.verses[0]!.parts[index]!;
const glosses = (lesson: LessonSource) => lesson.verses[0]!.glosses;
const cards = (lesson: LessonSource) => payload(lesson, 'warmup').cards;
const translation = (lesson: LessonSource) => payload(lesson, 'assemble').tasks[0]!;
const phrases = (lesson: LessonSource) => payload(lesson, 'decode').phrases!;
const transfer = <M extends TransferTask['mode']>(lesson: LessonSource, mode: M) =>
  payload(lesson, 'transfer').tasks.find((item) => item.mode === mode) as Extract<TransferTask, { mode: M }>;
const addSynonym = (lesson: LessonSource, from: string, lemma: string, meaning: string) => {
  lesson.lexemes.push({ lemma, kind: 'word', ko_meaning: meaning });
  lesson.relations.push({ from, to: lemma, type: 'synonym' });
};

type Break = (lesson: LessonSource) => void;
const errorsAfter = (load: () => LessonSource, breakIt: Break) => {
  const lesson = load();
  breakIt(lesson);
  return validateLessons([lesson], reference);
};
/** 장의 레슨 전부 중 number번째(1부터)를 고친 뒤의 오류 */
const psalmErrorsAfter = (number: number, breakIt: Break) => {
  const lessons = psalm();
  breakIt(lessons[number - 1]!);
  return validateLessons(lessons, { ...reference, paths });
};

test('모든 레슨에 오류가 없다', () => {
  expect(validateLessons([genesis(), matthew()], reference)).toEqual([]);
  expect(validateLessons([genesis(), matthew(), ...psalm()], { ...reference, paths })).toEqual([]);
});

describe('장 레슨', () => {
  const grammar = (lesson: LessonSource) => payload(lesson, 'grammar');
  const write = (lesson: LessonSource) => payload(lesson, 'write');
  const verse = (lesson: LessonSource) => lesson.verses[0]!;
  const words = (lesson: LessonSource) => payload(lesson, 'complete').words;

  test.each<[string, number, Break, RegExp]>([
    // 장의 구성
    ['번역본이 다름', 2, (l) => { verse(l).translation_id = 'engwebp'; }, /장의 번역본 "engbsb"과 다름/],
    ['순서가 바뀜', 2, (l) => { l.lesson.seq = 9; }, /Ps\.23\.3의 0번 단어에서 시작함 \(Ps\.23\.2의 0번/],
    ['나눈 범위가 겹침', 5, (l) => { verse(l).range!.token_start = 21; }, /Ps\.23\.4의 21번 단어에서 시작함 \(Ps\.23\.4의 22번/],
    ['나눈 범위 사이가 빔', 4, (l) => { verse(l).range!.token_end = 20; }, /Ps\.23\.4의 22번 단어에서 시작함 \(Ps\.23\.4의 21번/],
    ['범위가 절을 벗어남', 5, (l) => { verse(l).range!.token_end = 30; }, /배우는 범위 22~30가 잘못됨/],
    ['토막이 범위에 못 미침', 4, (l) => { part(l, 1).token_end = 20; }, /토막이 절의 끝 21에 맞지 않음/],
    ['토막이 범위의 앞에서 시작함', 5, (l) => { part(l).token_start = 21; }, /앞과 이어지지 않음 \(22부터/],
    ['범위 안에 뜻이 없는 단어가 있음', 4, (l) => { glosses(l).pop(); }, /뜻을 볼 수 없는 단어가 있음: me\(21\)/],
    ['덩어리가 범위에서 시작하지 않음', 5, (l) => { phrases(l).shift(); }, /덩어리 24~26가 앞과 이어지지 않음 \(22부터/],
    // 단계
    ['쓰기가 없음', 1, (l) => { l.steps.pop(); }, /장 레슨의 단계가 decode, warmup, grammar, assemble 1, assemble 2, write 순서가 아님/],
    ['문법이 둘임', 1, (l) => { l.steps.splice(2, 0, l.steps[2]!); }, /순서가 아님/],
    ['warmup을 토막으로 나눔', 1, (l) => { payload(l, 'warmup').part = 1; }, /순서가 아님/],
    ['카드의 표현이 범위 밖', 5, (l) => { l.chunks.shift(); }, /카드 "rod": 배우는 토막에 이 표현의 청크가 없음/],
    // 문법
    ['문법 설명이 없음', 1, (l) => { grammar(l).explanation_ko = ' '; }, /문법: explanation_ko가 비어 있음/],
    ['예로 든 말이 범위 밖', 5, (l) => { grammar(l).phrase.token_start = 20; }, /예로 든 말이 배우는 범위 안에 있지 않음/],
    ['문법 문제의 오답이 1개', 1, (l) => { grammar(l).choices.pop(); }, /문법 문제: 오답 보기가 1개/],
    ['문법 문제의 보기가 겹침', 2, (l) => { grammar(l).choices[1] = 'Stay'; }, /문법 문제: 보기가 겹침/],
    // 쓰기
    ['빈칸이 1개', 1, (l) => { write(l).blanks.pop(); }, /빈칸이 1개임/],
    ['빈칸이 범위 밖', 5, (l) => { write(l).blanks[0] = 21; }, /빈칸이 배우는 범위 안에 있지 않음/],
    ['빈칸의 순서가 바뀜', 1, (l) => { write(l).blanks.reverse(); }, /빈칸이 본문의 순서가 아님/],
    ['오답 단어가 1개', 1, (l) => { write(l).distractors.pop(); }, /오답 단어가 1개임/],
    ['오답 단어가 답과 같음', 1, (l) => { write(l).distractors[0] = 'Shepherd'; }, /고르기에 나올 단어가 겹침/],
  ])('%s', (_, number, breakIt, expected) => {
    expect(psalmErrorsAfter(number, breakIt).join('\n')).toMatch(expected);
  });

  test('앞이나 중간의 레슨이 없으면 실패한다', () => {
    const without = (number: number) =>
      validateLessons(psalm().filter((lesson) => lesson.lesson.seq !== number), { ...reference, paths }).join('\n');
    expect(without(1)).toMatch(/ps-023-02: Ps\.23\.2의 0번 단어에서 시작함 \(Ps\.23\.1의 0번/);
    expect(without(5)).toMatch(/ps-023-06: Ps\.23\.5의 0번 단어에서 시작함 \(Ps\.23\.4의 22번/);
  });

  test('마지막 절까지 배우지 않으면 실패한다', () => {
    const lessons = psalm().filter(({ lesson }) => lesson.seq !== 7);
    expect(validateLessons(lessons, { ...reference, paths })).toContain(
      '장 "ps-023": Ps.23.6의 0번 단어부터 배우는 레슨이 없음',
    );
  });

  test.each<[string, Break, RegExp]>([
    ['한 절의 단어가 없음', (l) => { words(l).pop(); }, /ps-023-08: 쓸 단어가 절마다 하나가 아님/],
    ['한 절에 단어가 둘', (l) => { words(l).push(words(l)[5]!); }, /쓸 단어가 절마다 하나가 아님/],
    ['절의 순서가 바뀜', (l) => { words(l).reverse(); }, /쓸 단어가 절마다 하나가 아님/],
    ['장에 없는 절', (l) => { words(l)[5]!.verse_id = 'Ps.23.7'; }, /쓸 단어가 절마다 하나가 아님/],
    ['빈칸이 절 밖', (l) => { words(l)[0]!.blank = 9; }, /Ps\.23\.1: 빈칸 9이 절 안에 있지 않음/],
    ['오답 단어가 1개', (l) => { words(l)[0]!.distractors.pop(); }, /Ps\.23\.1: 오답 단어가 1개임/],
    ['오답 단어가 답과 같음', (l) => { words(l)[0]!.distractors[0] = 'Shepherd'; }, /Ps\.23\.1: 고르기에 나올 단어가 겹침/],
    ['다른 단계가 있음', (l) => { l.steps.push({ type: 'recall', payload: { verse_id: 'Ps.23.1' } }); }, /단계는 complete 하나여야 함/],
    ['구절을 다시 적음', (l) => { l.verses.push(psalm()[0]!.verses[0]!); }, /비워 두어야 함/],
    ['마지막 레슨이 아님', (l) => { l.lesson.seq = 0; }, /완독 레슨이 마지막에 하나 있어야 함 \(현재 1개\)/],
  ])('완독 레슨: %s', (_, breakIt, expected) => {
    expect(psalmErrorsAfter(8, breakIt).join('\n')).toMatch(expected);
  });

  test('장에 완독 레슨이 없거나, 짧은 말씀에 완독 단계가 있으면 실패한다', () => {
    expect(validateLessons(psalm().slice(0, 7), { ...reference, paths })).toEqual([
      '장 "ps-023": 완독 레슨이 마지막에 하나 있어야 함 (현재 0개)',
    ]);
    expect(errorsAfter(genesis, (l) => { l.steps = psalm()[7]!.steps; }).join()).toMatch(/장 레슨에만 쓸 수 있음/);
  });

  test('짧은 말씀 레슨은 절을 나누거나 장 레슨의 단계를 쓸 수 없다', () => {
    expect(errorsAfter(genesis, (l) => { verse(l).range = { token_start: 0, token_end: 9 }; }).join()).toMatch(/절을 나눌 수 없음/);
    expect(errorsAfter(genesis, (l) => { l.steps.push(psalm()[0]!.steps.at(-1)!); }).join()).toMatch(/순서가 아님/);
  });
});

test.each<[string, Break, RegExp]>([
  ['토큰 범위가 문장을 벗어남', (l) => { l.chunks[3]!.token_end = 10; }, /토큰 범위 8~10/],
  ['토큰 범위가 음수', (l) => { l.chunks[0]!.token_start = -1; }, /토큰 범위 -1~2/],
  ['토큰 범위의 시작이 끝보다 큼', (l) => { l.chunks[0]!.token_start = 3; }, /토큰 범위 3~2/],
  ['surface가 토큰과 다름', (l) => { l.chunks[1]!.surface = 'create'; }, /"create"가 해당 위치의 토큰 "created"와 다름/],
  ['청크의 lemma가 없음', (l) => { l.chunks[1]!.lemma = 'creat'; }, /lemma "creat"/],
  ['관계의 lemma가 없음', (l) => { l.relations[0]!.to = 'sky'; }, /lemma "sky"/],
  ['예문의 lemma가 없음', (l) => { l.usage_examples.push({ ...l.usage_examples[0]!, lemma: 'begin' }); }, /lemma "begin"/],
  ['transfer 표현이 성경 전용', (l) => { l.lexemes[0]!.register = 'biblical'; }, /성경 전용/],
  ['transfer 표현에 예문이 없음', (l) => { l.usage_examples = []; }, /예문이 없음/],
  ['warmup 카드의 lemma가 없음', (l) => { cards(l)[0]!.lemma = 'x'; }, /lemma "x"/],
  ['warmup 카드가 1개', (l) => { cards(l).splice(1); }, /카드가 1개/],
  ['warmup 카드가 9개', (l) => { cards(l).push(...cards(l), cards(l)[0]!); }, /카드가 9개/],
  ['같은 표현의 카드가 두 번 나옴', (l) => { cards(l).push(cards(l)[0]!); }, /카드가 두 번 나옴/],
  ['핵심 표현에 warmup 카드가 없음', (l) => { cards(l).splice(3); }, /"earth"에 복습에 쓸 warmup 카드가 없음/],
  ['스텝이 없는 구절을 참조', (l) => { payload(l, 'decode').verse_id = 'Gen.1.2'; }, /구절 "Gen.1.2"/],
  // 본문
  ['영어 본문의 한 글자가 다름', (l) => { l.verses[0]!.text = l.verses[0]!.text.replace('God', 'god'); }, /engwebp 본문이 원본과 다름/],
  ['영어 본문의 쉼표가 빠짐', (l) => { l.verses[0]!.text = l.verses[0]!.text.replace(',', ''); }, /engwebp 본문이 원본과 다름/],
  ['개역한글 본문의 한 글자가 다름', (l) => { l.verses[0]!.krv = '태초에 하나님이 천지를 창조하시니다'; }, /korrv 본문이 원본과 다름/],
  ['원본에 없는 절', (l) => { l.verses[0]!.verse_id = 'Gen.1.99'; }, /원본에 이 절이 없음/],
  ['쓸 수 없는 영어 번역본', (l) => { l.verses[0]!.translation_id = 'engkjv'; }, /"engkjv"을 쓸 수 없음/],
  ['tokens가 본문과 다름', (l) => { l.verses[0]!.tokens[3] = 'god'; }, /tokens가 본문의 단어와 다름/],
  ['구절이 둘임', (l) => { l.verses.push(l.verses[0]!); }, /구절이 2개임/],
  // 토막과 단어의 뜻
  ['토막이 문장을 벗어남', (l) => { part(l).token_end = 10; }, /1번째 토막 0~10가 잘못됨/],
  ['토막이 없음', (l) => { l.verses[0]!.parts = []; }, /토막이 0개임/],
  ['토막이 4개', (l) => { l.verses[0]!.parts = [0, 1, 2, 3].map(() => part(l)); }, /토막이 4개임/],
  ['토막의 해석이 없음', (l) => { part(l).excerpt_ko = ' '; }, /excerpt_ko/],
  ['토막이 절의 처음부터 시작하지 않음', (l) => { part(l).token_start = 1; }, /1번째 토막이 앞과 이어지지 않음 \(0부터/],
  ['토막이 절의 끝에 못 미침', (l) => { part(l).token_end = 8; }, /토막이 절의 끝 9에 맞지 않음/],
  ['청크가 토막 밖', (l) => { part(l).token_end = 6; }, /청크 "the earth"가 한 토막 안에 있지 않음/],
  ['뜻이 없는 단어가 있음', (l) => { glosses(l).pop(); }, /뜻을 볼 수 없는 단어가 있음: and\(7\)/],
  ['단어 뜻의 범위가 잘못됨', (l) => { glosses(l)[1]!.token_end = 10; }, /단어 뜻의 범위 7~10/],
  ['단어 뜻이 청크와 겹침', (l) => { glosses(l)[1]!.token_end = 8; }, /단어 뜻 "and the"이 다른 뜻이나 청크와 겹침/],
  ['단어 뜻이 비어 있음', (l) => { glosses(l)[0]!.ko_meaning = ' '; }, /단어 "God"의 뜻이 비어 있음/],
  // 레슨 정보와 표현
  ['등급이 범위 밖', (l) => { l.lesson.level = 4; }, /등급 4/],
  ['예문의 등급이 범위 밖', (l) => { l.usage_examples[0]!.level = 0; }, /등급 0/],
  ['주제가 없음', (l) => { l.lesson.path_id = 'genesis-1'; }, /주제 "genesis-1"/],
  ['뜻에 꼬리표가 있음', (l) => { l.lexemes[2]!.ko_meaning = '하늘 (문어적 표현)'; }, /뜻 "하늘 \(문어적 표현\)"에 꼬리표/],
  ['~가 든 표현에 speech_text가 없음', (l) => { l.lexemes.push({ lemma: 'set ~ free', kind: 'chunk', ko_meaning: '놓아주다' }); }, /"set ~ free"에 소리로 읽을/],
  // 단계와 보기
  ['단계가 빠짐', (l) => { l.steps.pop(); }, /순서가 아님/],
  ['단계의 순서가 바뀜', (l) => { l.steps.reverse(); }, /순서가 아님/],
  ['단계가 두 번 나옴', (l) => { l.steps.push(l.steps[3]!); }, /순서가 아님/],
  ['없는 토막의 단계', (l) => { payload(l, 'assemble').part = 2; }, /순서가 아님/],
  ['오답 보기가 2개', (l) => { cards(l)[0]!.choices_ko.pop(); }, /카드 "in the beginning": 오답 보기가 2개/],
  ['보기가 겹침', (l) => { cards(l)[0]!.choices_ko[2] = '결국, 마침내'; }, /보기가 겹침/],
  ['정답이 뜻과 다름', (l) => { cards(l)[2]!.choices_ko[0] = '천국'; }, /정답 "천국"가 뜻 "하늘"과 다름/],
  ['정답이 0번이 아님', (l) => { cards(l)[0]!.answer_index = 1; }, /정답은 0번/],
  ['보기에 꼬리표가 있음', (l) => { cards(l)[2]!.choices_ko[1] = '바다 (일상)'; }, /보기 "바다 \(일상\)"에 꼬리표/],
  ['오답이 정답의 뜻 일부와 같음', (l) => { cards(l)[3]!.choices_ko[1] = '지구, 별'; }, /오답 "지구, 별"가 정답과 뜻이 같음/],
  ['오답이 동의어의 뜻과 같음', (l) => { addSynonym(l, 'create', 'make', '만들다'); cards(l)[1]!.choices_ko[1] = '만들다'; }, /오답 "만들다"가 정답과 뜻이 같음/],
  ['알 수 없는 카드 유형', (l) => { (cards(l)[0] as { mode: string }).mode = 'typing'; }, /알 수 없는 유형 "typing"/],
  ['없앤 문제 유형', (l) => { (translation(l) as { mode: string }).mode = 'word_bank'; }, /assemble: 쓸 수 없는 문제 유형 "word_bank"/],
  ['짝 맞추기', (l) => { Object.assign(payload(l, 'warmup'), { match: true }); }, /짝 맞추기\(match\)는 쓰지 않음/],
  // 끊어 읽기
  ['덩어리 사이가 빔', (l) => { phrases(l)[1]!.token_start = 4; }, /덩어리 4~4가 앞과 이어지지 않음/],
  ['덩어리가 겹침', (l) => { phrases(l)[1]!.token_start = 2; }, /덩어리 2~4가 앞과 이어지지 않음/],
  ['덩어리가 구간의 끝에 못 미침', (l) => { phrases(l).pop(); }, /덩어리가 절의 끝 9에 맞지 않음/],
  ['덩어리가 하나', (l) => { phrases(l).splice(0, 3, { token_start: 0, token_end: 9 }); }, /덩어리가 2개 이상/],
  // 표현 찾기
  ['카드의 표현이 토막에 없음', (l) => { l.chunks.splice(1, 1); }, /카드 "create": 배우는 토막에 이 표현의 청크가 없음/],
  ['찾을 표현과 뜻이 같은 표현이 토막에 있음', (l) => { l.relations.push({ from: 'create', to: 'earth', type: 'synonym' }); }, /뜻이 같은 "earth"가 있어 정답이 둘임/],
  // 써 보기
  ['문장의 오답이 1개', (l) => { transfer(l, 'usage').choices.pop(); }, /문장 고르기: 오답 보기가 1개/],
  ['문장의 정답이 0번이 아님', (l) => { transfer(l, 'usage').answer_index = 2; }, /문장 고르기: 정답은 0번/],
  ['문장이 어색한 이유가 없음', (l) => { transfer(l, 'usage').note_ko = ' '; }, /어색한 이유\(note_ko\)가 없음/],
  ['활동이 없음', (l) => { payload(l, 'transfer').tasks = []; }, /transfer 활동이 0개/],
  ['활동이 3개', (l) => { payload(l, 'transfer').tasks.push({ mode: 'speak' }); }, /transfer 활동이 3개/],
  ['말하기만 있음', (l) => { payload(l, 'transfer').tasks.shift(); }, /채점하는 문제가 없음/],
  ['같은 활동이 두 번 나옴', (l) => { payload(l, 'transfer').tasks[1] = transfer(l, 'usage'); }, /같은 활동이 두 번/],
  ['없는 활동', (l) => { (transfer(l, 'speak') as { mode: string }).mode = 'typing'; }, /transfer: 쓸 수 없는 문제 유형 "typing"/],
  // 한국어로 번역하기
  ['한국어로 번역하기가 없음', (l) => { payload(l, 'assemble').tasks.pop(); }, /한국어로 번역하기가 0개/],
  ['블록을 이으면 해석과 다름', (l) => { translation(l).blocks[4] = '지으셨다'; }, /토막의 해석 .*와 다름/],
  ['한국어 오답 블록이 없음', (l) => { translation(l).distractors = []; }, /한국어 오답 블록이 없음/],
  ['한국어 오답 블록이 정답과 같음', (l) => { translation(l).distractors.push('땅을.'); }, /오답 블록 "땅을."가 정답 블록과 같음/],
  ['한국어 오답 블록이 표현의 뜻과 같음', (l) => { translation(l).distractors.push('지구를'); }, /오답 블록 "지구를"가 토막의 표현과 뜻이 같음/],
  ['한국어 오답 블록이 단어 뜻과 같음', (l) => { glosses(l)[0]!.ko_meaning = '신'; translation(l).distractors.push('신은'); }, /오답 블록 "신은"가 토막의 표현과 뜻이 같음/],
  ['다른 어순에 블록이 빠짐', (l) => { translation(l).accepted_orders = [[1, 0, 2, 3]]; }, /accepted_orders \[1,0,2,3\]/],
  ['다른 어순에 블록이 두 번 나옴', (l) => { translation(l).accepted_orders = [[0, 0, 2, 3, 4]]; }, /accepted_orders/],
  ['ko_chunks의 범위가 잘못됨', (l) => { translation(l).ko_chunks[0]!.block_end = 5; }, /블록 범위 0~5/],
  ['ko_chunks가 핵심 표현이 아님', (l) => { translation(l).ko_chunks[0]!.lemma = 'the sky'; }, /"the sky"가 이 토막의 핵심 표현이 아님/],
])('%s', (_name, breakIt, message) => {
  expect(errorsAfter(genesis, breakIt)).toContainEqual(expect.stringMatching(message));
});

test.each<[string, Break, RegExp]>([
  ['영어 보기가 부족함', (l) => { cards(l)[1]!.choices_en = ['earth', 'ear']; }, /영어 보기: 오답 보기가 1개/],
  ['영어 보기의 정답이 표현과 다름', (l) => { cards(l)[1]!.choices_en![0] = 'the earth'; }, /정답이 표현과 다름/],
  ['영어 보기에 동의어가 있음', (l) => { addSynonym(l, 'earth', 'ground', '지면'); cards(l)[1]!.choices_en![1] = 'ground'; }, /영어 보기: "ground"/],
  ['상황의 오답이 1개', (l) => { transfer(l, 'situation').choices_ko.splice(2); }, /상황 고르기: 오답 보기가 1개/],
  ['상황의 정답이 0번이 아님', (l) => { transfer(l, 'situation').answer_index = 1; }, /상황 고르기: 정답은 0번/],
  ['상황이 겹침', (l) => { const { choices_ko: c } = transfer(l, 'situation'); c[2] = c[1]!; }, /상황 고르기: 보기가 겹침/],
  ['토막 사이가 빔', (l) => { part(l, 1).token_start = 8; }, /2번째 토막이 앞과 이어지지 않음 \(7부터/],
  ['토막이 겹침', (l) => { part(l, 1).token_start = 6; }, /2번째 토막이 앞과 이어지지 않음 \(7부터/],
  ['토막이 18단어를 넘음', (l) => { part(l, 1).token_end = 25; }, /2번째 토막이 19단어임/],
  ['단어 뜻이 토막의 경계를 넘음', (l) => { glosses(l)[0]!.token_start = 20; glosses(l)[0]!.token_end = 21; }, /단어 뜻 "again It"이 한 토막 안에 있지 않음/],
  ['끊어 읽기가 토막의 경계를 넘음', (l) => { phrases(l)[1]!.token_end = 7; phrases(l)[2]!.token_start = 8; }, /덩어리 2~7가 토막의 경계를 넘음/],
  ['카드를 다른 토막에서 배움', (l) => { cards(l).push(...(l.steps[3]!.payload as PayloadOf<'warmup'>).cards.splice(0, 1)); }, /카드 "lose": 배우는 토막에 이 표현의 청크가 없음/],
  ['토막의 번역이 빠짐', (l) => { l.steps.splice(4, 1); }, /순서가 아님/],
  ['토막의 순서가 바뀜', (l) => { [l.steps[2], l.steps[4]] = [l.steps[4]!, l.steps[2]!]; }, /순서가 아님/],
  ['다른 토막의 번역', (l) => { (l.steps[4]!.payload as PayloadOf<'assemble'>).tasks = payload(l, 'assemble').tasks; }, /토막의 해석 "하지만 .*와 다름/],
  ['써 보기가 세 번', (l) => { l.steps.push(l.steps.at(-1)!); }, /순서가 아님/],
  ['같은 표현을 두 번 써 봄', (l) => { l.steps[l.steps.length - 1] = l.steps.at(-2)!; }, /써 보기\(transfer\)에 같은 표현이 두 번/],
])('토막이 셋인 레슨: %s', (_name, breakIt, message) => {
  expect(errorsAfter(matthew, breakIt)).toContainEqual(expect.stringMatching(message));
});

test('카드로 배울 표현이 없는 토막은 warmup을 뺄 수 있다', () => {
  const withoutCards: Break = (l) => {
    l.steps.splice(3, 1);
    for (const chunk of l.chunks) if (['lose', 'savor'].includes(chunk.lemma)) chunk.is_core = false;
    (l.steps[3]!.payload as PayloadOf<'assemble'>).tasks[0]!.ko_chunks = [];
  };
  expect(errorsAfter(matthew, withoutCards)).toEqual([]);
});

test('같은 레슨 ID, 같은 순서, 다르게 정의한 표현을 찾는다', () => {
  const second = genesis();
  second.lexemes[1]!.ko_meaning = '다른 뜻';
  expect(validateLessons([genesis(), second], reference)).toEqual(
    expect.arrayContaining([
      '레슨 ID "gen-001-01"가 중복됨',
      '주제 안의 순서 "comfort-courage 1"이 중복됨',
      '표현 "create"의 내용이 레슨마다 다름',
    ]),
  );
});

test('다른 레슨에 정의된 표현을 참조할 수 있다', () => {
  const second = matthew();
  second.lexemes = second.lexemes.filter((lexeme) => lexeme.lemma !== 'earth');
  expect(validateLessons([genesis(), second], reference)).toEqual([]);
});

test('본문을 단어로 나눈다', () => {
  expect(tokenize('“Let there be light,” and—God’s one\'s')).toEqual(['Let', 'there', 'be', 'light', 'and', 'God’s', "one's"]);
});

test('영어 오답 보기를 고를 때 뜻이 겹치는 표현을 뺀다', () => {
  const graph = buildGraph([genesis(), matthew()]);
  expect(pickWrongWords('the heavens', graph)).toEqual(['in the beginning', 'no longer', 'good for']);
  expect(pickWrongWords('earth', graph)).toEqual(['create', 'salt', 'lose']);
});

describe('승인', () => {
  const approved = () => approve(matthew());

  test('승인한 레슨은 통과하고, 순서만 정리한 파일도 통과한다', () => {
    expect(validateApproval(approved())).toEqual([]);
    expect(validateApproval(JSON.parse(JSON.stringify(approved(), null, 4)))).toEqual([]);
  });

  test.each<[string, Break, RegExp]>([
    ['기록이 없음', (l) => { delete l.review; }, /최종 승인이 없음/],
    ['AI 검수만 함', (l) => { delete (l.review as { approval?: object }).approval; }, /최종 승인이 없음/],
    ['AI 검수를 안 함', (l) => { delete (l.review as { ai?: object }).ai; }, /AI 검수 기록이 없음/],
    ['승인 뒤 내용이 바뀜', (l) => { l.usage_examples[0]!.ko_gloss = '바뀐 해석'; }, /승인한 뒤 내용이 바뀜/],
    ['예문이 draft', (l) => { l.usage_examples[0]!.status = 'draft'; }, /published가 아님/],
    ['지난 체크리스트로 검수함', (l) => { l.review!.checklist_version = 0; }, /체크리스트 0판/],
  ])('%s', (_name, breakIt, message) => {
    const lesson = approved();
    breakIt(lesson);
    expect(validateApproval(lesson)).toContainEqual(expect.stringMatching(message));
  });
});
