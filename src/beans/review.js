// 원두 총평 (순수 함수)
// 남은 양 표시와 "곧 다 마셔요" 안내는 만들지 않는다 (2026-10-05 사용자 결정)
import { REPURCHASE } from '../constants/options.js';

/** 맛 프로필 항목 (저장 키 → 화면 이름) */
export const TASTING_ITEMS = [
  { key: 'acidity', label: '산미' },
  { key: 'sweetness', label: '단맛' },
  { key: 'body', label: '바디' },
  { key: 'bitterness', label: '쓴맛' },
  { key: 'aftertaste', label: '여운' },
];

/** 총평 폼 값 검증. 재구매 의사·평점·맛 프로필은 필수, 글은 선택 */
export function validateReview(v) {
  const errors = [];
  if (!REPURCHASE.some((r) => r.value === v.repurchase)) errors.push({ field: 'repurchase', message: '재구매 의사를 골라 주세요.' });
  if (!isScore(v.rating)) errors.push({ field: 'rating', message: '평점을 골라 주세요.' });
  for (const { key, label } of TASTING_ITEMS) {
    if (!isScore(v.tasting?.[key])) errors.push({ field: `tasting.${key}`, message: `${label}을(를) 골라 주세요.` });
  }
  return errors;
}

const isScore = (n) => Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= 5 && n !== '' && n != null;
const clean = (s) => {
  const t = String(s ?? '').trim();
  return t ? t : null;
};

/** 폼 값 → 저장할 review 객체 */
export function buildReview(v, now = new Date()) {
  return {
    repurchase: v.repurchase,
    rating: Number(v.rating),
    tasting: Object.fromEntries(TASTING_ITEMS.map(({ key }) => [key, Number(v.tasting[key])])),
    feltNotes: [...new Set((v.feltNotes ?? []).map(clean).filter(Boolean))],
    bestBrewId: v.bestBrewId || null,
    summary: clean(v.summary),
    nextTime: clean(v.nextTime),
    updatedAt: now,
  };
}

/** 총평 폼 시작 값: 기존 총평이 있으면 그대로, 없으면 비우고 베스트 레시피는 기준 레시피로 미리 선택 */
export function initialReviewValues(bean, beanBrews) {
  if (bean.review) {
    return { ...bean.review, tasting: { ...bean.review.tasting }, feltNotes: [...(bean.review.feltNotes ?? [])] };
  }
  const baseIds = Object.values(bean.baseBrews ?? {});
  const base = beanBrews.find((b) => baseIds.includes(b.id));
  return {
    repurchase: null,
    rating: null,
    tasting: {},
    feltNotes: [],
    bestBrewId: base?.id ?? null,
    summary: '',
    nextTime: '',
  };
}

/** 느낀 향미 칩 후보: 라벨 컵노트 + 직접 추가했던 향미 (순서 유지, 중복 제거) */
export function feltNoteChoices(bean, feltNotes = []) {
  return [...new Set([...(bean.cupNotes ?? []), ...feltNotes])];
}
