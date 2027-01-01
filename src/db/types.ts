/**
 * DB 함수가 쓰는 최소 기능. expo-sqlite의 SQLiteDatabase가 그대로 들어맞고,
 * 테스트에서는 Node 내장 SQLite로 대신한다.
 */
export type SqlValue = string | number | null;

export interface Db {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlValue[]): Promise<unknown>;
  getFirstAsync<T>(source: string, params: SqlValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params: SqlValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
