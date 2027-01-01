import type { Db } from '../db/types';
import { findContentProblem, readKgVersion } from './check-content';
import { BUNDLED_FILE, isUpdateFile, type ContentFiles } from './content-files';

interface InstalledContent {
  version: number;
  fileName: string;
}

// file_path에는 파일 이름만 넣는다. iOS는 앱을 업데이트하면 폴더의 전체 경로가 바뀐다.
export function loadInstalledContent(db: Db): Promise<InstalledContent | null> {
  return db.getFirstAsync<InstalledContent>(
    "SELECT version, file_path AS fileName FROM installed_asset WHERE kind = 'kg'",
    [],
  );
}

export async function saveInstalledContent(db: Db, { version, fileName }: InstalledContent, now: Date) {
  await db.runAsync(
    "INSERT OR REPLACE INTO installed_asset (kind, version, file_path, installed_at) VALUES ('kg', ?, ?, ?)",
    [version, fileName, now.toISOString()],
  );
}

/** 쓸 파일을 고른다. 내려받은 것이 멀쩡하고 앱에 든 것보다 새로울 때만 그것을 쓴다. */
async function chooseFile(db: Db, files: ContentFiles): Promise<string> {
  const installed = await loadInstalledContent(db);
  if (!installed) return BUNDLED_FILE;
  const isNewer = installed.version > (await readKgVersion(files, BUNDLED_FILE));
  if (isNewer && !(await findContentProblem(files, installed.fileName, installed.version, []))) {
    return installed.fileName;
  }
  await db.runAsync("DELETE FROM installed_asset WHERE kind = 'kg'", []);
  return BUNDLED_FILE;
}

/**
 * 콘텐츠를 골라 content라는 이름으로 붙인다. 앱을 켤 때 한 번 부른다.
 * 새 버전으로 바뀌는 것도 이때뿐이라 레슨 도중에 내용이 바뀌지 않는다.
 */
export async function attachContent(db: Db, files: ContentFiles): Promise<void> {
  const active = await chooseFile(db, files);
  // 지난 버전과, 내려받다가 앱이 꺼져 남은 파일을 지운다.
  for (const name of files.list()) {
    if (isUpdateFile(name) && name !== active) files.remove(name);
  }
  await db.runAsync('ATTACH DATABASE ? AS content', [files.pathOf(active)]);
}
