// 레시피 계산에 쓰는 모든 수치 상수. 값을 바꿀 때는 이 파일만 고친다. (CLAUDE.md "레시피 계산 규칙")
// 계산 로직은 ./calc.js
//
// 신뢰성 원칙 (CLAUDE.md "레시피 정보의 신뢰성"):
// - 레시피 틀마다 status를 둔다. 'verified' = 사용자가 직접 내려서 확인한 값, 'draft' = 아직 확인하지 않은 초안.
// - 확인은 원두 단위다. referenceBean(확인·제안에 쓴 원두 이름)과 같은 원두일 때만 verified로 보이고,
//   다른 원두에 쓰면 'derived'(다른 원두로 확인한 레시피를 옮긴 출발점)로 보인다.
// - Claude 대화·블로그·로스터리 가이드처럼 밖에서 온 수치는 처음엔 항상 'draft'다.
// - draft를 verified로 바꾸거나 수치를 고칠 때는 docs/recipe-changelog.md에 날짜·이유·출처를 남긴다.

/** 검증 상태 표시 문구 */
export const TRUST_LABEL = {
  verified: '직접 확인한 레시피',
  derived: '다른 원두로 확인한 레시피를 옮긴 출발점',
  draft: '아직 확인하지 않은 초안',
  base: '이 원두로 직접 확인한 레시피',
  baseAdapted: '이 원두 기준 레시피를 인원·온도에 맞춘 출발점',
  basePrev: '지난번 같은 원두의 기준 레시피',
  edited: '직접 수정한 레시피',
};

// ---------- 공통 ----------

/** 1인분 기준 원두량(g) */
export const BASE_DOSE_G = 16;

/** 로스팅 정도 → 물 온도(℃). target이 레시피에 쓰는 값, min~max는 화면에 함께 보여주는 범위 */
export const TEMP_BY_ROAST = {
  라이트: { min: 93, max: 96, target: 94 },
  미디엄라이트: { min: 92, max: 95, target: 93 },
  미디엄: { min: 90, max: 93, target: 92 },
  미디엄다크: { min: 88, max: 91, target: 90 },
  다크: { min: 85, max: 90, target: 87 },
};

/** 분쇄 클릭 로스팅 보정 */
export const ROAST_GRIND_OFFSET = {
  라이트: -10,
  미디엄라이트: -5,
  미디엄: 0,
  미디엄다크: 5,
  다크: 10,
};

/** 그라인더: 홀츠클로츠 매버릭 2.0 */
export const GRINDER = {
  clicksPerTurn: 60,
  adjustStep: 10, // 맛 조정 단위
};

/** 도구별 분쇄 범위 (제조사 추천). 계산 결과가 벗어나면 끝값으로 제한 */
export const GRIND_RANGE = {
  드립: { min: 200, max: 240 },
  프렌치프레스: { min: 240, max: 260 },
  모카포트: { min: 90, max: 100 },
};

/** 인원이 1명 늘 때마다 단계 시작·분리 시점을 늦추는 비율 (예: 0.15 = 15%씩) */
export const SERVING_TIME_FACTOR = 0.15;

/** 단계 물량 반올림 단위(g)와 시간 반올림 단위(초) */
export const WATER_ROUND_G = 5;
export const TIME_ROUND_SEC = 5;

/** 갓 볶은 원두: 로스팅 후 이 날수 미만이면 뜸을 늘린다 */
export const FRESH_ROAST_DAYS = 5;
export const FRESH_ROAST_BLOOM_SEC = 45;

/** 맛 조정 안내 (한 번에 하나만) */
export const TASTE_ADJUST = {
  clicks: 10,
  cutoffSec: 10,
};

// ---------- 드립 ----------

/** 원두:물 비율 (기본값과 허용 범위) */
export const DRIP_RATIO = { default: 16.25, min: 15, max: 16.5 };

/** 아이스: 전체 물 중 얼음으로 바꾸는 비율 (30~50% 중 기본값) */
export const ICE_RATIO = { default: 0.4, min: 0.3, max: 0.5 };

/**
 * 드리퍼별 기준값과 붓기 단계 (1인분 기준).
 * - baseClicks: 기준 분쇄 클릭
 * - cutoffSec: 분리 시점(초). measured=false면 출발점(미측정)이라 "약"으로 표시하고 방울 안내를 함께 보여준다
 * - maxServings: 이 인원을 넘으면 경고
 * - steps: 누적 물 비율(전체 물 대비)과 시작 시점(초), 물줄기, 붓는 방식
 */
export const DRIPPERS = {
  '하리오 V60 NEO(02)': {
    status: 'verified',
    referenceBean: 'No.2 Mid-century',
    source: '미드센추리 블렌드로 사용자가 실제로 내리는 레시피 (로스터리 추출 가이드 기반, 분리 2:15 실측)',
    baseClicks: 210,
    cutoffSec: 135, // 2:15 (사용자 실측)
    cutoffMeasured: true,
    maxServings: 4,
    steps: [
      { label: '뜸', cumRatio: 40 / 260, atSec: 0, flow: null, pattern: null },
      { label: '1차', cumRatio: 140 / 260, atSec: 35, flow: '굵게', pattern: '원형(안→밖)' },
      { label: '2차', cumRatio: 200 / 260, atSec: 70, flow: '중간', pattern: '원형(안→밖)' },
      { label: '3차', cumRatio: 1, atSec: 85, flow: '중간', pattern: '센터' },
    ],
  },
  '칼리타 102': {
    status: 'draft',
    referenceBean: '노 서프라이즈',
    source: '2026-10-03 Claude 대화에서 노 서프라이즈용으로 제안받은 초안. 첫 시음에서 물이 빨리 빠지고 써서 노 서프라이즈는 다른 레시피(16g/180g+물 20g, 90℃, 230클릭, 2:10)로 확인됐고, 이 틀은 다른 원두용 출발점으로만 남김',
    baseClicks: 230,
    cutoffSec: 170, // 약 2:50 — 출발점, 사용자 측정 전
    cutoffMeasured: false,
    maxServings: 4,
    // 기준 레시피 2(초안): 35/120/190/250g (총 250g 기준 비율)
    steps: [
      { label: '뜸', cumRatio: 35 / 250, atSec: 0, flow: '가늘게', pattern: '센터' },
      { label: '1차', cumRatio: 120 / 250, atSec: 40, flow: '중간', pattern: '작은 원' },
      { label: '2차', cumRatio: 190 / 250, atSec: 80, flow: '중간', pattern: '작은 원' },
      { label: '3차', cumRatio: 1, atSec: 110, flow: '가늘게', pattern: '센터' },
    ],
  },
  기타: {
    status: 'draft',
    source: '드리퍼 정보가 없어 NEO 단계표를 빌려 쓰는 임시값',
    baseClicks: 220,
    cutoffSec: null, // 모름 — 안내 문구만
    cutoffMeasured: false,
    maxServings: 4,
    steps: [
      { label: '뜸', cumRatio: 40 / 260, atSec: 0, flow: null, pattern: null },
      { label: '1차', cumRatio: 140 / 260, atSec: 35, flow: '굵게', pattern: '원형(안→밖)' },
      { label: '2차', cumRatio: 200 / 260, atSec: 70, flow: '중간', pattern: '원형(안→밖)' },
      { label: '3차', cumRatio: 1, atSec: 85, flow: '중간', pattern: '센터' },
    ],
  },
};

// ---------- 프렌치프레스 ----------

export const FRENCH_PRESS = {
  status: 'draft',
  source: 'CLAUDE.md 초기값(1:12~1:15)과 일반적인 4분 침지 방식. 사용자 확인 전',
  ratio: 14, // 1:12~1:15 중 기본값
  ratioRange: { min: 12, max: 15 },
  waterPerServingG: 250,
  baseClicks: 250,
  stirAtSec: 60, // 크러스트 깨고 젓기
  pressAtSec: 240, // 4:00 누르고 따르기
};

// ---------- 모카포트 ----------

/**
 * 포트 크기별 양. 바스켓을 평평하게 가득 채우고(탬핑 없음) 물은 안전밸브 아래까지.
 * doseG·waterG는 대략값 (포트마다 다르다)
 */
export const MOKA_POTS = {
  1: { doseG: 7, waterG: 60 },
  3: { doseG: 16, waterG: 150 },
  6: { doseG: 30, waterG: 300 },
};

/** 인원수 → 추천 포트 크기 */
export const MOKA_POT_FOR_SERVINGS = [
  { maxServings: 2, potSize: 3 },
  { maxServings: Infinity, potSize: 6 },
];

export const MOKA = {
  status: 'draft',
  source: '일반적인 모카포트 사용법 기반 대략값. 포트마다 바스켓 용량이 달라 사용자 확인 전',
  baseClicks: 95,
  waterTempC: 90, // 미리 데운 물을 채운다 (불 위에 있는 시간을 줄여 쓴맛 방지)
  stopAtSec: 240, // 약 4:00 — 꿀렁이는 소리가 나면 불을 끈다
};
