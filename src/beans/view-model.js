// 원두 목록·상세 화면용 계산 (순수 함수)
import { UNKNOWN_PROCESS, processLabel } from '../constants/options.js';
import { isSameBean, toDateInput } from './bean.js';

/** Firestore Timestamp | Date | null → Date | null */
export function asDate(v) {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate();
  return v instanceof Date ? v : null;
}

const millis = (v) => asDate(v)?.getTime() ?? 0;

/** 최근 구매순, 같은 날이면 나중에 등록한 것 먼저 */
export function sortByRecentPurchase(beans) {
  return [...beans].sort((a, b) => millis(b.purchaseDate) - millis(a.purchaseDate) || millis(b.createdAt) - millis(a.createdAt));
}

/** 마시는 중 / 다 마심으로 나눈다 (각각 최근 구매순) */
export function splitByStatus(beans) {
  const sorted = sortByRecentPurchase(beans);
  return {
    active: sorted.filter((b) => b.status !== 'finished'),
    finished: sorted.filter((b) => b.status === 'finished'),
  };
}

/** 로스팅 후 지난 날수 (로스팅 당일 = 0). 로스팅일이 없으면 null */
export function daysSinceRoast(roastDate, today = new Date()) {
  const d = asDate(roastDate);
  if (!d) return null;
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((b - a) / 86_400_000);
}

export function formatDate(v) {
  const d = asDate(v);
  return d ? toDateInput(d).replaceAll('-', '.') : '';
}

export function formatPrice(price) {
  return price == null ? '' : `${Math.round(price).toLocaleString('ko-KR')}원`;
}

/** 100g당 가격 (중량·가격이 모두 있을 때만) */
export function pricePer100g(price, weightG) {
  if (price == null || !weightG) return null;
  return Math.round((price / weightG) * 100);
}

/** 목록 한 줄 요약: "에티오피아 · 내추럴 · 미디엄" */
export function beanSummary(bean) {
  const origin = bean.origin?.country === '블렌드' || !bean.origin?.region
    ? bean.origin?.country
    : `${bean.origin.country} ${bean.origin.region}`;
  return [origin, processLabel(bean.process), bean.roast].filter(Boolean).join(' · ');
}

/** 저장된 원두 문서 → 원두 등록 폼 값 (수정 화면용) */
export function beanToFormValues(bean) {
  const isBlend = bean.origin?.country === '블렌드' || !!bean.blend?.length;
  const process = bean.process == null ? UNKNOWN_PROCESS : bean.process;
  const d = (v) => (asDate(v) ? toDateInput(asDate(v)) : '');
  return {
    brand: bean.brand ?? '',
    name: bean.name ?? '',
    isBlend,
    country: isBlend ? '' : bean.origin?.country ?? '',
    region: isBlend ? '' : bean.origin?.region ?? '',
    originRaw: bean.originRaw ?? '',
    farm: bean.farm ?? '',
    variety: bean.variety ?? '',
    process: isBlend && bean.blend?.length ? '' : process,
    processRaw: bean.processRaw ?? '',
    roast: bean.roast ?? '',
    roastDate: d(bean.roastDate),
    cupNotes: bean.cupNotes ?? [],
    description: bean.description ?? '',
    blend: (bean.blend ?? []).map((b) => ({ ...b, process: b.process == null ? UNKNOWN_PROCESS : b.process })),
    weightG: bean.weightG ?? '',
    price: bean.price ?? '',
    shop: bean.shop ?? '',
    purchaseDate: d(bean.purchaseDate),
  };
}

/** 수정할 때 덮어쓰지 않는 필드 (상태·총평 등은 원두 정보 수정과 별개) */
export const EDIT_PRESERVED_FIELDS = ['status', 'finishedAt', 'reviewPromptShown', 'review', 'baseBrews', 'createdAt'];

export function editableFields(beanDoc) {
  const out = { ...beanDoc };
  for (const k of EDIT_PRESERVED_FIELDS) delete out[k];
  return out;
}

/** 짧은 날짜: 올해면 "10.05", 다른 해면 "25.12.20" */
export function formatShortDate(v, today = new Date()) {
  const d = asDate(v);
  if (!d) return '';
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  return d.getFullYear() === today.getFullYear() ? md : `${String(d.getFullYear()).slice(2)}.${md}`;
}

/** 마신 기간: "10.01 ~ 10.20" (다 마신 날이 없으면 구매일만) */
export function drinkPeriod(bean, today = new Date()) {
  const from = formatShortDate(bean.purchaseDate, today);
  const to = formatShortDate(bean.finishedAt, today);
  return to ? `${from} ~ ${to}` : `${from} 구매`;
}

/**
 * "다시 살래요"(👍) 했던 원두: 같은 원두(brand+name)는 가장 최근 것 하나만, 최근 구매순.
 * 지금 마시는 중인 같은 원두가 있으면 이미 다시 산 것이라 뺀다.
 */
export function repurchaseCandidates(beans) {
  const active = beans.filter((b) => b.status !== 'finished');
  const picked = [];
  for (const b of sortByRecentPurchase(beans)) {
    if (b.status !== 'finished' || b.review?.repurchase !== 'yes') continue;
    if (picked.some((p) => isSameBean(p, b)) || active.some((a) => isSameBean(a, b))) continue;
    picked.push(b);
  }
  return picked;
}

/** 다시 구매: 지난 원두 → 새 등록 폼 값. 구매일은 오늘, 로스팅일은 새 봉투마다 다르니 비운다 */
export function repurchaseFormValues(bean, today = new Date()) {
  return { ...beanToFormValues(bean), purchaseDate: toDateInput(today), roastDate: '' };
}
