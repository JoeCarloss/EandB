import * as Crypto from 'expo-crypto';
import { Directory, File } from 'expo-file-system';
import { defaultDatabaseDirectory, openDatabaseAsync } from 'expo-sqlite';

import type { ContentFiles } from './content-files';

const folderPath = String(defaultDatabaseDirectory).replace(/^file:\/\//, '').replace(/\/$/, '');
const folder = new Directory(`file://${folderPath}`);
const fileOf = (name: string) => new File(folder, name);

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** ContentFiles의 앱용 구현. user.db와 같은 폴더를 쓴다. */
export const expoContentFiles: ContentFiles = {
  async read(name, task) {
    const db = await openDatabaseAsync(name, { useNewConnection: true });
    try {
      return await task(db);
    } finally {
      await db.closeAsync();
    }
  },
  pathOf: (name) => `${folderPath}/${name}`,
  list: () => folder.list().map((entry) => entry.name),
  remove: (name) => fileOf(name).delete(),
  move: (from, to) => {
    if (fileOf(to).exists) fileOf(to).delete();
    fileOf(from).moveSync(fileOf(to));
  },
  download: async (url, name) => {
    await File.downloadFileAsync(url, fileOf(name), { idempotent: true });
  },
  // 콘텐츠는 몇 MB라서 한 번에 읽어도 된다. 1GB가 넘는 SLM에는 쓸 수 없다.
  sha256: async (name) =>
    toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, await fileOf(name).bytes())),
};
