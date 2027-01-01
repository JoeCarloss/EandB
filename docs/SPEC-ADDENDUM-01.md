# SPEC 추가·변경 사항 01 (콘텐츠 방침, 번역본, 난이도)

작성일: 2027-01-01
대상: `docs/SPEC.md`, `CLAUDE.md` 초안 이후 결정되거나 제안된 내용

## Claude Code에게

1. 이 문서를 읽고 `docs/SPEC.md`와 `CLAUDE.md`에 반영한다. 이 문서와 기존 명세가 충돌하면 이 문서가 우선한다.
2. 반영 전에 어느 절을 어떻게 바꿀지 먼저 설명하고, 반영 후 변경 요약을 보고한다.
3. 각 항목의 **상태**를 확인한다. `확정`은 그대로 반영한다. `제안`은 명세에 "제안(미확정)"으로 표시해 넣고, 해당 부분을 구현하기 전에 사용자에게 확인한다.
4. 이 문서는 `docs/SPEC-ADDENDUM-01.md`로 보관한다.

---

## 1. 변경 요약

| # | 항목 | 이전 | 변경 | 상태 |
|---|---|---|---|---|
| 1 | 영어 번역본 | WEB(`engwebp`) 단일 | BSB와 WEB 두 가지를 함께 사용 | 확정 |
| 2 | 두 번역본을 합치는 방식 | 없음 | 절마다 둘 중 하나를 원문 그대로 선택. 한 절 안에서 섞지 않음 | 제안 |
| 3 | 한국어 절 번역 | 자체 번역(`ko_gloss`) | 개역한글판(1961) 사용 | 확정 |
| 4 | 청크 뜻풀이 | 자체 작성 | 변경 없음. 현대 한국어로 자체 작성 유지 | 확정 |
| 5 | 구절 선정 기준 | 미정 (창세기 1장 예시) | 인용되는 유명 구절과 관용 표현 출처 구절 중심 | 확정 |
| 6 | 난이도 | 없음 | 구절을 초급·중급·상급으로 분류 | 확정 |
| 7 | 레슨 단위 | 절 1~3개 | 절 전체 또는 절 안의 인용 구간(원문 그대로 발췌) | 제안 |
| 8 | 규모 확장 순서 | 30레슨 | 유명 구절 50~100 → 200~300 → 유명한 장 전체 | 제안 |
| 9 | 4단계(현대 회화 연결) | 예문 1개 | 성경에 없는 현대 생활 어휘를 보충하는 역할 추가 | 제안 |

---

## 2. 번역본

### 2.1 영어: BSB + WEB

| ID | 번역본 | 이용 조건 | 근거 |
|---|---|---|---|
| `engbsb` | Berean Standard Bible | 2023-04-30부로 퍼블릭 도메인 | berean.bible/licensing.htm (1차) |
| `engwebp` | World English Bible | 퍼블릭 도메인. 명칭은 eBible.org 상표 | ebible.org/web/copyright.htm (1차) |

- 두 번역본 모두 본문을 고친 결과물에는 해당 명칭을 쓰지 말아 달라고 요청한다. 따라서 **본문은 한 글자도 수정하지 않는다.**
- 절 안의 연속된 일부를 그대로 잘라 쓰는 것(발췌)은 허용 범위로 본다. 화면에 출처와 "일부"임을 표시한다.
- 한 절 안에서 두 번역의 표현을 섞어 새 문장을 만드는 것은 금지한다. 어느 번역본도 아닌 새 본문이 되기 때문이다.

**절별 선택 기준 (우선순위 순)**

1. 개역한글판과 뜻·시제가 더 잘 맞는 쪽
2. 현대 영어로 더 자연스러운 쪽 (옛말이 적은 쪽)
3. 길이가 레슨에 더 적합한 쪽
4. 동률이면 BSB

선택은 저작 단계에서 하고 결과를 레슨 원본에 기록한다. 앱은 런타임에 선택하지 않는다.

**두 번역본의 차이 (전체 30,947절 분석 결과)**

| 지표 | WEB | BSB |
|---|---|---|
| 절당 평균 단어 수 | 24.3 | 23.4 |
| A1~B1 어휘 비율 | 91.0% | 90.4% |
| 옛말 빈도 (1,000단어당) | 1.98 | 0.51 |
| 축약형(don't 등) 등장 횟수 | 3,695 | 79 |

- 어휘 난이도는 사실상 같다. BSB는 옛말이 적고, WEB은 축약형을 많이 쓴다.
- BSB는 하나님을 가리키는 대명사를 대문자(He, Him, You, My)로 쓴다. 채점은 대소문자를 무시하므로 영향이 없지만, 학습 팁으로 한 번 설명한다.

### 2.2 한국어: 개역한글판

| ID | 번역본 | 이용 조건 | 근거 |
|---|---|---|---|
| `korrv` | 성경전서 개역한글판 (1961) | 저작재산권 보호기간 경과(2011-12-31 소멸), 저작권료 없이 사용 가능 | 대한성서공회 저작권 안내 및 FAQ (1차) |

- 개역한글판은 `verse_text`에 번역본의 하나로 넣는다. 기존 `ko_gloss` 컬럼은 없앤다.
- 본문을 수정하지 않고 출처를 표기한다. 대한성서공회 안내에 성명표시권·동일성유지권 조항이 함께 실려 있다.
- 개역한글판은 BSB나 WEB을 번역한 것이 아니다. 히브리어·그리스어 원문을 대본으로 하고 ERV, ASV, KJV 등을 참고한 번역이다(대한성서공회 역본 소개). 절에 따라 영어와 어긋난다.
- 어긋나는 절은 `lesson_verse.ko_note`에 짧은 보충 설명을 넣는다.
- 인용 구간 레슨에서는 개역한글 절을 잘라 쓸 수 없다(수정 금지). 절 전체를 보여주고, 인용 구간의 뜻은 자체 작성한 `excerpt_ko`로 제공한다.

**역할 분담**

| 단위 | 한국어 출처 | 문체 |
|---|---|---|
| 절 전체 | 개역한글판 | 원문 그대로 |
| 인용 구간 | 자체 작성 (`excerpt_ko`) | 현대 한국어 |
| 청크 뜻풀이, 학습 팁 | 자체 작성 | 현대 한국어 |

### 2.3 미확인 항목 (SPEC의 근거 수준 표에 추가)

| 항목 | 상태 |
|---|---|
| 개역한글판의 미국 등 해외 저작권 상태 | **미확인**. 위키문헌에 1931~1977년 출판물은 미국에서 퍼블릭 도메인이 아닐 수 있다는 경고가 있음. 국내 출시 우선 |
| 개역한글 텍스트 파일의 정확성 | **미확인**. 공개 저장소 파일이며 원본 대조 전 |
| BSB 오디오의 퍼블릭 도메인 여부 | 2차 자료로 확인. 원 출처 재확인 필요 |
| CEFR-J 이용 조건 | 배포 저장소 기준 "출처 인용 시 연구·상업 무료". 원 약관 재확인 권장 |
| Bible Gateway Top 100 목록의 재사용 조건 | **미확인**. 구절 번호를 선정 참고로만 사용, NIV 본문은 사용하지 않음 |
| 관용 표현 58개와 한국어 뜻 | 검증된 목록 아님. 검수 필요 |

---

## 3. 스키마 변경 (content.db)

```sql
-- 3.1 번역본 지정을 레슨 단위에서 절 단위로 이동
--     lesson.translation_id 컬럼 삭제
--     verse_text.ko_gloss 컬럼 삭제 (개역한글은 translation_id='korrv' 행으로 저장)

CREATE TABLE lesson (
  id           TEXT PRIMARY KEY,
  path_id      TEXT NOT NULL,
  seq          INTEGER NOT NULL,
  level        INTEGER NOT NULL,        -- 1 초급 | 2 중급 | 3 상급
  title_ko     TEXT NOT NULL,
  est_seconds  INTEGER
);

CREATE TABLE lesson_verse (
  lesson_id       TEXT NOT NULL REFERENCES lesson(id),
  verse_id        TEXT NOT NULL REFERENCES verse(id),
  seq             INTEGER NOT NULL,
  translation_id  TEXT NOT NULL REFERENCES translation(id),  -- 'engbsb' | 'engwebp'
  token_start     INTEGER,             -- 인용 구간 시작. NULL이면 절 전체
  token_end       INTEGER,             -- 포함 범위
  excerpt_ko      TEXT,                -- 인용 구간의 자체 번역. 구간 레슨이면 필수
  ko_note         TEXT,                -- 영어와 개역한글이 어긋날 때의 보충 설명
  PRIMARY KEY (lesson_id, verse_id)
);

-- 3.2 구절 메타: 난이도와 유명도
CREATE TABLE verse_meta (
  verse_id        TEXT NOT NULL REFERENCES verse(id),
  translation_id  TEXT NOT NULL REFERENCES translation(id),
  auto_level      INTEGER,             -- 규칙으로 계산한 등급. 범위 밖이면 NULL
  level_override  INTEGER,             -- 사람이 조정한 등급. 있으면 이 값이 우선
  word_count      INTEGER NOT NULL,
  is_complete     INTEGER NOT NULL,    -- 마침표·물음표·느낌표로 끝나는가
  PRIMARY KEY (verse_id, translation_id)
);

CREATE TABLE verse_tag (
  verse_id  TEXT NOT NULL REFERENCES verse(id),
  tag       TEXT NOT NULL,             -- 'famous' | 'idiom_source' | 'famous_chapter'
  source    TEXT NOT NULL,             -- 'bg2025' | 'curated' 등 출처
  rank      INTEGER,
  PRIMARY KEY (verse_id, tag, source)
);
```

**KG 관계 유형 추가 (`lexeme_relation.type`)**

| type | 의미 | 예 |
|---|---|---|
| `modern_idiom` | 구절 표현에서 나온 현대 관용구 | `go with him two miles` → `go the extra mile` |
| `topic_extension` | 구절 어휘에서 이어지는, 성경에 없는 현대 어휘 | `journey` → `airport`, `flight`, `ticket` |

현대 관용구와 보충 어휘도 `lexeme`으로 등록한다(`kind = 'idiom'` 또는 `'word'`). ID 불변 규칙이 똑같이 적용된다.

---

## 4. 난이도 분류

### 4.1 규칙

| 등급 | 길이 | 어휘 조건 | 기타 |
|---|---|---|---|
| 1 초급 | 4~14단어 | A2 초과 단어 1개 이하, B2 이상 0개 | 옛말 0개, 종속 접속사 2개 이하 |
| 2 중급 | ~22단어 | B2 이상(목록에 없는 단어 포함) 1개 이하 | 옛말 1개 이하 |
| 3 상급 | ~32단어 | 목록에 없는 단어 2개 이하, B2 이상 4개 이하 | |
| 범위 밖 | | 위 조건 밖, 4단어 미만, 고유명사 4개 이상 | |

- 어휘 수준은 CEFR-J Vocabulary Profile 1.5 기준. 고유명사(문장 첫 단어가 아닌 대문자 단어 중 목록에 없는 것)는 계산에서 제외
- `God`, `Lord`는 A1로 취급. `n't` 축약형은 A1로 취급
- 옛말 목록: thou, thee, thy, thine, ye, hath, doth, shalt, behold, unto, lest, whosoever, thereof, saith, yea, nay, wherefore, shall 등
- 인용 구간 레슨은 **구간 기준**으로 등급을 다시 계산한다
- `level_override`가 있으면 그것을 쓴다. 유명 구절은 자동 등급이 어긋나는 경우가 있다(예: 잠 27:17은 sharpen이 목록에 없어 상급으로 분류됨)

### 4.2 구현

- `tools/grade-verses.ts`: 위 규칙을 구현해 `verse_meta`를 채운다. 규칙의 숫자는 상수 파일 한 곳에 모아 조정 가능하게 한다
- 등급 판정 함수는 순수 함수로 만들고 단위 테스트를 작성한다 (등급 경계값, 고유명사 제외, 축약형 처리)
- 원형 복원(lemmatization) 라이브러리가 필요하다. 후보를 조사해 제안한 뒤 승인받는다

### 4.3 분석 결과 (참고, Python 시험 구현 기준)

| 등급 | 전체 | 완결 문장 | 유명 구절 200개 중 |
|---|---|---|---|
| 초급 | 2,073 | 1,530 | 20 |
| 중급 | 9,165 | 7,962 | 84 |
| 상급 | 11,296 | 10,163 | 71 |
| 범위 밖 | 8,413 | | 25 |

### 4.4 알려진 한계

- 단어의 형태만 보고 뜻은 구별하지 못한다 (season, spring, want 등)
- 문법 난이도는 길이와 접속사 수로만 근사한다
- 난이도는 규칙으로 매길 수 있지만 **레슨으로서의 적합성은 별도 판단**이 필요하다. 어휘 기준만으로 고르면 제사 규정, 족보, 지명 나열이 섞인다

---

## 5. 콘텐츠 선정 방침

### 5.1 원칙

1. 인용되는 유명 구절과 관용 표현 출처 구절을 우선한다
2. 절 전체가 길면 실제로 인용되는 부분만 구간으로 잘라 쓴다
3. 난이도 풀에서 자동으로 뽑은 일반 구절은 MVP에 쓰지 않는다
4. 모든 레슨은 사람 검수를 거쳐야 배포한다

### 5.2 구절의 세 가지 유형

| 유형 | 설명 | 4단계에서 하는 일 |
|---|---|---|
| 유명 구절 | 자주 읽히고 암송되는 절 | 핵심 표현의 현대 예문 |
| 관용 표현 출처 | 현대 영어 관용구의 원전 | 관용구 자체를 소개하고 예문 제시 (`modern_idiom`) |
| 유명한 장 | 장 전체가 유명한 경우 (시 23편, 고전 13장, 마 5~7장 등) | 장 단위 완주라는 성취 제공 |

### 5.3 규모 (제안)

| 단계 | 내용 | 레슨 수 |
|---|---|---|
| MVP | 유명 구절 + 관용 표현, 인용 구간 단위 | 50~100 |
| 1차 확장 | 나머지 유명 구절 | 200~300 |
| 2차 확장 | 유명한 장 전체 | +300~500 |
| 보류 | 난이도 풀 자동 선정 구절 | 사용 데이터 확인 후 |

### 5.4 회화 어휘의 한계와 4단계의 역할

CEFR-J 표제어 중 성경 본문(BSB+WEB)에 등장하는 비율은 A1 80%, A2 67%, B1 60%, B2 44%다. 현대 생활 어휘(airport, bus, coffee, apartment, apologize 등)는 성경에 없다. 1,463절을 써도 A2의 56%에서 멈춘다.

따라서:
- 1~3단계(구절): 핵심 어휘와 문장 구조
- 4단계(현대 연결): 현대 생활 어휘와 관용 표현. KG의 `modern_idiom`, `topic_extension` 관계를 따라 보충
- 자유 대화(SLM, MVP 이후): 주고받는 연습

4단계 payload에 보충 어휘를 넣을 수 있게 확장한다 (6절 예시 참고).

---

## 6. 레슨 원본 형식 변경

변경점:
- `lesson.translation_id` 삭제, `lesson.level` 추가
- `verses[]`에 `translation_id`, `krv`, 선택적으로 `excerpt`, `ko_note` 추가. `ko_gloss` 삭제
- `tokens`와 청크의 토큰 위치는 **절 전체 기준**으로 적는다. 구간 레슨이어도 좌표계를 바꾸지 않는다
- `relations`에 새 유형 사용 가능
- `transfer` 단계에 `idiom`, `extension_lemmas` 추가 가능

### 예시: 인용 구간 + 관용 표현 레슨 (마 5:13)

```json
{
  "lesson": {
    "id": "famous-matt-05-13",
    "path_id": "famous-idioms",
    "seq": 3,
    "level": 1,
    "title_ko": "세상의 소금",
    "est_seconds": 240
  },
  "verses": [
    {
      "verse_id": "Matt.5.13",
      "translation_id": "engbsb",
      "text": "You are the salt of the earth. But if the salt loses its savor, how can it be made salty again? It is no longer good for anything, except to be thrown out and trampled by men.",
      "excerpt": { "token_start": 0, "token_end": 6 },
      "excerpt_ko": "너희는 세상의 소금이다.",
      "krv": "너희는 세상의 소금이니 소금이 만일 그 맛을 잃으면 무엇으로 짜게 하리요 후에는 아무 쓸데 없어 다만 밖에 버리워 사람에게 밟힐 뿐이니라",
      "audio_url": "audio/engbsb/Matt.5.13.mp3"
    }
  ],
  "lexemes": [
    { "lemma": "salt", "kind": "word", "pos": "noun", "cefr": "A1", "register": "everyday", "ko_meaning": "소금" },
    { "lemma": "earth", "kind": "word", "pos": "noun", "cefr": "A2", "register": "everyday", "ko_meaning": "땅, 세상" },
    { "lemma": "the salt of the earth", "kind": "idiom", "register": "everyday", "ko_meaning": "선량하고 믿음직한 사람" }
  ],
  "relations": [
    { "from": "salt", "to": "the salt of the earth", "type": "modern_idiom" }
  ],
  "chunks": [
    { "lemma": "salt", "surface": "salt", "token_start": 3, "token_end": 3 },
    { "lemma": "earth", "surface": "earth", "token_start": 6, "token_end": 6 },
    { "lemma": "the salt of the earth", "surface": "the salt of the earth", "token_start": 2, "token_end": 6,
      "note_ko": "오늘날에는 꾸밈없고 선량한 사람을 칭찬할 때 씁니다." }
  ],
  "usage_examples": [
    {
      "lemma": "the salt of the earth",
      "text": "My grandparents are the salt of the earth. They help everyone in the village.",
      "ko_gloss": "우리 조부모님은 정말 선량한 분들이에요. 마을 사람 누구나 도우세요.",
      "source": "human",
      "status": "draft"
    }
  ],
  "steps": [
    { "type": "warmup", "payload": { "allow_skip_known": true, "cards": [ "...기존 형식과 동일..." ] } },
    { "type": "decode", "payload": { "verse_id": "Matt.5.13", "show_full_verse": true, "highlight_excerpt": true, "gloss_hidden_by_default": true } },
    { "type": "assemble", "payload": { "tasks": [ { "mode": "word_bank", "verse_id": "Matt.5.13", "use_excerpt": true, "prompt_ko_source": "excerpt_ko", "distractors": ["sugar", "sea", "world"] } ] } },
    { "type": "transfer", "payload": { "target_lemma": "the salt of the earth", "idiom": true, "extension_lemmas": [] } }
  ]
}
```

이 예시의 warmup 카드는 2개뿐이라 "레슨당 3~5개" 검증에 걸린다. 짧은 인용 구간 레슨은 카드 수 하한을 2로 낮출지, 관용구 카드를 추가할지 결정이 필요하다 (**미정. 구현 전 확인**).

### 빌드 스크립트 검증 규칙 추가

- `translation_id`가 `engbsb` 또는 `engwebp`인가
- `text`가 원본 번역본 파일의 해당 절과 **완전히 일치**하는가 (본문 수정 방지. 불일치 시 빌드 중단)
- `krv`가 개역한글 원본 파일의 해당 절과 완전히 일치하는가
- `excerpt`가 있으면 범위가 토큰 길이 안인가, `excerpt_ko`가 있는가
- 구간 레슨의 조립 문제에 쓰이는 청크가 모두 구간 안에 있는가
- `lesson.level`이 1~3인가

---

## 7. 데이터 출처와 파일

### 7.1 원본 데이터 (`content/source/`에 내려받아 보관)

| 파일 | 출처 | 형식 |
|---|---|---|
| `vref.txt` | github.com/BibleNLP/ebible `metadata/vref.txt` | 절 좌표 목록, 41,899줄 |
| `eng-engbsb.txt` | 같은 저장소 `corpus/eng-engbsb.txt` | 한 줄에 한 절, vref.txt와 줄 번호 대응 |
| `eng-engwebp.txt` | 같은 저장소 `corpus/eng-engwebp.txt` | 위와 같음 |
| `kor-korean.osis.xml` | github.com/seven1m/open-bibles | OSIS XML, 개역한글판 1952/1961 |
| `cefrj-vocabulary-profile-1.5.csv` | github.com/openlanguageprofiles/olp-en-cefrj | headword, pos, CEFR |

주의:
- eBible 코퍼스의 절 좌표는 USFM 책 코드(`GEN 1:1`)다. OSIS ID(`Gen.1.1`)로 변환하는 매핑이 필요하다
- 코퍼스에서 `<range>`로 표시된 줄은 앞 절에 합쳐진 절이다. 건너뛴다
- 두 영어 번역본과 개역한글은 장·절 구분이 다른 곳이 있을 수 있다. 세 본문이 모두 있는 절만 사용하고, 절 대응이 의심되는 경우 검수 대상으로 표시한다
- 앱에 표기할 출처 문구(attribution)를 `translation.attribution`에 넣는다. CEFR-J는 인용 표기가 이용 조건이다

### 7.2 분석 산출물 (사용자가 전달, `content/analysis/`에 보관)

| 파일 | 내용 |
|---|---|
| `famous-verses.csv` | 유명 구절 200개. 등급, 출처, Bible Gateway 순위, 관용 표현과 뜻, BSB·WEB·개역한글 본문 |
| `verse-pool-by-level.csv` | 등급이 매겨진 22,534절 전체 |
| `lesson-sequence-draft.csv` | 어휘 기준 순서 초안. 적합성 필터 전이라 참고용 |
| `verse-candidates.csv` | 초기 후보 81절 비교 |

이 파일들은 Python 시험 구현의 결과다. `tools/grade-verses.ts`를 만들면 같은 입력으로 결과를 비교해 검증에 쓴다. 완전히 같을 필요는 없지만 등급 분포가 크게 다르면 원인을 확인한다.

---

## 8. 마일스톤 변경

### M1 (콘텐츠 빌드 파이프라인) 확장

- 원본 데이터 3종(BSB, WEB, 개역한글)을 읽어 `verse`, `verse_text` 적재
- 6절의 새 레슨 형식과 추가 검증 규칙 적용
- 첫 레슨은 `gen-001-01` 대신 유명 구절에서 고른다. 전체 절 레슨 1개와 인용 구간 레슨 1개를 모두 만들어 두 경로를 검증한다
- **완료 기준 추가**: 본문을 한 글자 바꾼 레슨 JSON으로 빌드하면 실패하는 테스트

### M1.5 (신규) 난이도 분류 도구

- `tools/grade-verses.ts`, `verse_meta`, `verse_tag` 적재
- **완료 기준**: 4.1 규칙의 단위 테스트 통과, `famous-verses.csv`의 등급과 비교한 결과 보고

### M3 (레슨 플레이어) 변경

- 2단계: 인용 구간 레슨은 절 전체를 보여주고 구간을 강조. 개역한글 전체 절과 `excerpt_ko`를 함께 표시
- 3단계: 구간 레슨은 구간만 조립
- 본문 옆에 번역본 출처(BSB/WEB) 표시
- 4단계: 관용 표현 레슨은 관용구와 뜻을 먼저 보여준 뒤 예문 제시

### M4 (홈, 경로) 변경

- 경로 화면에 등급(초급·중급·상급) 구분 추가
- 온보딩의 레벨 선택을 이 세 등급과 연결

### 콘텐츠 작업 (개발과 병행)

1. 유명 구절 200개에서 인용 구간을 잘라 등급 재계산
2. MVP용 50개 선정, 절별 번역본 선택과 사유 기록
3. 청크 추출, 뜻풀이, 예문 초안 (LLM) → 규칙 검증 → 사람 검수
4. 한국 교회에서 자주 인용되는 구절 목록 보강 (현재 목록은 영어권 통계 기반)

---

## 9. CLAUDE.md 절대 규칙에 추가할 내용

- **성경 본문은 BSB, WEB, 개역한글 모두 수정 금지.** 발췌는 가능하나 연속 구간이어야 하고 출처를 표시한다. 두 영어 번역을 한 절 안에서 섞지 않는다.
- **레슨 원본의 본문은 원본 데이터 파일과 완전히 일치해야 한다.** 빌드 스크립트가 이를 검사한다.
- **난이도 규칙의 숫자는 상수 파일 한 곳에만 둔다.**
- **배포되는 레슨은 모두 검수 완료 상태여야 한다.** `usage_example.status`가 `published`가 아닌 예문은 content.db에 넣지 않는다.
