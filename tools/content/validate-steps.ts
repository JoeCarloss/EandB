import { pickWrongWords, senses, type LexemeGraph } from './lexeme-graph.ts';
import type { AssembleTask, LessonSource, Step, Verse, WarmupCard } from './types.ts';

const STEP_ORDER = ['warmup', 'decode', 'assemble', 'transfer'];
const TASK_MODES = ['cloze', 'translate_ko', 'listen_build', 'word_bank'];
const MIN_CARDS = 2;
const MAX_CARDS = 5;
const MIN_WRONG_CHOICES = 3;
/** 짝 맞추기는 표현이 이보다 적으면 문제가 되지 않는다. */
const MIN_MATCH_PAIRS = 3;

type TaskOf<M extends AssembleTask['mode']> = Extract<AssembleTask, { mode: M }>;

const stepsOf = <T extends Step['type']>(source: LessonSource, type: T) =>
  source.steps.filter((step): step is Extract<Step, { type: T }> => step.type === type);

const hasDuplicate = (items: string[]) => new Set(items.map((item) => item.toLowerCase())).size < items.length;
const isInteger = (value: unknown): value is number => Number.isInteger(value);

/** 공백과 문장부호를 뺀 한국어. 글자와 숫자만 남긴다. */
const koreanOnly = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '');

/** 4지선다의 공통 규칙. 정답은 0번에 두고, 순서는 앱이 섞는다. */
function checkChoices(label: string, choices: string[], answerIndex: number): string[] {
  return [
    ...(answerIndex === 0 ? [] : [`${label}: 정답은 0번에 두어야 함`]),
    ...(choices.length - 1 >= MIN_WRONG_CHOICES ? [] : [`${label}: 오답 보기가 ${choices.length - 1}개임 (3개 이상)`]),
    ...(hasDuplicate(choices) ? [`${label}: 보기가 겹침`] : []),
  ];
}

function checkCard(card: WarmupCard, graph: LexemeGraph): string[] {
  const label = `카드 "${card.lemma}"`;
  const lexeme = graph.lexemes.get(card.lemma);
  if (!lexeme) return []; // 정의되지 않은 lemma는 다른 검사가 찾는다
  const synonyms = graph.synonymsOf(card.lemma);
  const [answer, ...wrong] = card.choices_ko;
  const sameMeaning = new Set(
    [card.lemma, ...synonyms].flatMap((lemma) => senses(graph.lexemes.get(lemma)?.ko_meaning ?? '')),
  );
  const errors = [
    ...checkChoices(label, card.choices_ko, card.answer_index),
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
      ...checkChoices(`${label}의 영어 보기`, words, 0),
      ...(words[0] === card.lemma ? [] : [`${label}의 영어 보기: 정답이 표현과 다름`]),
      ...words
        .filter((word) => synonyms.includes(word))
        .map((word) => `${label}의 영어 보기: "${word}"가 정답과 뜻이 같음`),
    );
  } else if (card.mode !== 'audio_to_meaning') {
    errors.push(`${label}: 알 수 없는 유형 "${card.mode}"`);
  }
  return errors;
}

function checkWarmup(source: LessonSource, graph: LexemeGraph): string[] {
  const payloads = stepsOf(source, 'warmup').map((step) => step.payload);
  const cards = payloads.flatMap((payload) => payload.cards);
  const needsMatch = payloads.some((payload) => payload.match);
  return [
    ...(cards.length < MIN_CARDS || cards.length > MAX_CARDS
      ? [`warmup 카드가 ${cards.length}개임 (${MIN_CARDS}~${MAX_CARDS}개여야 함)`]
      : []),
    ...(needsMatch && new Set(cards.map((card) => card.lemma)).size < MIN_MATCH_PAIRS
      ? [`짝 맞추기를 쓰려면 표현이 ${MIN_MATCH_PAIRS}개 이상이어야 함`]
      : []),
    ...cards.flatMap((card) => checkCard(card, graph)),
  ];
}

const chunksOf = (source: LessonSource, verse: Verse) =>
  source.chunks.filter((chunk) => (chunk.verse_id ?? source.verses[0]!.verse_id) === verse.verse_id);

/** 구간에 나오는 표현과 뜻이 같은 단어를 오답 블록으로 주면 맞는 답을 틀렸다고 하게 된다. */
function checkEnglishBlocks(source: LessonSource, verse: Verse, distractors: string[], graph: LexemeGraph): string[] {
  const { token_start: start, token_end: end } = verse.excerpt;
  const used = new Set(verse.tokens.slice(start, end + 1).map((token) => token.toLowerCase()));
  const sameMeaning = new Set(
    chunksOf(source, verse)
      .flatMap((chunk) => graph.synonymsOf(chunk.lemma))
      .flatMap((lemma) => lemma.toLowerCase().split(' '))
      .filter((word) => !used.has(word)),
  );
  return distractors
    .filter((word) => sameMeaning.has(word.toLowerCase()))
    .map((word) => `오답 블록 "${word}"가 구간의 표현과 뜻이 같음`);
}

function checkTranslation(source: LessonSource, verse: Verse, task: TaskOf<'translate_ko'>): string[] {
  const { blocks, distractors, accepted_orders: orders = [], ko_chunks: ranges } = task;
  const all = blocks.map((_, index) => index).join();
  const answers = new Set(blocks.map(koreanOnly));
  const lemmas = new Set(
    chunksOf(source, verse).filter((chunk) => chunk.is_core !== false).map((chunk) => chunk.lemma),
  );
  return [
    ...(koreanOnly(blocks.join('')) === koreanOnly(verse.excerpt_ko)
      ? []
      : [`한국어 블록을 이은 "${blocks.join(' ')}"가 구간 해석 "${verse.excerpt_ko}"와 다름`]),
    ...(distractors.length > 0 ? [] : ['한국어 오답 블록이 없음']),
    ...distractors
      .filter((block) => answers.has(koreanOnly(block)))
      .map((block) => `한국어 오답 블록 "${block}"가 정답 블록과 같음`),
    ...orders
      .filter((order) => [...order].sort((a, b) => a - b).join() !== all)
      .map((order) => `accepted_orders [${order}]가 모든 블록을 한 번씩 쓰지 않음`),
    ...ranges.flatMap(({ lemma, block_start: start, block_end: end }) => [
      ...(isInteger(start) && isInteger(end) && start >= 0 && start <= end && end < blocks.length
        ? []
        : [`ko_chunks "${lemma}"의 블록 범위 ${start}~${end}가 잘못됨`]),
      ...(lemmas.has(lemma) ? [] : [`ko_chunks "${lemma}"가 이 구절의 핵심 표현이 아님`]),
    ]),
  ];
}

/** 영어로 완성하기는 학습자가 완성한 번역을 보고 푼다. 그래서 번역이 먼저 있어야 한다. */
function checkTaskOrder(tasks: AssembleTask[], verseId: string): string[] {
  const positions = (mode: 'translate_ko' | 'word_bank') =>
    tasks.flatMap((task, index) => (task.mode === mode && task.verse_id === verseId ? [index] : []));
  const translate = positions('translate_ko');
  const build = positions('word_bank');
  return [
    ...(translate.length === 1 ? [] : [`${verseId}: 한국어로 번역하기가 ${translate.length}개임 (1개여야 함)`]),
    ...(build.length === 1 ? [] : [`${verseId}: 영어로 완성하기가 ${build.length}개임 (1개여야 함)`]),
    ...(translate.length === 1 && build.length === 1 && translate[0]! > build[0]!
      ? [`${verseId}: 한국어로 번역하기가 영어로 완성하기보다 뒤에 있음`]
      : []),
  ];
}

function checkAssemble(source: LessonSource, graph: LexemeGraph): string[] {
  const tasks = stepsOf(source, 'assemble').flatMap((step) => step.payload.tasks);
  const verses = new Map(source.verses.map((verse) => [verse.verse_id, verse]));
  return [
    ...source.verses.flatMap((verse) => checkTaskOrder(tasks, verse.verse_id)),
    ...tasks.flatMap((task): string[] => {
      if (!TASK_MODES.includes(task.mode)) return [`알 수 없는 문제 유형 "${task.mode}"`];
      if (task.mode === 'cloze') {
        const synonyms = graph.synonymsOf(task.target_lemma);
        return [
          ...checkChoices('빈칸 문제', task.choices, task.answer_index),
          ...task.choices
            .filter((choice) => synonyms.includes(choice))
            .map((choice) => `빈칸 문제: 보기 "${choice}"가 정답과 뜻이 같음`),
        ];
      }
      const verse = verses.get(task.verse_id);
      if (!verse) return []; // 없는 구절은 다른 검사가 찾는다
      return task.mode === 'translate_ko'
        ? checkTranslation(source, verse, task)
        : checkEnglishBlocks(source, verse, task.distractors ?? [], graph);
    }),
  ];
}

/** 네 단계의 순서와 각 문제를 검사한다. transfer 표현은 validate.ts가 함께 검사한다. */
export function validateSteps(source: LessonSource, graph: LexemeGraph): string[] {
  const order = source.steps.map((step) => step.type);
  return [
    ...(order.join() === STEP_ORDER.join()
      ? []
      : [`단계가 ${STEP_ORDER.join(', ')} 순서로 한 번씩 있어야 함 (현재 ${order.join(', ')})`]),
    ...checkWarmup(source, graph),
    ...checkAssemble(source, graph),
  ];
}
