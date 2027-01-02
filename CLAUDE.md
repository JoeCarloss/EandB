# BibleLingo (가칭)

성경의 장 하나를 첫 절부터 배워 영어로 완독하는 학습 앱. 유명한 구절 하나를 배우는 "짧은 말씀" 레슨도 있다. 대상은 한국인 ESL 학습자.
상세 명세는 `docs/SPEC.md`에 있다. 작업 전 해당 마일스톤 절을 반드시 읽는다.

## 스택

- React Native + Expo (TypeScript, strict 모드), 개발 빌드 사용 (Expo Go 아님)
- 로컬 DB: expo-sqlite. 서버 없음. 오프라인 우선
- 테스트: Jest. 순수 로직(SRS, 채점, 학습일 계산, 검증 게이트)은 반드시 단위 테스트 작성
- 패키지 매니저: npm

## 작업 방식 (중요)

1. **변경 전에 설명한다.** 무엇을 왜 그렇게 바꾸는지, 다른 방법 대신 이 방법을 택한 이유를 먼저 말하고 나서 코드를 쓴다. 사용자는 모든 코드를 이해하고 넘어가길 원한다.
2. **한 번에 한 마일스톤, 작은 단위로.** 마일스톤의 완료 기준을 충족하면 멈추고 확인을 받는다. 다음 마일스톤을 미리 구현하지 않는다.
3. **의존성 추가는 먼저 묻는다.** 라이브러리 이름, 필요한 이유, 대안을 제시하고 승인받은 뒤 설치한다.
4. **확인하지 않은 사실을 단정하지 않는다.** 라이브러리 API, 스토어 정책, 라이선스는 공식 문서를 확인하고, 확인하지 못했으면 "미확인"이라고 밝힌다.
5. 커밋 메시지는 한국어로, 무엇을 왜 바꿨는지 쓴다.

## 절대 규칙 (위반 시 데이터가 망가진다)

- **lexeme ID 불변**: `content/lexeme-ids.json`(ID 대장)에 한 번 발급된 ID는 변경·재사용 금지. 항목 삭제 대신 `deprecated: true`. 사용자 학습 기록이 이 ID를 참조한다.
- **레슨 ID 불변**: `content/lesson-ids.json`(레슨 ID 대장)에 발급된 ID는 변경·재사용 금지. 사용자의 완료 기록이 이 ID를 참조한다.
- **폐기한 표현도 content.db에 남긴다**: 레슨에서 뺀 표현은 `content/retired-lexemes.json`으로 옮긴다. 빠지면 그 표현을 배운 사용자가 콘텐츠를 업데이트하지 못한다.
- **콘텐츠 DB와 사용자 DB 분리**: `content.db`는 읽기 전용이며 통째로 교체된다. 사용자 데이터는 `user.db`에만 쓴다. content.db에 쓰기 금지.
- **성경 본문 수정 금지**: BSB, WEB, 개역한글 모두 원문 그대로 저장·표시한다. 발췌는 이어진 구간만 가능하고 출처와 "일부"임을 표시한다. 두 영어 번역을 한 절 안에서 섞지 않는다. 쉬운 말로 바꾼 문장이나 생성 문장은 `usage_example`에만 두고, 화면에서 성경 본문과 구분해 표시한다.
- **본문은 원본 데이터와 완전히 일치해야 한다**: 레슨 원본의 영어와 개역한글 본문을 빌드 스크립트가 원본 파일과 대조한다.
- **한국어의 출처**: 절 전체는 개역한글판 원문을 쓴다. 구간 해석, 뜻풀이, 설명은 자체 작성하며 기존 번역본의 문장을 옮겨 오지 않는다. 영어를 그대로 옮기면 거의 한 문장으로 정해지는 짧은 구간만, 검수표에 이유를 적고 사용자가 정하면 겹쳐도 된다. 개역개정 등 저작권이 있는 번역본은 쓰지 않는다.
- **개역한글 전체 파일을 저장소에 올리지 않는다**: 해외 저작권이 미확인이고 저장소가 공개이기 때문이다.
- **검수를 마친 레슨만 배포한다**: `usage_example.status`가 `published`가 아닌 예문은 content.db에 넣지 않는다. AI가 1차로 검수하고 사용자가 최종 승인한다. 승인 기록은 사용자가 승인했을 때만 적으며, Claude가 대신 승인하지 않는다.
- **다른 학습 서비스의 표현을 가져오지 않는다**: 문제, 문구, 그림, 소리, 화면 구성은 직접 만든다.
- **난이도 규칙의 숫자는 상수 파일 한 곳에만 둔다.**
- **SLM 없이도 레슨이 완주되어야 한다**: SLM은 선택 기능이다. 모델이 없거나 생성이 실패하면 검수된 예문으로 폴백한다.
- **판정은 코드가 한다**: 정답·오답 판정, 오류 유형 분류는 규칙 코드로 구현한다. SLM은 문장 생성만 한다.

## 디렉터리 구조

```
app/                 화면 (expo-router)
src/
  db/                DB 열기, ATTACH, 쿼리 함수
  domain/            순수 로직: srs.ts, grading.ts, learning-days.ts (UI·DB 의존 금지)
  lesson/            레슨 플레이어와 문제 유형별 컴포넌트
  assets-update/     매니페스트 조회, 다운로드, 검증, 교체
  slm/               ExampleGenerator 인터페이스, 폴백 구현, SLM 구현, 검증 게이트
content/
  lessons/*.json     레슨 원본 (사람이 편집하는 곳)
  lexeme-ids.json    ID 대장
  lesson-ids.json    레슨 ID 대장
  retired-lexemes.json  폐기한 표현의 정의
  paths.json         주제 이름과 순서
  drafts/            검수 전 초안. 빌드하지 않음
  sources.json       성경 원본의 주소와 해시
  source/            내려받은 성경 원본. git에 넣지 않음
  analysis/          난이도 분석 결과 (M5b)
tools/
  build-content.ts   content/ → content.db 빌드 스크립트
  grade-verses.ts    난이도 분류 실행
  grading/           난이도 규칙(rules.ts), 단어 등급 찾기, 등급 판정
docs/SPEC.md
```

## 자주 쓰는 명령

```
npm test                    단위 테스트
npm run fetch:sources       성경 원본과 CEFR-J 단어 목록 내려받기 (빌드 전에 한 번)
npm run grade:verses        성경 전체의 난이도를 content/analysis/에 기록
npm run build:content       content.db 생성. 승인한 레슨만
npm run build:content:dev   content.db 생성. 미승인 레슨도 포함 (개발용, 배포 금지)
npx expo run:android        Android 개발 빌드 실행
npx expo run:ios            iOS 개발 빌드 실행
npx tsc --noEmit            타입 검사
```

## 개발 환경 참고

- 주 개발 장비는 인텔 맥북. SLM 추론 성능은 에뮬레이터가 아닌 실기기에서만 측정한다.
- iOS 빌드와 SLM 통합 작업은 Apple Silicon 맥미니에서 할 수 있다.
