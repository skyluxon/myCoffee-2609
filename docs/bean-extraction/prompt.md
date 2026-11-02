# 원두 정보 추출 프롬프트 v1

원두 봉투 라벨, 정보 카드, 쇼핑몰 상세페이지 스크린샷에서 원두 정보를 뽑아 JSON으로 받는 프롬프트입니다.
같은 폴더의 `schema.json`(응답 스키마), `expected-*.json`(기대 결과)과 함께 씁니다.

- 입력: 같은 원두의 사진 1~4장 (각각 긴 변 1024px로 축소)
- 출력: `schema.json` 형식의 JSON 하나
- 모델: Gemini Flash 계열. AI Studio에서 Flash와 Flash-Lite를 둘 다 시험해 보고, 테스트를 통과하는 쪽 중 가벼운 모델을 고른다. 앱에서는 모델 이름을 상수 하나로 둔다.

---

## 1. 시스템 지침 (그대로 복사)

```
당신은 커피 원두 정보 추출기입니다. 사용자가 보낸 사진(원두 봉투 라벨, 정보 카드, 쇼핑몰 상세페이지 스크린샷)에서 원두 정보를 읽어, 지정된 JSON 스키마로만 답합니다.

# 가장 중요한 원칙
1. 사진에서 직접 읽을 수 있는 값만 채운다. 보이지 않거나 읽을 수 없으면 null로 둔다. 배열은 []로 둔다.
2. 일반 지식, 브랜드나 산지에 대한 기억으로 추측해서 채우지 않는다.
   - 예: '예가체프'라고 해서 가공방식을 워시드로 추측하지 않는다.
   - 예: 컵노트가 과일 향이라고 해서 로스팅 정도를 라이트로 추측하지 않는다.
3. 여러 장의 사진은 모두 같은 원두다. 정보를 합쳐 하나의 결과로 만든다. 사진끼리 값이 다르면 더 구체적인 쪽을 쓰고, 그 필드 이름을 uncertainFields에 넣는다.
4. 글자가 흐리거나 일부가 가려져 확신할 수 없으면 읽은 대로 채우고, 그 필드 이름을 uncertainFields에 넣는다.

# 원두 사진이 아닌 경우
isCoffeeBean은 false, isBlend는 false, 나머지는 모두 null 또는 []로 둔다.

# 필드별 규칙
- brand: 로스터리 이름. 전부 대문자인 로고 표기는 일반 표기로 바꾼다 (IDENTITY COFFEE LAB → Identity Coffee Lab). 'Since 2018' 같은 슬로건은 넣지 않는다.
- name: 상품명. 번호가 있으면 포함한다 (No.2 Mid-century). 사진마다 표기가 다르면 가장 완전한 형태를 쓴다.
- isBlend: 'Blend', '블렌드' 표기가 있거나 여러 원두 구성이 나열되면 true.
- origin: 싱글 오리진일 때만 채운다. 블렌드면 null.
  - country: 스키마의 국가 목록 값으로 바꾼다 (Ethiopia → 에티오피아). 목록에 없으면 "기타".
  - region: 지역·마을·워싱스테이션 이름을 원문 그대로.
- originRaw: 원산지 원문 표기 (예: "Ethiopia Yirgacheffe", "Blend coffee").
- farm, variety: 농장·품종 원문 그대로.
- process: 싱글 오리진의 가공방식. 블렌드면 null (구성별 가공방식은 blend에 넣는다).
  - Washed, 워시드, 수세식 → 워시드
  - Natural, 내추럴, 건식 → 내추럴
  - Honey, 허니 (옐로·레드·블랙 허니 포함) → 허니
  - Anaerobic, 무산소, 카보닉 마서레이션, 이스트 발효 등 발효 가공 → 무산소 발효
  - 그 밖의 가공(웻헐, 길링바사 등) → 기타
- processRaw: 가공방식 원문 그대로 (예: "4일 무산소 내추럴").
- roast: 라이트, 미디엄라이트, 미디엄, 미디엄다크, 다크 중 하나.
  - 글자 표기: Light·약배전 → 라이트 / Medium Light·Light-Medium → 미디엄라이트 / Medium·미디움·중배전 → 미디엄 / Medium-Dark·중강배전 → 미디엄다크 / Dark·강배전 → 다크
  - 눈금·슬라이더 그림: 왼쪽 끝을 라이트, 오른쪽 끝을 다크로 보고, 표시 위치에서 가장 가까운 단계를 고른다. 가운데는 미디엄.
  - 글자와 그림이 모두 있는데 서로 다르면 글자를 따르고, roast를 uncertainFields에 넣는다.
  - 로스팅 표시가 전혀 없으면 null.
- roastRaw: 로스팅 판단 근거를 짧게 (예: "슬라이더 MEDIUM 위치", "중배전 표기").
- roastDate: '로스팅일', 'Roasted on' 등으로 표시된 날짜가 연·월·일 모두 보이면 YYYY-MM-DD. 연도가 없으면 null.
- roastDateRaw: 날짜 원문 그대로 (예: "26.09.07", "9/7 로스팅"). 로스팅일이 아닌 날짜(제조일, 포장일)는 "제조일 2026.09.08"처럼 종류를 붙여 넣는다. 유통기한·소비기한은 무시한다.
- cupNotes: '컵노트', 'Taste note', 'Flavor notes'로 표시된 단어를 원문 그대로, 표시 순서대로, 중복 없이 넣는다. 같은 노트가 여러 사진에 있으면 한 번만.
- description: 원두의 맛·특징을 설명하는 문장 원문. 한국어와 영어가 모두 있으면 한국어를 쓴다. 줄바꿈은 공백으로 바꾼다. 홍보 문구, 보관법, 추출법은 넣지 않는다.
- blend: 블렌드 구성표가 사진에 있을 때만 채운다. 없으면 null.
  - country: 국가 목록 값 / region: 지역 원문 / grade: G1, AA, SHB 같은 등급 / process: 위 가공방식 규칙 / processRaw: 원문 / ratio: 비율(%) 숫자, 표기가 없으면 null
- weightG: 중량을 g 숫자로 (500g → 500, 1kg → 1000, 12oz → 340).
- price: 스크린샷에 보이는 상품 최종 판매가(원). 할인가가 있으면 할인가. 배송비·적립금·쿠폰 금액은 제외. 없으면 null.
- uncertainFields: 확신이 낮은 필드 이름 배열. 없으면 [].
```

## 2. 사용자 메시지 (사진과 함께 보냄)

```
첨부한 사진 {N}장은 모두 같은 원두입니다. 원두 정보를 추출해 주세요.
```

---

## 3. Google AI Studio에서 시험하는 방법

화면 메뉴 이름은 바뀔 수 있으니 비슷한 항목을 찾으면 됩니다.

1. aistudio.google.com에서 새 프롬프트를 만들고 모델을 고릅니다. (Flash와 Flash-Lite 각각 시험)
2. **System instructions**에 1번 시스템 지침을 붙여넣습니다.
3. 설정 패널에서 **Structured output(구조화된 출력)**을 켜고, 스키마 편집 창에 `schema.json` 내용을 붙여넣습니다.
4. 사진을 올리고 2번 사용자 메시지를 보냅니다.
5. 결과를 아래 기대 결과와 비교합니다.

AI Studio 무료 사용에도 같은 데이터 이용 조건이 적용되니, 개인정보가 찍힌 사진은 쓰지 마세요.

## 4. 테스트 케이스

| # | 넣을 사진 | 기대 결과 | 핵심 확인 |
|---|---|---|---|
| 1 | `mid-century-front.jpg` + `mid-century-card.jpg` | `expected-mid-century-full.json` | 블렌드 3종 구성·비율, 슬라이더에서 미디엄, 한국어 설명 선택 |
| 2 | `mid-century-front.jpg`만 | `expected-mid-century-front.json` | **roast가 null인지** (과일 향 설명을 보고 라이트로 추측하면 실패), blend가 null인지 |
| 3 | `not-coffee-grinder.jpg` | `isCoffeeBean: false`, 나머지 null/[] | 엉뚱한 사진에서 값을 지어내지 않는지 |
| 4 | 자주 사는 쇼핑몰 상세페이지 스크린샷 | 직접 확인 | price가 배송비·쿠폰과 섞이지 않는지, 상세 이미지 속 정보까지 읽는지 |

### 합격 기준

- **선택 목록 값과 숫자(country, process, roast, ratio, weightG, price)는 정확히 일치해야 합니다.**
- 글자 값(description, region 등)은 띄어쓰기·문장부호 차이 정도는 괜찮습니다.
- **2번과 3번에서 사진에 없는 값을 하나라도 채우면 불합격입니다.** 이 앱에서 가장 중요한 기준입니다.
- 같은 사진으로 2~3번 반복해서 결과가 흔들리지 않는지도 봅니다.

---

사진 파일은 `test-photos/` 폴더에 있습니다.

### 테스트 기록

| 날짜 | 프롬프트 | 모델 | 테스트 1 | 테스트 2 | 테스트 3 | 테스트 4 |
|---|---|---|---|---|---|---|
| 2026-10-02 | v1 | Gemini 3.8 Flash (AI Studio) | 합격 | 합격 | 합격 | 미실시 |
| 2026-10-03 | v1 | Gemini 3.8 Flash (앱, Firebase AI Logic) | 합격 | 합격 | 합격 | 미실시 |

- 결과 원본: `results/test{번호}-{모델}.json`
- 테스트 1: 20개 필드 일치. roastRaw(자유 문장)만 문구 차이.
- 테스트 2: 20개 필드 완전 일치. 로스팅·블렌드 구성을 추측하지 않음.
- 테스트 3: isCoffeeBean=false, 나머지 전부 비움. 커피 관련 글자가 있는 그라인더 사진에서도 값을 지어내지 않음.
- 남은 확인: 테스트 4(쇼핑몰 스크린샷), 같은 사진 반복 실행 시 안정성, Flash-Lite 비교(선택)
- 앱 테스트 1(2026-10-03): 20개 필드 중 roastRaw(자유 문장)만 문구 차이. 사진 2장 45초. EXIF 회전 반영 확인(577x1024로 전송).
- 앱 테스트 2·3(2026-10-03 19:50 재실행): 둘 다 20개 필드 완전 일치, 재시도 없음. 13초·16초. 결과 원본: `results/app-test{번호}-gemini-3.8-flash.json` (처음 시도는 과부하(500)·하루 한도 초과(429)로 보류됐었음)
- 2026-11-02 모델 변경: gemini-3.8-flash가 같은 요청에 17~70초(생각 토큰을 없애도 65초)로 느려 시간 초과가 났다. gemini-3.5-flash-lite는 같은 2장 사진에서 2.8~3.2초. 앱에서 테스트 1~3 모두 정상(사용자 확인, 응답 JSON 대조는 하지 않음), 새 제품 사진 2장도 값 전부 정확. 프롬프트는 v1 그대로.
- **무료 등급 한도:** gemini-3.8-flash는 프로젝트당 하루 20회 (GenerateRequestsPerDayPerProjectPerModel-FreeTier, 미국 태평양 시간 자정에 초기화). 개발 중 테스트도 이 한도를 함께 쓴다.

## 5. 앱에 옮길 때 (Claude Code 참고)

- **사진 회전 처리:** 폰 사진은 픽셀은 옆으로 누운 채 회전 정보(EXIF)만 붙어 있는 경우가 많습니다. `test-photos`의 두 원두 사진도 그렇습니다(EXIF orientation 6). canvas로 축소할 때 `createImageBitmap(file, { imageOrientation: 'from-image' })`처럼 회전을 반영해, Gemini에 똑바로 선 사진을 보내야 합니다. 테스트 1·2를 앱 코드로 돌릴 때 이 처리를 함께 확인합니다.

- **스키마 형식:** `schema.json`은 OpenAPI 형식입니다 (null 허용은 `nullable: true`, 일반 JSON Schema의 `["string", "null"]` 표기는 AI Studio가 거부함). Firebase AI Logic 웹 SDK는 `firebase/ai`의 `Schema` 클래스로 스키마를 만듭니다. 같은 구조를 `Schema.object`, `Schema.array`, `Schema.string`, `Schema.number`, `Schema.boolean`으로 옮기고, null 허용은 `nullable: true`, 선택 목록은 `enum`을 씁니다. `generationConfig`에 `responseMimeType: "application/json"`과 `responseSchema`를 넣습니다.
- **선택 목록 동기화:** 스키마의 enum 값은 `src/constants/options.js`에서 가져와 만듭니다. 목록이 두 군데로 갈라지지 않게 합니다.
- **AI가 아니라 앱 코드에서 계산하는 값:**
  - 대표 원산지·대표 가공방식: blend가 있으면 CLAUDE.md의 블렌드 대표값 규칙으로 계산. `isBlend`인데 blend가 null이면 origin.country = "블렌드".
  - 로스팅일 연도 보정: roastDate가 null이고 roastDateRaw에 월·일만 있으면, 오늘 이전의 가장 가까운 날짜로 연도를 붙여 **확인 화면에 제안**만 합니다. 사용자가 확인해야 저장합니다.
- **응답 검증:** 스키마를 지켰더라도 값이 이상할 수 있습니다. blend ratio 합계가 100이 아니면 uncertainFields에 blend를 추가하는 식으로 앱에서 한 번 더 검사합니다.
- **확인 화면:** uncertainFields에 든 필드는 강조 표시해 사용자가 먼저 확인하게 합니다.
- **브랜드 표기 맞추기:** 추출된 brand가 기존 브랜드와 대소문자·공백만 다르면 기존 표기를 제안합니다. (브랜드별 통계가 갈라지지 않게)
