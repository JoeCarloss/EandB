# BibleLingo MVP 명세

이 문서는 Claude Code가 개발을 진행하기 위한 기준 문서다. 저장 위치는 `docs/SPEC.md`.
작업 규칙은 루트의 `CLAUDE.md`를 따른다.

번역본, 난이도, 구절 선정 방침은 `docs/SPEC-ADDENDUM-01.md`에서 들어왔고 이 문서에 반영을 마쳤다(2027-01-01). 반영하면서 사용자와 바꾼 내용이 있으므로, 두 문서가 다르면 **이 문서를 따른다**. 추가 명세는 배경 기록으로 보관한다.

`docs/SPEC-ADDENDUM-02.md`도 반영했다(2027-01-01). 그 문서의 `보류` 항목은 아직 정하지 않았으므로 구현하지 않고(Q-30, Q-34는 2027-01-02에 정함), 회화 관련 `나중` 항목은 첫 10개를 검수한 뒤 다시 정한다.

**구현 상태**: M5h까지 구현했다(M5b의 유명 구절 비교는 미룸). 앱과 레슨 원본은 `schema_version` 6을 쓴다. 짧은 말씀 두 레슨과 시편 23편 레슨 1~8은 AI 검수를 마쳤고 최종 승인을 받기 전이다.

---

## 1. 제품 정의

- **대상**: 성경을 영어로 읽고 싶거나, 매일 묵상과 영어 공부를 함께 하려는 한국인 학습자
- **중심**: 성경의 **장 하나를 첫 절부터 차례로 배워 완독**한다(Q-64). 마지막에는 도움 없이 영어로 읽고 뜻을 말할 수 있게 한다. 첫 장은 시편 23편이다
- **짧은 말씀**: 유명한 구절 하나를 **절 전체**로 배우는 레슨은 하루에 하나 보는 말씀으로 남긴다. 구절을 먼저 만나고, 토막마다 단어와 숙어, 관용구를 익혀 스스로 번역하고, 가린 채 떠올리며 마음에 새긴 뒤 묵상할 말씀으로 마친다. 현대 회화 연결도 제공
- **영어 본문**: Berean Standard Bible(`engbsb`)과 World English Bible(`engwebp`, 구약 하나님 이름을 "LORD"로 표기, 외경 제외). 절마다 하나를 골라 원문 그대로 쓴다
- **한국어 본문**: 개역한글판 1961(`korrv`). 구간의 해석과 표현의 뜻풀이는 현대 한국어로 자체 작성한다
- **방식**: KG(지식 그래프)가 가르칠 내용을 결정하고, 온디바이스 SLM은 예문 문장 생성만 담당

### 근거 수준

| 항목 | 상태 |
|---|---|
| WEB 본문은 퍼블릭 도메인, 명칭 "World English Bible"은 eBible.org 상표 | 확인됨 (ebible.org/web/copyright.htm) |
| 본문을 수정한 결과물에 WEB 명칭 사용 불가 | 2차 자료로 확인. 출시 전 1차 고지문 재확인 |
| BSB 본문은 2023-04-30부로 퍼블릭 도메인 | 확인됨 (berean.bible의 licensing, terms 페이지, 2027-01-01). 고친 글에 Berean 명칭을 쓰지 않기를 "요청"하며, 발췌에 관한 내용은 없다 |
| eBible.org MP3 오디오 | 사용하지 않음. 오디오는 기기 내장 TTS로 결정 (2027-01-01) |
| 기기 내장 TTS의 오프라인 동작 | Android 에뮬레이터의 비행기 모드에서 내장 음성으로 합성됨을 로그로 확인 (2027-01-01). **실기기와 iOS는 미확인** |
| `expo-speech-recognition`의 Expo SDK 58 호환 | **미확인**. 58.x 버전은 배포되어 있음. M4b 착수 전 확인 |
| iOS에서 기기 내 음성 인식이 가능한 조건 | **미확인**. M4b 착수 전 확인 |
| 개역한글판의 국내 저작권 | 저작재산권 보호기간이 2011-12-31에 끝남. 대한성서공회 저작권 안내에서 확인 (2027-01-01). 같은 안내에 성명표시권과 동일성유지권 조항이 있으므로 고치지 않고 출처를 표시한다 |
| 개역한글판의 미국 등 해외 저작권 | **미확인**. 국내 출시를 우선하고, 본문 전체 파일은 공개 저장소에 올리지 않는다 |
| 개역한글 텍스트 파일의 정확성 | **미확인**. 공개 저장소 파일이며 원본 대조 전 |
| 개역개정, 새번역, 공동번역 | 대한성서공회가 저작권을 가지며 이용 허락과 저작권료가 필요함 (같은 안내에서 확인). 사용하지 않는다 |
| CEFR-J 이용 조건 | 확인됨 (cefr-j.org의 내려받기 페이지, 2027-01-02). 저작권은 도쿄외국어대학 도노 연구실에 있고, 적절히 인용하면 연구·교육과 상업용 모두 무료. 상업 이용에서 감수를 맡기면 별도 비용 |
| Bible Gateway Top 100 목록의 재사용 조건 | **미확인**. 구절 번호를 고를 때 참고만 한다 |
| 모델·콘텐츠 파일 다운로드에 대한 스토어 정책 | 공식 페이지로 확인 (2027-01-01). Apple 2.5.2와 Google 기기 및 네트워크 악용 정책은 실행 코드의 다운로드를 금지한다. DB와 모델 가중치는 데이터라 해당하지 않는다고 해석하며, 실행 엔진은 앱에 포함해야 한다. Apple 4.2.3(ii)에 따라 첫 실행에 필요한 다운로드는 크기를 알리고 동의를 받는다 |
| 예문 생성이 Google AI 생성 콘텐츠 정책의 대상인지 | **미확정**. M6 착수 전 재확인 |
| 최신 Xcode의 인텔 맥 지원 여부 | **미확인**. M0에서 확인 |
| React Native용 온디바이스 LLM 런타임 라이브러리 현황 | **미확인**. M6에서 조사 후 제안 |

---

## 2. 레슨 플로우

레슨은 두 종류다(Q-64). 이 절의 규칙은 **짧은 말씀 레슨**을 기준으로 적었다. **장 레슨**은 "장 완독"에 적은 것만 다르고, 나머지는 같은 규칙을 따른다.

| | 장 레슨 | 짧은 말씀 레슨 |
|---|---|---|
| 목표 | 장 하나를 완독 | 구절 하나를 마음에 새김 |
| 배우는 범위 | 절 하나. 긴 절은 여러 레슨으로 나눌 수 있음 | 절 하나 전체 |
| 시작 | 이어 읽기 | 지난 구절 떠올리기 |
| 문법과 직접 쓰기 | 있음 | 없음 |
| 점점 가리며 떠올리기, 써 보기 | 없음 | 있음 |

레슨 하나는 **절 하나를 처음부터 끝까지** 배운다(Q-59). 긴 절은 뜻이 이어지는 **토막** 1~3개로 나누고, 토막마다 표현을 익힌 뒤 바로 번역한다. 짧은 절은 토막 하나다. 토막은 절을 빈틈과 겹침 없이 덮는다.

레슨의 길이는 시간이 아니라 양으로 제한한다(Q-60): 토막 최대 3개, 표현 카드 최대 8개. 카드를 더 늘리지 않는 것은 복습이 한 번에 최대 10장이기 때문이다.

레슨은 **한 구절을 만나 마음에 새기는 순서**로 진행한다(Q-53). 구절을 먼저 통째로 만나고, 모르는 표현을 알아가고, 스스로 번역하고, 가린 채 떠올리고, 오늘의 말로 써 본다. 알아가기와 옮기기는 토막 수만큼 되풀이한다. 아래 다섯 단계는 데이터를 묶는 단위이며, 화면에는 단계 이름을 보여주지 않고 진행 바 하나로 잇는다.

| 단계 | type | 매번 하는 것 | 레슨마다 바꿔 가며 하는 것 |
|---|---|---|---|
| 1 만나기 | `decode` | 절 전체를 듣고 읽기. 배울 표현을 강조하며, 어느 단어를 눌러도 뜻을 표시 | 끊어 읽기 |
| 2 알아가기 (토막마다) | `warmup` | 그 토막의 핵심 표현 뜻 고르기. 레슨 전체에서 2~8개 | 듣고 단어 고르기, 구절 속에서 표현 찾기 |
| 3 옮기기 (토막마다) | `assemble` | 토막을 한국어로 번역하기 | |
| 4 새기기 | `recall` | 절 전체를 점점 가리며 떠올리기 | |
| 5 써 보기 | `transfer` | 오늘도 쓰는 표현 1~2개. 표현마다 현대 예문 1개. 관용구 레슨은 관용구와 뜻을 먼저 표시 | 상황 고르기, 어울리는 문장 고르기, 빈칸 완성, 소리 내어 말하기 중 1~2개 |

앱이 앞뒤에 세 가지를 덧붙인다. 레슨 원본에는 적지 않는다.

1. **지난 구절 떠올리기**(레슨 시작): 오늘보다 앞선 날에 마친 레슨이 있을 때만 나온다
2. **틀린 문제 다시 풀기**(다섯 단계 뒤): 틀린 문제가 있을 때만 나온다
3. **오늘의 말씀**(마지막): 영어 구절, 내가 완성한 번역, 개역한글을 함께 보여준다

단계별 규칙:
- `decode`: 토막의 해석과 개역한글은 보여주지 않는다. 카드로 배우지 않는 단어도 누르면 뜻이 나온다. 이 단어들은 점수와 복습에 넣지 않는다. 지원 기기에서는 따라 말하기(M4b, 선택)를 제공한다
- `warmup`: "이미 알아요"로 건너뛸 수 있고, 건너뛴 표현은 `known_claimed`로 등록한다
- `assemble`에서는 절 전체를 보여주고 지금 번역하는 토막을 강조한다. `warmup`에서는 철자를 답한 뒤에 보여주므로 절을 함께 띄우지 않는다. 구절 속에서 표현 찾기는 그 토막만 보여준다
- `assemble`: 틀린 블록에 해당하는 표현은 다음 날 복습으로 보낸다. `known_claimed` 표현을 틀리면 `learning`으로 되돌린다
- `transfer`: `register = 'biblical'`인 표현은 대상에서 제외한다

### 장 완독

근거와 실제 내용의 예는 `content/drafts/PS23-PLAN.md`(시편 23편 구성안, 2027-01-02 확정)에 있다. 레슨 1~7은 M5g, 완독 레슨은 M5h에서 구현했다.

장 레슨의 순서 (Q-67, Q-68):

1. **이어 읽기**: 지난 레슨까지 배운 절을 처음부터 다시 듣고 읽는다. 단어를 누르면 뜻이 나온다. 채점하지 않는다. 장의 첫 레슨에는 없다
2. **오늘의 절 만나기**: 듣고, 끊어 읽는다
3. **단어**: 새 표현을 카드로 익힌다. 토막으로 나누지 않고 한 번에 한다
4. **문법 하나**: 오늘 절의 문장으로 쓴 설명을 읽고, 현대 문장으로 고르는 문제를 하나 푼다
5. **번역**: 토막마다 한국어 블록으로 옮긴다
6. **쓰기**: 영어 본문의 빈칸 2개를 첫 글자만 보고 직접 쓴다
7. 틀린 문제 다시 풀기
8. **오늘의 말씀**

규칙:
- **본문**: 한 장은 처음부터 끝까지 한 영어 번역본을 쓴다(Q-65). 장 안에서 번역본이 바뀌면 문체와 단어가 흔들리기 때문이다. 시편 23편은 BSB다
- **the LORD**: 시편 23편의 해석에서는 "주님"으로 옮긴다(Q-65). 개역한글은 "여호와"이므로 오늘의 말씀에 둘이 다르다는 설명을 `ko_note`로 한 줄 붙인다
- **긴 절 나누기**(Q-66): 한 번에 배울 새 표현이 많으면 절을 이어진 범위로 나눠 레슨 여러 개로 만든다. 나눈 범위를 모으면 절을 빈틈과 겹침 없이 덮어야 한다. 나뉜 레슨에는 "4절 일부"처럼 표시한다. 개역한글은 마지막 범위의 레슨에서 영어 절 전체와 함께 보여주고, 그 앞의 레슨에는 어디에서 보여주는지 안내한다
- **쓰기**(Q-67): "어려우면 고르기로 바꾸기"를 누르면 단어를 골라 채운다. 철자가 한 글자라도 다르면 오답이다(Q-71). 정답을 보여주고, 틀린 문제 다시 풀기에서 다시 쓴다. 대소문자는 다른 문제처럼 구분하지 않는다. 판정은 규칙 코드가 한다. 빈칸으로 가린 것이므로 답한 뒤에 본문을 온전히 보여준다. 첫 글자와 글자 수가 같은 다른 단어(fear와 feel)가 들어갈 수 있으므로 내가 완성한 번역을 함께 보여준다(Q-78). 입력 칸은 키보드의 단어 추천과 자동 수정을 끈다
- **점수와 복습**(Q-72): 문법과 쓰기를 모두 레슨 점수에 넣는다. 쓰기를 틀린 단어가 카드로 배운 표현에 속하면 그 표현을 다음 날 복습으로 보내고, 카드가 없는 단어는 점수에만 반영한다. 고르기로 바꿔 맞혀도 정답이다. 문법 문제는 복습에 넣지 않는다
- **떠올리기**(Q-68): 쓰기와 겹치므로 넣지 않는다
- 토막 최대 3개, 카드 최대 8개(Q-60)와 이어 하기(Q-62)는 그대로 쓴다. 토막을 모두 마치고 나갔으면 쓰기부터 이어 한다. 이어 할 때는 이어 읽기를 보여주지 않는다
- **모음과 지난 구절**(Q-75): 나눈 절은 그 절의 레슨을 모두 마치면 번역을 이어 절 하나로 나의 말씀 모음과 지난 구절에 넣는다. 그 전에는 모음에 배운 부분만 "일부"로 보여주고 지난 구절로는 내지 않는다. 저장은 레슨마다 그대로 하고 읽을 때 잇는다

**완독 레슨**: 장의 마지막 레슨이다. 새 표현과 문법이 없다.

1. 장 전체를 도움 없이 읽는다. 뜻이 막히는 단어만 누른다
2. 절마다 한 단어씩 쓴다
3. 한 절씩 보며 뜻을 머릿속이나 소리로 말한 뒤, 레슨에서 만든 내 번역을 펼쳐 비교한다. 채점하지 않고 "잘 됨"과 "다시 볼래요" 중에서 고른다
4. "다시 볼래요"를 고른 절만 한 번 더 본다
5. 장 전체를 영어, 내 번역, 개역한글로 이어서 본다

- 쓰기의 규칙은 장 레슨과 같고 빈칸만 하나다. 점수는 쓰기로만 계산한다. 틀린 단어는 비교가 끝난 뒤 다시 쓴다
- 앞 레슨을 마치지 않고 열 수 있다. 그 절에는 모범 번역을 보여주고 "준비된 번역"이라고 적어 내 번역과 구분한다
- 내 번역을 새로 만들지 않으므로 나의 말씀 모음에는 아무것도 더하지 않는다
- 읽기, 쓰기, 비교를 마칠 때마다 자리를 저장하고 그다음부터 이어 한다(Q-76). 쓰기나 비교 중간에 나가면 그 부분의 처음부터 한다
- 스스로 장 전체를 읽으며 시작하므로 이어 읽기를 붙이지 않는다

### 문제와 활동의 유형

| 유형 | 단계 | mode | 하는 방법 | 채점 | 구현 |
|---|---|---|---|---|---|
| 듣고 읽기 | `decode` | | 절 전체를 듣고 읽음 | 없음 | M3, M5f |
| 끊어 읽기 | `decode` | `phrases` | 뜻 단위로 나눈 덩어리를 하나씩 듣고 읽음 | 없음 | M5c-2 |
| 듣고 뜻 고르기 | `warmup` | `audio_to_meaning` | 소리를 듣고 한국어 뜻 4개 중 선택 | 있음 | M3 |
| 듣고 단어 고르기 | `warmup` | `audio_to_word` | 소리를 듣고 영어 4개 중 선택 | 있음 | M5c-2 |
| 구절 속에서 표현 찾기 | `warmup` | `find_in_verse` | 한국어 뜻을 보고 구절에서 그 표현을 누름 | 있음 | M5c-2 |
| 한국어로 번역하기 | `assemble` | `translate_ko` | 영어 토막을 보고 한국어 블록 배열 | 있음 | M5c-1, M5f |
| 점점 가리며 떠올리기 | `recall` | | 가린 단어를 떠올리며 구절을 말하거나 마음속으로 읽음 | 없음 | M5c-2 |
| 상황 고르기 | `transfer` | `situation` | 이 표현을 쓰기에 알맞은 상황을 한국어 보기에서 선택 | 있음 | M5c-2 |
| 어울리는 문장 고르기 | `transfer` | `usage` | 이 표현을 알맞게 쓴 영어 문장을 선택 | 있음 | M5c-2 |
| 빈칸 완성 | `transfer` | `cloze` | 현대 문장의 빈칸에 단어 블록을 넣음 | 있음 | M3 |
| 소리 내어 말하기 | `transfer` | `speak` | 예문을 듣고 따라 말한 뒤, 다시 들으며 스스로 비교 | 없음 | M5c-2 |

- 블록을 배열해 구절을 옮기는 문제는 한국어로 번역하기 하나만 둔다
- 레슨마다 유형의 구성을 바꾼다. 화면은 토막이 하나인 레슨이 10개 안팎, 셋인 레슨이 17개 안팎이 될 것으로 예상한다
- 하트나 기회 제한, 경험치(XP)는 두지 않는다. 틀려도 레슨이 끝나지 않는다
- 하루에 만나는 구절이므로 레슨 시간의 목표를 두지 않는다(Q-58, Q-60). 짧은 구절은 짧게 끝나도 된다. 사람이 풀 때 걸리는 시간은 **미확인**이다
- 장 레슨에는 다음 활동을 더한다 (M5g, M5h)

| 활동 | 하는 방법 | 채점 | 구현 |
|---|---|---|---|
| 이어 읽기 | 앞 레슨까지의 절을 듣고 읽음 | 없음 | M5g |
| 문법 문제 | 설명을 읽고 현대 문장의 답을 보기 3개에서 선택 | 있음 | M5g |
| 쓰기 | 첫 글자를 보고 빈칸의 단어를 입력. 고르기로 바꿀 수 있음 | 있음 | M5g |
| 뜻 비교 | 내 번역을 펼쳐 비교하고 "잘 됨"과 "다시 볼래요" 중 선택 | 없음 | M5h |

마 5:13의 예 (토막과 표현은 초안이며 검수 전):

| 토막 | 카드로 배울 표현 | 뜻만 보는 단어의 예 |
|---|---|---|
| You are the salt of the earth. | salt, earth, the salt of the earth | |
| But if the salt loses its savor, how can it be made salty again? | lose, savor | salty |
| It is no longer good for anything, except to be thrown out and trampled by men. | no longer, good for, throw out | except, trample |

(지난 구절 떠올리기) → 절 전체 듣고 끊어 읽기 → 첫째 토막의 카드 3장 → 번역 → 둘째 토막의 카드 2장 → 번역 → 셋째 토막의 카드 3장 → 번역 → 절 전체 떠올리기 → 써 보기 → (틀린 문제 다시) → 오늘의 말씀

없앤 유형: 짝 맞추기(`match`), 듣고 문장 만들기(`listen_build`), 영어로 완성하기(`word_bank`), 성경 본문 빈칸 채우기(`assemble`의 `cloze`). 블록 문제가 겹치고 다른 학습 앱과 비슷해지기 때문이다.

### 끊어 읽기

- 절 전체를 뜻 단위로 나눈 덩어리를 하나씩 강조하고 소리를 들려준다. 마지막에 절 전체를 한 번에 듣는다
- 나누는 위치는 레슨 원본의 `phrases`에 적는다. 적지 않은 레슨은 끊어 읽기 없이 절 전체를 듣는다. 덩어리는 토막의 경계를 넘지 않는다
- 본문은 고치지 않고 강조하는 범위만 바꾼다

### 점점 가리며 떠올리기

- 내가 완성한 번역을 보면서 영어 절 전체를 떠올린다. 세 번에 걸쳐 가리는 단어를 늘린다: ① 핵심 표현마다 가장 긴 단어 하나 ② 남은 단어의 절반까지 ③ 전부. 표현을 통째로 가리면 창 1:1은 처음부터 10단어 중 8단어가 사라지므로 한 단어만 가린다
- 긴 절은 한꺼번에 떠올리기 어려우므로 ③을 하지 않고 ②에서 마친다. 기준은 14단어 초과로 두고, 마 5:13으로 해 본 뒤 조정한다
- 가릴 단어는 규칙 코드가 정한다. 레슨 원본에는 적지 않는다
- 떠오르지 않는 단어는 눌러서 볼 수 있다. 채점하지 않으며 점수와 복습 기록에 반영하지 않는다
- 가린 자리는 글자 수를 짐작할 수 있게 밑줄로 보여준다. 본문을 바꾼 것이 아니라 가린 것이며, 마지막에 절 전체를 다시 보여준다

### 지난 구절 떠올리기

- 마친 레슨의 구절 하나를 몇 단어 가린 채 보여주고, 눌러서 확인한다. 화면은 점점 가리며 떠올리기와 같고 한 번만 가린다
- 영어 절 전체를 보여주며 개역한글은 보여주지 않는다. 채점하지 않으며 점수와 복습에 남기지 않는다. 건너뛸 수 있다
- 앞선 날에 마친 구절 중 **본 지 가장 오래된 것**을 고른다(Q-56). 레슨을 다시 마친 때와 지난 구절로 보여준 때 중 늦은 쪽을 기준으로 한다. 그래서 보여준 때를 `my_verse.last_shown_at`에 남기며, 고르는 순서에만 쓴다
- 건너뛰어도 보여준 것으로 친다. 지금 여는 레슨의 구절은 내지 않는다

### 소리 내어 말하기

- 현대 예문을 듣고 따라 말한 뒤, 다시 들으며 스스로 비교한다. 마이크를 쓰지 않고, 녹음하거나 점수를 매기지 않는다
- "소리 없이 학습"을 켜면 내지 않는다
- 음성 인식으로 단어를 확인하는 따라 말하기(M4b)와는 다른 기능이다

### 틀린 문제 다시 풀기

- 채점하는 문제 중 틀린 것은 다섯 단계가 끝난 뒤 다시 낸다. 맞힐 때까지 반복하고, 모두 맞히면 오늘의 말씀으로 간다
- 틀리면 정답을 보여주므로 누구나 끝까지 갈 수 있다
- **점수와 복습에는 처음 답만 반영한다.** 다시 푼 답은 `review_log`에 `step_type = 'retry'`로 남기고 박스와 점수는 바꾸지 않는다

### 이어 하기

- 레슨 중간에 나가거나 앱이 꺼지면 **마친 토막의 다음부터** 이어 한다(Q-62). 토막은 번역 문제에 답하면 마친 것이다. 토막을 모두 마쳤으면 떠올리기부터 시작한다
- 첫 토막을 마치기 전에 나가면 처음부터 시작한다. 토막이 하나인 레슨도 같은 규칙을 쓴다
- 마친 토막의 번역, 처음 답의 결과, 다시 풀 문제를 저장해 이어 해도 점수와 오늘의 말씀이 같게 한다
- 이어 할 때 지난 구절 떠올리기는 다시 내지 않는다
- 콘텐츠가 새 버전으로 바뀌었으면 처음부터 시작한다. 레슨을 마치거나 기록을 초기화하면 저장한 것을 지운다

### 오늘의 말씀

- 영어 절 전체, 내가 완성한 절 전체의 번역, 개역한글 절 전체를 차례로 보여준다. 개역한글은 **이 화면에서 처음** 보여준다(Q-50)
- 내가 완성한 번역은 토막의 번역을 차례로 이은 것이다. 틀린 토막은 모범 번역을 넣는다
- 문제, 점수, 묵상 질문을 넣지 않는다. 결과는 다음 화면(S5)에서 보여준다
- 내가 완성한 번역에는 "이해를 돕는 해석"이라고 표시해 성경 본문과 구분한다
- 영어와 개역한글이 어긋나는 절은 `ko_note`를 함께 보여준다
- 내가 완성한 번역은 레슨을 마칠 때 `user.db`에 저장하고 나의 말씀 모음(S8)에서 다시 보여준다(Q-54)

### 나의 말씀 모음

- 마친 레슨의 구절을 영어 절 전체, 내가 완성한 번역, 위치, 마친 날짜로 모아 보여준다. 누르면 그 구절의 오늘의 말씀 화면을 다시 연다
- 번역은 `user.db`에만 저장하고 우리 서버로 보내지 않는다. 레슨을 다시 마치면 새 번역으로 바꾼다. 번역 문제를 틀렸으면 모범 번역(`excerpt_ko`)을 저장한다
- 구간만 배우고 마친 이전 기록은 구간만의 번역이 남아 있다. 다시 마치면 절 전체의 번역으로 바뀐다
- 콘텐츠를 바꿔 레슨이 없어지면 위치와 번역만 보여준다
- M5c-3 전에 마친 레슨은 번역을 저장하지 않았으므로 모음에 없다. 다시 마치면 들어간다
- 기록 초기화(M5e)를 하면 함께 지운다

### 본문과 해석 규칙

- BSB, WEB, 개역한글 본문은 한 글자도 고치지 않는다. 짧은 말씀 레슨은 절 전체를 보여준다. 장 레슨에서 나눈 절이나 다른 곳에서 일부만 보여줄 때는 이어진 부분을 그대로 쓰고 "일부"라고 표시한다
- 한 절 안에서 BSB와 WEB의 표현을 섞지 않는다
- 짧은 말씀은 절마다, 장은 장마다 하나의 영어 번역본을 쓴다(Q-65). 짧은 말씀의 번역본은 다음 순서로 고른다: ① 현대 영어로 더 자연스럽고 오늘 쓸 표현이 있는 쪽 ② 토막으로 나누기 쉬운 쪽 ③ 개역한글과 뜻·시제가 더 잘 맞는 쪽 ④ 같으면 BSB. 저작할 때 정해 레슨 원본에 적고, 앱은 고르지 않는다
- 개역한글은 절 전체만, 오늘의 말씀 화면에서 보여준다. 영어 번역본의 번역이 아니므로 영어와 어긋나는 절은 `ko_note`로 짧게 설명한다
- 모든 토막에 자체 해석 `excerpt_ko`를 쓴다. 이어서 읽었을 때도 자연스러워야 한다. 한국어로 번역하기의 모범 번역으로 써야 하는데 개역한글은 영어와 짝이 맞지 않기 때문이다
- 자체 해석은 기존 한국어 번역본의 문장을 옮겨 오지 않는다. 짧은 직역의 예외(Q-57)와 장 레슨의 기준(Q-69)은 9절 "작성과 검수"에 있다

### 문제 작성 규칙

- 상황 고르기와 어울리는 문장 고르기의 오답은 뜻이나 쓰임으로 분명히 틀려야 한다. 오답은 2개 이상 둔다. 읽을 양이 많아 4지선다보다 줄인다
- 어울리는 문장 고르기의 오답 문장은 문법이 아니라 쓰임이 틀린 문장으로 쓴다. 답한 뒤에 왜 어색한지 짧게 설명한다
- 끊어 읽는 위치와 토막의 경계는 뜻이 이어지는 말을 가르지 않게 정한다. 토막은 절이나 문장이 끝나는 곳에서 나누고 18단어를 넘지 않는다
- 카드로 배울 표현은 오늘도 쓰는 숙어와 관용구를 먼저 고르고, 그다음 구절을 이해하는 데 꼭 필요한 단어를 고른다. 나머지 단어는 뜻만 적는다
- 뜻 고르기의 보기는 형식을 맞춘다. 정답에 뜻을 두 개 적으면 오답에도 두 개씩 적는다
- 한국어로 번역하기의 블록을 이으면 `excerpt_ko`와 같아야 한다. 다른 자연스러운 어순이 있으면 `accepted_orders`에 모두 적는다
- 한국어 오답 블록은 뜻이 분명히 다른 말로 쓴다. 바꿔 넣어도 맞는 번역이 되는 말(높임말, 비슷한말, 조사만 다른 말)은 쓰지 않는다
- 모범 번역과 한국어 블록의 초안은 AI가 쓸 수 있다. 다른 콘텐츠와 똑같이 검수와 승인을 거치며, 앱 안에서 실시간으로 번역하지 않는다
- 빈칸 완성은 정답 단어만 블록으로 나오므로 빈칸을 3개 이상 두기를 권한다. 다른 어순도 맞는 문장이 되지 않는지 확인한다
- 단어 카드(4지선다)의 오답은 3개 이상 둔다. 정답이나 보기에 "(문어적 표현)" 같은 꼬리표를 붙이지 않는다. 쓰임새는 `register`로 적고 앱이 답한 뒤에 보여준다
- 표현의 뜻이 구절과 일상에서 다르면 설명에 두 뜻을 모두 적는다
- 장 레슨의 문법은 레슨마다 하나만 다룬다. 문제는 정답이 하나뿐이어야 하고, 오답은 2개 둔다
- 장 레슨의 쓰기 빈칸은 2개다. 그 레슨까지 배웠거나 쉬운 단어에서 고르고, 첫 글자와 해석을 보고 다른 단어가 들어갈 수 없는지 확인한다

### 채점 규칙

영어 블록 배열은 `transfer`의 빈칸 완성에서만 쓴다. 성경 본문을 영어 블록으로 만드는 문제를 없앴으므로, 토큰 위치를 표현으로 바꾸는 규칙은 구절 속에서 표현 찾기에 쓴다.

- 단어 블록 배열은 **텍스트 시퀀스로 비교**한다. 같은 단어(예: "the")가 여러 번 나오므로 블록 ID로 비교하면 정답이 오답 처리된다.
- 비교 시 대소문자와 문장부호는 무시한다.
- 구절 속에서 표현 찾기는 누른 토큰이 그 표현의 청크 범위(`token_start`~`token_end`) 안이면 정답이다. 여러 단어로 된 표현도 한 단어만 누르면 된다. 틀리면 그 카드의 표현을 오답으로 기록한다.
- 빈칸 완성, 상황 고르기, 어울리는 문장 고르기를 틀리면 `transfer`의 표현을 오답으로 기록한다.
- 빈칸 완성의 틀린 위치는 같은 자리끼리 비교하지 않고, 순서가 맞는 단어를 최대한 짝지은 뒤 남은 정답 위치로 정한다.
- 한국어 블록은 공백과 문장부호를 무시하고 텍스트 순서로 비교한다. 모범 번역이나 `accepted_orders` 중 하나와 같으면 정답이다. 틀리면 그중 답안과 가장 가까운 어순과 비교해 틀린 블록을 정한다
- 한국어 블록을 틀리면 `ko_chunks`에 적힌 표현을 복습으로 보낸다. 오류 유형은 어순과 잘못된 단어만 쓴다
- 자유롭게 쓴 번역은 규칙 코드로 채점할 수 없으므로 받지 않는다. 채점하지 않는 "내 번역 쓰기"는 나중에 검토한다
- 오류 유형은 어순, 잘못된 단어, 활용형(예: create/created) 3가지다. 화면 안내에만 쓰고 저장하지 않는다. 빠지거나 더 들어간 단어는 "잘못된 단어"에 속한다. 활용형은 규칙 변화(-s, -ed, -ing)만 구분하며, 불규칙 변화(go/went)는 "잘못된 단어"로 안내한다.

### SRS 규칙 (Leitner 5박스)

- 박스별 복습 간격: 1 → 1일, 2 → 2일, 3 → 4일, 4 → 8일, 5 → 16일
- 처음 배운 표현은 박스 1로 등록하고, 다음 날 첫 복습을 한다. 레슨 안에서 맞힌 것으로는 박스를 올리지 않는다
- 복습 정답: 박스 +1 (최대 5). 박스 5에서 정답이면 `mastered`
- 오답: 박스 1로 이동, `learning`으로 변경, 만기일은 다음 날
- 복습 큐에는 `learning`만 넣는다. `mastered`와 `known_claimed`는 복습에 내지 않는다. 이 두 상태의 `due_date`는 NOT NULL을 채우기 위한 값일 뿐 사용하지 않는다
- 날짜는 사용자 기기의 현지 날짜(`YYYY-MM-DD`) 기준
- 카드를 8개까지 늘렸으므로 하루에 레슨을 여러 개 마치면 복습이 10장을 넘을 수 있다. 남은 카드는 지금처럼 다음 세션으로 넘긴다
- 모든 응답은 `review_log`에 추가만 한다 (수정·삭제 없음). 나중에 다른 알고리즘으로 재계산하기 위함. 사용자가 직접 초기화하는 경우만 예외다
- `deprecated`가 된 표현은 복습에 내지 않고 이력은 남긴다
- `known_claimed`와 `mastered`를 사용자가 다시 학습하기로 하면 박스 1, 다음 날 만기로 되돌린다. 맞힌 횟수와 틀린 횟수는 유지한다 (M5e)

### 말씀과 함께한 날

연속 일수(스트릭) 대신 **지금까지 말씀과 함께한 날의 수**를 보여준다(Q-55). 하루를 쉬어도 줄지 않는다.

- 현지 날짜 기준으로 레슨 1개 완료 또는 복습 세션 1회 완료 시 그날을 학습일로 인정한다. 이미 마친 레슨을 다시 마쳐도 인정한다
- 값은 저장하지 않고 `daily_activity`에서 학습일의 수를 센다
- 끊긴 날, 놓친 날, 연속 일수는 보여주지 않는다

### 오디오 규칙 (TTS)

- 표현과 구절의 소리는 기기 내장 TTS로 재생한다. 후보 라이브러리는 `expo-speech`(Expo 공식). 음성 파일은 만들거나 내려받지 않는다
- 이에 따라 MVP에서는 모든 `audio_url`을 비워 둔다(null). 나중에 음성 파일을 쓸 가능성에 대비해 컬럼은 유지한다
- iOS는 무음 모드에서 TTS 소리가 나지 않으므로 사용자에게 안내한다
- 표현은 `speech_text`를 읽고, 없으면 `lemma`를 읽는다. `set ~ free`처럼 화면 표시를 그대로 읽을 수 없는 표현 때문이다 (M5a)
- 설정의 "소리 없이 학습"을 켜면 `warmup`은 철자를 먼저 보여주고 `decode`의 듣기 조건을 없앤다 (M5c-1). 듣고 단어 고르기는 뜻을 보고 영어를 고르는 문제로 바꾸고, 소리 내어 말하기는 내지 않는다. 끊어 읽기는 덩어리를 눈으로 읽고 넘긴다 (M5c-2). 켜지 않아도 듣기 횟수는 버튼을 누를 때 세므로, 소리가 나지 않는 기기에서도 레슨을 마칠 수 있다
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
| S1 | 온보딩 | 목표 선택, 레벨 자가 선택(초급·중급·상급), 알림 시간. 회원가입 없음 |
| S2 | 홈 | 배우는 장의 다음 레슨 버튼 1개와 그 장에서 마친 레슨 수, 짧은 말씀 하나, 복습 대기 개수, 말씀과 함께한 날, 나의 말씀 모음으로 가는 길. 장을 모두 마치면 버튼은 복습, 복습도 없으면 마친 지 가장 오래된 장 레슨을 추천 |
| S3 | 경로 | 장을 먼저, 짧은 말씀의 주제를 나중에 놓은 레슨 목록(Q-73). 장에는 마친 레슨 수. 레슨마다 구절 위치, 등급, 완료 표시. 뒤 순서의 레슨을 잠그지 않음 |
| S4 | 레슨 플레이어 | 지난 구절 떠올리기로 시작해 상단 진행 바 하나로 다섯 단계를 잇고, 틀린 문제를 다시 낸 뒤 오늘의 말씀으로 끝냄. 단계 이름은 표시하지 않음. 본문 옆에 번역본 출처(BSB, WEB, 개역한글) 표시. `warmup` 카드의 영어 철자는 답한 뒤 표시. 중간에 나가면 마친 토막의 다음부터 이어 함 |
| S5 | 레슨 완료 | 완독 레슨이면 "시편 23편 완독". 말씀과 함께한 날, 내일 복습할 단어 목록 |
| S6 | 복습 세션 | 만기 카드 최대 10장. 5장보다 적으면 있는 만큼, 10장을 넘으면 오래 밀린 순으로 10장. 레슨의 warmup 카드를 쓰며, 유형과 관계없이 듣고 뜻 고르기로 냄 |
| S7 | 설정 | 알림, 레벨, 학습 단어 목록, 출처와 이용 조건(번역본, CEFR-J). "소리 없이 학습"은 M5c, 표현을 상태별로 보고 다시 학습하기와 기록 초기화는 M5e, SLM 모델 다운로드 관리는 M6에서 추가 |
| S8 | 나의 말씀 모음 | 마친 구절의 영어 절 전체, 내가 완성한 번역, 위치, 마친 날짜. 누르면 오늘의 말씀 화면을 다시 봄 (M5c-3) |

XP는 두지 않는다(Q-55). 레슨 점수는 맞힌 문제의 비율(0~100, 반올림)이며 채점하는 문제의 처음 답만 센다. "이미 알아요"로 건너뛴 카드와 채점하지 않는 활동은 빼고 계산한다.

레벨의 세 단계는 레슨 등급(초급·중급·상급)과 같은 이름을 쓴다. 레슨에는 등급을 표시만 하고, 레벨에 따라 추천 순서를 바꾸지 않는다. 레벨은 예문을 고를 때 쓴다. 검수된 예문을 등급별로 늘리면 레벨에 가까운 것을 고르고, M6에서는 생성 예문의 난이도를 정한다. 지금은 표현마다 예문이 1개라 효과가 없다. 목표는 저장만 하며 학습 내용에 영향을 주지 않는다.

홈의 버튼은 장의 레슨 중 순서대로 보았을 때 아직 마치지 않은 첫 레슨이고, 복습을 마친 뒤에도 이 레슨으로 이어진다. 그 아래의 짧은 말씀은 아직 마치지 않은 첫 레슨이며, 모두 마쳤으면 마친 지 가장 오래된 레슨이다(Q-73). 장이 먼저 나오는 것은 `path.kind`로 정하고, 장끼리와 주제끼리는 `path.seq` 순서다.

로컬 알림은 `expo-notifications`로 예약한다. Android의 정확한 알람 권한은 요청하지 않으므로 정한 시간보다 최대 1시간 늦을 수 있다(에뮬레이터의 예약 정보로 확인).

흐름: 알림 → S2 → (만기 복습이 있으면 S6) → S4 → S5. S2에서 S8로 갈 수 있다

---

## 4. 데이터베이스

파일은 두 개다. `content.db`는 읽기 전용이고 업데이트 시 통째로 교체된다. `user.db`는 기기에서만 쓰인다.
두 DB에 걸친 조회는 `ATTACH DATABASE`로 처리한다.

### 4.1 content.db

```sql
CREATE TABLE meta (
  key    TEXT PRIMARY KEY,           -- 'kg_version', 'schema_version', 개발용이면 'unapproved'
  value  TEXT NOT NULL
);

CREATE TABLE translation (
  id            TEXT PRIMARY KEY,    -- 'engbsb' | 'engwebp' | 'korrv'
  name          TEXT NOT NULL,
  lang          TEXT NOT NULL,
  license_type  TEXT NOT NULL,       -- 'public_domain' | 'licensed'
  attribution   TEXT                 -- 출처와 이용 조건. 설정에 그대로 표시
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
  level        INTEGER NOT NULL,     -- 1 초급 | 2 중급 | 3 상급. 절 전체 기준
  title_ko     TEXT NOT NULL,
  est_seconds  INTEGER
);

CREATE TABLE lesson_verse (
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

CREATE TABLE lesson_gloss (          -- 카드로 배우지 않는 단어의 뜻. 점수와 복습에 쓰지 않음
  lesson_id    TEXT NOT NULL REFERENCES lesson(id),
  verse_id     TEXT NOT NULL REFERENCES verse(id),
  token_start  INTEGER NOT NULL,
  token_end    INTEGER NOT NULL,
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
```

`content.db`에는 레슨에 쓰는 절만 넣는다. 성경 전체의 난이도 분류 결과는 앱에 넣지 않고 `content/analysis/`에 파일로 둔다. 앱 크기와 업데이트 용량을 줄이기 위함이다.

`modern_idiom`은 구절 표현과 거기서 나온 현대 관용구(`go with him two miles` → `go the extra mile`)를 잇는다. `topic_extension`은 구절 어휘와 성경에 없는 현대 어휘(`journey` → `airport`)를 잇는다. 이어진 어휘도 `lexeme`으로 등록하며 ID 불변 규칙이 똑같이 적용된다.

`lesson_step.payload_json`을 JSON으로 두는 이유: 스텝 유형마다 구조가 다르고 MVP 동안 자주 바뀐다. 유형별 테이블로 만들면 실험할 때마다 마이그레이션이 필요하다. 대신 TypeScript에서 유형별 타입을 정의하고 로드 시 검증한다.

### 4.2 user.db

```sql
CREATE TABLE user_profile (
  id             INTEGER PRIMARY KEY CHECK (id = 1),
  goal           TEXT,
  level          TEXT,               -- 'beginner' | 'intermediate' | 'advanced'
  reminder_time  TEXT,               -- 'HH:MM'
  silent_mode    INTEGER NOT NULL DEFAULT 0,  -- 소리 없이 학습 (M5c-1, 마이그레이션 3)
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
  step_type    TEXT NOT NULL,        -- lesson_step.type, 'retry'(다시 풀기), 'review'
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
  xp            INTEGER NOT NULL DEFAULT 0   -- 쓰지 않음 (M5c-2부터)
);

CREATE TABLE my_verse (              -- M5c-3, 마이그레이션 4. 나의 말씀 모음
  lesson_id       TEXT NOT NULL,
  verse_id        TEXT NOT NULL,     -- 'Matt.5.13'
  translation_ko  TEXT NOT NULL,     -- 내가 완성한 번역
  completed_at    TEXT NOT NULL,
  last_shown_at   TEXT,              -- 지난 구절로 보여준 때. 고르는 순서에만 씀 (Q-56)
  PRIMARY KEY (lesson_id, verse_id)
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

CREATE TABLE lesson_event (          -- M5e. 추가 전용. 완주 시간과 이탈 단계를 봄
  id          INTEGER PRIMARY KEY,
  lesson_id   TEXT NOT NULL,
  session_id  TEXT NOT NULL,         -- 레슨을 한 번 여는 동안 같은 값
  event       TEXT NOT NULL,         -- 'started' | 'resumed' | 'step' | 'exited' | 'completed'
  step_type   TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE lesson_resume (         -- M5f, 마이그레이션 6. 중간에 나간 레슨
  lesson_id   TEXT PRIMARY KEY,
  kg_version  TEXT NOT NULL,         -- 콘텐츠가 바뀌면 이어 하지 않음
  parts_done  INTEGER NOT NULL,      -- 마친 토막 수. 완독 레슨은 읽기 1, 쓰기 2, 비교 3
  state       TEXT NOT NULL,         -- JSON. 마친 토막의 번역, 처음 답의 결과, 다시 풀 문제
  updated_at  TEXT NOT NULL
);
```

`user.db`의 스키마 버전은 `PRAGMA user_version`으로 관리한다. 배포한 마이그레이션은 고치지 않고 뒤에 추가한다. `my_verse`와 `lesson_event`는 해당 마일스톤에서 마이그레이션으로 넣는다. `daily_activity.xp`는 이미 만든 칸이라 지우지 않고 남겨 둔다.

`lesson_event`의 `step_type`은 레슨의 단계와 `past_verse`, `reread`, `retry`, `today_verse`, 완독 레슨의 `read_chapter`, `compare`다. 완주 시간은 같은 `session_id`의 `started`와 `completed`의 차이다. 이어서 열면 `started` 대신 `resumed`를 남긴다. 나누어 배운 것이므로 이 계산에 들어가지 않는다. 앱이 꺼지면 `exited`가 남지 않으므로, `completed`가 없는 세션은 마지막 `step`에서 그만둔 것으로 본다.

**자동 백업**(Q-47): 운영체제의 백업을 허용한다(`app.json`의 `allowBackup: true`, Expo의 기본값). 우리 서버로는 보내지 않지만 사용자의 백업 계정에는 들어간다.
- Android: 앱 내부 파일이 사용자의 Google Drive에 저장된다. 앱마다 25MB까지이고, Android 9 이상은 기기 잠금으로 종단간 암호화한다 (developer.android.com의 Auto Backup 문서, 2027-01-02 확인)
- iOS: `user.db`는 Documents 폴더에 있어 iCloud 백업 대상이다 (Apple 문서 확인, 실기기에서는 미확인)
- SLM 모델(M6)은 25MB를 넘으므로 백업에서 빼는 위치나 규칙을 반드시 쓴다. 빼지 않으면 학습 기록까지 백업되지 않을 수 있다
- 스토어의 개인정보 항목과 처리방침(M7)에 이 내용을 적는다

**기록 초기화**: 확인을 받은 뒤 `user_lexeme_state`, `review_log`, `lesson_progress`, `daily_activity`, `my_verse`, `lesson_event`, `lesson_resume`을 비운다. 프로필, 앱의 상태, 받은 콘텐츠는 남긴다. 이미 만든 백업에서는 다음 백업 때까지 지워지지 않을 수 있다.

---

## 5. 레슨 원본 형식

`content/lessons/*.json`에 레슨당 파일 하나. 주제의 이름과 순서는 `content/paths.json`에 둔다. `tools/build-content.ts`가 이를 읽어 `content.db`를 만든다.

- `tokens`와 청크의 토큰 위치는 **절 전체 기준**으로 적는다
- `text`와 `krv`는 원본 데이터의 해당 절과 완전히 같아야 한다
- 레슨마다 절은 하나다. `parts`에 토막의 범위와 해석을 적는다. 토막은 절을 빈틈과 겹침 없이 덮고, 짧은 절은 하나만 적는다. 절 전체의 해석은 빌드가 토막의 해석을 이어 만든다
- `glosses`에 카드로 배우지 않는 단어의 뜻을 적는다. 청크와 `glosses`를 합치면 모든 단어에 뜻이 있어야 하고, 서로 겹치지 않아야 한다
- 오디오는 TTS로 재생하므로 `audio_url`은 비워 둔다
- `transfer.extension_lemmas`(구절에 없는 현대 어휘 보충)는 넣지 않는다. 회화와 함께 나중에 정한다
- 표현의 `speech_text`는 `lemma`를 그대로 읽을 수 없을 때만 적는다. `lemma`에 `~`가 있으면 반드시 적는다
- 이 형식은 `schema_version` 6이다. 5는 4에 장 레슨의 칸을, 6은 완독 레슨의 단계를 더한 것이고, 짧은 말씀 레슨을 적는 법은 4와 같다. 이전 앱이 새 형식을 읽지 않게 하려고 형식이 바뀔 때 번호를 올린다
- 단계는 `decode` → (`warmup` → `assemble`)을 토막 수만큼 → `recall` → `transfer` 순서로 적고, `warmup`과 `assemble`에 토막 번호 `part`를 적는다. 카드로 배울 표현이 없는 토막은 `warmup`을 뺀다
- 써 볼 표현이 2개이면 `transfer`를 두 번 적는다
- `decode`의 `phrases`는 끊어 읽을 덩어리의 토큰 범위다. 선택이며, 적으면 절 전체를 빈틈과 겹침 없이 덮고 토막의 경계를 넘지 않아야 한다
- `warmup` 카드의 `mode`는 `audio_to_meaning`, `audio_to_word`, `find_in_verse` 중 하나다. 어느 것이든 `choices_ko`를 적는다. 복습이 이 보기를 쓰기 때문이다. `audio_to_word`의 영어 보기는 `choices_en`에 적고, 없으면 빌드가 다른 표현에서 3개를 고른다. 카드의 표현은 그 토막 안에 청크가 있어야 한다. 예: `{ "lemma": "create", "mode": "find_in_verse", "choices_ko": [...], "answer_index": 0 }`
- `assemble`에는 `translate_ko`를 하나 적는다
- `recall`에는 `verse_id`만 적는다. 가릴 단어는 앱이 정한다
- `transfer`의 `tasks`에는 `situation`, `usage`, `cloze`, `speak` 중 1~2개를 적는다. 채점하는 문제가 1개 이상 있어야 한다. `speak`는 그 표현의 예문(`usage_examples`)을 쓴다
- `translate_ko`의 `accepted_orders`는 허용할 다른 어순을 블록 번호로 적는다. `ko_chunks`는 블록 범위가 어느 표현에 해당하는지 적는다
- `decode`의 `gloss_hidden_by_default`는 쓰지 않는다. 토막의 해석과 개역한글을 그 단계에서 보여주지 않기 때문이다
- `review`에는 검수와 승인 기록을 적는다. 승인자는 실명 대신 `owner`로 적는다. 저장소가 공개이기 때문이다. `content_sha256`은 `review`를 뺀 레슨 내용의 해시이며, 승인 뒤에 내용이 바뀐 것을 찾는다. 이 기록은 `content.db`에 넣지 않는다

아래는 토막이 셋인 레슨(마 5:13)에서 형식을 보이려고 추린 것이다. `...`은 줄인 자리이며, 전체는 `content/lessons/matt-005-13.json`에 있다.

```
{
  "lesson": { "id": "matt-005-13", "path_id": "love-wisdom", "seq": 5, "level": 3, "title_ko": "세상의 소금" },
  "verses": [
    {
      "verse_id": "Matt.5.13",
      "translation_id": "engbsb",
      "text": "You are the salt of the earth. But if the salt loses its savor, ...",
      "tokens": ["You", "are", "the", "salt", "of", "the", "earth", "But", ...],
      "parts": [
        { "token_start": 0, "token_end": 6, "excerpt_ko": "너희는 세상의 소금이다." },
        { "token_start": 7, "token_end": 20, "excerpt_ko": "하지만 소금이 맛을 잃는다면 그것을 어떻게 다시 짜게 만들 수 있겠느냐?" },
        ...
      ],
      "glosses": [
        { "token_start": 0, "token_end": 0, "ko_meaning": "너희는" },
        { "token_start": 19, "token_end": 19, "ko_meaning": "짠, 짭짤한" },
        ...
      ],
      "krv": "너희는 세상의 소금이니 ...",
      "audio_url": null
    }
  ],
  "lexemes": [
    { "lemma": "the salt of the earth", "kind": "idiom", "register": "everyday", "ko_meaning": "선량하고 믿음직한 사람" },
    ...
  ],
  "relations": [{ "from": "salt", "to": "the salt of the earth", "type": "modern_idiom" }],
  "chunks": [
    { "lemma": "the salt of the earth", "surface": "the salt of the earth", "token_start": 2, "token_end": 6, "note_ko": "..." },
    ...
  ],
  "usage_examples": [
    { "lemma": "the salt of the earth", "text": "My grandparents are the salt of the earth.",
      "ko_gloss": "우리 조부모님은 정말 선량한 분들이에요.", "source": "human", "status": "draft" },
    ...
  ],
  "steps": [
    { "type": "decode", "payload": { "verse_id": "Matt.5.13", "min_listens": 1, "phrases": [{ "token_start": 0, "token_end": 1 }, ...] } },
    { "type": "warmup", "payload": { "part": 1, "allow_skip_known": true, "cards": [
      { "lemma": "earth", "mode": "audio_to_word", "choices_ko": ["땅, 지구", "귀, 청각", "동쪽, 동양", "심장, 마음"],
        "choices_en": ["earth", "ear", "east", "heart"], "answer_index": 0 },
      ...
    ] } },
    { "type": "assemble", "payload": { "part": 1, "tasks": [
      { "mode": "translate_ko", "verse_id": "Matt.5.13",
        "blocks": ["너희는", "세상의", "소금이다"], "distractors": ["바다의", "설탕이다"],
        "ko_chunks": [{ "lemma": "the salt of the earth", "block_start": 1, "block_end": 2 }] }
    ] } },
    ...,
    { "type": "recall", "payload": { "verse_id": "Matt.5.13" } },
    { "type": "transfer", "payload": { "target_lemma": "the salt of the earth", "idiom": true, "tasks": [
      { "mode": "situation", "choices_ko": ["늘 이웃을 돕는 분을 소개할 때", ...], "answer_index": 0 },
      { "mode": "cloze", "text_with_blank": "Her parents help everyone. They are ____ ____ ____ ____ ____.",
        "answer_tokens": ["the", "salt", "of", "the", "earth"] }
    ] } },
    { "type": "transfer", "payload": { "target_lemma": "no longer", "tasks": [...] } }
  ],
  "review": {
    "checklist_version": 3,
    "content_sha256": "(review를 뺀 내용의 해시)",
    "ai": { "reviewed_at": "2027-01-10" },
    "approval": { "reviewer": "owner", "approved_at": "2027-01-11" }
  }
}
```

어울리는 문장 고르기는 `{ "mode": "usage", "choices": [문장 3개], "answer_index": 0, "note_ko": "오답이 어색한 이유" }`, 소리 내어 말하기는 `{ "mode": "speak" }`로 적는다. `recall`에서 보여주는 한국어는 학습자가 `translate_ko`에서 완성한 번역이며, 틀렸으면 `excerpt_ko`를 쓴다.

### 장 레슨의 형식 (M5g)

짧은 말씀과 다른 것만 적는다.

- **장**: `content/paths.json`에 `chapter`를 적으면 장이 된다. 번역본과 절의 순서를 빌드가 이것으로 검사한다
- **나눈 절**: `range`에 레슨이 배우는 범위를 적는다. `text`, `tokens`, `krv`는 절 전체를 그대로 적고 원본과 대조한다. `parts`, `glosses`, 끊어 읽기는 절 전체가 아니라 `range`를 덮는다. 나누지 않으면 `range`를 적지 않는다
- **단계**: `decode` → `warmup` → `grammar` → `assemble`을 토막 수만큼 → `write`. 카드를 한 번에 익히므로 `warmup`에 `part`를 적지 않는다
- **`grammar`**: `pattern`은 문법의 이름, `phrase`는 설명에 보여줄 구절의 토큰 범위, `explanation_ko`는 설명, `points_ko`는 함께 짚을 점(선택), `prompt_ko`는 문제의 지시문이다. `choices`는 3개이고 `note_ko`에 풀이를 적는다
- **`write`**: `blanks`는 빈칸으로 만들 단어의 토큰 위치 2개, `distractors`는 고르기로 바꿨을 때 섞을 오답 단어다. 빈칸이 카드 표현에 속하는지는 앱이 청크로 찾는다
- **이어 읽기**: 원본에 적지 않는다. 앱이 같은 장의 앞 레슨들에서 만든다

```
// content/paths.json
{ "id": "ps-023", "title_ko": "시편 23편", "seq": 3,
  "chapter": { "book": "Ps", "number": 23, "translation_id": "engbsb" } }

// content/lessons/ps-023-05.json에서 다른 부분
"verses": [{ "verse_id": "Ps.23.4", ..., "range": { "token_start": 22, "token_end": 29 }, ... }],
"steps": [
  ...,
  { "type": "grammar", "payload": {
    "verse_id": "Ps.23.4", "pattern": "동사 + me", "phrase": { "token_start": 27, "token_end": 29 },
    "explanation_ko": "'나를 ~하다'라는 뜻이에요. ...", "points_ko": ["they는 앞의 rod와 staff를 다시 가리켜요."],
    "prompt_ko": "빈칸에 들어갈 말을 고르세요", "question": "My friends ____ yesterday.",
    "choices": ["helped me", "me helped", "helped I"], "answer_index": 0, "note_ko": "..." } },
  ...,
  { "type": "write", "payload": { "verse_id": "Ps.23.4", "blanks": [26, 28], "distractors": ["strong", "careful"] } }
]
```

### 완독 레슨의 형식 (M5h)

장의 마지막 레슨이다. 단계는 `complete` 하나이고, 절마다 쓸 단어 하나만 적는다. `verses`, `lexemes`, `relations`, `chunks`, `usage_examples`는 비워 둔다. 본문, 단어 뜻, 해석, 개역한글은 앱이 같은 장의 앞 레슨에서 모은다. 같은 절을 두 파일에 적으면 한쪽만 고쳐질 수 있기 때문이다. 등급은 배우는 범위가 장 전체이므로 장에서 가장 높은 등급이다.

```
// content/lessons/ps-023-08.json
"steps": [
  { "type": "complete", "payload": { "words": [
    { "verse_id": "Ps.23.1", "blank": 4, "distractors": ["slowly", "should"] },
    ...
  ] } }
]
```

### 원본 데이터

| 파일 | 출처 | 저장소에 포함 |
|---|---|---|
| `vref.txt`, `eng-engbsb.txt`, `eng-engwebp.txt` | github.com/BibleNLP/ebible | 포함하지 않음 |
| `kor-korean.osis.xml` (개역한글판) | github.com/seven1m/open-bibles | **포함하지 않음** (해외 저작권 미확인) |
| `cefrj-vocabulary-profile-1.5.csv` | github.com/openlanguageprofiles/olp-en-cefrj | 포함하지 않음 |

- `npm run fetch:sources`가 `content/source/`에 내려받는다. 저장소에는 주소와 해시(`content/sources.json`)만 둔다. 주소는 특정 커밋으로 고정하고, 해시가 다르면 중단해 원본이 바뀐 줄 모르고 대조하는 일을 막는다
- 절 좌표는 USFM(`GEN 1:1`)이므로 OSIS(`Gen.1.1`)로 바꾼다. `<range>`로 표시된 줄은 앞 절에 합쳐진 절이므로 건너뛴다
- 세 본문이 모두 있는 절만 쓴다. 절 구분이 다르다고 의심되면 검수 대상으로 표시한다

### 빌드 스크립트가 할 일

1. 원본 JSON은 lexeme을 **lemma 문자열**로 참조한다. 빌드 시 `content/lexeme-ids.json`에서 ID를 찾아 치환한다.
2. 대장에 없는 lemma는 새 ID(현재 최댓값 + 1)를 발급해 대장에 추가한다. 기존 ID는 절대 바꾸지 않는다.
3. 선택지 순서는 앱에서 런타임에 섞는다. 원본에서는 정답을 0번에 둔다.
4. 검증: 토큰 범위가 문장 길이 안인지, `chunk.surface`가 해당 토큰과 일치하는지, 모든 lemma 참조가 해소되는지, 레슨당 warmup 카드가 2~5개인지, `transfer` 표현이 `biblical`이 아니고 검수된(`published`) 예문이 있는지, 문제에 나오는 모든 표현에 복습에서 쓸 warmup 카드가 있는지. 하나라도 실패하면 빌드를 중단한다.
   - 추가 검증(M5a): 영어 번역본이 `engbsb`나 `engwebp`인지, `text`와 `krv`가 원본 데이터와 완전히 같은지, 구간 범위가 토큰 길이 안인지, `excerpt_ko`가 있는지, 번역 문제와 표현 찾기에 쓰는 청크가 모두 구간 안에 있는지, `level`이 1~3인지, `path_id`가 `paths.json`에 있는지, 예문이 모두 `published`인지
   - 문제 검증(M5a): 단계가 순서대로 한 번씩 있는지, 단어 카드의 오답 보기가 3개 이상이고 겹치지 않는지, 정답 보기가 `ko_meaning`과 같은지, 뜻과 보기에 꼬리표가 없는지, `synonym`이나 `everyday_equivalent`로 이은 표현이 오답 보기나 오답 블록에 없는지, `~`가 든 표현에 `speech_text`가 있는지
   - 새 유형 검증(M5a): `translate_ko`가 절마다 하나씩 있는지, 한국어 블록을 이으면 공백과 문장부호를 빼고 `excerpt_ko`와 같은지, 오답 블록이 정답 블록과 겹치지 않는지, `accepted_orders`가 모든 블록을 한 번씩 쓰는지, `ko_chunks`의 범위와 표현이 맞는지, 영어 보기에 정답이나 동의 관계로 등록된 표현이 겹치지 않는지
   - 새 방식의 검증(M5c-2): 다섯 단계가 정한 순서로 있는지, `phrases`가 구간을 빈틈과 겹침 없이 덮는지, `find_in_verse` 표현의 청크가 구간 안에 있는지, `transfer`의 `tasks`가 1~2개이고 채점하는 문제가 있는지, 상황과 문장 고르기의 오답이 2개 이상이고 겹치지 않는지, 없앤 유형(`match`, `listen_build`, `word_bank`, `assemble`의 `cloze`)이 남아 있지 않은지
   - 절 전체 검증(M5f. 위에서 구간이라고 적은 검사는 토막 기준으로 바뀜): 절이 하나인지, 토막이 1~3개이고 절을 빈틈과 겹침 없이 덮는지, 토막이 18단어를 넘지 않는지, 레슨 전체의 카드가 2~8개인지, 카드의 표현이 그 토막 안에 있는지, 토막마다 `translate_ko`가 하나 있고 블록이 토막의 해석과 같은지, 모든 단어에 뜻이 있는지, 끊어 읽는 덩어리가 토막의 경계를 넘지 않는지
   - 장 레슨 검증(M5g): 장의 모든 레슨이 같은 영어 번역본을 쓰는지, 레슨의 범위를 모으면 장의 모든 절을 순서대로 빈틈과 겹침 없이 덮는지, 토막이 레슨의 범위를 덮는지, 문법 문제가 하나이고 보기가 겹치지 않는지, 쓰기 빈칸이 2개이고 레슨의 범위 안에 있는지
   - 완독 레슨 검증(M5h): 장의 마지막에 완독 레슨이 하나 있는지, 단계가 `complete` 하나이고 구절과 표현을 다시 적지 않았는지, 쓸 단어가 절마다 하나이고 절의 순서대로인지, 빈칸이 절 안에 있는지, 오답 단어가 2개 이상이고 겹치지 않는지
   - 함께 검사하는 것(M5a): `tokens`가 본문의 단어와 같은지, 한 주제 안에서 `seq`가 겹치지 않는지. 뜻과 보기에는 괄호를 쓰지 않는다. 꼬리표를 찾는 기준이 괄호이기 때문이다
   - 등록하지 않은 동의어는 빌드가 찾지 못한다. 검수 체크리스트로 확인한다
   - 승인 검증(M5a): 최종 승인이 없거나 해시가 다르면 빌드를 중단한다. 개발용 명령(`npm run build:content:dev`)만 이 검사와 `published` 검사를 건너뛰고, 만든 DB의 `meta`에 `unapproved`를 적는다. 배포용 빌드는 항상 검사한다
5. `meta` 테이블에 `kg_version`, `schema_version`을 기록한다. `kg_version`과 번역본 정보는 `content/meta.json`에서 읽고, `schema_version`은 `tools/content/schema.ts`에 둔다.
6. 대장에 있는 lemma가 모든 레슨에서 사라지면 빌드를 중단한다. 철자를 고쳐 새 ID가 발급되는 사고를 막기 위함이다. 의도한 삭제는 대장에 `deprecated: true`를 표시하고, 표현의 정의를 `content/retired-lexemes.json`으로 옮긴다. 빌드는 이 표현을 `deprecated = 1`로 `content.db`에 넣는다. 빠뜨리면 그 표현을 배운 사용자의 앱이 새 콘텐츠를 거부하므로(6절 스모크 테스트) 빌드를 중단한다. (M5a)
7. 구절이 2개 이상인 레슨은 청크마다 `verse_id`를 적는다. 토큰 위치가 어느 구절의 것인지 구분해야 하기 때문이다.
8. 레슨 ID는 `content/lesson-ids.json` 대장에 기록한다. 대장에 있는 레슨이 사라지면 빌드를 중단하고, 의도한 삭제는 `deprecated: true`로 표시한다. 사용자의 완료 기록이 레슨 ID를 참조하기 때문이다. (M5a)
9. 결과물은 `assets/content.db`다. 원본에서 다시 만들 수 있으므로 git에 넣지 않는다.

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
    "schema_version": 3,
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
- 콘텐츠를 바꿔 레슨이 없어져도 완료 기록은 지우지 않는다. 오늘의 레슨은 새 목록에서 계산한다.
- GitHub Releases의 파일은 하나가 2GiB 미만이어야 한다(공식 문서, 2027-01-01 확인).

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
- `FallbackGenerator`: `usage_example`에서 `status = 'published'`인 예문을 반환. 개발용 빌드(`unapproved`)에서만 검수 전 예문도 보여준다. M3부터 사용
- `SlmGenerator`: SLM으로 생성 후 검증 게이트 통과 시 반환, 2회 실패 시 `FallbackGenerator`에 위임. M6에서 구현

레슨 플레이어는 인터페이스만 알고 구현체를 모른다. SLM 유무와 관계없이 같은 코드로 동작하게 하기 위함이다.

생성 예문에는 "AI 생성"을 표시하고, 사용자가 숨길 수 있게 한다(M6). `Example`에 출처를 더하되 플레이어는 값만 표시한다. 확인 문제는 생성하지 않고 레슨 원본의 것만 쓴다.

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

### M5a. 번역본 데이터와 새 레슨 형식
- 원본 데이터(BSB, WEB, 개역한글)를 내려받아 대조하는 도구, 4.1절의 새 구조(`schema_version` 2), 5절의 새 형식과 검증 규칙
- `gen-001-01`을 새 형식으로 바꿔 절 전체 레슨으로 쓰고, 구간 레슨 1개(마 5:13)를 추가한다. 기존 표현 ID는 그대로 둔다. `the heavens`의 뜻에서 꼬리표를 빼고 오답 블록 `made`, `sky`를 바꾼다
- 5절의 문제·승인 검증, 레슨 ID 대장, 폐기 표현 파일, 개발용 빌드 명령, `speech_text`와 예문의 `level` 칸
- 2절의 새 문제 유형을 원본에 적고 검증한다. 앱은 화면이 생길 때까지 모르는 `assemble` 문제를 건너뛰고, 표현 카드는 모두 듣고 뜻 고르기로 낸다
- 앱이 계속 동작하도록 레슨을 읽는 쿼리를 함께 맞춘다. 화면 추가는 M5c에서 한다
- **완료 기준**: 본문을 한 글자 바꾼 레슨은 빌드가 실패하는 테스트 통과, 두 레슨 모두 완주, 기존 표현 ID와 학습 기록 유지, 새 검증마다 실패하는 테스트, 폐기한 표현을 배운 사용자도 새 콘텐츠를 설치하는 테스트

### M5b. 난이도 분류 도구
- `tools/grade-verses.ts`와 등급 판정 순수 함수. 9절의 난이도 규칙을 상수 파일 한 곳에 둔다
- 단어의 원형은 `wink-lemmatizer`(개발용 의존성)로 찾는다. 2027-01-01 승인
- `npm run grade:verses`로 실행한다. 결과는 `content/analysis/`의 번역본별 CSV다
- **완료 기준**: 등급 경계값, 고유명사 제외, 축약형, 목록 밖 단어(초급 포함) 처리의 단위 테스트 통과. `content/analysis/famous-verses.csv`의 등급과 비교해 보고 (**이 파일을 아직 받지 못해 비교는 M5c 뒤로 미룸**, 2027-01-02)

### M5c. 레슨 플레이어 변경

세 단계로 나누고, 각 단계의 완료 기준을 채우면 멈추고 확인을 받는다.

**M5c-1. 한국어 번역과 오늘의 말씀** (완료. 아래는 당시의 기준이며 순서와 영어로 완성하기는 M5c-2에서 바뀐다)
- 2단계에서 절 전체를 보여주고 구간을 강조. 해석 보기는 없애고 번역본 출처를 표시
- 한국어로 번역하기와 한국어 채점 함수. 영어로 완성하기는 내가 완성한 번역을 제시문으로 씀
- 틀린 문제 다시 풀기, 오늘의 말씀 화면
- 4단계는 관용구 레슨이면 관용구와 뜻을 먼저 표시
- "소리 없이 학습" 설정, 조립 지시문, 답한 뒤의 쓰임새 표시
- 응답은 답할 때마다 바로 반영한다(Q-30). 듣기는 구간이 기본이고, 구간이 일부이면 절 전체 듣기를 별도 버튼으로 둔다(Q-34). 2027-01-02 결정
- **완료 기준**: 한국어 채점의 단위 테스트 통과(다른 어순, 오답 블록, 문장부호). 절 전체, 구간, 관용구 레슨을 각각 오늘의 말씀까지 완주. 일부러 틀린 문제가 다시 나오고 점수와 복습에는 처음 답만 반영됨. "소리 없이 학습"을 켜고 듣기를 누르지 않은 채 완주

**M5c-2. 새 레슨 순서와 문제 유형** (Q-53)
- 2절의 다섯 단계 순서, `schema_version` 3, 5절의 새 형식과 검증. 레슨 2개를 새 형식으로 옮긴다. 기존 표현 ID와 레슨 ID는 그대로 둔다
- 끊어 읽기, 듣고 단어 고르기, 구절 속에서 표현 찾기, 점점 가리며 떠올리기, 상황 고르기, 어울리는 문장 고르기, 소리 내어 말하기
- 짝 맞추기, 듣고 문장 만들기, 영어로 완성하기, 성경 본문 빈칸 채우기, XP를 없앤다
- 새로 쓴 보기, 문장, 끊어 읽는 위치는 검수와 승인을 거친다
- **완료 기준**: 새 유형을 모두 한 번 이상 쓴 레슨(시험용 포함) 완주, 표현 찾기 채점과 가릴 단어 선택의 단위 테스트 통과, 새 검증마다 실패하는 테스트, 떠올리기와 말하기가 점수와 복습에 남지 않음, "소리 없이 학습"을 켜고 완주, 기존 학습 기록 유지. 첫 레슨의 완주 시간을 재어 보고하고 화면 수를 조절

**M5c-3. 지난 구절과 말씀 모음** (Q-54, Q-55)
- 지난 구절 떠올리기, `my_verse` 마이그레이션, 나의 말씀 모음(S8), 스트릭을 말씀과 함께한 날로 바꾸기
- 지난 구절은 본 지 가장 오래된 것부터 고른다(Q-56)
- **완료 기준**: 마친 구절과 번역이 모음에 나오고 앱을 다시 켜도 남음, 첫 레슨에서는 지난 구절이 나오지 않음, 하루를 쉬어도 함께한 날이 줄지 않는 단위 테스트, 마이그레이션 뒤 기존 기록 유지

### M5d. 경로와 설정 화면 변경
- 경로를 주제별로 묶고 등급 표시, 온보딩과 설정의 "고급"을 "상급"으로 통일, 설정에 출처와 이용 조건 표시
- **완료 기준**: 주제가 `path.seq` 순서로 나오고, 홈의 오늘의 레슨과 경로의 다음 레슨이 같음

### M5e. 기록과 표현 관리
- 표현을 상태별로 보고 다시 학습하기, 기록 초기화, `lesson_event`, 모두 마친 뒤의 레슨 추천
- 레슨이 없어진 콘텐츠와 `deprecated` 표현의 테스트
- 기록 내보내기와 알림 생략은 출시 뒤로 미루고, 기기 날짜가 바뀐 경우는 따로 처리하지 않는다(Q-45, Q-46, Q-48)
- **완료 기준**: 모든 레슨을 마친 뒤 재학습해도 말씀과 함께한 날이 늘어남, 익힌 표현을 되돌리면 다음 날 복습에 나옴, 레슨이 없어져도 완료 기록 유지

### M5f. 절 전체 레슨 (Q-59~63)
- `schema_version` 4와 새 검증, 토막마다 알아가기와 옮기기, 모든 단어의 뜻 보기, 긴 절의 떠올리기
- 중간에 나가면 마친 토막의 다음부터 이어 하기. `lesson_resume` 마이그레이션
- `gen-001-01`을 새 형식으로 옮기고, `matt-005-13`을 절 전체 레슨으로 다시 쓴다. 레슨 순서(`seq`)를 9절대로 바꾼다. 기존 표현 ID와 레슨 ID는 그대로 둔다
- 새로 쓴 해석, 뜻, 문제는 검수와 승인을 거친다
- **완료 기준**: 토막이 하나인 레슨과 셋인 레슨을 각각 오늘의 말씀까지 완주하고 절 전체의 번역이 모음에 남음, 모든 단어를 눌러 뜻을 볼 수 있음, 두 번째 토막에서 나갔다 들어오면 마친 토막의 다음부터 시작하고 점수와 다시 풀 문제가 유지됨, 콘텐츠가 바뀌면 처음부터 시작, 새 검증마다 실패하는 테스트, "소리 없이 학습"을 켜고 완주, 기존 학습 기록 유지

### M5g. 장 레슨 (Q-64~69)
- `schema_version` 5와 새 검증, 이어 읽기, 문법 설명과 문제, 직접 쓰기와 철자 채점, 나눈 절의 표시
- 시편 23편 레슨 1~7의 원본을 구성안대로 쓰고 AI 검수를 거친다
- **완료 기준**: 레슨 1~7을 차례로 오늘의 말씀까지 완주, 4절의 두 레슨에 "일부"가 표시되고 개역한글 4절은 뒤 레슨에서만 나옴, 쓰기를 입력과 고르기로 각각 완주, 철자 채점의 단위 테스트, 새 검증마다 실패하는 테스트, 중간에 나갔다 이어 하기, "소리 없이 학습"을 켜고 완주, 짧은 말씀 두 레슨이 지금처럼 동작, 기존 학습 기록 유지

### M5h. 완독과 홈 (Q-64, Q-70)
- 홈의 배치(Q-73), 나눈 절(Q-75), 완독 레슨의 이어 하기(Q-76)를 2027-01-02에 정했다
- `schema_version` 6과 완독 레슨의 형식, 새 검증. `user.db`는 바꾸지 않는다
- 완독 레슨(시편 23편 레슨 8), 장의 진행 표시, 홈과 경로에서 장과 짧은 말씀의 배치
- **완료 기준**: 시편 23편을 첫 레슨부터 완독까지 마칠 수 있음, "다시 볼래요"를 고른 절만 다시 나옴, 장 전체의 영어와 내 번역, 개역한글이 이어서 보임, 기존 학습 기록 유지
- 마치면 사용자가 직접 완독해 보고 분량과 재미를 판단한다. 다음 장으로 넓힐지는 그 뒤에 정한다

### M6. 온디바이스 SLM
- 시편 23편을 시험한 뒤로 미룬다(Q-70)
- 런타임 라이브러리 후보 조사 후 비교안 제시 (유지보수 상태, Expo 개발 빌드 호환, 지원 모델 형식)
- SLM 다운로드(6절)와 설정 화면의 관리 항목(S7)
- 검증 게이트, `SlmGenerator`, "AI 생성" 표시와 예문 숨기기
- **완료 기준**: 실기기에서 예문 생성, 게이트 통과율과 생성 시간 측정값 보고, 모델 없는 상태에서도 레슨 완주

### M7. 출시 준비
- 착수 전 Q-16, Q-36~38을 정한다. 따라 말하기(M4b)를 할지도 정한다
- 개인정보 처리방침 게시, 접근성 확인, 매니페스트 서명 검증(선택. 라이브러리 승인 필요)
- **완료 기준**: Android와 iOS 실기기에서 네트워크 없이 레슨과 복습 완주, 모든 레슨이 토막 3개와 카드 8개를 넘지 않음(Q-60), iOS의 무음 모드 안내 확인, 앱에 든 `content.db`에 `unapproved`가 없음, 시험 결과가 Q-37의 기준을 넘음

### MVP 범위 밖
- 회화 학습(문장 틀, 회화 기능 태그, 박스별 복습 유형, 현대 어휘 보충): 첫 10개 검수 후, 50개로 늘리기 전에 다시 정한다
- 두 번역 비교(BSB와 WEB을 나란히 보기): 절마다 번역본 하나를 쓴다는 결정(Q-21)을 바꿔야 하므로 나중에 다시 정한다
- 발음 점수. 음성 인식은 M4b에서 따로 정한다
- 회원가입, 서버 동기화, 결제, 자유 대화 기능, BSB·WEB·개역한글 이외의 번역본, 리더보드

---

## 9. 콘텐츠 작업 (개발과 병행, AI 1차 검수와 본인 승인)

### 장 완독의 순서 (Q-70)

| 순서 | 장 | 절 | 단어 수 (BSB) | 상태 |
|---|---|---|---|---|
| 1 | 시편 23편 | 6 | 116 | 구성 확정. 레슨 8개, 새 표현 29개 |
| 2 | 시편 121편 | 8 | 102 | 시편 23편을 해 보고 괜찮으면 |
| 3 | 요한복음 | 장마다 다름 | 장마다 다름 | 그다음. 장마다 나눠 배움 |

- 잠언은 뒤로 미룬다. 나머지 유명 구절 초안도 잠시 멈춘다
- 장에서는 절을 고르지 않고 모두 배운다. 아래의 구절 선정 방법과 첫 10개는 짧은 말씀에만 쓴다

### 구절 선정 방법

인용되는 유명 구절과 관용 표현의 출처 구절에서 고른다. 난이도 분류에서 자동으로 뽑은 일반 구절은 MVP에 쓰지 않는다.

1. **탈락 조건** — 하나라도 해당하면 제외한다
   - 절 전체가 4단어보다 짧거나, 18단어 이하의 자연스러운 토막 3개로 나눌 수 없다
   - 일상에서 쓸 표현이나 문장 틀이 하나도 없다
   - 그 절만 떼어 읽으면 원래 뜻이 달라진다
2. **점수** — 항목마다 0~2점, 8점 만점
   - 표현을 오늘도 쓰는가 (2배로 계산)
   - 한국인에게 익숙한가
   - 문장이 쉬운가
3. **묶기** — 위로, 지혜, 사랑 같은 주제로 5개씩 묶는다. 주제 안에서는 쉬운 등급부터, 같은 등급이면 짧은 절부터 놓는다(Q-63). 유명 구절과 관용구를 따로 나누지 않는다

관용 표현은 본문에 그대로 있는 것(`the salt of the earth`)을 먼저 쓴다. 본문과 형태가 다른 것(`go with him two miles` → `go the extra mile`)은 `modern_idiom` 관계로 이어 나중에 쓴다.

### 첫 10개

모두 BSB의 절 전체를 배운다. 창 1:1만 WEB이다. 창 1:1과 마 5:13은 만들었고, 나머지는 시편 23편을 시험하는 동안 멈춘다(Q-70). 순서는 Q-63을 따르며 단어 수와 등급은 M5b의 도구로 계산한 절 전체의 값이다. 위의 점수는 아직 매기지 않고 배치를 먼저 정했다.

**위로와 용기** (`comfort-courage`, 첫 번째 주제)

| 순서 | 구절 | 단어 수 | 등급 | 먼저 정한 표현 |
|---|---|---|---|---|
| 1 | 창 1:1 (기존 `gen-001-01`) | 10 | 초급 | in the beginning |
| 2 | 창 1:3 | 11 | 초급 | light, let |
| 3 | 빌 4:13 | 11 | 초급 | give ~ strength |
| 4 | 마 6:34 | 19 | 중급 | worry about |
| 5 | 마 7:7 | 22 | 중급 | ask, give |
| 6 | 욥 19:20 | 17 | 상급 | by the skin of one's teeth |

**사랑과 지혜** (`love-wisdom`, 두 번째 주제)

| 순서 | 구절 | 단어 수 | 등급 | 먼저 정한 표현 |
|---|---|---|---|---|
| 1 | 요 8:32 | 13 | 초급 | set ~ free |
| 2 | 고전 13:4 | 18 | 중급 | patient, kind |
| 3 | 마 7:12 | 25 | 상급 | do to others |
| 4 | 행 20:35 | 34 | 상급 (조정) | receive, give |
| 5 | 마 5:13 (기존 `matt-005-13`) | 37 | 상급 (조정) | the salt of the earth |

"먼저 정한 표현"은 일부 구간만 배우던 때에 고른 것이다. 절 전체에서 배울 나머지 표현은 레슨을 쓸 때 정한다. 첫 주제를 모두 마친 뒤 둘째 주제로 가므로, 첫 주제의 중급과 상급 구절은 둘째 주제의 초급 구절보다 먼저 나온다.

문장 틀(명령문 + and, more A than B, there is)은 회화를 나중으로 미루면서 배울 표현에서 뺐다. 대신 넣은 `ask`, `give`, `light`, `let`, `receive`는 CEFR-J A1~A2라 배울 것이 적다. 창 1:3이 가장 약하므로 시험해 보고 약하면 다른 구절로 바꾼다.

`gen-001-01`은 새 형식으로 바꿔 유지하며, 첫 10개에 더해 모두 11개다. `content/drafts/`의 창세기 초안 중 1:3은 BSB 본문으로 다시 쓰고, 1:2, 1:4, 1:5는 보류한다.

### 규모

장 완독이 중심이 되기 전에 정한 짧은 말씀의 규모다. 시편 23편을 시험한 뒤 장과 함께 다시 정한다(Q-20).

| 단계 | 내용 | 레슨 수 | 상태 |
|---|---|---|---|
| 시험 | 위의 10개와 기존 창 1:1. 형식과 검수 시간을 확인 | 10 | 확정 |
| MVP | 유명 구절 + 관용 표현 | 50~100 | 제안 |
| 1차 확장 | 나머지 유명 구절 | 200~300 | 제안 |
| 2차 확장 | 유명한 장 전체 (고전 13장 등) | +300~500 | 장 완독으로 대체 (Q-64) |

### 난이도 규칙

| 등급 | 길이 | 어휘 | 기타 |
|---|---|---|---|
| 1 초급 | 4~14단어 | A2 초과 1개 이하, B2 이상 0개 | 옛말 0개, 종속 접속사 2개 이하 |
| 2 중급 | ~22단어 | B2 이상(목록에 없는 단어 포함) 1개 이하 | 옛말 1개 이하 |
| 3 상급 | ~32단어 | 목록에 없는 단어 2개 이하, B2 이상 4개 이하 | |
| 범위 밖 | 4단어 미만 또는 위 조건 밖 | | 고유명사 4개 이상 |

- 어휘 수준은 CEFR-J Vocabulary Profile 1.5를 따른다. 고유명사는 빼고 계산하며 `God`, `Lord`, `n't` 축약형은 A1로 본다
- CEFR-J 목록에 없는 단어는 초급에서도 B2 이상으로 센다
- 짧은 말씀 레슨의 등급은 절 전체 기준으로 계산한다(Q-59). 장 레슨은 그 레슨이 배우는 범위로 계산하므로, 나눈 절은 나눈 부분만 센다(Q-74). 사람이 조정한 값이 있으면 그것을 쓴다
- 32단어를 넘는 유명한 절은 사람이 상급으로 조정해 쓸 수 있다(Q-61). 계산 규칙은 바꾸지 않고 `level_override`에 적는다. 지금은 마 5:13과 행 20:35다
- 단어의 형태만 보므로 뜻은 구별하지 못한다. 등급이 맞아도 레슨에 적합한지는 사람이 판단한다
- 숫자와 단어 목록(옛말, 종속 접속사, 예외)은 `tools/grading/rules.ts` 한 곳에 둔다. 옛말은 추가 명세 4.1절에 적힌 단어만 넣었다
- 원형은 `wink-lemmatizer`로 찾고, 적힌 형태와 원형 중 쉬운 쪽의 등급을 쓴다. `willing`→`will`처럼 뜻이 달라지는 단어는 예외 목록에 적어 적힌 형태를 따른다

아래는 구현하면서 정해 2027-01-02에 확정했다.

- 종속 접속사로 `that`, `than`, `so`는 세지 않는다. 다른 쓰임이 많아 형태만으로 가릴 수 없다
- 숫자는 길이에만 넣는다. 붙임표로 이은 단어는 가장 어려운 부분의 등급을 쓴다. `'ll`, `'s` 등은 떼고 찾는다
- 목록에 형태가 달라 없는 `cannot`, `others`, `O`, `Oh`는 A1, `according`은 B1로 본다
- 문장의 첫 단어도 이름이면(`Jesus`, `David`) 고유명사로 본다. BSB와 WEB 전체에서 문장 중간에 대문자로 나오고 소문자로는 나오지 않는 단어를 이름으로 본다. 추가 명세 4.1절은 첫 단어를 모두 제외했으나 이 규칙으로 바꿨다

### 작성과 검수

- 문제, 문구, 그림, 소리, 화면 구성은 직접 만든다. 다른 학습 서비스의 것을 옮겨 오지 않는다(CR-14)
- 초안은 AI가 쓸 수 있다. **AI가 1차로 검수하고 본인이 최종 승인한 레슨만 배포한다.** AI 검수만으로는 배포하지 않는다
- AI 검수는 초안을 쓴 것과 분리된 실행으로 하고, 판단 이유와 의심스러운 곳을 적는다. 수정안은 반영하기 전에 다시 검사한다
- 영어가 끝까지 애매한 문장은 쓰지 않거나, 그 문장만 영어를 잘하는 사람에게 묻는다
- 구간 해석은 기존 한국어 번역본과 문장이 겹치지 않는지 대조한다
- 예외(Q-57): 영어를 그대로 옮기면 거의 한 문장으로 정해지는 짧은 구간은 겹쳐도 된다. 번역본을 보고 옮기지 않고, 겹치는 번역본과 이유를 검수표에 적어 본인이 레슨마다 정한다. 지금은 마 5:13의 첫 토막 "너희는 세상의 소금이다."와, 현대인의 성경과 7자("어떻게 다시 짜게")가 겹치는 둘째 토막이다
- 장 레슨의 기준(Q-69): 토막마다 기존 번역본과 이어서 겹치는 글자가 7자 이하이면 통과한다. 8자 이상이거나 문장이 사실상 같으면 고치고, 고칠 수 없으면 겹치는 번역본과 이유를 적어 본인이 정한다. 7자는 AI가 제안한 숫자이며 법적 기준이 아니다. 번역본을 보고 옮기지 않는 것은 같다. 시편 23편에서는 네 토막을 그대로 두기로 했고 목록과 이유는 구성안 5절에 있다. 짧은 말씀은 지금처럼 Q-57을 따른다
- 한국 교회에서 자주 인용되는 구절을 후보에 보강한다. 현재 참고한 목록은 영어권 통계다
- BSB는 하나님을 가리키는 대명사를 대문자(He, You)로 쓴다. 학습 설명에서 한 번 알려 준다
- TTS로 재생한 표현과 구절을 직접 들어 보고 발음이 어색한 항목을 기록한다

**검수 체크리스트 3판** (2027-01-02, 장 레슨의 문법과 쓰기 항목 추가)

짧은 말씀에 해당하는 항목은 2판과 같다. 그래서 2판으로 검수했고 아직 승인 전인 두 레슨은 다시 검수하지 않고 번호만 3으로 올렸다.

| 확인할 것 | 빌드 | AI | 본인 |
|---|---|---|---|
| 성경 본문이 원문과 같다 | ✓ | | |
| 보기 개수, 중복, 등록된 동의어 | ✓ | | |
| 등록되지 않은 동의어와 다른 정답이 없다 | | ✓ | 지적된 것 |
| 영어 예문이 자연스럽고 뜻풀이와 맞는다 | | ✓ | 지적된 것 |
| 한국어 번역 블록에 적지 않은 다른 정답이 없다 | | ✓ | 지적된 것 |
| 상황·문장 고르기의 정답이 하나뿐이고 오답이 분명히 어색하다 | | ✓ | 지적된 것 |
| 끊어 읽는 위치가 뜻 단위에 맞는다 | | ✓ | 지적된 것 |
| 장 레슨: 문법 설명이 맞고 문제의 정답이 하나뿐이다 | | ✓ | 지적된 것 |
| 장 레슨: 쓰기 빈칸에 해석과 맞는 다른 단어가 들어갈 수 없다. 고르기의 오답을 넣으면 분명히 틀린 문장이 된다 | | ✓ | 지적된 것 |
| 토막의 해석이 정확하고 기존 번역본과 겹치지 않는다(짧은 직역은 Q-57, 장 레슨은 Q-69) | | ✓ | 지적된 것 |
| 한국어가 자연스럽다 | | ✓ | ✓ |
| 신앙적으로 어색하거나 한 교단에 치우치지 않는다 | | ✓ | ✓ |
| 기기 음성으로 들었을 때 이상하지 않다 | | | ✓ |

첫 10개를 마친 뒤 본인이 고친 양을 보고 확인 범위를 다시 정한다.
