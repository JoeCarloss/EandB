import { importDatabaseFromAssetAsync, openDatabaseAsync } from 'expo-sqlite';

import type { Db } from './types';
import { migrateUserDb } from './user-schema';

const CONTENT_DB = 'content.db';
const USER_DB = 'user.db';

async function openDatabase(): Promise<Db> {
  // 앱에 든 content.db로 항상 덮어쓴다. 사용자 데이터가 없는 파일이라 안전하다.
  // M5에서 내려받은 버전이 생기면 더 새로운 쪽을 고르도록 바꾼다.
  await importDatabaseFromAssetAsync(CONTENT_DB, {
    assetId: require('../../assets/content.db'),
    forceOverwrite: true,
  });
  const db = await openDatabaseAsync(USER_DB);
  await migrateUserDb(db);
  // content.db의 테이블은 쿼리에서 content.lexeme처럼 쓴다. 쓰기는 하지 않는다.
  const contentPath = db.databasePath.replace(/^file:\/\//, '').replace(/[^/]+$/, CONTENT_DB);
  await db.runAsync('ATTACH DATABASE ? AS content', [contentPath]);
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
