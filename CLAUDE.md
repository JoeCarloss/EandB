# BibleLingo (가칭)

성경 구절(1~3절)을 마이크로 레슨으로 만든 영어 학습 앱. 대상은 한국인 ESL 학습자.
상세 명세는 `docs/SPEC.md`에 있다. 작업 전 해당 마일스톤 절을 반드시 읽는다.

## 스택

- React Native + Expo (TypeScript, strict 모드), 개발 빌드 사용 (Expo Go 아님)
- 로컬 DB: expo-sqlite. 서버 없음. 오프라인 우선
- 테스트: Jest. 순수 로직(SRS, 채점, 스트릭, 검증 게이트)은 반드시 단위 테스트 작성
- 패키지 매니저: npm

## 작업 방식 (중요)

1. **변경 전에 설명한다.** 무엇을 왜 그렇게 바꾸는지, 다른 방법 대신 이 방법을 택한 이유를 먼저 말하고 나서 코드를 쓴다. 사용자는 모든 코드를 이해하고 넘어가길 원한다.
2. **한 번에 한 마일스톤, 작은 단위로.** 마일스톤의 완료 기준을 충족하면 멈추고 확인을 받는다. 다음 마일스톤을 미리 구현하지 않는다.
3. **의존성 추가는 먼저 묻는다.** 라이브러리 이름, 필요한 이유, 대안을 제시하고 승인받은 뒤 설치한다.
4. **확인하지 않은 사실을 단정하지 않는다.** 라이브러리 API, 스토어 정책, 라이선스는 공식 문서를 확인하고, 확인하지 못했으면 "미확인"이라고 밝힌다.
5. 커밋 메시지는 한국어로, 무엇을 왜 바꿨는지 쓴다.

## 절대 규칙 (위반 시 데이터가 망가진다)

- **lexeme ID 불변**: `content/lexeme-ids.json`(ID 대장)에 한 번 발급된 ID는 변경·재사용 금지. 항목 삭제 대신 `deprecated: true`. 사용자 학습 기록이 이 ID를 참조한다.
- **콘텐츠 DB와 사용자 DB 분리**: `content.db`는 읽기 전용이며 통째로 교체된다. 사용자 데이터는 `user.db`에만 쓴다. content.db에 쓰기 금지.
- **성경 본문 수정 금지**: WEB 본문은 원문 그대로 저장·표시한다. 쉬운 말로 바꾼 문장이나 생성 문장은 `usage_example`에만 두고, 화면에서 성경 본문과 구분해 표시한다.
- **한글 해석은 자체 번역**: 기존 한국어 성경 번역본(개역개정 등)의 문장을 가져오지 않는다.
- **SLM 없이도 레슨이 완주되어야 한다**: SLM은 선택 기능이다. 모델이 없거나 생성이 실패하면 검수된 예문으로 폴백한다.
- **판정은 코드가 한다**: 정답·오답 판정, 오류 유형 분류는 규칙 코드로 구현한다. SLM은 문장 생성만 한다.

## 디렉터리 구조

```
app/                 화면 (expo-router)
src/
  db/                DB 열기, ATTACH, 쿼리 함수
  domain/            순수 로직: srs.ts, grading.ts, streak.ts (UI·DB 의존 금지)
  lesson/            레슨 플레이어와 4단계 스텝 컴포넌트
  assets-update/     매니페스트 조회, 다운로드, 검증, 교체
  slm/               ExampleGenerator 인터페이스, 폴백 구현, SLM 구현, 검증 게이트
content/
  lessons/*.json     레슨 원본 (사람이 편집하는 곳)
  lexeme-ids.json    ID 대장
tools/
  build-content.ts   content/ → content.db 빌드 스크립트
docs/SPEC.md
```

## 자주 쓰는 명령

```
npm test                    단위 테스트
npm run build:content       content.db 생성
npx expo run:android        Android 개발 빌드 실행
npx expo run:ios            iOS 개발 빌드 실행
npx tsc --noEmit            타입 검사
```

## 개발 환경 참고

- 주 개발 장비는 인텔 맥북. SLM 추론 성능은 에뮬레이터가 아닌 실기기에서만 측정한다.
- iOS 빌드와 SLM 통합 작업은 Apple Silicon 맥미니에서 할 수 있다.
