// 실행: npm run grade:verses
// 두 영어 번역의 모든 절을 난이도로 나눠 content/analysis/에 쓴다. 앱에는 넣지 않는다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadEnglishVerses, readSource } from './content/source-texts.ts';
import { baseForms } from './grading/base-forms.ts';
import { collectNames, gradeText } from './grading/grade.ts';
import { createLevelOf, parseCefrj } from './grading/vocabulary.ts';

const LABELS = { 1: '초급', 2: '중급', 3: '상급', null: '범위 밖' };
const HEADER =
  'verse_id,auto_level,word_count,is_complete,above_a2,b2_or_above,unlisted,archaic,subordinators,proper_nouns,hard_words';

try {
  const levelOf = createLevelOf(parseCefrj(readSource('content', 'cefrj-vocabulary-profile-1.5.csv')), baseForms);
  const dir = join('content', 'analysis');
  mkdirSync(dir, { recursive: true });

  const translations = (['engbsb', 'engwebp'] as const).map((id) => [id, loadEnglishVerses('content', id)] as const);
  const names = collectNames(translations.flatMap(([, verses]) => [...verses.values()]));

  for (const [translationId, verses] of translations) {
    const grades = [...verses].map(([id, text]) => ({
      id,
      ...gradeText(text, levelOf, names),
    }));
    const rows = grades.map(({ id, level, counts: c, isComplete, hardWords }) =>
      [id, level ?? '', c.words, Number(isComplete), c.aboveA2, c.b2OrAbove, c.unlisted, c.archaic, c.subordinators,
        c.properNouns, hardWords.join(' ')].join(','),
    );
    const path = join(dir, `${translationId}-levels.csv`);
    writeFileSync(path, [HEADER, ...rows, ''].join('\n'));

    console.log(`${path}: ${grades.length}절`);
    for (const level of [1, 2, 3, null] as const) {
      const group = grades.filter((grade) => grade.level === level);
      console.log(`  ${LABELS[`${level}`]} ${group.length}절, 완결 문장 ${group.filter((g) => g.isComplete).length}절`);
    }
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
