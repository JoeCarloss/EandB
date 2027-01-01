/** @jest-environment node */
import { baseForms } from '../base-forms.ts';
import { collectNames, gradeText, levelFor } from '../grade.ts';
import { type Counts } from '../rules.ts';
import { createLevelOf, parseCefrj } from '../vocabulary.ts';

const CSV = `headword,pos,CEFR,CoreInventory 1,CoreInventory 2,Threshold
${'a the and is in to he she it you we do not have be can will run dog see give find man good'
  .split(' ').map((word) => `${word},x,A1,,,`).join('\n')}
if,conjunction,A1,,,
because,conjunction,A1,,,
shall,modal auxiliary,A2,,,
found,verb,B2,,,
journey,noun,B1,,,
willing,adjective,B2,,,
mercy,noun,B2,,,
light,noun,A1,"Objects, rooms",,
light,adjective,B1,,,
a.m./A.M./am/AM,adverb,A1,,,
`;
const levelOf = createLevelOf(parseCefrj(CSV), baseForms);
const names = collectNames(['He can see Zoar.', 'We see Zoar’s dog.', 'We behold. He is, Behold, good.']);
const grade = (text: string) => gradeText(text, levelOf, names);
const repeat = (word: string, count: number) => Array<string>(count).fill(word).join(' ');

const counts = (changes: Partial<Counts>): Counts => ({
  words: 10, aboveA2: 0, b2OrAbove: 0, unlisted: 0, archaic: 0, subordinators: 0, properNouns: 0, ...changes,
});

describe('등급 경계값', () => {
  test.each<[string, Partial<Counts>, number | null]>([
    ['3단어', { words: 3 }, null],
    ['4단어', { words: 4 }, 1],
    ['14단어', { words: 14 }, 1],
    ['15단어', { words: 15 }, 2],
    ['22단어', { words: 22 }, 2],
    ['23단어', { words: 23 }, 3],
    ['32단어', { words: 32 }, 3],
    ['33단어', { words: 33 }, null],
    ['A2 초과 1개', { aboveA2: 1 }, 1],
    ['A2 초과 2개', { aboveA2: 2 }, 2],
    ['B2 이상 1개', { aboveA2: 1, b2OrAbove: 1 }, 2],
    ['B2 이상 2개', { aboveA2: 2, b2OrAbove: 2 }, 3],
    ['B2 이상 4개', { aboveA2: 4, b2OrAbove: 4 }, 3],
    ['B2 이상 5개', { aboveA2: 5, b2OrAbove: 5 }, null],
    ['목록 밖 2개', { aboveA2: 2, b2OrAbove: 2, unlisted: 2 }, 3],
    ['목록 밖 3개', { aboveA2: 3, b2OrAbove: 3, unlisted: 3 }, null],
    ['옛말 1개', { archaic: 1 }, 2],
    ['옛말 2개', { archaic: 2 }, 3],
    ['종속 접속사 2개', { subordinators: 2 }, 1],
    ['종속 접속사 3개', { subordinators: 3 }, 2],
    ['고유명사 3개', { properNouns: 3 }, 1],
    ['고유명사 4개', { properNouns: 4 }, null],
  ])('%s', (_, changes, level) => expect(levelFor(counts(changes))).toBe(level));

  test('글에서도 길이 경계가 같다', () => {
    expect(grade(repeat('dog', 14)).level).toBe(1);
    expect(grade(repeat('dog', 15)).level).toBe(2);
  });
});

describe('고유명사', () => {
  test('문장 중간의 대문자 단어 중 목록에 없는 것은 어휘에서 뺀다', () => {
    expect(grade('He is in Zoar.')).toMatchObject({ level: 1, counts: { properNouns: 1, unlisted: 0 } });
  });
  test('목록에 있는 대문자 단어는 고유명사가 아니다', () => {
    expect(grade('He is the Mercy.').counts).toMatchObject({ properNouns: 0, b2OrAbove: 1 });
  });
  test.each(['Zoar is in it.', 'He is. Zoar is.', 'He is, “Zoar is in it.”'])('문장의 첫 단어도 이름이면 뺀다: %s', (text) => {
    expect(grade(text).counts).toMatchObject({ properNouns: 1, unlisted: 0 });
  });
  test('소유격도 같은 이름이다', () => {
    expect(grade('Zoar’s dog is good.').counts).toMatchObject({ properNouns: 1, unlisted: 0 });
  });
  test('소문자로도 나오는 단어와 처음 보는 단어는 문장 처음에서 빼지 않는다', () => {
    expect(grade('Behold the good man.').counts).toMatchObject({ properNouns: 0, unlisted: 1 });
    expect(grade('Tabernacle is in it.').counts).toMatchObject({ properNouns: 0, unlisted: 1 });
  });
});

describe('단어 처리', () => {
  test.each(['don’t', "can't", 'wouldn’t', 'God', 'LORD', 'Lord’s', 'cannot'])('%s는 A1이다', (word) =>
    expect(levelOf(word)).toBe('A1'));
  test.each([['you’ll', 'A1'], ['I’m', null], ['dog’s', 'A1'], ['dogs’', 'A1']])('%s에서 축약 부분을 뗀다', (word, level) =>
    expect(levelOf(word!)).toBe(level));
  test.each([['gave', 'A1'], ['men', 'A1'], ['running', 'A1'], ['journeys', 'B1'], ['better', 'A1']])(
    '%s는 원형으로 찾는다', (word, level) => expect(levelOf(word!)).toBe(level));
  test('적힌 형태보다 원형이 쉬우면 원형을 따른다', () => expect(levelOf('found')).toBe('A1'));
  test('뜻이 다른 원형으로 바뀌는 단어는 적힌 형태를 따른다', () => expect(levelOf('willing')).toBe('B2'));
  test('품사마다 등급이 다르면 쉬운 쪽을 쓴다', () => expect(levelOf('light')).toBe('A1'));
  test('한 줄에 묶인 형태를 모두 읽는다', () => expect(levelOf('am')).toBe('A1'));
  test('붙임표로 이은 단어는 어려운 부분을 따른다', () => {
    expect(levelOf('dog-journey')).toBe('B1');
    expect(levelOf('dog-zzz')).toBeNull();
  });
  test('목록 밖 단어 하나면 초급이 아니라 중급이다', () => {
    expect(grade('He is in the tabernacle.')).toMatchObject({
      level: 2, counts: { aboveA2: 1, b2OrAbove: 1, unlisted: 1 }, hardWords: ['tabernacle'],
    });
  });
  test('옛말은 어휘와 따로 센다', () => {
    expect(grade('You shall see the dog.')).toMatchObject({ level: 2, counts: { archaic: 1, b2OrAbove: 0 } });
  });
  test('숫자는 길이에만 넣는다', () => {
    expect(grade('He can see 1,000 dogs')).toMatchObject({ level: 1, counts: { words: 5, unlisted: 0 } });
  });
  test('줄표로 이은 두 단어를 나눠 센다', () => expect(grade('the dog—the man').counts.words).toBe(4));
});

test.each([['He is.', true], ['He is?”', true], ['He is,', false], ['He is', false]])('완결 문장: %s', (text, expected) =>
  expect(grade(text as string).isComplete).toBe(expected));

test('CEFR-J의 형식이 다르면 읽지 않는다', () => {
  expect(() => parseCefrj('word,level\na,A1')).toThrow('첫 줄');
  expect(() => parseCefrj('headword,pos,CEFR\na,x,C9')).toThrow('읽을 수 없음');
});
