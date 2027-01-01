import { importDatabaseFromAssetAsync, openDatabaseAsync } from 'expo-sqlite';

import { BUNDLED_FILE } from '../assets-update/content-files';
import { expoContentFiles } from '../assets-update/expo-content-files';
import { attachContent } from '../assets-update/installed-content';
import type { Db } from './types';
import { migrateUserDb } from './user-schema';

const USER_DB = 'user.db';

async function openDatabase(): Promise<Db> {
  // 앱에 든 content.db로 항상 덮어쓴다. 사용자 데이터가 없는 파일이라 안전하다.
  await importDatabaseFromAssetAsync(BUNDLED_FILE, {
    assetId: require('../../assets/content.db'),
    forceOverwrite: true,
  });
  const db = await openDatabaseAsync(USER_DB);
  await migrateUserDb(db);
  // content.db의 테이블은 쿼리에서 content.lexeme처럼 쓴다. 쓰기는 하지 않는다.
  await attachContent(db, expoContentFiles);
  return db;
}

let opening: Promise<Db> | undefined;

/** 앱 전체가 연결 하나를 함께 쓴다. 실패하면 다음 호출에서 다시 시도한다. */
export function getDatabase(): Promise<Db> {
  opening ??= openDatabase().catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  return opening;
}
