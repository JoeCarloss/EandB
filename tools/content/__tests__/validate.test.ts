/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { validateApproval } from '../approval.ts';
import { buildGraph, pickWrongWords } from '../lexeme-graph.ts';
import { approve, sourceTextsFrom } from '../test-support/content-fixtures.ts';
import type { AssembleTask, LessonSource, Step } from '../types.ts';
import { tokenize, validateLessons, type Reference } from '../validate.ts';

const CONTENT = join(__dirname, '../../../content');
const read = <T>(path: string): T => JSON.parse(readFileSync(join(CONTENT, path), 'utf8')) as T;
const genesis = () => read<LessonSource>('lessons/gen-001-01.json');
const matthew = () => read<LessonSource>('lessons/matt-005-13.json');
const reference: Reference = {
  meta: read('meta.json'),
  paths: read('paths.json'),
  sourceTexts: sourceTextsFrom(CONTENT),
};

type PayloadOf<T extends Step['type']> = Extract<Step, { type: T }>['payload'];
const payload = <T extends Step['type']>(lesson: LessonSource, type: T) =>
  lesson.steps.find((step) => step.type === type)!.payload as PayloadOf<T>;
const cards = (lesson: LessonSource) => payload(lesson, 'warmup').cards;
const task = <M extends AssembleTask['mode']>(lesson: LessonSource, mode: M) =>
  payload(lesson, 'assemble').tasks.find((item) => item.mode === mode) as Extract<AssembleTask, { mode: M }>;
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

test('두 레슨 모두 오류가 없다', () => {
  expect(validateLessons([genesis(), matthew()], reference)).toEqual([]);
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
  ['빈칸 문제의 target_lemma가 없음', (l) => { task(l, 'cloze').target_lemma = 'y'; }, /lemma "y"/],
  ['warmup 카드가 1개', (l) => { cards(l).splice(1); }, /카드가 1개/],
  ['warmup 카드가 6개', (l) => { cards(l).push(...cards(l).slice(0, 2)); }, /카드가 6개/],
  ['핵심 표현에 warmup 카드가 없음', (l) => { cards(l).splice(3); }, /"earth"에 복습에 쓸 warmup 카드가 없음/],
  ['스텝이 없는 구절을 참조', (l) => { payload(l, 'decode').verse_id = 'Gen.1.2'; }, /구절 "Gen.1.2"/],
  // 본문
  ['영어 본문의 한 글자가 다름', (l) => { l.verses[0]!.text = l.verses[0]!.text.replace('God', 'god'); }, /engwebp 본문이 원본과 다름/],
  ['영어 본문의 쉼표가 빠짐', (l) => { l.verses[0]!.text = l.verses[0]!.text.replace(',', ''); }, /engwebp 본문이 원본과 다름/],
  ['개역한글 본문의 한 글자가 다름', (l) => { l.verses[0]!.krv = '태초에 하나님이 천지를 창조하시니다'; }, /korrv 본문이 원본과 다름/],
  ['원본에 없는 절', (l) => { l.verses[0]!.verse_id = 'Gen.1.99'; }, /원본에 이 절이 없음/],
  ['쓸 수 없는 영어 번역본', (l) => { l.verses[0]!.translation_id = 'engkjv'; }, /"engkjv"을 쓸 수 없음/],
  ['tokens가 본문과 다름', (l) => { l.verses[0]!.tokens[3] = 'god'; }, /tokens가 본문의 단어와 다름/],
  ['구간이 문장을 벗어남', (l) => { l.verses[0]!.excerpt.token_end = 10; }, /구간 0~10/],
  ['구간 해석이 없음', (l) => { l.verses[0]!.excerpt_ko = ' '; }, /excerpt_ko/],
  ['핵심 청크가 구간 밖', (l) => { l.verses[0]!.excerpt.token_end = 6; }, /핵심 청크 "the earth"가 구간 밖/],
  // 레슨 정보와 표현
  ['등급이 범위 밖', (l) => { l.lesson.level = 4; }, /등급 4/],
  ['예문의 등급이 범위 밖', (l) => { l.usage_examples[0]!.level = 0; }, /등급 0/],
  ['주제가 없음', (l) => { l.lesson.path_id = 'genesis-1'; }, /주제 "genesis-1"/],
  ['뜻에 꼬리표가 있음', (l) => { l.lexemes[2]!.ko_meaning = '하늘 (문어적 표현)'; }, /뜻 "하늘 \(문어적 표현\)"에 꼬리표/],
  ['~가 든 표현에 speech_text가 없음', (l) => { l.lexemes.push({ lemma: 'set ~ free', kind: 'chunk', ko_meaning: '놓아주다' }); }, /"set ~ free"에 소리로 읽을/],
  // 단계와 보기
  ['단계가 빠짐', (l) => { l.steps.pop(); }, /순서로 한 번씩/],
  ['단계의 순서가 바뀜', (l) => { l.steps.reverse(); }, /순서로 한 번씩/],
  ['단계가 두 번 나옴', (l) => { l.steps.push(l.steps[3]!); }, /순서로 한 번씩/],
  ['오답 보기가 2개', (l) => { cards(l)[0]!.choices_ko.pop(); }, /카드 "in the beginning": 오답 보기가 2개/],
  ['빈칸 문제의 오답 보기가 2개', (l) => { task(l, 'cloze').choices.pop(); }, /빈칸 문제: 오답 보기가 2개/],
  ['보기가 겹침', (l) => { cards(l)[0]!.choices_ko[2] = '결국, 마침내'; }, /보기가 겹침/],
  ['정답이 뜻과 다름', (l) => { cards(l)[2]!.choices_ko[0] = '천국'; }, /정답 "천국"가 뜻 "하늘"과 다름/],
  ['정답이 0번이 아님', (l) => { cards(l)[0]!.answer_index = 1; }, /정답은 0번/],
  ['보기에 꼬리표가 있음', (l) => { cards(l)[2]!.choices_ko[1] = '바다 (일상)'; }, /보기 "바다 \(일상\)"에 꼬리표/],
  ['오답이 정답의 뜻 일부와 같음', (l) => { cards(l)[3]!.choices_ko[1] = '지구, 별'; }, /오답 "지구, 별"가 정답과 뜻이 같음/],
  ['오답이 동의어의 뜻과 같음', (l) => { addSynonym(l, 'create', 'make', '만들다'); cards(l)[1]!.choices_ko[1] = '만들다'; }, /오답 "만들다"가 정답과 뜻이 같음/],
  ['빈칸 보기에 동의어가 있음', (l) => { addSynonym(l, 'create', 'make', '만들다'); task(l, 'cloze').choices[1] = 'make'; }, /빈칸 문제: 보기 "make"/],
  ['알 수 없는 카드 유형', (l) => { (cards(l)[0] as { mode: string }).mode = 'typing'; }, /알 수 없는 유형 "typing"/],
  ['알 수 없는 문제 유형', (l) => { (task(l, 'cloze') as { mode: string }).mode = 'typing'; }, /알 수 없는 문제 유형 "typing"/],
  // 영어 블록
  ['오답 블록이 동의어', (l) => { task(l, 'word_bank').distractors.push('sky'); }, /오답 블록 "sky"/],
  ['영어로 완성하기가 없음', (l) => { payload(l, 'assemble').tasks.pop(); }, /영어로 완성하기가 0개/],
  // 한국어로 번역하기
  ['한국어로 번역하기가 없음', (l) => { payload(l, 'assemble').tasks.splice(1, 1); }, /한국어로 번역하기가 0개/],
  ['번역이 영어로 완성하기보다 뒤', (l) => { payload(l, 'assemble').tasks.reverse(); }, /뒤에 있음/],
  ['블록을 이으면 해석과 다름', (l) => { task(l, 'translate_ko').blocks[4] = '만드셨다'; }, /구간 해석 .*와 다름/],
  ['한국어 오답 블록이 없음', (l) => { task(l, 'translate_ko').distractors = []; }, /한국어 오답 블록이 없음/],
  ['한국어 오답 블록이 정답과 같음', (l) => { task(l, 'translate_ko').distractors.push('땅을.'); }, /오답 블록 "땅을."가 정답 블록과 같음/],
  ['다른 어순에 블록이 빠짐', (l) => { task(l, 'translate_ko').accepted_orders = [[1, 0, 2, 3]]; }, /accepted_orders \[1,0,2,3\]/],
  ['다른 어순에 블록이 두 번 나옴', (l) => { task(l, 'translate_ko').accepted_orders = [[0, 0, 2, 3, 4]]; }, /accepted_orders/],
  ['ko_chunks의 범위가 잘못됨', (l) => { task(l, 'translate_ko').ko_chunks[0]!.block_end = 5; }, /블록 범위 0~5/],
  ['ko_chunks가 핵심 표현이 아님', (l) => { task(l, 'translate_ko').ko_chunks[0]!.lemma = 'the sky'; }, /"the sky"가 이 구절의 핵심 표현이 아님/],
])('%s', (_name, breakIt, message) => {
  expect(errorsAfter(genesis, breakIt)).toContainEqual(expect.stringMatching(message));
});

test.each<[string, Break, RegExp]>([
  ['짝 맞추기의 표현이 2개', (l) => { cards(l).splice(1, 1); }, /짝 맞추기를 쓰려면 표현이 3개/],
  ['영어 보기가 부족함', (l) => { cards(l)[1]!.choices_en = ['earth', 'ear']; }, /영어 보기: 오답 보기가 1개/],
  ['영어 보기의 정답이 표현과 다름', (l) => { cards(l)[1]!.choices_en![0] = 'the earth'; }, /정답이 표현과 다름/],
  ['영어 보기에 동의어가 있음', (l) => { addSynonym(l, 'earth', 'ground', '지면'); cards(l)[1]!.choices_en![1] = 'ground'; }, /영어 보기: "ground"/],
  ['영어 보기를 고를 표현이 부족함', (l) => { delete cards(l)[1]!.choices_en; }, /영어 보기: 오답 보기가 2개/],
  ['듣고 문장 만들기의 오답 블록이 동의어', (l) => {
    l.relations.push({ from: 'the salt of the earth', to: 'kind', type: 'synonym' });
    l.lexemes.push({ lemma: 'kind', kind: 'word', ko_meaning: '친절한' });
    task(l, 'listen_build').distractors = ['kind'];
  }, /오답 블록 "kind"/],
])('구간 레슨: %s', (_name, breakIt, message) => {
  expect(errorsAfter(matthew, breakIt)).toContainEqual(expect.stringMatching(message));
});

test('카드 2개와 5개는 허용한다', () => {
  expect(errorsAfter(matthew, (l) => { cards(l).splice(1, 1); payload(l, 'warmup').match = false; })).toEqual([]);
  expect(errorsAfter(genesis, (l) => { cards(l).push(cards(l)[0]!); })).toEqual([]);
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
  expect(pickWrongWords('the heavens', graph)).toEqual(['in the beginning', 'create', 'earth']);
  expect(pickWrongWords('earth', graph)).toEqual(['create', 'salt', 'in the beginning']);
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
