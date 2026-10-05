// 레시피 계산 (순수 함수). 수치는 모두 ./rules.js에서 가져온다. AI는 수치를 정하지 않는다.
import {
  BASE_DOSE_G, DRIPPERS, DRIP_RATIO, FRENCH_PRESS, FRESH_ROAST_BLOOM_SEC, FRESH_ROAST_DAYS,
  GRINDER, GRIND_RANGE, ICE_RATIO, MOKA, MOKA_POTS, MOKA_POT_FOR_SERVINGS, ROAST_GRIND_OFFSET,
  SERVING_TIME_FACTOR, TASTE_ADJUST, TEMP_BY_ROAST, TIME_ROUND_SEC, TRUST_LABEL, WATER_ROUND_G,
} from './rules.js';
import { daysSinceRoast } from '../beans/view-model.js';

export const roundTo = (v, step) => Math.round(v / step) * step;
const clamp = (v, { min, max }) => Math.min(max, Math.max(min, v));

/** 210 → "210클릭 (3바퀴 + 30)", 240 → "240클릭 (4바퀴)" */
export function formatClicks(clicks) {
  const turns = Math.floor(clicks / GRINDER.clicksPerTurn);
  const rest = clicks % GRINDER.clicksPerTurn;
  const detail = turns === 0 ? `${rest}` : rest === 0 ? `${turns}바퀴` : `${turns}바퀴 + ${rest}`;
  return `${clicks}클릭 (${detail})`;
}

/** 135 → "2:15" */
export function formatTime(sec) {
  if (sec == null) return '';
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function grindClicksFor(method, baseClicks, roast) {
  return clamp(baseClicks + (ROAST_GRIND_OFFSET[roast] ?? 0), GRIND_RANGE[method]);
}

/** 인원수 → 추천 모카포트 크기 */
export function recommendedPotSize(servings) {
  return MOKA_POT_FOR_SERVINGS.find((p) => servings <= p.maxServings).potSize;
}

export function tasteAdjustments(grindClicks, hasCutoff) {
  const c = TASTE_ADJUST.clicks;
  const s = TASTE_ADJUST.cutoffSec;
  return [
    { taste: '시큼하고 밍밍함', change: `${grindClicks - c}클릭으로 가늘게${hasCutoff ? `, 또는 분리를 ${s}초 늦추기` : ''}` },
    { taste: '쓰고 떫은 여운', change: `${grindClicks + c}클릭으로 굵게${hasCutoff ? `, 또는 분리를 ${s}초 앞당기기` : ''}` },
  ];
}

function calcDrip({ dripper: dripperName, servings, iced, roast, roastDate, today }) {
  const dripper = DRIPPERS[dripperName] ?? DRIPPERS['기타'];
  const doseG = BASE_DOSE_G * servings;
  const totalWaterG = Math.round(doseG * DRIP_RATIO.default);
  const iceG = iced ? roundTo(totalWaterG * ICE_RATIO.default, WATER_ROUND_G) : null;
  const waterG = totalWaterG - (iceG ?? 0); // 뜨거운 물
  const timeFactor = 1 + SERVING_TIME_FACTOR * (servings - 1);
  const time = (sec) => roundTo(sec * timeFactor, TIME_ROUND_SEC);

  // 갓 볶은 원두: 뜸을 늘리고 이후 단계를 그만큼 늦춘다
  const days = daysSinceRoast(roastDate, today);
  const bloomSec = time(dripper.steps[1].atSec);
  const fresh = days != null && days >= 0 && days < FRESH_ROAST_DAYS;
  const shift = fresh ? Math.max(0, FRESH_ROAST_BLOOM_SEC - bloomSec) : 0;

  // 뜸 물은 원두를 적시는 양이라 얼음과 상관없이 전체 물 기준으로 정하고,
  // 나머지 붓기는 남은 뜨거운 물을 단계 비율대로 나눈다. (아이스에서 뜸 물이 모자라지 않게)
  const last = dripper.steps.length - 1;
  const bloomRatio = dripper.steps[0].cumRatio;
  const bloomG = roundTo(totalWaterG * bloomRatio, WATER_ROUND_G);
  const cumWater = (i) => {
    if (i === 0) return bloomG;
    if (i === last) return waterG;
    const share = (dripper.steps[i].cumRatio - bloomRatio) / (1 - bloomRatio);
    return bloomG + roundTo((waterG - bloomG) * share, WATER_ROUND_G);
  };
  const steps = dripper.steps.map((s, i) => ({
    label: s.label,
    waterG: cumWater(i),
    atSec: i === 0 ? 0 : time(s.atSec) + shift,
    flow: s.flow,
    pattern: s.pattern,
  }));

  const cutoffSec = dripper.cutoffSec == null ? null : time(dripper.cutoffSec) + shift;
  if (cutoffSec != null) steps.push({ label: '분리', waterG, atSec: cutoffSec, flow: null, pattern: null });

  const grindClicks = grindClicksFor('드립', dripper.baseClicks, roast);
  const warnings = [];
  if (servings > dripper.maxServings) warnings.push(`${dripperName}는 ${dripper.maxServings}인분까지가 적당해요. 나눠서 내리세요.`);

  const tips = [];
  if (fresh) tips.push(`로스팅 ${days}일째라 가스가 많아요. 뜸을 ${FRESH_ROAST_BLOOM_SEC}초로 늘리고 이후 단계도 그만큼 늦췄어요.`);
  if (!roastDate) tips.push('로스팅일을 모르면 봉투나 스티커의 로스팅일을 확인하세요. 5일이 안 됐다면 뜸을 길게 주세요.');
  if (!dripper.cutoffMeasured) {
    tips.push(cutoffSec != null
      ? `분리 시점 ${formatTime(cutoffSec)}는 출발점이에요. 물줄기가 끊겨 방울로 떨어지기 시작하면 분리하고, 맛있었던 날의 시간을 기록해 주세요.`
      : '물이 다 빠지기 전, 떨어지는 속도가 느려지면 드리퍼를 분리하세요.');
  }
  if (dripperName === '칼리타 102') {
    tips.push('필터 벽에 붓지 마세요. 가운데 작은 원(지름 3~4cm) 안에서만 부어요.');
    tips.push('필터는 바닥과 옆 접합선을 서로 반대로 접어 끼우고, 끓는 물로 린싱하며 드리퍼도 예열하세요.');
    tips.push('3차 이후 물이 오래 고여 잘 안 빠지면 10클릭 굵게 해 보세요.');
  }
  if (iced) tips.push(`서버에 얼음 ${iceG}g을 먼저 넣고 그 위로 내려요.`);

  const offset = ROAST_GRIND_OFFSET[roast] ?? 0;
  const basis = [
    { item: '원두·물', basis: `1인분 원두 ${BASE_DOSE_G}g, 원두:물 1:${DRIP_RATIO.default} (CLAUDE.md 초기값)${servings > 1 ? ` × ${servings}인분` : ''}${iced ? `, 물의 ${Math.round(ICE_RATIO.default * 100)}%를 얼음으로` : ''}` },
    { item: '분쇄', basis: `${dripperName} 기준 ${dripper.baseClicks}클릭 + 로스팅(${roast}) 보정 ${offset >= 0 ? '+' : ''}${offset}${grindClicks !== dripper.baseClicks + offset ? ` → 드립 범위(${GRIND_RANGE['드립'].min}~${GRIND_RANGE['드립'].max})로 제한` : ''}` },
    { item: '단계', basis: dripper.source },
    { item: '분리', basis: cutoffSec == null ? '이 드리퍼의 분리 시점 기록이 없어요' : `${dripper.cutoffMeasured ? '사용자 실측' : '출발점(측정 전)'} ${formatTime(dripper.cutoffSec)}${servings > 1 ? `, 인원 1명당 ${Math.round(SERVING_TIME_FACTOR * 100)}% 늦춤` : ''}${shift ? `, 갓 볶은 원두라 ${shift}초 늦춤` : ''}` },
  ];

  return {
    trust: { status: dripper.status, source: dripper.source, referenceBean: dripper.referenceBean },
    basis,
    dripper: dripperName, potSize: null, doseG, waterG, iceG, totalWaterG,
    ratio: DRIP_RATIO.default, grindClicks, cutoffSec, cutoffMeasured: dripper.cutoffMeasured,
    steps, warnings, tips, freshDays: fresh ? days : null,
    adjustments: tasteAdjustments(grindClicks, cutoffSec != null),
  };
}

function calcFrenchPress({ servings, roast }) {
  const waterG = FRENCH_PRESS.waterPerServingG * servings;
  const doseG = Math.round(waterG / FRENCH_PRESS.ratio);
  const grindClicks = grindClicksFor('프렌치프레스', FRENCH_PRESS.baseClicks, roast);
  return {
    trust: { status: FRENCH_PRESS.status, source: FRENCH_PRESS.source },
    basis: [
      { item: '원두·물', basis: `1인분 물 ${FRENCH_PRESS.waterPerServingG}g, 원두:물 1:${FRENCH_PRESS.ratio}` },
      { item: '분쇄', basis: `프렌치프레스 기준 ${FRENCH_PRESS.baseClicks}클릭 + 로스팅(${roast}) 보정 (범위 ${GRIND_RANGE['프렌치프레스'].min}~${GRIND_RANGE['프렌치프레스'].max})` },
      { item: '단계', basis: FRENCH_PRESS.source },
    ],
    dripper: null, potSize: null, doseG, waterG, iceG: null, totalWaterG: waterG,
    ratio: FRENCH_PRESS.ratio, grindClicks, cutoffSec: null, cutoffMeasured: true,
    steps: [
      { label: '물 붓기', waterG, atSec: 0, flow: '굵게', pattern: null },
      { label: '젓기', waterG, atSec: FRENCH_PRESS.stirAtSec, flow: null, pattern: null },
      { label: '누르고 따르기', waterG, atSec: FRENCH_PRESS.pressAtSec, flow: null, pattern: null },
    ],
    warnings: [],
    tips: ['누른 뒤 바로 다른 잔에 모두 따라야 과추출을 막을 수 있어요.'],
    freshDays: null,
    adjustments: tasteAdjustments(grindClicks, false),
  };
}

function calcMoka({ servings, potSize, roast }) {
  const size = MOKA_POTS[potSize] ? Number(potSize) : recommendedPotSize(servings);
  const pot = MOKA_POTS[size];
  const grindClicks = grindClicksFor('모카포트', MOKA.baseClicks, roast);
  const recommended = recommendedPotSize(servings);
  const warnings = recommended !== size ? [`${servings}인분이면 ${recommended}컵 포트가 맞아요.`] : [];
  return {
    trust: { status: MOKA.status, source: MOKA.source },
    basis: [
      { item: '원두·물', basis: `${size}컵 포트 대략값 (바스켓 가득, 물은 안전밸브 아래)` },
      { item: '분쇄', basis: `모카포트 기준 ${MOKA.baseClicks}클릭 + 로스팅(${roast}) 보정 (범위 ${GRIND_RANGE['모카포트'].min}~${GRIND_RANGE['모카포트'].max})` },
      { item: '단계', basis: MOKA.source },
    ],
    dripper: null, potSize: size, doseG: pot.doseG, waterG: pot.waterG, iceG: null, totalWaterG: pot.waterG,
    ratio: null, grindClicks, cutoffSec: null, cutoffMeasured: true,
    steps: [
      { label: '물 채우기 (안전밸브 아래까지)', waterG: pot.waterG, atSec: 0, flow: null, pattern: null },
      { label: '바스켓 평평하게 채우기 (탬핑 없이)', waterG: pot.waterG, atSec: 0, flow: null, pattern: null },
      { label: '꿀렁이는 소리가 나면 불 끄기', waterG: pot.waterG, atSec: MOKA.stopAtSec, flow: null, pattern: null },
    ],
    warnings,
    tips: ['미리 데운 물을 채우고 중약불에 올려요. 커피가 다 나오기 직전에 불을 끄세요.'],
    freshDays: null,
    adjustments: tasteAdjustments(grindClicks, false),
  };
}

/**
 * 레시피 계산
 * @param {{ method: string, dripper?: string, servings: number, iced?: boolean, potSize?: number,
 *           roast: string, roastDate?: Date|object|null, today?: Date }} input
 */
export function calculateRecipe(input) {
  const servings = Math.max(1, Math.round(Number(input.servings) || 1));
  const today = input.today ?? new Date();
  const temp = TEMP_BY_ROAST[input.roast] ?? TEMP_BY_ROAST['미디엄'];
  const iced = input.method === '드립' && !!input.iced; // 아이스는 드립만

  const body = input.method === '모카포트'
    ? calcMoka({ ...input, servings })
    : input.method === '프렌치프레스'
      ? calcFrenchPress({ ...input, servings })
      : calcDrip({ ...input, servings, iced, today });

  const tempBasis = input.method === '모카포트'
    ? { item: '물 온도', basis: '모카포트는 미리 데운 물을 채워요 (대략값)' }
    : { item: '물 온도', basis: `로스팅 정도(${input.roast}) → ${temp.min}~${temp.max}℃ 규칙의 대표값` };

  const recipe = {
    method: input.method,
    servings,
    iced,
    tempC: input.method === '모카포트' ? MOKA.waterTempC : temp.target,
    tempRange: input.method === '모카포트' ? null : { min: temp.min, max: temp.max },
    grindLabel: formatClicks(body.grindClicks),
    ...body,
    trust: resolveTrust(body.trust, input.bean),
    bypassG: null, // 추출 후 더하는 뜨거운 물 (계산값에는 없음, 직접 수정·기준 레시피에서만)
    basis: [body.basis[0], tempBasis, ...body.basis.slice(1)],
    tips: [...body.tips, '분쇄할 때 상단 조절부를 잡지 마세요. 다이얼이 돌아가 분쇄도가 바뀌어요.'],
  };
  recipe.issues = checkRecipe(recipe);
  return recipe;
}

/**
 * 계산 결과가 상식 범위 안인지 점검한다. 규칙이나 초안 수치가 잘못 들어가면 여기서 걸린다.
 * 문제가 있으면 화면에 그대로 보여 사용자가 결과를 그대로 믿지 않게 한다.
 * @returns {string[]} 문제 목록 (없으면 [])
 */
export function checkRecipe(r) {
  return [...checkRanges(r), ...checkStructure(r)];
}

/** 규칙 범위(비율·온도·분쇄) 점검. 직접 고친 값이나 기준 레시피에서는 경고가 아니라 참고로 보여준다. */
export function checkRanges(r) {
  const issues = [];
  const total = r.waterG + (r.iceG ?? 0);
  if (r.method === '드립') {
    // 추출 후 물 추가가 있으면 마시는 커피의 최종 농도로 본다
    const ratio = (total + (r.bypassG ?? 0)) / r.doseG;
    const label = r.bypassG ? `원두:물 비율(추출 1:${(total / r.doseG).toFixed(2)}, 물 추가 포함 최종 1:${ratio.toFixed(2)})` : `원두:물 비율 1:${ratio.toFixed(2)}`;
    if (ratio < DRIP_RATIO.min - 0.01 || ratio > DRIP_RATIO.max + 0.01) issues.push(`${label}이 드립 범위(1:${DRIP_RATIO.min}~1:${DRIP_RATIO.max})를 벗어나요.`);
  }
  if (r.method === '프렌치프레스') {
    const ratio = r.waterG / r.doseG;
    if (ratio < FRENCH_PRESS.ratioRange.min || ratio > FRENCH_PRESS.ratioRange.max) issues.push(`원두:물 비율 1:${ratio.toFixed(1)}이 프렌치프레스 범위를 벗어나요.`);
  }
  if (r.tempRange && (r.tempC < r.tempRange.min || r.tempC > r.tempRange.max)) issues.push(`물 온도 ${r.tempC}℃가 이 로스팅의 범위(${r.tempRange.min}~${r.tempRange.max}℃)를 벗어나요.`);
  const range = GRIND_RANGE[r.method];
  if (range && (r.grindClicks < range.min || r.grindClicks > range.max)) issues.push(`분쇄 ${r.grindClicks}클릭이 ${r.method} 범위(${range.min}~${range.max})를 벗어나요.`);
  return issues;
}

/** 구조 점검(단계 순서·물량·뜸·분리 간격). 어떤 레시피든 문제가 있으면 경고한다. */
export function checkStructure(r) {
  const issues = [];
  const steps = r.steps;
  for (let i = 1; i < steps.length; i++) {
    if (steps[i].atSec < steps[i - 1].atSec) issues.push(`${steps[i].label} 시작 시점이 앞 단계보다 빨라요.`);
    if (steps[i].waterG < steps[i - 1].waterG) issues.push(`${steps[i].label} 누적 물량이 앞 단계보다 적어요.`);
  }
  if (r.method === '드립') {
    const pours = steps.filter((s) => s.label !== '분리');
    if (pours.at(-1)?.waterG !== r.waterG) issues.push('마지막 붓기의 누적 물량이 전체 물량과 달라요.');
    if (pours[0] && pours[0].waterG < r.doseG * 2) issues.push(`뜸 물(${pours[0].waterG}g)이 원두의 2배보다 적어 가루가 다 젖지 않을 수 있어요.`);
    for (let i = 1; i < pours.length; i++) {
      if (pours[i].atSec <= pours[i - 1].atSec) issues.push(`${pours[i].label} 시작 시점이 앞 단계와 같거나 빨라요.`);
    }
    if (r.cutoffSec != null && r.cutoffSec - pours.at(-1).atSec < 30) issues.push('마지막 붓기 후 분리까지 30초도 안 돼요.');
  }
  return issues;
}

const nameKey = (s) => String(s ?? '').toLowerCase().replace(/[\s._-]/g, '');

/** 레시피 틀이 이 원두로 확인·제안된 것인지 (이름 비교, 대소문자·공백·점 무시) */
export function isReferenceBean(rule, bean) {
  return !!rule.referenceBean && !!bean?.name && nameKey(bean.name) === nameKey(rule.referenceBean);
}

/**
 * 검증 상태를 원두 단위로 정한다.
 * verified 틀이라도 다른 원두에 쓰면 'derived' — 같은 숫자지만 이 원두로는 확인 전이다.
 */
export function resolveTrust(rule, bean) {
  const forThisBean = isReferenceBean(rule, bean);
  let status = rule.status;
  let source = rule.source;
  if (status === 'verified' && !forThisBean) {
    status = 'derived';
    source = `${rule.referenceBean}로 확인한 레시피에 이 원두의 로스팅 정도·로스팅일만 반영했어요. 이 앱은 아직 원두마다 다른 레시피를 만들지 않아요. 이 원두로는 확인 전이에요.`;
  } else if (status === 'draft' && rule.referenceBean && !forThisBean) {
    source = `${rule.referenceBean}용으로 제안받은 초안을 옮겨 왔어요. ${rule.source}`;
  }
  return { status, source, label: TRUST_LABEL[status], forThisBean };
}

/** 도구·드리퍼의 현재 검증 상태 (저장된 기록을 다시 볼 때 사용) */
export function trustFor(method, dripper, bean) {
  const rule = method === '모카포트' ? MOKA : method === '프렌치프레스' ? FRENCH_PRESS : DRIPPERS[dripper] ?? DRIPPERS['기타'];
  return resolveTrust(rule, bean);
}

/** 원두에 맞는 기본 드리퍼: 이 원두로 확인·제안된 틀이 있으면 그 드리퍼, 없으면 null */
export function referenceDripperFor(bean) {
  return Object.keys(DRIPPERS).find((name) => isReferenceBean(DRIPPERS[name], bean)) ?? null;
}

/** 계산 결과 + 원두 → Firestore brews 문서 (createdAt 제외). 평점·메모·맛 필드는 두지 않는다. */
export function toBrewDoc(recipe, bean) {
  return {
    beanId: bean.id,
    origin: bean.origin?.country ?? null,
    brand: bean.brand,
    method: recipe.method,
    dripper: recipe.method === '드립' ? recipe.dripper : null,
    potSize: recipe.method === '모카포트' ? recipe.potSize : null,
    servings: recipe.servings,
    iced: recipe.iced,
    doseG: recipe.doseG,
    waterG: recipe.waterG,
    iceG: recipe.iceG,
    tempC: recipe.tempC,
    grindClicks: recipe.grindClicks,
    cutoffSec: recipe.cutoffSec,
    cutoffBeverageG: null,
    bypassG: recipe.bypassG ?? null, // 추출 후 더한 뜨거운 물(g)
    edited: !!recipe.edited, // 계산값을 직접 고쳐 저장했는지
    fromBrewId: recipe.fromBrewId ?? null, // 어떤 저장 레시피에서 출발했는지
    steps: recipe.steps.map(({ label, waterG, atSec, flow, pattern }) => ({ label, waterG, atSec, flow, pattern })),
  };
}
