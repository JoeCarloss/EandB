# BibleLingo MVP 명세

이 문서는 Claude Code가 개발을 진행하기 위한 기준 문서다. 저장 위치는 `docs/SPEC.md`.
작업 규칙은 루트의 `CLAUDE.md`를 따른다.

---

## 1. 제품 정의

- **대상**: 성경을 영어로 읽고 싶거나, 매일 5분 묵상과 영어 공부를 함께 하려는 한국인 학습자
- **핵심**: 성경 1~3절을 3~5분짜리 레슨으로 만들고, 4단계 학습 루프와 현대 회화 연결을 제공
- **번역본**: World English Bible, `engwebp` 에디션 (구약 하나님 이름을 "LORD"로 표기, 외경 제외)
- **방식**: KG(지식 그래프)가 가르칠 내용을 결정하고, 온디바이스 SLM은 예문 문장 생성만 담당

### 근거 수준

| 항목 | 상태 |
|---|---|
| WEB 본문은 퍼블릭 도메인, 명칭 "World English Bible"은 eBible.org 상표 | 확인됨 (ebible.org/web/copyright.htm) |
| 본문을 수정한 결과물에 WEB 명칭 사용 불가 | 2차 자료로 확인. 출시 전 1차 고지문 재확인 |
| eBible.org MP3 오디오 | 사용하지 않음. 오디오는 기기 내장 TTS로 결정 (2027-01-01) |
| 기기 내장 TTS의 오프라인 동작 | Android 에뮬레이터의 비행기 모드에서 내장 음성으로 합성됨을 로그로 확인 (2027-01-01). **실기기와 iOS는 미확인** |
| `expo-speech-recognition`의 Expo SDK 58 호환 | **미확인**. 58.x 버전은 배포되어 있음. M4b 착수 전 확인 |
| iOS에서 기기 내 음성 인식이 가능한 조건 | **미확인**. M4b 착수 전 확인 |
| 국내 한국어 번역본의 저작권 상태 | **미확인**. 자체 번역으로 회피 |
| 모델·콘텐츠 파일 다운로드에 대한 스토어 정책 | 공식 페이지로 확인 (2027-01-01). Apple 2.5.2와 Google 기기 및 네트워크 악용 정책은 실행 코드의 다운로드를 금지한다. DB와 모델 가중치는 데이터라 해당하지 않는다고 해석하며, 실행 엔진은 앱에 포함해야 한다. Apple 4.2.3(ii)에 따라 첫 실행에 필요한 다운로드는 크기를 알리고 동의를 받는다 |
| 예문 생성이 Google AI 생성 콘텐츠 정책의 대상인지 | **미확정**. M6 착수 전 재확인 |
| 최신 Xcode의 인텔 맥 지원 여부 | **미확인**. M0에서 확인 |
| React Native용 온디바이스 LLM 런타임 라이브러리 현황 | **미확인**. M6에서 조사 후 제안 |

---

## 2. 레슨 플로우 (1레슨 = 1~3절)

| 단계 | type | 내용 | 규칙 |
|---|---|---|---|
| 1 | `warmup` | 핵심 청크 3~5개를 소리 → 뜻 4지선다 카드로 학습 | "이미 알아요" 스킵 가능. 스킵 시 `known_claimed`로 등록 |
| 2 | `decode` | 구절 오디오 + 본문. 청크 하이라이트, 탭하면 뜻 표시 | 한글 해석은 기본 숨김. 지원 기기에서는 따라 말하기(선택) 제공 |
| 3 | `assemble` | 단어 블록 배열 또는 빈칸 채우기 | 오답 청크는 다음 날 복습으로 편입. `known_claimed` 단어를 틀리면 `learning`으로 되돌림 |
| 4 | `transfer` | 핵심 표현의 현대 회화 예문 1개 + 확인 문제 1개 | `register = 'biblical'`인 표현은 대상에서 제외 |

### 채점 규칙

- 단어 블록 배열은 **텍스트 시퀀스로 비교**한다. 같은 단어(예: "the")가 여러 번 나오므로 블록 ID로 비교하면 정답이 오답 처리된다.
- 비교 시 대소문자와 문장부호는 무시한다.
- 오답이 나온 토큰 위치를 `lexeme_map`으로 역추적해 해당 lexeme의 숙련도를 내린다. `lexeme_map`은 `chunk`의 `token_start`~`token_end` 범위로 만든 "토큰 위치 → lexeme" 대응표다.
- 어느 청크에도 속하지 않는 토큰(예: "God")을 틀리면 문제는 오답 처리하고, 복습에는 추가하지 않는다.
- 틀린 위치는 같은 자리끼리 비교하지 않고, 순서가 맞는 단어를 최대한 짝지은 뒤 남은 정답 위치로 정한다. 앞 단어 하나가 빠졌다고 뒤의 표현까지 복습으로 돌려보내지 않기 위함이다.
- 오류 유형은 어순, 잘못된 단어, 활용형(예: create/created) 3가지다. 화면 안내에만 쓰고 저장하지 않는다. 빠지거나 더 들어간 단어는 "잘못된 단어"에 속한다. 활용형은 규칙 변화(-s, -ed, -ing)만 구분하며, 불규칙 변화(go/went)는 "잘못된 단어"로 안내한다.

### SRS 규칙 (Leitner 5박스)

- 박스별 복습 간격: 1 → 1일, 2 → 2일, 3 → 4일, 4 → 8일, 5 → 16일
- 처음 배운 표현은 박스 1로 등록하고, 다음 날 첫 복습을 한다. 레슨 안에서 맞힌 것으로는 박스를 올리지 않는다
- 복습 정답: 박스 +1 (최대 5). 박스 5에서 정답이면 `mastered`
- 오답: 박스 1로 이동, `learning`으로 변경, 만기일은 다음 날
- 복습 큐에는 `learning`만 넣는다. `mastered`와 `known_claimed`는 복습에 내지 않는다. 이 두 상태의 `due_date`는 NOT NULL을 채우기 위한 값일 뿐 사용하지 않는다
- 날짜는 사용자 기기의 현지 날짜(`YYYY-MM-DD`) 기준
- 모든 응답은 `review_log`에 추가만 한다 (수정·삭제 없음). 나중에 다른 알고리즘으로 재계산하기 위함

### 스트릭 규칙

- 현지 날짜 기준으로 레슨 1개 완료 또는 복습 세션 1회 완료 시 그날 인정
- 스트릭 값은 저장하지 않고 `daily_activity`에서 매번 계산한다
- 오늘 아직 학습하지 않았으면 어제까지의 일수를 보여준다. 학습하지 않고 하루가 지나면 0이 된다

### 오디오 규칙 (TTS)

- 표현과 구절의 소리는 기기 내장 TTS로 재생한다. 후보 라이브러리는 `expo-speech`(Expo 공식). 음성 파일은 만들거나 내려받지 않는다
- 이에 따라 MVP에서는 모든 `audio_url`을 비워 둔다(null). 나중에 음성 파일을 쓸 가능성에 대비해 컬럼은 유지한다
- iOS는 무음 모드에서 TTS 소리가 나지 않으므로 사용자에게 안내한다
- 기기마다 목소리가 다르다. 사용할 수 있는 영어 음성은 실행 중에 조회하고 음성 ID를 코드에 고정하지 않는다

### 따라 말하기 규칙 (STT, 선택 기능)

- `decode` 단계에서 구절을 소리 내어 읽으면, 인식된 문장을 규칙 코드가 본문 토큰과 비교해 인식된 단어를 표시한다. 발음 점수는 매기지 않는다
- 음성은 **기기 안에서만** 처리한다. 기기 내 인식을 지원하지 않으면 서버 인식으로 대체하지 않고 버튼을 숨긴다
- 녹음과 인식 결과는 저장하지 않는다. SRS, 점수, 레슨 완료 조건에 반영하지 않는다
- 마이크 권한은 버튼을 처음 누를 때 요청한다. 거부해도 레슨은 그대로 진행한다
- 후보 라이브러리는 `expo-speech-recognition`(외부, MIT). 문서 기준으로 Android 기기 내 인식은 Android 13 이상과 언어 모델 다운로드가 필요하다

---

## 3. 화면

| ID | 화면 | 요소 |
|---|---|---|
| S1 | 온보딩 | 목표 선택, 레벨 자가 선택(3단계), 알림 시간. 회원가입 없음 |
| S2 | 홈 | 오늘의 레슨 버튼 1개, 복습 대기 개수, 스트릭 |
| S3 | 경로 | 책 → 장 → 레슨 노드 목록, 완료 표시. 뒤 순서의 레슨을 잠그지 않음 |
| S4 | 레슨 플레이어 | 상단 진행 바, 4단계 스텝. `warmup` 카드의 영어 철자는 답한 뒤 표시. 중간에 나가면 다음에 처음부터 시작 |
| S5 | 레슨 완료 | XP, 스트릭, 내일 복습할 단어 목록 |
| S6 | 복습 세션 | 만기 카드 최대 10장. 5장보다 적으면 있는 만큼, 10장을 넘으면 오래 밀린 순으로 10장. 레슨의 warmup 카드를 그대로 사용 |
| S7 | 설정 | 알림, 레벨, 학습 단어 목록. SLM 모델 다운로드 관리는 M6에서 추가 |

XP는 레슨을 마칠 때마다 10, 복습 세션을 마칠 때마다 5이며 점수와 관계없다. 레슨 점수는 맞힌 문제의 비율(0~100, 반올림)이고 "이미 알아요"로 건너뛴 카드는 빼고 계산한다.

레벨과 목표는 저장만 한다. 레벨은 M6에서 예문 난이도를 정할 때 쓰고, 목표는 학습 내용에 영향을 주지 않는다.

로컬 알림은 `expo-notifications`로 예약한다. Android의 정확한 알람 권한은 요청하지 않으므로 정한 시간보다 최대 1시간 늦을 수 있다(에뮬레이터의 예약 정보로 확인).

흐름: 알림 → S2 → (만기 복습이 있으면 S6) → S4 → S5

---

## 4. 데이터베이스

파일은 두 개다. `content.db`는 읽기 전용이고 업데이트 시 통째로 교체된다. `user.db`는 기기에서만 쓰인다.
두 DB에 걸친 조회는 `ATTACH DATABASE`로 처리한다.

### 4.1 content.db

```sql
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
```

`lesson_step.payload_json`을 JSON으로 두는 이유: 스텝 유형마다 구조가 다르고 MVP 동안 자주 바뀐다. 유형별 테이블로 만들면 실험할 때마다 마이그레이션이 필요하다. 대신 TypeScript에서 유형별 타입을 정의하고 로드 시 검증한다.

### 4.2 user.db

```sql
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
  lesson_id    TEXT,                 -- 복습이면 NULL
  step_type    TEXT NOT NULL,        -- lesson_step.type 또는 'review'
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
  xp            INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE installed_asset (
  kind          TEXT PRIMARY KEY,    -- 'kg' | 'slm'
  version       INTEGER NOT NULL,
  file_path     TEXT NOT NULL,       -- 폴더를 뺀 파일 이름
  installed_at  TEXT NOT NULL
);

CREATE TABLE app_state (             -- 학습 기록이 아닌 앱의 상태
  key    TEXT PRIMARY KEY,           -- 'kg_last_check'
  value  TEXT NOT NULL
);
```

---

## 5. 레슨 원본 형식

`content/lessons/*.json`에 레슨당 파일 하나. `tools/build-content.ts`가 이를 읽어 `content.db`를 만든다.
아래가 첫 레슨의 실제 데이터다. CEFR 값은 예시이며 CEFR-J Wordlist로 검증해야 한다.

```json
{
  "lesson": {
    "id": "gen-001-01",
    "translation_id": "engwebp",
    "path_id": "genesis-1",
    "seq": 1,
    "title_ko": "맨 처음에",
    "est_seconds": 240
  },
  "verses": [
    {
      "verse_id": "Gen.1.1",
      "text": "In the beginning, God created the heavens and the earth.",
      "tokens": ["In", "the", "beginning", "God", "created", "the", "heavens", "and", "the", "earth"],
      "ko_gloss": "맨 처음에 하나님께서 하늘과 땅을 창조하셨다.",
      "audio_url": null
    }
  ],
  "lexemes": [
    { "lemma": "in the beginning", "kind": "chunk", "cefr": "A2", "register": "everyday", "ko_meaning": "처음에, 초기에" },
    { "lemma": "create", "kind": "word", "pos": "verb", "cefr": "A2", "register": "everyday", "ko_meaning": "창조하다, 만들어 내다" },
    { "lemma": "the heavens", "kind": "chunk", "cefr": "B1", "register": "literary", "ko_meaning": "하늘 (문어적 표현)" },
    { "lemma": "earth", "kind": "word", "pos": "noun", "cefr": "A2", "register": "everyday", "ko_meaning": "땅, 지구" },
    { "lemma": "the sky", "kind": "chunk", "cefr": "A1", "register": "everyday", "ko_meaning": "하늘" }
  ],
  "relations": [
    { "from": "the heavens", "to": "the sky", "type": "everyday_equivalent" }
  ],
  "chunks": [
    { "lemma": "in the beginning", "surface": "In the beginning", "token_start": 0, "token_end": 2 },
    { "lemma": "create", "surface": "created", "token_start": 4, "token_end": 4 },
    { "lemma": "the heavens", "surface": "the heavens", "token_start": 5, "token_end": 6,
      "note_ko": "일상 회화에서는 the sky라고 합니다. heavens(복수)는 시·성경·연설에서 쓰는 표현입니다." },
    { "lemma": "earth", "surface": "the earth", "token_start": 8, "token_end": 9 }
  ],
  "usage_examples": [
    {
      "lemma": "in the beginning",
      "text": "In the beginning, I didn't like my new job, but now I love it.",
      "ko_gloss": "처음에는 새 직장이 마음에 안 들었는데, 지금은 정말 좋아요.",
      "source": "human",
      "status": "published"
    }
  ],
  "steps": [
    {
      "type": "warmup",
      "payload": {
        "allow_skip_known": true,
        "cards": [
          { "lemma": "in the beginning", "mode": "audio_to_meaning", "choices_ko": ["처음에, 초기에", "결국에는", "그 사이에", "갑자기"], "answer_index": 0 },
          { "lemma": "create", "mode": "audio_to_meaning", "choices_ko": ["창조하다, 만들어 내다", "파괴하다", "발견하다", "나누다"], "answer_index": 0 },
          { "lemma": "the heavens", "mode": "audio_to_meaning", "choices_ko": ["하늘 (문어적 표현)", "바다", "무거운 것", "천사들"], "answer_index": 0 },
          { "lemma": "earth", "mode": "audio_to_meaning", "choices_ko": ["땅, 지구", "귀", "동쪽", "초기"], "answer_index": 0 }
        ]
      }
    },
    {
      "type": "decode",
      "payload": { "verse_id": "Gen.1.1", "gloss_hidden_by_default": true, "min_listens": 1 }
    },
    {
      "type": "assemble",
      "payload": {
        "tasks": [
          {
            "mode": "word_bank",
            "prompt_ko": "맨 처음에 하나님께서 하늘과 땅을 창조하셨다.",
            "verse_id": "Gen.1.1",
            "distractors": ["made", "sky", "world"]
          },
          {
            "mode": "cloze",
            "text_with_blank": "In the beginning, God ____ the heavens and the earth.",
            "target_lemma": "create",
            "choices": ["created", "create", "creating", "creates"],
            "answer_index": 0
          }
        ]
      }
    },
    {
      "type": "transfer",
      "payload": {
        "target_lemma": "in the beginning",
        "check": {
          "mode": "cloze",
          "text_with_blank": "____ ____ ____, the class was hard, but it got easier.",
          "answer_tokens": ["In", "the", "beginning"]
        }
      }
    }
  ]
}
```

### 빌드 스크립트가 할 일

1. 원본 JSON은 lexeme을 **lemma 문자열**로 참조한다. 빌드 시 `content/lexeme-ids.json`에서 ID를 찾아 치환한다.
2. 대장에 없는 lemma는 새 ID(현재 최댓값 + 1)를 발급해 대장에 추가한다. 기존 ID는 절대 바꾸지 않는다.
3. 선택지 순서는 앱에서 런타임에 섞는다. 원본에서는 정답을 0번에 둔다.
4. 검증: 토큰 범위가 문장 길이 안인지, `chunk.surface`가 해당 토큰과 일치하는지, 모든 lemma 참조가 해소되는지, 레슨당 warmup 카드가 3~5개인지, `transfer` 표현이 `biblical`이 아니고 검수된(`published`) 예문이 있는지, 문제에 나오는 모든 표현에 복습에서 쓸 warmup 카드가 있는지. 하나라도 실패하면 빌드를 중단한다.
5. `meta` 테이블에 `kg_version`, `schema_version`을 기록한다. `kg_version`과 번역본 정보는 `content/meta.json`에서 읽고, `schema_version`은 `tools/content/schema.ts`에 둔다.
6. 대장에 있는 lemma가 모든 레슨에서 사라지면 빌드를 중단한다. 철자를 고쳐 새 ID가 발급되는 사고를 막기 위함이다. 의도한 삭제는 대장에 `deprecated: true`를 표시한다.
7. 구절이 2개 이상인 레슨은 청크마다 `verse_id`를 적는다. 토큰 위치가 어느 구절의 것인지 구분해야 하기 때문이다.
8. 결과물은 `assets/content.db`다. 원본에서 다시 만들 수 있으므로 git에 넣지 않는다.

원본에서 ID 대신 lemma를 쓰는 이유: 사람이 편집하기 쉽고, ID 발급을 스크립트 한 곳에서만 하므로 ID 충돌이나 재사용 실수가 생기지 않는다.

---

## 6. 에셋 업데이트 (KG, SLM)

앱 본체, KG, SLM은 각각 독립된 버전을 가진다. 서버 로직은 없고 정적 파일만 사용한다. 파일은 GitHub Releases의 고정 태그 `content`에 올린다.

- **KG**: 기본본을 앱에 번들한다. 이후 업데이트는 자동 다운로드
- **SLM**: 앱에 번들하지 않는다. 첫 실행 후 사용자 동의를 받아 다운로드

### 매니페스트

```json
{
  "kg": {
    "version": 12,
    "schema_version": 1,
    "min_app_version": "1.0.0",
    "url": "https://cdn.example.com/kg/content-v12.db",
    "sha256": "...",
    "size_bytes": 4200000
  },
  "slm": {
    "version": 3,
    "min_app_version": "1.2.0",
    "min_ram_mb": 6000,
    "url": "https://cdn.example.com/slm/model-v3.gguf",
    "sha256": "...",
    "size_bytes": 1350000000,
    "prompt_pack_url": "https://cdn.example.com/slm/prompts-v3.json",
    "requires_kg_version": 10
  }
}
```

### 업데이트 절차

1. 앱 시작 시 하루 1회 매니페스트 조회. 실패하면 조용히 넘어간다.
2. `min_app_version`, `schema_version`, `min_ram_mb`가 맞지 않으면 건너뛴다.
3. SLM은 Wi-Fi 연결, 저장 공간(파일 크기의 2배 이상), 사용자 동의를 확인한다. 이어받기를 지원한다.
4. 임시 경로에 저장 → sha256 검증 → 스모크 테스트 → 교체 → `installed_asset` 갱신 → 구버전 삭제
5. 어느 단계든 실패하면 임시 파일을 지우고 기존 버전을 유지한다.

KG의 세부 규칙:
- 받은 파일은 `content-v{버전}.db`로 저장하고 다음에 앱을 켤 때부터 쓴다. 레슨 도중에는 내용이 바뀌지 않는다.
- 앱에 든 것과 받은 것 중 새로운 쪽을 쓴다. 받은 파일이 손상되었으면 앱에 든 것으로 돌아간다.
- 네트워크 오류면 다음 실행 때 다시 시도한다. 검사에서 거부된 파일은 그날 다시 받지 않는다.
- 배포 파일은 `npm run build:release`로 만든다. 배포할 때마다 `content/meta.json`의 `kg_version`을 올리고, DB를 먼저, `manifest.json`을 나중에 올린다.

스모크 테스트:
- KG: DB가 열리는지, `meta.schema_version`이 앱과 호환되는지, 주요 테이블 행 수가 0보다 큰지, `kg_version`이 매니페스트와 같은지, 사용자가 학습한 표현의 ID가 모두 있는지
- SLM: 모델이 로드되는지, 예문 1개를 생성해 검증 게이트를 통과하는지

---

## 7. KG + SLM 예문 생성

### 인터페이스

```ts
interface ExampleGenerator {
  generate(input: ExampleRequest): Promise<Example>;
}

interface ExampleRequest {
  lexemeId: number;
  lemma: string;
  koMeaning: string;
  cefr: string;
  related: { lemma: string; type: string }[];   // KG 1~2홉 조회 결과
  weakLexemes: string[];                         // 사용자가 자주 틀린 표현
}
```

구현은 두 가지다.
- `FallbackGenerator`: `usage_example`에서 `status = 'published'`인 예문을 반환. M2부터 사용
- `SlmGenerator`: SLM으로 생성 후 검증 게이트 통과 시 반환, 2회 실패 시 `FallbackGenerator`에 위임. M5에서 구현

레슨 플레이어는 인터페이스만 알고 구현체를 모른다. SLM 유무와 관계없이 같은 코드로 동작하게 하기 위함이다.

### KG 조회

벡터 검색은 쓰지 않는다. 학습 중인 lexeme ID에서 `lexeme_relation`을 1~2홉 따라가는 SQL 조회로 충분하다.

### 검증 게이트 (순수 함수, 단위 테스트 필수)

1. 목표 lemma(또는 그 활용형)가 문장에 포함되는가
2. 문장 길이가 6~20단어인가
3. 문장의 어휘가 허용 CEFR 범위 이내인가 (CEFR-J Wordlist 기반 조회 테이블 필요)
4. 금칙어 목록에 걸리지 않는가
5. 영어 문장 1개인가 (여러 문장, 한글 혼입, 설명문 제외)

---

## 8. 마일스톤

각 마일스톤을 끝내면 멈추고 확인을 받는다.

### M0. 프로젝트 골격
- 지원 범위는 Android 7 이상, iOS 16.4 이상 (Expo SDK 58의 최소 지원 버전)
- Expo + TypeScript strict 프로젝트 생성, expo-router, Jest 설정, 디렉터리 구조 생성
- 개발 빌드가 Android 에뮬레이터에서 뜨는지 확인. Xcode의 인텔 맥 지원 여부 확인 후 보고
- **완료 기준**: `npm test`, `npx tsc --noEmit` 통과, 빈 홈 화면이 실행됨

### M1. 콘텐츠 빌드 파이프라인
- `tools/build-content.ts`, ID 대장, 5절의 검증 규칙
- `gen-001-01` 레슨 1개로 `content.db` 생성
- **완료 기준**: 빌드 성공, 검증 실패 케이스별 단위 테스트, 두 번 빌드해도 lexeme ID가 동일

### M2. 순수 로직
- `domain/srs.ts`, `domain/grading.ts`, `domain/streak.ts`
- **완료 기준**: 2절의 모든 규칙에 대한 단위 테스트 통과. 특히 중복 단어 채점, 날짜 경계, 스트릭 끊김 케이스

### M3. 레슨 플레이어
- DB 계층(`ATTACH` 포함), S4의 4단계 스텝 컴포넌트, S5
- 오디오는 기기 내장 TTS로 재생 (`expo-speech` 설치는 승인받을 것). 오프라인 재생을 실기기에서 확인
- 4단계 예문은 `FallbackGenerator` 사용
- **완료 기준**: `gen-001-01`을 처음부터 끝까지 완주, 결과가 `user.db`에 기록됨

### M4. 홈, 복습, 온보딩
- S1, S2, S3, S6, S7, 로컬 알림
- **완료 기준**: 오답 낸 단어가 다음 날(기기 날짜 변경으로 확인) 복습 큐에 나타남, 스트릭 표시 정확

### M4b. 따라 말하기 (STT, 선택 기능)
- 착수 전 라이브러리의 SDK 호환과 iOS 기기 내 인식 조건을 확인해 보고하고, 설치 승인을 받는다
- 2절의 따라 말하기 규칙 구현. 단어 비교는 `domain/`의 순수 함수로 작성
- **완료 기준**: 단어 비교 단위 테스트 통과, 실기기에서 네트워크를 끈 상태로 인식, 미지원 기기와 권한 거부 상태에서도 레슨 완주

### M5. 에셋 업데이트
- 6절의 KG 부분. SLM 다운로드는 모델과 실행 엔진이 정해지는 M6에서 구현
- 착수 전 스토어 정책 확인 결과 보고
- **완료 기준**: KG 버전 교체 후에도 학습 기록 유지, 해시 불일치·다운로드 중단·스모크 테스트 실패 시 기존 버전 유지

### M6. 온디바이스 SLM
- 런타임 라이브러리 후보 조사 후 비교안 제시 (유지보수 상태, Expo 개발 빌드 호환, 지원 모델 형식)
- SLM 다운로드(6절)와 설정 화면의 관리 항목(S7)
- 검증 게이트, `SlmGenerator`
- **완료 기준**: 실기기에서 예문 생성, 게이트 통과율과 생성 시간 측정값 보고, 모델 없는 상태에서도 레슨 완주

### MVP 범위 밖
- 회원가입, 서버 동기화, 결제, 자유 대화 기능, 다른 번역본, 리더보드

---

## 9. 콘텐츠 작업 (개발과 병행, 사람이 진행)

- 첫 경로 30레슨 선정과 원본 JSON 작성
- lexeme의 CEFR 값을 CEFR-J Wordlist로 검증
- 한글 해석 자체 번역
- TTS로 재생한 표현과 구절을 직접 들어 보고 발음이 어색한 항목 기록
