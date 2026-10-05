// 원두별 기준 레시피와 직접 수정 (순수 함수)
// - 기준 레시피: 사용자가 마셔보고 "이 원두의 기준"으로 지정한 저장 레시피(brew). beans.baseBrews[recipeKey]에 brewId를 둔다.
// - 직접 수정: 계산된 레시피의 수치·단계를 사용자가 고친 것. 자동 점검(checkRecipe)은 그대로 적용한다.
import { calculateRecipe, checkRanges, checkStructure, formatClicks, roundTo, tasteAdjustments } from './calc.js';
import { SERVING_TIME_FACTOR, TIME_ROUND_SEC, TRUST_LABEL, WATER_ROUND_G } from './rules.js';
import { asDate, formatDate } from '../beans/view-model.js';
import { isSameBean } from '../beans/bean.js';

/** 기준 레시피를 나누는 단위: 드립은 드리퍼별, 나머지는 도구별 */
export function recipeKey(method, dripper) {
  return method === '드립' ? `드립:${dripper}` : method;
}

/** 이 원두·도구의 기준 brew (없으면 null) */
export function findBaseBrew(bean, brews, method, dripper) {
  const id = bean.baseBrews?.[recipeKey(method, dripper)];
  return id ? brews.find((b) => b.id === id && b.beanId === bean.id) ?? null : null;
}

/**
 * 다시 산 원두용: 이 원두에 기준 레시피가 없을 때, 지난번 같은 원두(brand+name)의 기준 레시피.
 * 같은 원두가 여러 번이면 가장 최근에 산 것부터 찾는다. 없으면 null.
 * @returns {{ brew: object, fromBean: object } | null}
 */
export function findPreviousBaseBrew(bean, beans, brews, method, dripper) {
  const prev = beans
    .filter((b) => b.id !== bean.id && isSameBean(b, bean))
    .sort((a, b) => (asDate(b.purchaseDate)?.getTime() ?? 0) - (asDate(a.purchaseDate)?.getTime() ?? 0));
  for (const p of prev) {
    const brew = findBaseBrew(p, brews, method, dripper);
    if (brew) return { brew, fromBean: p };
  }
  return null;
}

/** 다시 산 원두를 처음 열 때 쓸 설정: 지난번 같은 원두의 가장 최근 기준 레시피의 도구·드리퍼·인원·핫/아이스 */
export function previousBaseSetting(bean, beans, brews) {
  const prev = beans
    .filter((b) => b.id !== bean.id && isSameBean(b, bean))
    .sort((a, b) => (asDate(b.purchaseDate)?.getTime() ?? 0) - (asDate(a.purchaseDate)?.getTime() ?? 0));
  for (const p of prev) {
    const ids = Object.values(p.baseBrews ?? {});
    const brew = brews
      .filter((b) => ids.includes(b.id) && b.beanId === p.id)
      .sort((a, b) => (asDate(b.createdAt)?.getTime() ?? 0) - (asDate(a.createdAt)?.getTime() ?? 0))[0];
    if (brew) return { method: brew.method, dripper: brew.dripper, servings: brew.servings, iced: !!brew.iced, potSize: brew.potSize };
  }
  return null;
}

/** 지난번 같은 원두의 기준 레시피에서 시작했음을 표시 (출처를 숨기지 않는다) */
export function markFromPrevious(recipe, fromBean, baseBrew) {
  return {
    ...recipe,
    trust: {
      status: 'basePrev',
      label: TRUST_LABEL.basePrev,
      source: `${formatDate(fromBean.purchaseDate)}에 산 같은 원두의 기준 레시피(${formatDate(baseBrew.createdAt)} 저장)예요. 이번 봉투는 로스팅일이 달라 물 빠지는 속도와 맛이 다를 수 있어요. 마셔보고 맞으면 이 원두의 기준 레시피로 지정하세요.`,
      forThisBean: false,
    },
  };
}

const signed = (n, unit) => `${n > 0 ? '+' : ''}${n}${unit}`;

function withCutoffStep(steps, cutoffSec, waterG) {
  const pours = steps.filter((s) => s.label !== '분리');
  return cutoffSec == null ? pours : [...pours, { label: '분리', waterG, atSec: cutoffSec, flow: null, pattern: null }];
}

/**
 * 기준 brew에서 시작하는 레시피.
 * - 인원·핫/아이스(모카포트는 포트 크기)가 같으면 저장한 값을 그대로 쓴다.
 * - 다르면 규칙으로 계산한 값에 기준 레시피의 분쇄·온도·분리 조정분만 더한다. (단계는 규칙 계산)
 * @param {object} baseBrew 저장된 brew (id 포함)
 * @param {object} input calculateRecipe 입력
 */
export function recipeFromBase(baseBrew, input) {
  const rule = calculateRecipe(input);
  const savedOn = formatDate(baseBrew.createdAt);
  const same = baseBrew.servings === rule.servings
    && !!baseBrew.iced === rule.iced
    && (rule.method !== '모카포트' || baseBrew.potSize === rule.potSize);

  let recipe;
  if (same) {
    recipe = {
      ...rule,
      doseG: baseBrew.doseG,
      waterG: baseBrew.waterG,
      iceG: baseBrew.iceG ?? null,
      totalWaterG: baseBrew.waterG + (baseBrew.iceG ?? 0),
      bypassG: baseBrew.bypassG ?? null,
      tempC: baseBrew.tempC,
      grindClicks: baseBrew.grindClicks,
      cutoffSec: baseBrew.cutoffSec ?? null,
      cutoffMeasured: true,
      steps: baseBrew.steps.map((s) => ({ ...s })),
      trust: { status: 'base', label: TRUST_LABEL.base, source: `${savedOn}에 이 원두의 기준 레시피로 지정한 값이에요.`, forThisBean: true },
      basis: [{ item: '전체', basis: `이 원두의 기준 레시피(${savedOn} 저장)를 그대로 불러왔어요.` }],
    };
  } else if (!!baseBrew.iced === rule.iced && rule.method !== '모카포트') {
    // 인원만 다르면 기준 레시피를 그대로 비례 확대: 양은 인원 비율대로, 시작·분리 시점은 인원 규칙대로 늦춘다
    const k = rule.servings / baseBrew.servings;
    const timeK = (1 + SERVING_TIME_FACTOR * (rule.servings - 1)) / (1 + SERVING_TIME_FACTOR * (baseBrew.servings - 1));
    const waterG = Math.round(baseBrew.waterG * k);
    const iceG = baseBrew.iceG != null ? Math.round(baseBrew.iceG * k) : null;
    const pours = baseBrew.steps.filter((s) => s.label !== '분리');
    const steps = pours.map((s, i) => ({
      ...s,
      waterG: i === pours.length - 1 ? waterG : roundTo(s.waterG * k, WATER_ROUND_G),
      atSec: i === 0 ? 0 : roundTo(s.atSec * timeK, TIME_ROUND_SEC),
    }));
    const cutoffSec = baseBrew.cutoffSec == null ? null : roundTo(baseBrew.cutoffSec * timeK, TIME_ROUND_SEC);
    const baseDesc = `${baseBrew.servings}인분${baseBrew.iced ? ' 아이스' : ''}`;
    recipe = {
      ...rule,
      doseG: Math.round(baseBrew.doseG * k * 10) / 10,
      waterG,
      iceG,
      totalWaterG: waterG + (iceG ?? 0),
      bypassG: baseBrew.bypassG != null ? Math.round(baseBrew.bypassG * k) : null,
      tempC: baseBrew.tempC,
      grindClicks: baseBrew.grindClicks,
      cutoffSec,
      cutoffMeasured: true,
      steps: withCutoffStep(steps, cutoffSec, waterG),
      trust: {
        status: 'baseAdapted',
        label: TRUST_LABEL.baseAdapted,
        source: `기준 레시피(${baseDesc}, ${savedOn})를 ${rule.servings}인분으로 바꿨어요. 양은 ${Math.round(k * 100) / 100}배, 시작·분리 시점은 인원 규칙대로 늦췄어요. 분쇄·온도는 그대로예요.`,
        forThisBean: true,
      },
      basis: [{ item: '전체', basis: `기준 레시피(${baseDesc}, ${savedOn})를 비례 확대. 시점은 인원 1명당 ${Math.round(SERVING_TIME_FACTOR * 100)}% 늦춤 규칙 적용` }],
    };
  } else {
    // 핫/아이스(또는 모카포트 크기)가 다르면 규칙으로 계산하고 기준 레시피의 조정분만 더한다
    const ruleAtBase = calculateRecipe({ ...input, servings: baseBrew.servings, iced: !!baseBrew.iced, potSize: baseBrew.potSize });
    const dGrind = baseBrew.grindClicks - ruleAtBase.grindClicks;
    const dTemp = baseBrew.tempC - ruleAtBase.tempC;
    const dCut = baseBrew.cutoffSec != null && ruleAtBase.cutoffSec != null && rule.cutoffSec != null
      ? baseBrew.cutoffSec - ruleAtBase.cutoffSec : 0;
    const cutoffSec = rule.cutoffSec == null ? null : rule.cutoffSec + dCut;
    const baseDesc = `${baseBrew.servings}인분${baseBrew.iced ? ' 아이스' : ''}${baseBrew.potSize ? ` ${baseBrew.potSize}컵` : ''}`;
    recipe = {
      ...rule,
      tempC: rule.tempC + dTemp,
      grindClicks: rule.grindClicks + dGrind,
      cutoffSec,
      steps: withCutoffStep(rule.steps, cutoffSec, rule.waterG),
      bypassG: null, // 핫/아이스가 다르면 기준 레시피의 물 추가는 옮기지 않는다
      trust: {
        status: 'baseAdapted',
        label: TRUST_LABEL.baseAdapted,
        source: `기준 레시피(${baseDesc}, ${savedOn})의 조정분 — 분쇄 ${signed(dGrind, '클릭')} · 온도 ${signed(dTemp, '℃')} · 분리 ${signed(dCut, '초')} — 만 반영하고, 양과 단계는 규칙으로 계산했어요.${baseBrew.bypassG ? ` 기준 레시피의 추출 후 물 추가(${baseBrew.bypassG}g)는 핫/아이스가 달라 넣지 않았어요.` : ''}`,
        forThisBean: true,
      },
      basis: [
        ...rule.basis,
        { item: '기준 레시피 조정', basis: `분쇄 ${signed(dGrind, '클릭')}, 온도 ${signed(dTemp, '℃')}, 분리 ${signed(dCut, '초')} (${savedOn} 기준 레시피와 규칙 계산의 차이)` },
      ],
    };
  }

  recipe.grindLabel = formatClicks(recipe.grindClicks);
  recipe.adjustments = tasteAdjustments(recipe.grindClicks, recipe.cutoffSec != null);
  recipe.fromBrewId = baseBrew.id;
  recipe.edited = false;
  // 사용자가 확인한 값이라 규칙 범위를 벗어나도 경고하지 않고 참고로만 보여준다
  recipe.issues = checkStructure(recipe);
  recipe.notes = checkRanges(recipe);
  return recipe;
}

/**
 * 직접 수정한 값을 레시피에 반영한다.
 * @param {object} recipe 계산(또는 기준) 레시피
 * @param {{ doseG, waterG, iceG, bypassG, tempC, grindClicks, cutoffSec, steps }} edits steps는 붓기 단계만 (분리는 cutoffSec로), bypassG는 추출 후 더하는 물(비우면 없음)
 */
export function applyEdits(recipe, edits) {
  const doseG = Number(edits.doseG);
  const waterG = Number(edits.waterG);
  const iceG = recipe.iced ? Number(edits.iceG) || 0 : null;
  const bypassG = edits.bypassG == null || edits.bypassG === '' || Number(edits.bypassG) === 0 ? null : Number(edits.bypassG);
  const cutoffSec = edits.cutoffSec == null || edits.cutoffSec === '' ? null : Number(edits.cutoffSec);
  const pours = edits.steps.map((s) => ({
    label: String(s.label ?? '').trim() || '붓기',
    waterG: Number(s.waterG),
    atSec: Number(s.atSec),
    flow: s.flow || null,
    pattern: s.pattern || null,
  }));
  const r = {
    ...recipe,
    doseG,
    waterG,
    iceG,
    totalWaterG: waterG + (iceG ?? 0),
    bypassG,
    tempC: Number(edits.tempC),
    grindClicks: Number(edits.grindClicks),
    cutoffSec,
    cutoffMeasured: true,
    steps: recipe.method === '드립' ? withCutoffStep(pours, cutoffSec, waterG) : pours,
    edited: true,
    trust: {
      status: 'edited',
      label: TRUST_LABEL.edited,
      source: '계산값을 직접 고쳤어요. 마셔보고 맛있으면 이 원두의 기준 레시피로 지정하세요.',
      forThisBean: true,
    },
    basis: [{ item: '전체', basis: '직접 입력한 값이에요. (자동 점검은 그대로 적용)' }],
  };
  r.grindLabel = formatClicks(r.grindClicks);
  r.adjustments = tasteAdjustments(r.grindClicks, cutoffSec != null);
  r.issues = checkStructure(r);
  r.notes = checkRanges(r); // 일부러 정한 값일 수 있어 참고로만
  for (const [k, v] of Object.entries({ 원두: doseG, 물: waterG, 온도: r.tempC, 분쇄: r.grindClicks })) {
    if (!Number.isFinite(v) || v <= 0) r.issues.unshift(`${k} 값을 숫자로 입력해 주세요.`);
  }
  if (pours.some((s) => !Number.isFinite(s.waterG) || !Number.isFinite(s.atSec))) r.issues.unshift('단계의 시작 시각과 물량을 확인해 주세요.');
  if (bypassG != null && !(Number.isFinite(bypassG) && bypassG > 0)) r.issues.unshift('추출 후 물 추가는 0보다 큰 숫자로 입력해 주세요.');
  return r;
}

/** "2:15" / "135" → 초. 형식이 틀리면 NaN, 빈 값이면 null */
export function parseTime(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return /^\d+$/.test(t) ? Number(t) : NaN;
}
