import type { LocalDate } from '../domain/local-date';
import { CONTENT_SCHEMA_VERSION } from '../db/content-schema-version';
import type { Db } from '../db/types';
import { findContentProblem } from './check-content';
import { DOWNLOAD_FILE, fileOfVersion, type ContentFiles } from './content-files';
import { loadInstalledContent, saveInstalledContent } from './installed-content';
import { isUsable, parseManifest } from './manifest';

export type UpdateResult =
  | { status: 'already_checked' }
  | { status: 'up_to_date' }
  | { status: 'rejected'; reason: string }
  /** 다음에 앱을 켤 때부터 쓴다. */
  | { status: 'installed'; version: number };

export interface UpdateOptions {
  db: Db;
  files: ContentFiles;
  fetchManifest: () => Promise<unknown>;
  appVersion: string;
  today: LocalDate;
  now: Date;
}

const LAST_CHECK = 'kg_last_check';

async function currentKgVersion(db: Db): Promise<number> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM content.meta WHERE key = 'kg_version'",
    [],
  );
  // 이미 받아 두고 다음 실행을 기다리는 버전이 있으면 그것과 비교한다.
  return Math.max(Number(row?.value), (await loadInstalledContent(db))?.version ?? 0);
}

async function downloadAndInstall(options: UpdateOptions): Promise<UpdateResult> {
  const { db, files, appVersion, now } = options;
  const kg = parseManifest(await options.fetchManifest());
  const current = {
    kgVersion: await currentKgVersion(db),
    schemaVersion: CONTENT_SCHEMA_VERSION,
    appVersion,
  };
  if (!kg || !isUsable(kg, current)) return { status: 'up_to_date' };

  try {
    await files.download(kg.url, DOWNLOAD_FILE);
    if ((await files.sha256(DOWNLOAD_FILE)) !== kg.sha256) {
      return { status: 'rejected', reason: '해시가 다름' };
    }
    const learned = await db.getAllAsync<{ id: number }>('SELECT lexeme_id AS id FROM user_lexeme_state', []);
    const problem = await findContentProblem(files, DOWNLOAD_FILE, kg.version, learned.map(({ id }) => id));
    if (problem) return { status: 'rejected', reason: problem };

    const fileName = fileOfVersion(kg.version);
    files.move(DOWNLOAD_FILE, fileName);
    // 기록이 마지막이다. 이 앞에서 앱이 꺼지면 남은 파일은 다음 실행 때 지워진다.
    await saveInstalledContent(db, { version: kg.version, fileName }, now);
    return { status: 'installed', version: kg.version };
  } finally {
    for (const name of files.list()) if (name.startsWith(DOWNLOAD_FILE)) files.remove(name);
  }
}

/**
 * 하루 한 번 새 콘텐츠를 확인해 받아 둔다. 네트워크 오류는 그대로 던지고 확인한 날로 치지 않아,
 * 다음에 앱을 켤 때 다시 시도한다. 잘못된 파일이면 그날은 다시 받지 않는다.
 */
export async function updateContent(options: UpdateOptions): Promise<UpdateResult> {
  const { db, today } = options;
  const last = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_state WHERE key = ?', [LAST_CHECK]);
  if (last?.value === today) return { status: 'already_checked' };
  const result = await downloadAndInstall(options);
  await db.runAsync('INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)', [LAST_CHECK, today]);
  return result;
}
