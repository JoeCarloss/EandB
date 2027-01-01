import { findWrongPositions, subtract, type GradeResult } from './grading';

/** 공백과 문장부호를 무시한다. */
const normalize = (text: string): string => text.replace(/[^\p{L}\p{N}]/gu, '');

/**
 * 한국어 블록 배열을 채점한다. 모범 어순이나 허용한 다른 어순과 같으면 정답이다.
 * wrongPositions는 어느 어순과 비교했든 blocks의 위치로 돌려준다.
 */
export function gradeKorean(blocks: string[], acceptedOrders: number[][], answerBlocks: string[]): GradeResult {
  const expected = blocks.map(normalize);
  const answer = answerBlocks.map(normalize);
  const orders = [blocks.map((_, index) => index), ...acceptedOrders];
  const isCorrect = orders.some((order) => order.map((index) => expected[index]).join('') === answer.join(''));
  if (isCorrect) return { isCorrect, wrongPositions: [], errorType: null };

  // 학습자가 만들려던 어순과 비교해야 맞게 놓은 표현까지 복습으로 보내지 않는다.
  const wrongPositions = orders
    .map((order) =>
      findWrongPositions(order.map((index) => expected[index]!), answer).map((position) => order[position]!),
    )
    .reduce((closest, wrong) => (wrong.length < closest.length ? wrong : closest))
    .sort((a, b) => a - b);
  const sameWords = subtract(expected, answer).length === 0 && subtract(answer, expected).length === 0;
  return { isCorrect, wrongPositions, errorType: sameWords ? 'word_order' : 'wrong_word' };
}

/** 맞힌 블록을 이어 문장으로 만든다. 블록에 없는 끝의 문장부호는 모범 번역을 따른다. */
export function composeTranslation(answerBlocks: string[], modelTranslation: string): string {
  const sentence = answerBlocks.join(' ');
  if (normalize(sentence) === normalize(modelTranslation)) return modelTranslation;
  const ending = /[^\p{L}\p{N}]*$/u.exec(modelTranslation)![0];
  return sentence.replace(/[^\p{L}\p{N}]*$/u, '') + ending;
}
