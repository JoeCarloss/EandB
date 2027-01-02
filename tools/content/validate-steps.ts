import { pickWrongWords, senses, type LexemeGraph } from './lexeme-graph.ts';
import type { LessonSource, Part, Step, TokenRange, TransferTask, TranslateTask, WarmupCard } from './types.ts';
import { isInside, rangeOf } from './verse-range.ts';

const MIN_CARDS = 2;
const MAX_CARDS = 8;
/** 단어 카드는 4지선다 */
const MIN_WRONG_CARD_CHOICES = 3;
/** 상황과 문장은 읽을 양이 많아 3지선다까지 허용한다. */
const MIN_WRONG_TRANSFER_CHOICES = 2;
const MAX_TRANSFER_TASKS = 2;
const MAX_TRANSFER_STEPS = 2;
/** 문법 문제의 오답. 읽을 양이 많아 3지선다로 한다. */
const MIN_WRONG_GRAMMAR_CHOICES = 2;
const WRITE_BLANKS = 2;
export const MIN_WRITE_DISTRACTORS = 2;

const stepsOf = <T extends Step['type']>(source: LessonSource, type: T) =>
  source.steps.filter((step): step is Extract<Step, { type: T }> => step.type === type);

export const hasDuplicate = (items: string[]) => new Set(items.map((item) => item.toLowerCase())).size < items.length;
const isInteger = (value: unknown): value is number => Number.isInteger(value);

/** 공백과 문장부호를 뺀 한국어. 글자와 숫자만 남긴다. */
const koreanOnly = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '');

/** 고르는 문제의 공통 규칙. 정답은 0번에 두고, 순서는 앱이 섞는다. */
function checkChoices(label: string, choices: string[], answerIndex: number, minWrong: number): string[] {
  const wrong = choices.length - 1;
  return [
    ...(answerIndex === 0 ? [] : [`${label}: 정답은 0번에 두어야 함`]),
    ...(wrong >= minWrong ? [] : [`${label}: 오답 보기가 ${wrong}개임 (${minWrong}개 이상)`]),
    ...(hasDuplicate(choices) ? [`${label}: 보기가 겹침`] : []),
  ];
}

/** 몇 번째 토막(1부터)인지로 범위를 찾는다. 번호가 틀리면 없음. 순서 검사가 따로 알린다. */
const partOf = (source: LessonSource, number: number): Part | undefined => source.verses[0]?.parts?.[number - 1];

const chunksIn = (source: LessonSource, range: TokenRange) => source.chunks.filter((chunk) => isInside(range, chunk));

/** 구절에서 찾을 때 뜻이 같은 다른 표현이 같은 토막에 있으면 정답이 둘이 된다. */
const checkFindable = (label: string, lemmas: string[], synonyms: string[]): string[] =>
  lemmas
    .filter((other) => synonyms.includes(other))
    .map((other) => `${label}: 토막에 뜻이 같은 "${other}"가 있어 정답이 둘임`);

function checkCard(card: WarmupCard, lemmas: string[], graph: LexemeGraph): string[] {
  const label = `카드 "${card.lemma}"`;
  const lexeme = graph.lexemes.get(card.lemma);
  if (!lexeme) return []; // 정의되지 않은 lemma는 다른 검사가 찾는다
  const synonyms = graph.synonymsOf(card.lemma);
  const [answer, ...wrong] = card.choices_ko;
  const sameMeaning = new Set(
    [card.lemma, ...synonyms].flatMap((lemma) => senses(graph.lexemes.get(lemma)?.ko_meaning ?? '')),
  );
  const errors = [
    ...(lemmas.includes(card.lemma) ? [] : [`${label}: 배우는 토막에 이 표현의 청크가 없음`]),
    ...checkChoices(label, card.choices_ko, card.answer_index, MIN_WRONG_CARD_CHOICES),
    ...(answer === lexeme.ko_meaning ? [] : [`${label}: 정답 "${answer}"가 뜻 "${lexeme.ko_meaning}"과 다름`]),
    ...wrong
      .filter((choice) => senses(choice).some((sense) => sameMeaning.has(sense)))
      .map((choice) => `${label}: 오답 "${choice}"가 정답과 뜻이 같음`),
    ...card.choices_ko
      .filter((choice) => /[()（）]/.test(choice))
      .map((choice) => `${label}: 보기 "${choice}"에 꼬리표가 있음`),
  ];
  if (card.mode === 'audio_to_word') {
    const words = card.choices_en ?? [card.lemma, ...pickWrongWords(card.lemma, graph)];
    errors.push(
      ...checkChoices(`${label}의 영어 보기`, words, 0, MIN_WRONG_CARD_CHOICES),
      ...(words[0] === card.lemma ? [] : [`${label}의 영어 보기: 정답이 표현과 다름`]),
      ...words
        .filter((word) => synonyms.includes(word))
        .map((word) => `${label}의 영어 보기: "${word}"가 정답과 뜻이 같음`),
    );
  } else if (card.mode === 'find_in_verse') {
    errors.push(...checkFindable(label, lemmas, synonyms));
  } else if (card.mode !== 'audio_to_meaning') {
    errors.push(`${label}: 알 수 없는 유형 "${card.mode}"`);
  }
  return errors;
}

function checkWarmup(source: LessonSource, graph: LexemeGraph): string[] {
  const steps = stepsOf(source, 'warmup');
  const cards = steps.flatMap((step) => step.payload.cards);
  return [
    ...(cards.length < MIN_CARDS || cards.length > MAX_CARDS
      ? [`warmup 카드가 ${cards.length}개임 (${MIN_CARDS}~${MAX_CARDS}개여야 함)`]
      : []),
    ...(hasDuplicate(cards.map((card) => card.lemma)) ? ['같은 표현의 warmup 카드가 두 번 나옴'] : []),
    ...steps.flatMap(({ payload }) => {
      // 장 레슨은 토막 번호 없이 배우는 범위 전체에서 표현을 익힌다.
      const verse = source.verses[0];
      const range = payload.part !== undefined ? partOf(source, payload.part) : verse && rangeOf(verse);
      const lemmas = range ? chunksIn(source, range).map((chunk) => chunk.lemma) : [];
      return payload.cards.flatMap((card) => checkCard(card, lemmas, graph));
    }),
  ];
}

/** 끊어 읽는 덩어리는 배우는 범위의 처음부터 끝까지 빈틈과 겹침 없이 이어지고, 토막의 경계를 넘지 않아야 한다. */
function checkPhrases(source: LessonSource): string[] {
  return stepsOf(source, 'decode').flatMap(({ payload: { verse_id: id, phrases } }) => {
    const verse = source.verses.find((item) => item.verse_id === id);
    if (!verse || phrases === undefined) return [];
    const range = rangeOf(verse);
    let next = range.token_start;
    for (const { token_start: start, token_end: end } of phrases) {
      if (start !== next || !isInteger(end) || end < start) {
        return [`끊어 읽기: 덩어리 ${start}~${end}가 앞과 이어지지 않음 (${next}부터여야 함)`];
      }
      next = end + 1;
    }
    const last = range.token_end;
    return [
      ...(next === last + 1 ? [] : [`끊어 읽기: 덩어리가 절의 끝 ${last}에 맞지 않음`]),
      ...phrases
        .filter((phrase) => !verse.parts?.some((part) => isInside(part, phrase)))
        .map((phrase) => `끊어 읽기: 덩어리 ${phrase.token_start}~${phrase.token_end}가 토막의 경계를 넘음`),
      ...(phrases.length >= 2 ? [] : ['끊어 읽기: 덩어리가 2개 이상이어야 함']),
    ];
  });
}

/** 조사를 뗀 말. '하늘을' → '하늘' */
const withoutParticle = (block: string) => koreanOnly(block).replace(/(?<=.)(을|를|은|는|이|가|의|에|과|와)$/, '');

/**
 * 토막의 표현과 뜻이 같은 말이나 조사만 다른 말을 오답 블록으로 주면 맞는 답을 틀렸다고 하게 된다.
 * 명사만 찾을 수 있다. 활용한 동사(만드셨다)는 검수에서 확인한다.
 */
function findSameMeaningBlocks(source: LessonSource, part: Part, blocks: string[], graph: LexemeGraph): string[] {
  const glosses = (source.verses[0]?.glosses ?? []).filter((gloss) => isInside(part, gloss));
  const meanings = new Set(
    [
      ...chunksIn(source, part)
        .flatMap(({ lemma }) => [lemma, ...graph.synonymsOf(lemma)])
        .map((lemma) => graph.lexemes.get(lemma)?.ko_meaning ?? ''),
      ...glosses.map((gloss) => gloss.ko_meaning ?? ''),
    ].flatMap((meaning) => senses(meaning).map(koreanOnly)),
  );
  return blocks.filter((block) => meanings.has(koreanOnly(block)) || meanings.has(withoutParticle(block)));
}

function checkTranslation(source: LessonSource, part: Part, task: TranslateTask, graph: LexemeGraph): string[] {
  const { blocks, distractors, accepted_orders: orders = [], ko_chunks: ranges } = task;
  const all = blocks.map((_, index) => index).join();
  const answers = new Set(blocks.map(koreanOnly));
  const lemmas = new Set(
    chunksIn(source, part).filter((chunk) => chunk.is_core !== false).map((chunk) => chunk.lemma),
  );
  return [
    ...(koreanOnly(blocks.join('')) === koreanOnly(part.excerpt_ko ?? '')
      ? []
      : [`한국어 블록을 이은 "${blocks.join(' ')}"가 토막의 해석 "${part.excerpt_ko}"와 다름`]),
    ...(distractors.length > 0 ? [] : ['한국어 오답 블록이 없음']),
    ...distractors
      .filter((block) => answers.has(koreanOnly(block)))
      .map((block) => `한국어 오답 블록 "${block}"가 정답 블록과 같음`),
    ...findSameMeaningBlocks(source, part, distractors, graph).map(
      (block) => `한국어 오답 블록 "${block}"가 토막의 표현과 뜻이 같음`,
    ),
    ...orders
      .filter((order) => [...order].sort((a, b) => a - b).join() !== all)
      .map((order) => `accepted_orders [${order}]가 모든 블록을 한 번씩 쓰지 않음`),
    ...ranges.flatMap(({ lemma, block_start: start, block_end: end }) => [
      ...(isInteger(start) && isInteger(end) && start >= 0 && start <= end && end < blocks.length
        ? []
        : [`ko_chunks "${lemma}"의 블록 범위 ${start}~${end}가 잘못됨`]),
      ...(lemmas.has(lemma) ? [] : [`ko_chunks "${lemma}"가 이 토막의 핵심 표현이 아님`]),
    ]),
  ];
}

/** 토막마다 번역 문제가 하나씩 있어야 절 전체의 번역이 완성된다. */
function checkAssemble(source: LessonSource, graph: LexemeGraph): string[] {
  return stepsOf(source, 'assemble').flatMap(({ payload: { part: number, tasks } }) => {
    const part = partOf(source, number);
    const translations = tasks.filter((task) => task.mode === 'translate_ko');
    return [
      ...tasks
        .filter((task) => task.mode !== 'translate_ko')
        .map((task) => `assemble: 쓸 수 없는 문제 유형 "${task.mode}"`),
      ...(translations.length === 1
        ? []
        : [`${number}번째 토막: 한국어로 번역하기가 ${translations.length}개임 (1개여야 함)`]),
      ...(part ? translations.flatMap((task) => checkTranslation(source, part, task, graph)) : []),
    ];
  });
}

/** decode → (warmup →) assemble을 토막마다 → recall → transfer. warmup과 assemble은 토막 순서대로 온다. */
function checkOrder(source: LessonSource, isChapter: boolean): string[] {
  const describe = (step: Step) => ('part' in step.payload ? `${step.type} ${step.payload.part}` : step.type);
  const order = source.steps.map(describe).join(', ');
  if (isChapter) {
    const assembles = (source.verses[0]?.parts ?? []).map((_, index) => `assemble ${index + 1}`);
    const expected = ['decode', 'warmup', 'grammar', ...assembles, 'write'].join(', ');
    return order === expected ? [] : [`장 레슨의 단계가 ${expected} 순서가 아님 (현재 ${order})`];
  }
  const parts = (source.verses[0]?.parts ?? []).map((_, index) => `(warmup ${index + 1}, )?assemble ${index + 1}, `);
  const expected = new RegExp(`^decode, ${parts.join('')}recall(, transfer){1,${MAX_TRANSFER_STEPS}}$`);
  return expected.test(order)
    ? []
    : [`단계가 decode, 토막마다 warmup과 assemble, recall, transfer 1~${MAX_TRANSFER_STEPS}개 순서가 아님 (현재 ${order})`];
}

function checkTransferTask(task: TransferTask): string[] {
  switch (task.mode) {
    case 'situation':
      return checkChoices('상황 고르기', task.choices_ko, task.answer_index, MIN_WRONG_TRANSFER_CHOICES);
    case 'usage':
      return [
        ...checkChoices('문장 고르기', task.choices, task.answer_index, MIN_WRONG_TRANSFER_CHOICES),
        ...(task.note_ko?.trim() ? [] : ['문장 고르기: 오답이 어색한 이유(note_ko)가 없음']),
      ];
    case 'cloze':
    case 'speak':
      return [];
    default:
      return [`transfer: 쓸 수 없는 문제 유형 "${(task as { mode: string }).mode}"`];
  }
}

function checkTransfer(source: LessonSource): string[] {
  const steps = stepsOf(source, 'transfer');
  const errors = steps.flatMap(({ payload: { tasks = [] } }) => [
    ...(tasks.length >= 1 && tasks.length <= MAX_TRANSFER_TASKS
      ? []
      : [`transfer 활동이 ${tasks.length}개임 (1~${MAX_TRANSFER_TASKS}개여야 함)`]),
    ...(tasks.some((task) => task.mode !== 'speak') ? [] : ['transfer에 채점하는 문제가 없음']),
    ...(hasDuplicate(tasks.map((task) => task.mode)) ? ['transfer에 같은 활동이 두 번 나옴'] : []),
    ...tasks.flatMap(checkTransferTask),
  ]);
  return hasDuplicate(steps.map((step) => step.payload.target_lemma))
    ? [...errors, '써 보기(transfer)에 같은 표현이 두 번 나옴']
    : errors;
}

const isPosition = (range: TokenRange, position: unknown) =>
  isInteger(position) && position >= range.token_start && position <= range.token_end;

/** 문법은 오늘 배우는 범위의 말로 설명하고, 문제를 하나 낸다. 순서 검사가 하나뿐인지 확인한다. */
function checkGrammar(source: LessonSource): string[] {
  return stepsOf(source, 'grammar').flatMap(({ payload }) => {
    const verse = source.verses[0];
    const { phrase, choices, answer_index: answerIndex } = payload;
    const texts = ['pattern', 'explanation_ko', 'prompt_ko', 'question', 'note_ko'] as const;
    const isValid =
      verse && isPosition(rangeOf(verse), phrase?.token_start) && isPosition(rangeOf(verse), phrase?.token_end) &&
      phrase.token_start <= phrase.token_end;
    return [
      ...texts.filter((key) => !payload[key]?.trim()).map((key) => `문법: ${key}가 비어 있음`),
      ...(isValid ? [] : ['문법: 예로 든 말이 배우는 범위 안에 있지 않음']),
      ...checkChoices('문법 문제', choices, answerIndex, MIN_WRONG_GRAMMAR_CHOICES),
    ];
  });
}

/** 빈칸은 배우는 범위 안에 둘이고, 고르기로 바꿔도 답이 하나뿐이어야 한다. */
function checkWrite(source: LessonSource): string[] {
  return stepsOf(source, 'write').flatMap(({ payload: { blanks, distractors } }) => {
    const verse = source.verses[0];
    if (!verse) return [];
    const isOrdered = blanks.every((blank, index) => index === 0 || blank > blanks[index - 1]!);
    return [
      ...(blanks.length === WRITE_BLANKS ? [] : [`쓰기: 빈칸이 ${blanks.length}개임 (${WRITE_BLANKS}개여야 함)`]),
      ...(blanks.every((blank) => isPosition(rangeOf(verse), blank)) ? [] : ['쓰기: 빈칸이 배우는 범위 안에 있지 않음']),
      ...(isOrdered ? [] : ['쓰기: 빈칸이 본문의 순서가 아님']),
      ...(distractors.length >= MIN_WRITE_DISTRACTORS
        ? []
        : [`쓰기: 오답 단어가 ${distractors.length}개임 (${MIN_WRITE_DISTRACTORS}개 이상)`]),
      ...(hasDuplicate([...blanks.map((blank) => verse.tokens[blank] ?? ''), ...distractors])
        ? ['쓰기: 고르기에 나올 단어가 겹침']
        : []),
    ];
  });
}

/** 단계의 순서와 각 문제를 검사한다. transfer 표현은 validate.ts가 함께 검사한다. */
export function validateSteps(source: LessonSource, graph: LexemeGraph, isChapter: boolean): string[] {
  const hasMatch = stepsOf(source, 'warmup').some((step) => 'match' in step.payload);
  return [
    ...checkOrder(source, isChapter),
    ...(hasMatch ? ['짝 맞추기(match)는 쓰지 않음'] : []),
    ...checkPhrases(source),
    ...checkWarmup(source, graph),
    ...checkAssemble(source, graph),
    ...checkTransfer(source),
    ...checkGrammar(source),
    ...checkWrite(source),
  ];
}
