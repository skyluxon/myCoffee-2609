// 첫 화면(원두) 계산: 오늘의 한 잔, 구매 주기, 다음엔 이렇게 메모 (순수 함수)
import { asDate, sortByRecentPurchase } from './view-model.js';

const DAY = 86_400_000;
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** 두 날짜 사이 날수 (a → b) */
export const daysBetween = (a, b) => Math.round((dayStart(b) - dayStart(a)) / DAY);

/** "오늘" / "어제" / "N일 전" */
export function relativeDay(v, today = new Date()) {
  const d = asDate(v);
  if (!d) return '';
  const n = daysBetween(d, today);
  if (n <= 0) return '오늘';
  if (n === 1) return '어제';
  return `${n}일 전`;
}

/**
 * 오늘의 한 잔: 마시는 중인 원두로 가장 최근에 저장한 레시피.
 * @returns {{ brew, bean, isBase: boolean } | null}
 */
export function todaysBrew(beans, brews) {
  const active = new Map(beans.filter((b) => b.status !== 'finished').map((b) => [b.id, b]));
  const latest = [...brews]
    .filter((b) => active.has(b.beanId))
    .sort((a, b) => (asDate(b.createdAt)?.getTime() ?? 0) - (asDate(a.createdAt)?.getTime() ?? 0))[0];
  if (!latest) return null;
  const bean = active.get(latest.beanId);
  return { brew: latest, bean, isBase: Object.values(bean.baseBrews ?? {}).includes(latest.id) };
}

/** 구매 주기를 계산하려면 서로 다른 구매일이 이만큼 필요 (간격 2개 이상) */
export const CYCLE_MIN_PURCHASES = 3;
/** 다음 구매 예상일 며칠 전부터 강조할지 */
export const CYCLE_ALERT_DAYS = 3;

/**
 * 구매 주기: 서로 다른 구매일 사이 간격의 평균. 구매 기록만 쓰므로 실제 데이터 그대로다.
 * @returns {null | { avgDays, last: Date, next: Date, sinceLast, daysLeft, alert, purchases }}
 */
export function purchaseCycle(beans, today = new Date()) {
  const days = [...new Set(beans.map((b) => asDate(b.purchaseDate)).filter(Boolean).map((d) => dayStart(d).getTime()))]
    .sort((a, b) => a - b)
    .map((t) => new Date(t));
  if (days.length < CYCLE_MIN_PURCHASES) return { enough: false, purchases: days.length };
  const gaps = days.slice(1).map((d, i) => daysBetween(days[i], d));
  const avgDays = Math.max(1, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length));
  const last = days.at(-1);
  const next = new Date(last.getFullYear(), last.getMonth(), last.getDate() + avgDays);
  const daysLeft = daysBetween(dayStart(today), next);
  return {
    enough: true,
    purchases: days.length,
    avgDays,
    last,
    next,
    sinceLast: daysBetween(last, today),
    daysLeft,
    alert: daysLeft <= CYCLE_ALERT_DAYS,
    progress: Math.min(1, Math.max(0, daysBetween(last, today) / avgDays)),
  };
}

/** 지난 총평의 "다음엔 이렇게" 메모: 최근 구매순, 같은 원두는 최근 것 하나 */
export function nextTimeMemos(beans, limit = 2) {
  const seen = new Set();
  const out = [];
  for (const b of sortByRecentPurchase(beans)) {
    const memo = b.review?.nextTime?.trim();
    const key = `${b.brand}|${b.name}`.toLowerCase().replace(/\s+/g, '');
    if (!memo || seen.has(key)) continue;
    seen.add(key);
    out.push({ bean: b, memo });
    if (out.length >= limit) break;
  }
  return out;
}
