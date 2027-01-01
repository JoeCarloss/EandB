// 실행: npm run build:release [-- 기본주소]
// dist/content/에 만들어진 파일을 GitHub Releases의 'content' 태그에 올리면 앱이 받아 간다.
// 콘텐츠 DB를 먼저, manifest.json을 나중에 올린다. 순서가 바뀌면 앱이 없는 파일을 찾는다.
import { join } from 'node:path';

import { buildRelease } from './content/release.ts';

const DEFAULT_URL = 'https://github.com/JoeCarloss/EandB/releases/download/content';
const outputDir = join('dist', 'content');

try {
  const { kg } = buildRelease('content', outputDir, process.argv[2] ?? DEFAULT_URL);
  console.log(`${outputDir} 생성: 콘텐츠 버전 ${kg.version}, ${kg.size_bytes}바이트`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
