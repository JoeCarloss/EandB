// 실행: npm run build:content (승인한 레슨만) 또는 npm run build:content:dev (미승인 레슨도 포함)
import { join } from 'node:path';

import { buildContent } from './content/build.ts';

const outputPath = join('assets', 'content.db');

try {
  const allowUnapproved = process.argv.includes('--dev');
  const result = buildContent('content', outputPath, { allowUnapproved });
  if (allowUnapproved) console.log('개발용 빌드: 승인을 검사하지 않음. 배포하지 말 것');
  console.log(`${outputPath} 생성: 레슨 ${result.lessons}개, 표현 ${result.lexemes}개`);
  for (const { id, lemma } of result.newLexemes) console.log(`  새 ID ${id}: ${lemma}`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
