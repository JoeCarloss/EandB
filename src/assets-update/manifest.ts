/** 배포 서버에 있는 버전 정보. 형식은 docs/SPEC.md 6절. SLM 항목은 M6에서 추가한다. */
export interface KgAsset {
  version: number;
  schemaVersion: number;
  minAppVersion: string;
  url: string;
  sha256: string;
}

/** 형식이 잘못된 매니페스트는 오류로 처리한다. kg 항목이 없으면 null */
export function parseManifest(value: unknown): KgAsset | null {
  const kg = (value as { kg?: Record<string, unknown> } | null)?.kg;
  if (kg === undefined) return null;
  const { version, schema_version, min_app_version, url, sha256 } = kg;
  if (
    !Number.isInteger(version) ||
    !Number.isInteger(schema_version) ||
    typeof min_app_version !== 'string' ||
    !/^\d+(\.\d+)*$/.test(min_app_version) ||
    typeof url !== 'string' ||
    typeof sha256 !== 'string' ||
    !/^[0-9a-f]{64}$/.test(sha256)
  ) {
    throw new Error(`매니페스트의 kg 항목이 잘못됨: ${JSON.stringify(kg)}`);
  }
  return {
    version: version as number,
    schemaVersion: schema_version as number,
    minAppVersion: min_app_version,
    url,
    sha256,
  };
}

/** '1.10.0'이 '1.9.0'보다 크도록 숫자로 비교한다. a가 작으면 음수 */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** 지금보다 새 버전이고, 이 앱이 읽을 수 있는가 */
export function isUsable(
  kg: KgAsset,
  current: { kgVersion: number; schemaVersion: number; appVersion: string },
): boolean {
  return (
    kg.version > current.kgVersion &&
    kg.schemaVersion === current.schemaVersion &&
    compareVersions(current.appVersion, kg.minAppVersion) >= 0
  );
}
