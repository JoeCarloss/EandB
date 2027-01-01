// 실행: npm run build:content
import { join } from 'node:path';

import { buildContent } from './content/build.ts';

const outputPath = join('assets', 'content.db');

try {
  const result = buildContent('content', outputPath);
  console.log(`${outputPath} 생성: 레슨 ${result.lessons}개, 표현 ${result.lexemes}개`);
  for (const { id, lemma } of result.newLexemes) console.log(`  새 ID ${id}: ${lemma}`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
