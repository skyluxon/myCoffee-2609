// 원두 데이터의 판단성 값 계산·검증·저장용 변환 (순수 함수)
//
// 폼 값(values)은 AI 추출 결과(docs/bean-extraction/schema.json)와 비슷한 평평한 모양이다.
// {
//   brand, name, isBlend,
//   country, region, originRaw, farm, variety,   // 싱글 오리진
//   process, processRaw,                         // 싱글 오리진, 또는 구성표 없는 블렌드의 대표 가공방식
//   roast, roastDate('YYYY-MM-DD' | ''),
//   cupNotes: string[], description,
//   blend: { country, region, grade, process, processRaw, ratio }[],
//   weightG, price, shop, purchaseDate('YYYY-MM-DD'),
// }
import { COUNTRIES, PROCESSES, ROASTS, UNKNOWN_PROCESS } from '../constants/options.js';

const BLEND = '블렌드';

/** 문자열 앞뒤 공백을 지우고, 비었으면 null */
export function clean(s) {
  if (s == null) return null;
  const t = String(s).trim();
  return t === '' ? null : t;
}

/** 숫자로 바꿀 수 있으면 숫자, 아니면 null */
export function toNumber(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** 대표 원산지: 구성이 모두 같은 나라면 그 나라, 여러 나라면 블렌드. 구성표가 없으면 블렌드. */
export function representativeOrigin(blend) {
  if (!blend?.length) return BLEND;
  const countries = new Set(blend.map((b) => b.country));
  return countries.size === 1 ? blend[0].country : BLEND;
}

/** 폼 값('미상')·저장 값(null) 어느 쪽이든 가공방식을 저장 값으로. 고르지 않았으면('') undefined */
export function toStoredProcess(p) {
  if (p == null || p === UNKNOWN_PROCESS) return null;
  return PROCESSES.includes(p) ? p : undefined;
}

/** 가공방식을 골랐는지 (미상도 고른 것) */
const isProcessChosen = (p) => p !== '' && p !== undefined && toStoredProcess(p) !== undefined;

/**
 * 대표 가공방식: 비율 합계가 가장 큰 가공방식. 동률이면 구성표에 먼저 나온 쪽.
 * 미상(null)도 하나의 값으로 합산하고, 미상이 가장 크면 null(미상)을 돌려준다.
 */
export function representativeProcess(blend) {
  if (!blend?.length) return null;
  const sums = new Map();
  for (const b of blend) {
    if (b.process === '') continue; // 아직 고르지 않은 행
    const p = toStoredProcess(b.process) ?? null;
    sums.set(p, (sums.get(p) ?? 0) + (toNumber(b.ratio) ?? 0));
  }
  let best = null;
  let bestSum = -Infinity;
  for (const [process, sum] of sums) {
    if (sum > bestSum) {
      best = process;
      bestSum = sum;
    }
  }
  return best;
}

/** 블렌드 비율 합계 */
export function blendRatioSum(blend) {
  return (blend ?? []).reduce((sum, b) => sum + (toNumber(b.ratio) ?? 0), 0);
}

/** 비율 합계가 100인지 (소수 오차 허용) */
export function isBlendRatioOk(blend) {
  return Math.abs(blendRatioSum(blend) - 100) < 0.01;
}

/** 브랜드 비교 키: 대소문자·공백 무시 */
export function brandKey(s) {
  return String(s ?? '').toLowerCase().replace(/\s+/g, '');
}

/** 입력한 브랜드가 기존 브랜드와 대소문자·공백만 다르면 기존 표기를 돌려준다. 같거나 없으면 null. */
export function suggestExistingBrand(input, existingBrands) {
  const key = brandKey(input);
  if (!key) return null;
  const match = existingBrands.find((b) => brandKey(b) === key);
  return match && match !== String(input).trim() ? match : null;
}

/** 같은 brand + name의 원두인지 (대소문자·공백 무시) */
export function isSameBean(a, b) {
  return brandKey(a.brand) === brandKey(b.brand) && brandKey(a.name) === brandKey(b.name);
}

/** 'YYYY-MM-DD' → 로컬 자정 Date. 형식이 틀리면 null */
export function parseDateInput(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

/** Date → 'YYYY-MM-DD' (로컬 기준) */
export function toDateInput(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 블렌드 구성 행 중 완전히 빈 행은 버린다 */
function filledBlendRows(blend) {
  return (blend ?? []).filter(
    (b) => b.country || clean(b.region) || clean(b.grade) || b.process || clean(b.processRaw) || toNumber(b.ratio) != null,
  );
}

/**
 * 저장 전 검증. 막아야 하는 오류(errors)와 확인만 하면 되는 경고(warnings)를 나눠 돌려준다.
 * 각 항목: { field, message }
 */
export function validateBean(values) {
  const errors = [];
  const warnings = [];
  const err = (field, message) => errors.push({ field, message });

  if (!clean(values.brand)) err('brand', '브랜드를 입력해 주세요.');
  if (!clean(values.name)) err('name', '상품명을 입력해 주세요.');

  if (values.isBlend) {
    const rows = filledBlendRows(values.blend);
    if (rows.length === 0) {
      if (!isProcessChosen(values.process)) err('process', '대표 가공방식을 선택해 주세요. 모르면 "미상"을 고르세요.');
    } else {
      rows.forEach((b, i) => {
        if (!COUNTRIES.includes(b.country) || b.country === BLEND) err(`blend.${i}.country`, `구성 ${i + 1}: 원산지를 선택해 주세요.`);
        if (!isProcessChosen(b.process)) err(`blend.${i}.process`, `구성 ${i + 1}: 가공방식을 선택해 주세요. 모르면 "미상"을 고르세요.`);
        const r = toNumber(b.ratio);
        if (r == null || r <= 0 || r > 100) err(`blend.${i}.ratio`, `구성 ${i + 1}: 비율(%)을 1~100으로 입력해 주세요.`);
      });
      if (errors.length === 0 && !isBlendRatioOk(rows)) {
        warnings.push({ field: 'blend', message: `비율 합계가 ${blendRatioSum(rows)}%예요. 100%가 맞는지 확인해 주세요.` });
      }
    }
  } else {
    if (!COUNTRIES.includes(values.country) || values.country === BLEND) err('country', '원산지를 선택해 주세요.');
    if (!isProcessChosen(values.process)) err('process', '가공방식을 선택해 주세요. 모르면 "미상"을 고르세요.');
  }

  if (!ROASTS.includes(values.roast)) err('roast', '로스팅 정도를 선택해 주세요.');
  if (clean(values.roastDate) && !parseDateInput(values.roastDate)) err('roastDate', '로스팅일 형식이 올바르지 않아요.');
  if (!parseDateInput(values.purchaseDate)) err('purchaseDate', '구매일을 입력해 주세요.');

  // 중량·가격은 통계(원산지별 중량·지출액)에 쓰여서 필수다. (2026-10-05 사용자 결정)
  const weight = toNumber(values.weightG);
  if (!clean(values.weightG)) err('weightG', '중량을 입력해 주세요.');
  else if (weight == null || weight <= 0) err('weightG', '중량은 0보다 큰 숫자로 입력해 주세요.');
  const price = toNumber(values.price);
  if (!clean(values.price)) err('price', '가격을 입력해 주세요.');
  else if (price == null || price < 0) err('price', '가격은 0 이상의 숫자로 입력해 주세요.');

  return { errors, warnings };
}

/**
 * 폼 값 → Firestore 저장용 원두 문서 (createdAt 제외).
 * 날짜는 Date로 돌려준다. (Firestore가 timestamp로 저장)
 * validateBean을 통과한 값이라고 가정한다.
 */
export function buildBeanDoc(values) {
  const base = {
    brand: clean(values.brand),
    name: clean(values.name),
    originRaw: clean(values.originRaw),
    farm: clean(values.farm),
    variety: clean(values.variety),
    roast: values.roast,
    roastDate: parseDateInput(values.roastDate),
    cupNotes: [...new Set((values.cupNotes ?? []).map(clean).filter(Boolean))],
    description: clean(values.description),
    weightG: toNumber(values.weightG),
    price: toNumber(values.price),
    shop: clean(values.shop),
    purchaseDate: parseDateInput(values.purchaseDate),
    status: 'active',
    finishedAt: null, // 다 마심을 누른 날 (2026-10-05 추가)
    reviewPromptShown: false,
    review: null,
  };

  if (!values.isBlend) {
    return {
      ...base,
      origin: { country: values.country, region: clean(values.region) },
      process: toStoredProcess(values.process) ?? null,
      processRaw: clean(values.processRaw),
      blend: null,
    };
  }

  const rows = filledBlendRows(values.blend).map((b) => ({
    country: b.country,
    region: clean(b.region),
    grade: clean(b.grade),
    process: toStoredProcess(b.process) ?? null,
    processRaw: clean(b.processRaw),
    ratio: toNumber(b.ratio),
  }));

  if (rows.length === 0) {
    // 블렌드인데 구성표가 없음 → 원산지는 "블렌드", 가공방식은 사용자가 고른 대표값
    return {
      ...base,
      origin: { country: BLEND, region: null },
      process: toStoredProcess(values.process) ?? null,
      processRaw: clean(values.processRaw),
      blend: null,
    };
  }

  return {
    ...base,
    origin: { country: representativeOrigin(rows), region: null },
    process: representativeProcess(rows),
    processRaw: null,
    blend: rows,
  };
}
