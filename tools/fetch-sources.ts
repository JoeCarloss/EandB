// 실행: npm run fetch:sources
// 성경 원본과 CEFR-J 단어 목록을 content/source/에 내려받는다. 이 폴더는 git에 넣지 않는다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { sha256, type SourceFile } from './content/source-texts.ts';

const dir = join('content', 'source');

async function fetchSource({ file, url, sha256: expected }: SourceFile): Promise<string> {
  const path = join(dir, file);
  if (existsSync(path) && sha256(readFileSync(path)) === expected) return `${file}: 이미 있음`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${file}: 내려받기 실패 (${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha256(bytes) !== expected) throw new Error(`${file}: 해시가 sources.json과 달라 저장하지 않음`);
  writeFileSync(path, bytes);
  return `${file}: 내려받음`;
}

try {
  mkdirSync(dir, { recursive: true });
  const sources = JSON.parse(readFileSync(join('content', 'sources.json'), 'utf8')) as SourceFile[];
  for (const message of await Promise.all(sources.map(fetchSource))) console.log(message);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
