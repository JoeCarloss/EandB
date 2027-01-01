// content.db 스키마. docs/SPEC.md 4.1절과 같아야 한다.
// 앱이 읽는 구조가 바뀌면 SCHEMA_VERSION을 올린다.
export const SCHEMA_VERSION = 1;

export const SCHEMA_SQL = `
CREATE TABLE meta (
  key    TEXT PRIMARY KEY,           -- 'kg_version', 'schema_version'
  value  TEXT NOT NULL
);

CREATE TABLE translation (
  id            TEXT PRIMARY KEY,    -- 'engwebp'
  name          TEXT NOT NULL,
  lang          TEXT NOT NULL,
  license_type  TEXT NOT NULL,       -- 'public_domain' | 'licensed'
  attribution   TEXT
);

CREATE TABLE verse (                 -- 번역본과 무관한 좌표
  id       TEXT PRIMARY KEY,         -- OSIS 형식 'Gen.1.1'
  book     TEXT NOT NULL,
  chapter  INTEGER NOT NULL,
  verse    INTEGER NOT NULL
);

CREATE TABLE verse_text (
  id              INTEGER PRIMARY KEY,
  verse_id        TEXT NOT NULL REFERENCES verse(id),
  translation_id  TEXT NOT NULL REFERENCES translation(id),
  text            TEXT NOT NULL,
  tokens_json     TEXT NOT NULL,     -- 문장부호 제외 토큰 배열
  audio_url       TEXT,
  ko_gloss        TEXT,              -- 자체 번역
  UNIQUE (verse_id, translation_id)
);

CREATE TABLE lexeme (                -- KG 노드이자 SRS 단위. ID 불변
  id          INTEGER PRIMARY KEY,
  lemma       TEXT NOT NULL UNIQUE,
  kind        TEXT NOT NULL,         -- 'word' | 'chunk' | 'idiom'
  pos         TEXT,
  cefr        TEXT,                  -- CEFR-J Wordlist 기준
  register    TEXT NOT NULL DEFAULT 'everyday',  -- 'everyday' | 'literary' | 'biblical'
  ko_meaning  TEXT NOT NULL,
  audio_url   TEXT,
  deprecated  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE lexeme_relation (       -- KG 엣지
  from_id  INTEGER NOT NULL REFERENCES lexeme(id),
  to_id    INTEGER NOT NULL REFERENCES lexeme(id),
  type     TEXT NOT NULL,            -- 'everyday_equivalent' | 'synonym' | 'collocation' | 'grammar_pattern' | 'confusable'
  PRIMARY KEY (from_id, to_id, type)
);

CREATE TABLE chunk (                 -- 구절 안에서 lexeme의 출현
  id             INTEGER PRIMARY KEY,
  verse_text_id  INTEGER NOT NULL REFERENCES verse_text(id),
  lexeme_id      INTEGER NOT NULL REFERENCES lexeme(id),
  surface        TEXT NOT NULL,
  token_start    INTEGER NOT NULL,
  token_end      INTEGER NOT NULL,   -- 포함 범위
  is_core        INTEGER NOT NULL DEFAULT 1,
  note_ko        TEXT
);

CREATE TABLE usage_example (         -- 검수된 현대 예문. SLM 폴백용
  id          INTEGER PRIMARY KEY,
  lexeme_id   INTEGER NOT NULL REFERENCES lexeme(id),
  text        TEXT NOT NULL,
  ko_gloss    TEXT NOT NULL,
  audio_url   TEXT,
  source      TEXT NOT NULL,         -- 'human' | 'llm'
  status      TEXT NOT NULL DEFAULT 'draft'  -- 'draft' | 'reviewed' | 'published'
);

CREATE TABLE lesson (
  id              TEXT PRIMARY KEY,  -- 'gen-001-01'
  translation_id  TEXT NOT NULL REFERENCES translation(id),
  path_id         TEXT NOT NULL,
  seq             INTEGER NOT NULL,
  title_ko        TEXT NOT NULL,
  est_seconds     INTEGER
);

CREATE TABLE lesson_verse (
  lesson_id  TEXT NOT NULL REFERENCES lesson(id),
  verse_id   TEXT NOT NULL REFERENCES verse(id),
  seq        INTEGER NOT NULL,
  PRIMARY KEY (lesson_id, verse_id)
);

CREATE TABLE lesson_step (
  id            INTEGER PRIMARY KEY,
  lesson_id     TEXT NOT NULL REFERENCES lesson(id),
  seq           INTEGER NOT NULL,
  type          TEXT NOT NULL,       -- 'warmup' | 'decode' | 'assemble' | 'transfer'
  payload_json  TEXT NOT NULL
);
`;
