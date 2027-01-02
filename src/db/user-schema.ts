import type { Db } from './types';

/**
 * user.db의 스키마 변경 이력. 배포한 뒤에는 기존 항목을 고치지 말고 뒤에 추가한다.
 * 사용자의 기기에는 이미 앞 항목까지 적용되어 있기 때문이다.
 */
const MIGRATIONS = [
  // 1: 최초 스키마 (docs/SPEC.md 4.2절)
  `
CREATE TABLE user_profile (
  id             INTEGER PRIMARY KEY CHECK (id = 1),
  goal           TEXT,
  level          TEXT,               -- 'beginner' | 'intermediate' | 'advanced'
  reminder_time  TEXT,               -- 'HH:MM'
  created_at     TEXT NOT NULL
);

CREATE TABLE user_lexeme_state (
  lexeme_id      INTEGER PRIMARY KEY,
  status         TEXT NOT NULL,      -- 'learning' | 'known_claimed' | 'mastered'
  box            INTEGER NOT NULL DEFAULT 1,
  due_date       TEXT NOT NULL,
  correct_count  INTEGER NOT NULL DEFAULT 0,
  wrong_count    INTEGER NOT NULL DEFAULT 0,
  last_seen_at   TEXT
);
CREATE INDEX idx_due ON user_lexeme_state(due_date, status);

CREATE TABLE review_log (            -- 추가 전용
  id           INTEGER PRIMARY KEY,
  lexeme_id    INTEGER NOT NULL,
  lesson_id    TEXT,
  step_type    TEXT NOT NULL,
  result       TEXT NOT NULL,        -- 'correct' | 'wrong' | 'skipped_known'
  response_ms  INTEGER,
  created_at   TEXT NOT NULL
);

CREATE TABLE lesson_progress (
  lesson_id     TEXT PRIMARY KEY,
  status        TEXT NOT NULL,       -- 'started' | 'completed'
  best_score    INTEGER,
  completed_at  TEXT
);

CREATE TABLE daily_activity (
  local_date    TEXT PRIMARY KEY,
  lessons_done  INTEGER NOT NULL DEFAULT 0,
  reviews_done  INTEGER NOT NULL DEFAULT 0,
  xp            INTEGER NOT NULL DEFAULT 0  -- 쓰지 않음(Q-55). 전에 쌓인 값이 있어 칸은 남긴다
);

CREATE TABLE installed_asset (
  kind          TEXT PRIMARY KEY,    -- 'kg' | 'slm'
  version       INTEGER NOT NULL,
  file_path     TEXT NOT NULL,
  installed_at  TEXT NOT NULL
);
`,
  // 2: 학습 기록이 아닌 앱의 상태 (마지막으로 업데이트를 확인한 날 등)
  `
CREATE TABLE app_state (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);
`,
  // 3: "소리 없이 학습" 설정
  `
ALTER TABLE user_profile ADD COLUMN silent_mode INTEGER NOT NULL DEFAULT 0;
`,
  // 4: 나의 말씀 모음
  `
CREATE TABLE my_verse (
  lesson_id       TEXT NOT NULL,
  verse_id        TEXT NOT NULL,     -- 'Matt.5.13'
  translation_ko  TEXT NOT NULL,     -- 내가 완성한 번역
  completed_at    TEXT NOT NULL,
  last_shown_at   TEXT,              -- 지난 구절로 보여준 때. 고르는 순서에만 쓴다
  PRIMARY KEY (lesson_id, verse_id)
);
`,
  // 5: 완주 시간과 이탈한 단계를 보기 위한 기록. 추가 전용
  `
CREATE TABLE lesson_event (
  id          INTEGER PRIMARY KEY,
  lesson_id   TEXT NOT NULL,
  session_id  TEXT NOT NULL,         -- 레슨을 한 번 여는 동안 같은 값
  event       TEXT NOT NULL,         -- 'started' | 'step' | 'exited' | 'completed'
  step_type   TEXT,
  created_at  TEXT NOT NULL
);
`,
  // 6: 중간에 나간 레슨을 이어 하기 위한 기록. 마치면 지운다
  `
CREATE TABLE lesson_resume (
  lesson_id   TEXT PRIMARY KEY,
  kg_version  TEXT NOT NULL,         -- 콘텐츠가 바뀌면 이어 하지 않는다
  parts_done  INTEGER NOT NULL,      -- 마친 토막 수
  state       TEXT NOT NULL,         -- JSON. 마친 토막의 번역, 처음 답의 결과, 다시 풀 문제
  updated_at  TEXT NOT NULL
);
`,
];

/** 아직 적용하지 않은 변경만 순서대로 적용한다. 적용한 개수는 user_version에 남는다. */
export async function migrateUserDb(db: Db): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  for (let version = row?.user_version ?? 0; version < MIGRATIONS.length; version++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[version]!);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
