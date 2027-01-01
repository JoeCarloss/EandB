import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { SourceTexts } from './types.ts';

/** content/sources.json의 한 줄 */
export interface SourceFile {
  file: string;
  url: string;
  sha256: string;
}

// 두 목록은 같은 순서다. 영어 파일은 USFM, 개역한글 파일과 앱은 OSIS 책 코드를 쓴다.
const USFM =
  'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
const OSIS =
  'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(' ');
const OSIS_OF = new Map(USFM.map((code, index) => [code, OSIS[index]!]));

/** 'MAT 5:13' → 'Matt.5.13'. 외경처럼 쓰지 않는 책이면 null */
export function toOsis(reference: string): string | null {
  const [, code = '', chapter, verse] = /^(\w+) (\d+):(\d+)$/.exec(reference) ?? [];
  const book = OSIS_OF.get(code);
  return book ? `${book}.${chapter}.${verse}` : null;
}

/** 절 좌표 파일과 본문 파일은 같은 줄이 같은 절이다. */
export function parseLines(vref: string, corpus: string): Map<string, string> {
  const references = vref.split('\n');
  const lines = corpus.split('\n');
  if (references.length !== lines.length) {
    throw new Error(`절 좌표(${references.length}줄)와 본문(${lines.length}줄)의 줄 수가 다름`);
  }
  const verses = new Map<string, string>();
  references.forEach((reference, index) => {
    const id = toOsis(reference);
    const text = lines[index]!;
    // <range>는 앞 절에 합쳐진 절이라 자기 본문이 없다.
    if (id && text && text !== '<range>') verses.set(id, text);
  });
  return verses;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** 절 안에 다른 태그가 없는 단순한 OSIS 파일만 읽는다. 태그가 있으면 본문이 달라지므로 실패한다. */
export function parseOsis(xml: string): Map<string, string> {
  const verses = new Map<string, string>();
  for (const [, id, text] of xml.matchAll(/<verse osisID="([^"]+)">([\s\S]*?)<\/verse>/g)) {
    if (text!.includes('<')) throw new Error(`${id}: 본문 안에 태그가 있음`);
    verses.set(id!, text!.replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => ENTITIES[name]!));
  }
  return verses;
}

export const sha256 = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex');

/** 내려받은 원본을 읽는다. 기록한 해시와 다르면 다른 본문과 대조하게 되므로 실패한다. */
export function readSource(contentDir: string, file: string): string {
  const entries = JSON.parse(readFileSync(join(contentDir, 'sources.json'), 'utf8')) as SourceFile[];
  const entry = entries.find((item) => item.file === file);
  if (!entry) throw new Error(`sources.json에 ${file}이 없음`);
  const path = join(contentDir, 'source', file);
  if (!existsSync(path)) throw new Error(`${path}이 없음. 먼저 npm run fetch:sources를 실행`);
  const bytes = readFileSync(path);
  if (sha256(bytes) !== entry.sha256) throw new Error(`${path}의 해시가 sources.json과 다름`);
  return bytes.toString('utf8');
}

/** 번역본 하나의 모든 절. 열쇠는 OSIS 절 ID */
export const loadEnglishVerses = (contentDir: string, translationId: 'engbsb' | 'engwebp'): Map<string, string> =>
  parseLines(readSource(contentDir, 'vref.txt'), readSource(contentDir, `eng-${translationId}.txt`));

export function loadSourceTexts(contentDir: string): SourceTexts {
  const verses = new Map([
    ['engbsb', loadEnglishVerses(contentDir, 'engbsb')],
    ['engwebp', loadEnglishVerses(contentDir, 'engwebp')],
    ['korrv', parseOsis(readSource(contentDir, 'kor-korean.osis.xml'))],
  ]);
  return (translationId, verseId) => verses.get(translationId)?.get(verseId);
}
