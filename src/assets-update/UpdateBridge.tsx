import Constants from 'expo-constants';
import { useEffect } from 'react';

import { useDatabase } from '../db/DatabaseProvider';
import { toLocalDate } from '../domain/local-date';
import { expoContentFiles } from './expo-content-files';
import { updateContent } from './update-content';

/** 개발 중에는 EXPO_PUBLIC_MANIFEST_URL로 로컬 서버를 가리킬 수 있다. */
const MANIFEST_URL =
  process.env.EXPO_PUBLIC_MANIFEST_URL ??
  'https://github.com/JoeCarloss/EandB/releases/download/content/manifest.json';
const TIMEOUT_MS = 10_000;

async function fetchManifest(): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(MANIFEST_URL, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`매니페스트 응답 ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/** 화면은 없다. 앱이 켜지면 뒤에서 새 콘텐츠를 확인한다. 실패해도 사용자에게 알리지 않는다. */
export function UpdateBridge() {
  const db = useDatabase();

  useEffect(() => {
    const now = new Date();
    updateContent({
      db,
      files: expoContentFiles,
      fetchManifest,
      appVersion: Constants.expoConfig?.version ?? '0',
      today: toLocalDate(now),
      now,
    }).then(
      (result) => console.log('콘텐츠 업데이트:', JSON.stringify(result)),
      (error: unknown) => console.log('콘텐츠 업데이트를 확인하지 못함:', String(error)),
    );
  }, [db]);

  return null;
}
