import type { Db } from '../db/types';

/** 앱에 든 콘텐츠. 앱을 켤 때마다 앱 안의 것으로 덮어쓴다. */
export const BUNDLED_FILE = 'content.db';
/** 내려받는 중인 파일. 검사를 통과하기 전까지 이 이름을 쓴다. */
export const DOWNLOAD_FILE = 'content-download.db';

/** 버전마다 이름이 달라서 새 버전을 받아도 쓰고 있는 파일을 건드리지 않는다. */
export const fileOfVersion = (version: number): string => `content-v${version}.db`;

/** 업데이트가 만든 파일인가. SQLite가 옆에 만드는 -wal, -shm, -journal도 포함한다. */
export const isUpdateFile = (name: string): boolean =>
  /^content-(v\d+|download)\.db(-wal|-shm|-journal)?$/.test(name);

export type ReadDb = Pick<Db, 'getFirstAsync' | 'getAllAsync'>;

/** DB 폴더의 파일 다루기. 앱은 Expo로, 테스트는 Node로 구현한다. 이름은 폴더를 뺀 파일 이름이다. */
export interface ContentFiles {
  /** 별도 연결로 열어 읽고 닫는다. */
  read<T>(name: string, task: (db: ReadDb) => Promise<T>): Promise<T>;
  /** ATTACH에 넘길 경로 */
  pathOf(name: string): string;
  list(): string[];
  remove(name: string): void;
  move(from: string, to: string): void;
  download(url: string, name: string): Promise<void>;
  /** 소문자 16진수 */
  sha256(name: string): Promise<string>;
}
