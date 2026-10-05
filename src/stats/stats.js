// 통계 계산 (순수 함수). 기준은 CLAUDE.md "통계".
// - 브라우저에서 이미 불러온 원두 목록으로 계산한다. (추가 읽기 없음)
// - 기간은 구매일 기준: 전체 / 올해 / 최근 6개월
import { PROCESSES, REPURCHASE, ROASTS, processLabel } from '../constants/options.js';
import { TASTING_ITEMS } from '../beans/review.js';
import { asDate } from '../beans/view-model.js';

export const PERIODS = [
  { value: 'all', label: '전체' },
  { value: 'year', label: '올해' },
  { value: '6m', label: '최근 6개월' },
];

/** 표본 수에 따른 표시: 1~2개 숨김, 3~4개 참고, 5개 이상 정상 */
export function sampleLevel(n) {
  if (n < 3) return 'hidden';
  if (n < 5) return 'ref';
  return 'ok';
}

/** 비율·분포를 %로 보여줄 만큼 표본이 있는지 (10개 이상) */
export const SHOW_PERCENT_MIN = 10;

/** 기간으로 거르기 (구매일 기준) */
export function filterByPeriod(beans, period, today = new Date()) {
  if (period === 'all') return beans;
  const start = period === 'year'
    ? new Date(today.getFullYear(), 0, 1)
    : new Date(today.getFullYear(), today.getMonth() - 6, today.getDate());
  return beans.filter((b) => {
    const d = asDate(b.purchaseDate);
    return d && d >= start && d <= today;
  });
}

/** 블렌드 원두인지 (한 나라 블렌드 포함). 가공방식·로스팅 통계에서 뺀다 */
export function isBlendBean(bean) {
  return bean.origin?.country === '블렌드' || !!bean.blend?.length;
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const avg = (xs) => (xs.length ? sum(xs) / xs.length : null);
const hasNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** 가격·중량이 비어 있는 원두 (통계 합계에서 빠짐 → 입력 유도) */
export function missingValues(beans) {
  return beans.filter((b) => !hasNum(b.price) || !hasNum(b.weightG));
}

/** 요약: 구매 수, 지출, 평균 100g당 가격, 평균 평점 */
export function summary(beans) {
  const priced = beans.filter((b) => hasNum(b.price));
  const both = beans.filter((b) => hasNum(b.price) && hasNum(b.weightG) && b.weightG > 0);
  const reviewed = beans.filter((b) => b.review);
  const weightSum = sum(both.map((b) => b.weightG));
  return {
    count: beans.length,
    spend: sum(priced.map((b) => b.price)),
    per100g: weightSum ? Math.round((sum(both.map((b) => b.price)) / weightSum) * 100) : null,
    avgRating: avg(reviewed.map((b) => b.review.rating)),
    reviewedCount: reviewed.length,
  };
}

/** 월별 지출: 기간 안의 달을 빠짐없이 (지출 0인 달 포함), 오래된 달부터 */
export function monthlySpend(beans, period, today = new Date()) {
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const totals = new Map();
  for (const b of beans) {
    const d = asDate(b.purchaseDate);
    if (!d || !hasNum(b.price)) continue;
    totals.set(key(d), (totals.get(key(d)) ?? 0) + b.price);
  }
  let start;
  if (period === 'year') start = new Date(today.getFullYear(), 0, 1);
  else if (period === '6m') start = new Date(today.getFullYear(), today.getMonth() - 5, 1);
  else {
    const dates = beans.map((b) => asDate(b.purchaseDate)).filter(Boolean);
    const first = dates.length ? new Date(Math.min(...dates)) : today;
    start = new Date(first.getFullYear(), first.getMonth(), 1);
  }
  const months = [];
  for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= today; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    months.push({ key: key(d), label: `${d.getMonth() + 1}월`, year: d.getFullYear(), spend: totals.get(key(d)) ?? 0 });
  }
  return months.slice(-12); // 화면 폭상 최근 12개월까지
}

/** 그룹별 구매 횟수·중량·지출 */
function groupPurchases(beans, keyOf) {
  const groups = new Map();
  for (const b of beans) {
    const k = keyOf(b);
    const g = groups.get(k) ?? { key: k, count: 0, weightG: 0, spend: 0 };
    g.count += 1;
    if (hasNum(b.weightG)) g.weightG += b.weightG;
    if (hasNum(b.price)) g.spend += b.price;
    groups.set(k, g);
  }
  return [...groups.values()];
}

/**
 * 원산지별: 대표 원산지(origin.country) 그대로.
 * 한 나라 블렌드는 그 나라, 여러 나라 블렌드·구성표 없는 블렌드는 "블렌드" (블렌드 대표값 규칙이 이미 그렇게 저장)
 */
export function byOrigin(beans) {
  return groupPurchases(beans, (b) => b.origin?.country ?? '기타');
}

/** 상위 n개 + 나머지는 "기타 N곳"으로 묶기 (지출 순) */
export function topWithOthers(rows, n = 5, metric = 'spend') {
  const sorted = [...rows].sort((a, b) => b[metric] - a[metric] || b.count - a.count);
  if (sorted.length <= n + 1) return sorted;
  const rest = sorted.slice(n);
  return [
    ...sorted.slice(0, n),
    { key: `기타 ${rest.length}곳`, count: sum(rest.map((r) => r.count)), weightG: sum(rest.map((r) => r.weightG)), spend: sum(rest.map((r) => r.spend)), isOthers: true },
  ];
}

export function byBrand(beans) {
  return groupPurchases(beans, (b) => b.brand);
}

export function byShop(beans) {
  return groupPurchases(beans, (b) => b.shop || '구매처 미입력');
}

/** 로스팅 정도 분포 (블렌드 제외). 칸마다 원두 목록 포함 */
export function roastDistribution(beans) {
  const singles = beans.filter((b) => !isBlendBean(b));
  return {
    total: singles.length,
    rows: ROASTS.map((r) => ({ key: r, beans: singles.filter((b) => b.roast === r) })),
  };
}

/** 가공방식 분포 (블렌드 제외, "미상"은 따로). 막대마다 원두 목록 포함 */
export function processDistribution(beans) {
  const singles = beans.filter((b) => !isBlendBean(b));
  const keys = [...PROCESSES, processLabel(null)];
  return {
    total: singles.length,
    rows: keys.map((k) => ({ key: k, beans: singles.filter((b) => processLabel(b.process) === k) })).filter((r) => r.beans.length),
  };
}

/** 총평 평균 평점: 그룹별 평균과 표본 수 */
function avgRatingBy(beans, keyOf) {
  const groups = new Map();
  for (const b of beans.filter((x) => x.review)) {
    const k = keyOf(b);
    groups.set(k, [...(groups.get(k) ?? []), b.review.rating]);
  }
  return [...groups].map(([key, rs]) => ({ key, avg: avg(rs), n: rs.length, level: sampleLevel(rs.length) }))
    .sort((a, b) => b.n - a.n || b.avg - a.avg);
}

export function ratingByOrigin(beans) {
  return avgRatingBy(beans, (b) => b.origin?.country ?? '기타');
}

/** 가공방식·로스팅별 평균 평점은 블렌드 제외 */
export function ratingByProcess(beans) {
  return avgRatingBy(beans.filter((b) => !isBlendBean(b)), (b) => processLabel(b.process));
}

export function ratingByRoast(beans) {
  const rows = avgRatingBy(beans.filter((b) => !isBlendBean(b)), (b) => b.roast);
  return rows.sort((a, b) => ROASTS.indexOf(a.key) - ROASTS.indexOf(b.key)); // 로스팅은 라이트→다크 순서
}

/** 재구매 의사 비율: 전체 + 브랜드별 (블렌드 포함) */
export function repurchaseShares(beans) {
  const reviewed = beans.filter((b) => b.review);
  const share = (list) => {
    const n = list.length;
    const counts = Object.fromEntries(REPURCHASE.map((r) => [r.value, list.filter((b) => b.review.repurchase === r.value).length]));
    return { n, counts, yesRate: n ? counts.yes / n : null, level: sampleLevel(n) };
  };
  const brands = [...new Set(reviewed.map((b) => b.brand))];
  return {
    overall: share(reviewed),
    brands: brands.map((brand) => ({ key: brand, ...share(reviewed.filter((b) => b.brand === brand)) }))
      .sort((a, b) => b.n - a.n),
  };
}

/** 맛 프로필: 좋았던 원두(★4 이상) vs 아쉬웠던 원두(★3 이하). 두 무리는 겹치지 않는다 */
export function tasteCompare(beans) {
  const reviewed = beans.filter((b) => b.review?.tasting);
  const good = reviewed.filter((b) => b.review.rating >= 4);
  const meh = reviewed.filter((b) => b.review.rating <= 3);
  const means = (list) => Object.fromEntries(TASTING_ITEMS.map(({ key }) => [key, avg(list.map((b) => b.review.tasting[key]).filter(hasNum))]));
  return {
    good: { n: good.length, level: sampleLevel(good.length), means: means(good) },
    meh: { n: meh.length, level: sampleLevel(meh.length), means: means(meh) },
  };
}

/**
 * 로스터리별 컵노트 일치율: 느낀 향미 중 라벨 컵노트에 있던 비율 (향미 개수로 합산).
 * 라벨에 컵노트가 없거나 느낀 향미를 고르지 않은 원두는 계산할 수 없어 뺀다.
 */
export function cupNoteMatch(beans) {
  const usable = beans.filter((b) => b.review?.feltNotes?.length && b.cupNotes?.length);
  const brands = [...new Set(usable.map((b) => b.brand))];
  return brands.map((brand) => {
    const list = usable.filter((b) => b.brand === brand);
    const felt = sum(list.map((b) => b.review.feltNotes.length));
    const matched = sum(list.map((b) => b.review.feltNotes.filter((n) => b.cupNotes.includes(n)).length));
    return { key: brand, rate: felt ? matched / felt : 0, n: list.length, level: sampleLevel(list.length) };
  }).sort((a, b) => b.n - a.n || b.rate - a.rate);
}
