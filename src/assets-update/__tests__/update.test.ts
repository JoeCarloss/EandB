/** @jest-environment node */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, get as httpGet, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { buildContent } from '../../../tools/content/build';
import { buildRelease } from '../../../tools/content/release';
import { SCHEMA_VERSION } from '../../../tools/content/schema';
import { approveAll, sourceTextsFrom } from '../../../tools/content/test-support/content-fixtures';
import { CONTENT_SCHEMA_VERSION } from '../../db/content-schema-version';
import { loadHome } from '../../db/overview';
import { completeLesson, recordLessonAnswers } from '../../db/progress';
import { loadDueCards } from '../../db/review';
import { wrap } from '../../db/test-support/open-test-db';
import type { Db } from '../../db/types';
import { migrateUserDb } from '../../db/user-schema';
import { loadWords } from '../../db/words';
import type { ContentFiles } from '../content-files';
import { attachContent, loadInstalledContent } from '../installed-content';
import { compareVersions, isUsable, parseManifest } from '../manifest';
import { updateContent } from '../update-content';

const CONTENT = join(__dirname, '../../../content');
const LESSON = 'gen-001-01';
const LAST_LESSON = 'matt-005-13';
const sourceTexts = sourceTextsFrom(CONTENT);
const DAY1 = new Date(2027, 0, 10, 9);

let root: string; // 시험용 폴더 전체
let appDir: string; // 앱의 DB 폴더
let served: string; // 배포 서버의 폴더
let server: Server;
let baseUrl: string;
/** 서버가 파일을 보내다 끊는 상황 */
let cutConnection: boolean;

/** jest-expo가 fetch를 가짜로 바꾸므로 Node의 http를 직접 쓴다. */
const get = (url: string) =>
  new Promise<{ bytes: Buffer; error?: Error }>((resolve) => {
    httpGet(url, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('error', (error) => resolve({ bytes: Buffer.concat(chunks), error }));
      response.on('end', () => resolve({ bytes: Buffer.concat(chunks) }));
    });
  });

const files: ContentFiles = {
  async read(name, task) {
    const raw = new DatabaseSync(join(appDir, name));
    try {
      return await task(wrap(raw));
    } finally {
      raw.close();
    }
  },
  pathOf: (name) => join(appDir, name),
  list: () => readdirSync(appDir),
  remove: (name) => rmSync(join(appDir, name)),
  move: (from, to) => renameSync(join(appDir, from), join(appDir, to)),
  download: async (url, name) => {
    const { bytes, error } = await get(url);
    writeFileSync(join(appDir, name), bytes); // 끊기면 받은 만큼 남는다
    if (error) throw error;
  },
  sha256: async (name) => createHash('sha256').update(readFileSync(join(appDir, name))).digest('hex'),
};

/** 앱을 켠다. 앱에 든 콘텐츠를 풀고, 쓸 콘텐츠를 골라 붙인다. */
async function launch(): Promise<{ db: Db; close: () => void }> {
  cpSync(join(root, 'bundled.db'), join(appDir, 'content.db'));
  const raw = new DatabaseSync(join(appDir, 'user.db'));
  const db = wrap(raw);
  await migrateUserDb(db);
  await attachContent(db, files);
  return { db, close: () => raw.close() };
}
const withApp = async <T>(task: (db: Db) => Promise<T>): Promise<T> => {
  const app = await launch();
  try {
    return await task(app.db);
  } finally {
    app.close();
  }
};
const update = (db: Db, today = '2027-01-10', appVersion = '1.0.0') =>
  updateContent({
    db,
    files,
    fetchManifest: async () => JSON.parse((await get(`${baseUrl}/manifest.json`)).bytes.toString()),
    appVersion,
    today,
    now: DAY1,
  });
const activeVersion = async (db: Db) =>
  (await db.getFirstAsync<{ value: string }>("SELECT value FROM content.meta WHERE key = 'kg_version'", []))?.value;
const updateFiles = () => readdirSync(appDir).filter((name) => name.startsWith('content-'));

/** content/의 복사본. 시험용으로 승인 표시를 하고 고친다. */
function copyContent(name: string): string {
  const dir = join(root, name);
  cpSync(CONTENT, dir, { recursive: true, filter: (path) => !path.endsWith('/source') });
  return dir;
}

/** 제목이 바뀐 새 버전을 배포한다. */
function publish(version: number, edit: (dir: string) => void = () => {}) {
  const dir = copyContent(`source-${version}`);
  const change = (path: string, apply: (json: any) => void) => {
    const json = JSON.parse(readFileSync(join(dir, path), 'utf8'));
    apply(json);
    writeFileSync(join(dir, path), JSON.stringify(json));
  };
  change('meta.json', (meta) => { meta.kg_version = version; });
  change(`lessons/${LESSON}.json`, (source) => { source.lesson.title_ko = `버전 ${version}`; });
  edit(dir);
  approveAll(dir);
  return buildRelease(dir, served, baseUrl, sourceTexts);
}
const editManifest = (changes: object) => {
  const path = join(served, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  writeFileSync(path, JSON.stringify({ kg: { ...manifest.kg, ...changes } }));
};
/** 배포 파일을 고치고 해시도 맞춘다. 스모크 테스트에서만 걸리게 하기 위함이다. */
const tamper = (version: number, apply: (path: string) => void) => {
  const path = join(served, `content-v${version}.db`);
  apply(path);
  editManifest({ sha256: createHash('sha256').update(readFileSync(path)).digest('hex') });
};
const runSql = (sql: string) => (path: string) => {
  const raw = new DatabaseSync(path);
  raw.exec('PRAGMA foreign_keys = OFF');
  raw.exec(sql);
  raw.close();
};

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'update-'));
  appDir = join(root, 'app');
  served = join(root, 'served');
  cutConnection = false;
  buildContent(copyContent('bundled'), join(root, 'bundled.db'), { allowUnapproved: true, sourceTexts });
  cpSync(join(root, 'bundled.db'), join(appDir, 'content.db'));
  server = createServer((request, response) => {
    const path = join(served, request.url!);
    if (!existsSync(path)) return void response.writeHead(404).end('{}');
    const bytes = readFileSync(path);
    response.writeHead(200, { 'content-length': bytes.length });
    if (!cutConnection || !path.endsWith('.db')) return void response.end(bytes);
    response.write(bytes.subarray(0, 20_000), () => setTimeout(() => response.destroy(), 20));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(root, { recursive: true, force: true });
});

test('새 버전을 받으면 다음 실행부터 쓰고, 학습 기록은 그대로다', async () => {
  publish(2);
  const before = await withApp(async (db) => {
    await recordLessonAnswers(db, {
      lessonId: LESSON, stepType: 'warmup', responseMs: 1,
      answers: [{ lexemeId: 1, result: 'correct' }, { lexemeId: 2, result: 'wrong' }],
    }, DAY1);
    await completeLesson(db, LESSON, 50, [], DAY1);
    expect(await update(db)).toEqual({ status: 'installed', version: 2 });
    expect(await activeVersion(db)).toBe('1'); // 켜져 있는 동안에는 바뀌지 않는다
    return userData(db);
  });

  await withApp(async (db) => {
    expect(await activeVersion(db)).toBe('2');
    expect(await userData(db)).toEqual(before);
    const home = await loadHome(db, new Date(2027, 0, 11, 9));
    expect(home).toMatchObject({ learningDays: 1, dueCount: 2, shortVerse: { isReplay: false, lesson: { id: LAST_LESSON } } });
    expect((await loadDueCards(db, '2027-01-11')).map((card) => card.lemma)).toEqual(['in the beginning', 'create']);
  });
  expect(updateFiles()).toEqual(['content-v2.db']);
});

test('배운 표현이 폐기되어도 새 콘텐츠를 설치하고, 복습에는 내지 않는다', async () => {
  const retire = (isDefinitionKept: boolean) => (dir: string) => {
    const edit = (path: string, apply: (json: any) => unknown) => {
      const file = join(dir, path);
      writeFileSync(file, JSON.stringify(apply(JSON.parse(readFileSync(file, 'utf8')))));
    };
    const lesson = JSON.parse(readFileSync(join(dir, `lessons/${LAST_LESSON}.json`), 'utf8'));
    const gone = lesson.lexemes.filter((lexeme: { lemma: string }) => lexeme.lemma !== 'earth');
    const isGone = (lemma: string) => gone.some((lexeme: { lemma: string }) => lexeme.lemma === lemma);
    rmSync(join(dir, `lessons/${LAST_LESSON}.json`));
    edit('lesson-ids.json', (ids) => ids.map((e: { id: string }) => (e.id === LAST_LESSON ? { ...e, deprecated: true } : e)));
    edit('lexeme-ids.json', (ids) => ids.map((e: { lemma: string }) => (isGone(e.lemma) ? { ...e, deprecated: true } : e)));
    if (isDefinitionKept) edit('retired-lexemes.json', () => gone);
  };
  // 정의를 옮기지 않으면 배포 파일이 만들어지지 않는다.
  expect(() => publish(2, retire(false))).toThrow('정의가 retired-lexemes.json에 없음');

  publish(3, retire(true));
  const before = await withApp(async (db) => {
    await recordLessonAnswers(db, {
      lessonId: LAST_LESSON, stepType: 'warmup', responseMs: 1,
      answers: [{ lexemeId: 4, result: 'wrong' }, { lexemeId: 6, result: 'wrong' }, { lexemeId: 7, result: 'correct' }],
    }, DAY1);
    await completeLesson(db, LAST_LESSON, 50, [], DAY1);
    expect(await update(db)).toEqual({ status: 'installed', version: 3 });
    return userData(db);
  });
  await withApp(async (db) => {
    expect(await activeVersion(db)).toBe('3');
    expect(await userData(db)).toEqual(before);
    expect((await loadDueCards(db, '2027-01-11')).map((card) => card.lemma)).toEqual(['earth']);
    // 없어진 레슨의 완료 기록은 남고, 오늘의 레슨은 새 목록에서 다시 고른다.
    expect(await db.getAllAsync('SELECT lesson_id, status FROM lesson_progress', [])).toEqual([
      { lesson_id: LAST_LESSON, status: 'completed' },
    ]);
    expect(await loadHome(db, DAY1)).toMatchObject({ learningDays: 1, shortVerse: { isReplay: false, lesson: { id: LESSON } } });
    expect((await loadWords(db)).map((word) => word.lemma)).toEqual(['earth']);
  });
});

async function userData(db: Db) {
  const tables = ['user_lexeme_state', 'review_log', 'lesson_progress', 'daily_activity'];
  return Promise.all(tables.map((table) => db.getAllAsync(`SELECT * FROM ${table}`, [])));
}

test('더 새로운 버전을 받으면 지난 버전의 파일을 지운다', async () => {
  publish(2);
  await withApp((db) => update(db));
  publish(3);
  await withApp((db) => update(db, '2027-01-11'));
  expect(updateFiles().sort()).toEqual(['content-v2.db', 'content-v3.db']); // 쓰고 있는 2는 아직 남긴다
  expect(await withApp(activeVersion)).toBe('3');
  expect(updateFiles()).toEqual(['content-v3.db']);
});

test.each<[string, () => void, RegExp]>([
  ['해시가 다름', () => editManifest({ sha256: '0'.repeat(64) }), /해시/],
  ['DB가 아닌 파일', () => tamper(2, (path) => writeFileSync(path, 'not a database')), /열 수 없음/],
  ['테이블이 비어 있음', () => tamper(2, runSql('DELETE FROM lesson_step')), /lesson_step/],
  ['테이블이 없음', () => tamper(2, runSql('DROP TABLE usage_example')), /열 수 없음/],
  ['DB의 스키마 버전이 다름', () => tamper(2, runSql("UPDATE meta SET value = '9' WHERE key = 'schema_version'")), /스키마/],
  ['DB의 콘텐츠 버전이 다름', () => tamper(2, runSql("UPDATE meta SET value = '7' WHERE key = 'kg_version'")), /콘텐츠 버전/],
  ['학습한 표현의 ID가 없음', () => tamper(2, runSql('UPDATE lexeme SET id = 99 WHERE id = 1')), /학습한 표현이 없음: 1/],
])('거부하고 기존 버전을 유지한다: %s', async (_name, breakIt, reason) => {
  publish(2);
  breakIt();
  await withApp(async (db) => {
    await recordLessonAnswers(db, {
      lessonId: LESSON, stepType: 'warmup', responseMs: 1, answers: [{ lexemeId: 1, result: 'correct' }],
    }, DAY1);
    expect(await update(db)).toEqual({ status: 'rejected', reason: expect.stringMatching(reason) });
    expect(updateFiles()).toEqual([]);
    expect(await update(db)).toEqual({ status: 'already_checked' }); // 같은 날 다시 받지 않는다
  });
  expect(await withApp(activeVersion)).toBe('1');
});

test('다운로드가 끊기면 기존 버전을 유지하고, 같은 날 다시 시도한다', async () => {
  publish(2);
  cutConnection = true;
  await withApp(async (db) => {
    await expect(update(db)).rejects.toThrow();
    expect(updateFiles()).toEqual([]);
  });
  cutConnection = false;
  await withApp(async (db) => {
    expect(await activeVersion(db)).toBe('1');
    expect(await update(db)).toEqual({ status: 'installed', version: 2 });
  });
});

test('매니페스트를 읽지 못하면 오류를 던지고 확인한 날로 치지 않는다', async () => {
  await withApp(async (db) => {
    await expect(
      updateContent({ db, files, fetchManifest: async () => { throw new Error('오프라인'); }, appVersion: '1.0.0', today: '2027-01-10', now: DAY1 }),
    ).rejects.toThrow('오프라인');
    publish(2);
    expect(await update(db)).toMatchObject({ status: 'installed' });
  });
});

test('내려받다가 앱이 꺼져 남은 파일은 다음 실행 때 지운다', async () => {
  for (const name of ['content-download.db', 'content-download.db-wal', 'content-v2.db']) {
    writeFileSync(join(appDir, name), 'partial');
  }
  expect(await withApp(activeVersion)).toBe('1');
  expect(updateFiles()).toEqual([]);
});

test.each<[string, () => void]>([
  ['손상됨', () => writeFileSync(join(appDir, 'content-v2.db'), 'broken')],
  ['사라짐', () => rmSync(join(appDir, 'content-v2.db'))],
])('받아 둔 파일이 %s: 앱에 든 콘텐츠로 돌아간다', async (_name, breakIt) => {
  publish(2);
  await withApp((db) => update(db));
  breakIt();
  await withApp(async (db) => {
    expect(await activeVersion(db)).toBe('1');
    expect(await loadInstalledContent(db)).toBeNull();
  });
  expect(updateFiles()).toEqual([]);
});

test('앱 업데이트로 앱에 든 콘텐츠가 더 새로워지면 그것을 쓴다', async () => {
  publish(2);
  await withApp((db) => update(db));
  publish(3);
  cpSync(join(served, 'content-v3.db'), join(root, 'bundled.db'));
  expect(await withApp(activeVersion)).toBe('3');
  expect(updateFiles()).toEqual([]);
});

describe('매니페스트', () => {
  const kg = { version: 2, schema_version: 1, min_app_version: '1.0.0', url: 'https://x/a.db', sha256: 'a'.repeat(64) };
  const current = { kgVersion: 1, schemaVersion: 1, appVersion: '1.0.0' };

  test.each([
    ['새 버전', {}, true],
    ['같은 버전', { version: 1 }, false],
    ['다른 스키마', { schema_version: 2 }, false],
    ['더 높은 앱 버전 필요', { min_app_version: '1.0.1' }, false],
  ])('%s', (_name, changes, expected) => {
    expect(isUsable(parseManifest({ kg: { ...kg, ...changes } })!, current)).toBe(expected);
  });

  test.each([{ version: '2' }, { sha256: 'abc' }, { url: undefined }, { min_app_version: 'v1' }])(
    '형식이 잘못되면 실패한다: %j',
    (changes) => {
      expect(() => parseManifest({ kg: { ...kg, ...changes } })).toThrow('kg 항목');
    },
  );

  test('kg가 없으면 받을 것이 없다', () => {
    expect(parseManifest({})).toBeNull();
    expect(parseManifest(null)).toBeNull();
  });

  test('버전은 숫자로 비교한다', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.0', '2')).toBeLessThan(0);
  });
});

test('앱과 빌드 도구의 스키마 버전이 같다', () => {
  expect(CONTENT_SCHEMA_VERSION).toBe(SCHEMA_VERSION);
});
