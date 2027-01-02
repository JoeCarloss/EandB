// content.db 스키마. docs/SPEC.md 4.1절과 같아야 한다.
// 앱이 읽는 구조가 바뀌면 SCHEMA_VERSION을 올린다.
export const SCHEMA_VERSION = 6;

export const SCHEMA_SQL = `
CREATE TABLE meta (
  key    TEXT PRIMARY KEY,           -- 'kg_version', 'schema_version', 개발용이면 'unapproved'
  value  TEXT NOT NULL
);

CREATE TABLE translation (
  id            TEXT PRIMARY KEY,    -- 'engbsb' | 'engwebp' | 'korrv'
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
  tokens_json     TEXT,              -- 문장부호 제외 토큰 배열. 영어 본문만 채움
  audio_url       TEXT,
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
  speech_text TEXT,                  -- 소리로 읽을 말. NULL이면 lemma를 읽음
  deprecated  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE lexeme_relation (       -- KG 엣지
  from_id  INTEGER NOT NULL REFERENCES lexeme(id),
  to_id    INTEGER NOT NULL REFERENCES lexeme(id),
  type     TEXT NOT NULL,            -- 'everyday_equivalent' | 'synonym' | 'collocation' | 'grammar_pattern' | 'confusable' | 'modern_idiom' | 'topic_extension'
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
  level       INTEGER,               -- 1 초급 | 2 중급 | 3 상급. NULL이면 구분 없음
  source      TEXT NOT NULL,         -- 'human' | 'llm'
  status      TEXT NOT NULL DEFAULT 'draft'  -- 'draft' | 'reviewed' | 'published'
);

CREATE TABLE path (                  -- 주제나 장으로 묶은 레슨
  id        TEXT PRIMARY KEY,
  title_ko  TEXT NOT NULL,
  seq       INTEGER NOT NULL UNIQUE, -- 화면에 나오는 순서. id의 글자 순서로 정렬하지 않는다
  kind      TEXT NOT NULL            -- 'topic'(짧은 말씀) | 'chapter'(장 완독)
);

CREATE TABLE lesson (
  id           TEXT PRIMARY KEY,     -- 'gen-001-01'
  path_id      TEXT NOT NULL REFERENCES path(id),
  seq          INTEGER NOT NULL,     -- 주제 안의 순서
  level        INTEGER NOT NULL,     -- 1 초급 | 2 중급 | 3 상급
  title_ko     TEXT NOT NULL,
  est_seconds  INTEGER
);

CREATE TABLE lesson_verse (          -- 완독 레슨은 장의 모든 절을 다시 보므로 여기에 없다
  lesson_id       TEXT NOT NULL REFERENCES lesson(id),
  verse_id        TEXT NOT NULL REFERENCES verse(id),
  seq             INTEGER NOT NULL,
  translation_id  TEXT NOT NULL REFERENCES translation(id),  -- 'engbsb' | 'engwebp'
  token_start     INTEGER NOT NULL,  -- 이 레슨이 배우는 범위. 나누지 않으면 절 전체
  token_end       INTEGER NOT NULL,  -- 포함 범위
  excerpt_ko      TEXT NOT NULL,     -- 배우는 범위의 자체 해석. 토막의 해석을 이은 것
  ko_note         TEXT,              -- 영어와 개역한글이 어긋날 때의 보충 설명
  PRIMARY KEY (lesson_id, verse_id)
);

CREATE TABLE lesson_part (           -- 절을 나눈 토막
  lesson_id    TEXT NOT NULL REFERENCES lesson(id),
  seq          INTEGER NOT NULL,     -- 1부터
  verse_id     TEXT NOT NULL REFERENCES verse(id),
  token_start  INTEGER NOT NULL,     -- 절 전체 기준 위치
  token_end    INTEGER NOT NULL,     -- 포함 범위
  excerpt_ko   TEXT NOT NULL,        -- 토막의 자체 해석
  PRIMARY KEY (lesson_id, seq)
);

CREATE TABLE lesson_gloss (          -- 카드로 배우지 않는 단어의 뜻
  lesson_id    TEXT NOT NULL REFERENCES lesson(id),
  verse_id     TEXT NOT NULL REFERENCES verse(id),
  token_start  INTEGER NOT NULL,
  token_end    INTEGER NOT NULL,     -- 포함 범위
  ko_meaning   TEXT NOT NULL,
  PRIMARY KEY (lesson_id, verse_id, token_start)
);

CREATE TABLE verse_meta (            -- 절 전체 기준의 난이도
  verse_id        TEXT NOT NULL REFERENCES verse(id),
  translation_id  TEXT NOT NULL REFERENCES translation(id),
  auto_level      INTEGER,           -- 규칙으로 계산한 등급. 범위 밖이면 NULL
  level_override  INTEGER,           -- 사람이 조정한 등급. 있으면 이 값이 우선
  word_count      INTEGER NOT NULL,
  is_complete     INTEGER NOT NULL,  -- 마침표·물음표·느낌표로 끝나는가
  PRIMARY KEY (verse_id, translation_id)
);

CREATE TABLE verse_tag (
  verse_id  TEXT NOT NULL REFERENCES verse(id),
  tag       TEXT NOT NULL,           -- 'famous' | 'idiom_source' | 'famous_chapter'
  source    TEXT NOT NULL,           -- 'bg2025' | 'curated' 등
  rank      INTEGER,
  PRIMARY KEY (verse_id, tag, source)
);

CREATE TABLE lesson_step (
  id            INTEGER PRIMARY KEY,
  lesson_id     TEXT NOT NULL REFERENCES lesson(id),
  seq           INTEGER NOT NULL,
  type          TEXT NOT NULL,       -- 'decode' | 'warmup' | 'assemble' | 'recall' | 'transfer' | 'grammar' | 'write' | 'complete'
  payload_json  TEXT NOT NULL
);
`;
