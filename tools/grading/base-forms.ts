import lemmatize from 'wink-lemmatizer';

/** 품사를 모르므로 명사, 동사, 형용사로 본 원형을 모두 돌려준다. */
export const baseForms = (word: string): string[] => [
  lemmatize.noun(word),
  lemmatize.verb(word),
  lemmatize.adjective(word),
];
