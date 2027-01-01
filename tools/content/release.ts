import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildContent } from './build.ts';
import { SCHEMA_VERSION } from './schema.ts';
import type { ContentMeta, SourceTexts } from './types.ts';

/** 배포할 파일 두 개(콘텐츠 DB, 매니페스트)를 만든다. 승인은 항상 검사한다. 올리는 일은 하지 않는다. */
export function buildRelease(contentDir: string, outputDir: string, baseUrl: string, sourceTexts?: SourceTexts) {
  const meta = JSON.parse(readFileSync(join(contentDir, 'meta.json'), 'utf8')) as ContentMeta;
  const fileName = `content-v${meta.kg_version}.db`;
  rmSync(outputDir, { recursive: true, force: true });
  mkdirSync(outputDir, { recursive: true });
  const building = join(outputDir, 'building.db');
  buildContent(contentDir, building, { sourceTexts });
  renameSync(building, join(outputDir, fileName));

  const bytes = readFileSync(join(outputDir, fileName));
  const manifest = {
    kg: {
      version: meta.kg_version,
      schema_version: SCHEMA_VERSION,
      min_app_version: meta.min_app_version,
      url: `${baseUrl}/${fileName}`,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      size_bytes: bytes.length,
    },
  };
  writeFileSync(join(outputDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
