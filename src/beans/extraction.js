// AI 추출 응답 검증·정리, 폼 값 변환, 로스팅일 연도 제안 (순수 함수)
import { COUNTRIES, PROCESSES, ROASTS, UNKNOWN_PROCESS } from '../constants/options.js';
import { BEAN_FIELDS } from '../ai/bean-schema.js';
import { isBlendRatioOk, parseDateInput, toDateInput } from './bean.js';

const EXTRACT_COUNTRIES = COUNTRIES.filter((c) => c !== '블렌드');

const str = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pick = (v, list) => (list.includes(v) ? v : null);

/**
 * AI 응답(JSON 문자열 또는 객체)을 검증하고 정리한다.
 * - 형식이 틀리면 { ok: false, reason }
 * - 맞으면 { ok: true, data } — data.uncertainFields는 앱 검사 결과까지 합친 목록
 */
export function normalizeExtraction(input) {
  let raw = input;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return { ok: false, reason: 'parse' };
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, reason: 'shape' };
  const missing = BEAN_FIELDS.filter((k) => !(k in raw));
  if (missing.length || typeof raw.isCoffeeBean !== 'boolean') return { ok: false, reason: 'shape', missing };

  const uncertain = new Set(Array.isArray(raw.uncertainFields) ? raw.uncertainFields.filter((f) => typeof f === 'string') : []);
  const enumOrFlag = (v, list, field) => {
    if (v == null) return null;
    const ok = pick(v, list);
    if (!ok) uncertain.add(field); // 목록 밖 값이 오면 비우고 확인 대상으로
    return ok;
  };

  const origin = raw.origin && typeof raw.origin === 'object'
    ? { country: enumOrFlag(raw.origin.country, EXTRACT_COUNTRIES, 'origin'), region: str(raw.origin.region) }
    : null;

  let blend = Array.isArray(raw.blend) && raw.blend.length
    ? raw.blend
      .filter((b) => b && typeof b === 'object')
      .map((b) => ({
        country: enumOrFlag(b.country, EXTRACT_COUNTRIES, 'blend'),
        region: str(b.region),
        grade: str(b.grade),
        process: enumOrFlag(b.process, PROCESSES, 'blend'),
        processRaw: str(b.processRaw),
        ratio: num(b.ratio),
      }))
    : null;
  if (blend && !blend.length) blend = null;
  if (blend && (blend.some((b) => b.ratio == null) || !isBlendRatioOk(blend))) uncertain.add('blend');

  const roastDate = str(raw.roastDate);
  const validRoastDate = roastDate && parseDateInput(roastDate) ? roastDate : null;
  if (roastDate && !validRoastDate) uncertain.add('roastDate');

  const data = {
    isCoffeeBean: raw.isCoffeeBean,
    brand: str(raw.brand),
    name: str(raw.name),
    isBlend: raw.isBlend === true,
    origin,
    originRaw: str(raw.originRaw),
    farm: str(raw.farm),
    variety: str(raw.variety),
    process: enumOrFlag(raw.process, PROCESSES, 'process'),
    processRaw: str(raw.processRaw),
    roast: enumOrFlag(raw.roast, ROASTS, 'roast'),
    roastRaw: str(raw.roastRaw),
    roastDate: validRoastDate,
    roastDateRaw: str(raw.roastDateRaw),
    cupNotes: [...new Set((Array.isArray(raw.cupNotes) ? raw.cupNotes : []).map(str).filter(Boolean))],
    description: str(raw.description),
    blend,
    weightG: num(raw.weightG) != null && raw.weightG > 0 ? raw.weightG : null,
    price: num(raw.price) != null && raw.price >= 0 ? raw.price : null,
    uncertainFields: [],
  };
  data.uncertainFields = [...uncertain];
  return { ok: true, data };
}

/**
 * 로스팅일 원문에서 날짜를 제안한다. (확인 화면에서 사용자가 눌러야 반영)
 * - 연도가 있으면(26.09.07, 2026-09-07) 그 날짜
 * - 월·일만 있으면(9/7, 9월 7일) 오늘 이전(오늘 포함) 가장 가까운 날짜
 * 날짜를 못 찾거나 미래 날짜면 null
 */
export function suggestRoastDate(raw, today = new Date()) {
  if (!raw) return null;
  const nums = String(raw).match(/\d+/g)?.map(Number) ?? [];
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const make = (y, m, d) => {
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
  };

  let date = null;
  if (nums.length >= 3) {
    // 앞에서부터 연·월·일로 읽을 수 있는 첫 묶음
    for (let i = 0; i + 2 < nums.length && !date; i++) {
      const [y, m, d] = nums.slice(i, i + 3);
      const year = y < 100 ? 2000 + y : y;
      if (year >= 2000 && year <= 2100) date = make(year, m, d);
    }
  }
  if (!date && nums.length >= 2) {
    const [m, d] = nums.slice(-2);
    date = make(base.getFullYear(), m, d);
    if (date && date > base) date = make(base.getFullYear() - 1, m, d);
  }
  if (!date || date > base) return null;
  return toDateInput(date);
}

/** 정리된 추출 결과 → 원두 등록 폼 값 (구매일 등 사진에 없는 값은 건드리지 않는다) */
export function extractionToFormValues(x) {
  return {
    brand: x.brand ?? '',
    name: x.name ?? '',
    isBlend: x.isBlend,
    origin: x.isBlend ? null : x.origin,
    originRaw: x.originRaw ?? '',
    farm: x.farm ?? '',
    variety: x.variety ?? '',
    // 사진에 가공방식이 없으면(null) 미상. 블렌드는 구성표가 없을 때만 대표 가공방식을 폼에서 고른다.
    process: x.isBlend ? (x.blend?.length ? '' : UNKNOWN_PROCESS) : x.process ?? UNKNOWN_PROCESS,
    processRaw: x.processRaw ?? '',
    roast: x.roast ?? '',
    roastDate: x.roastDate ?? '',
    cupNotes: x.cupNotes,
    description: x.description ?? '',
    blend: x.isBlend ? (x.blend ?? []).map((b) => ({ ...b, process: b.process ?? UNKNOWN_PROCESS })) : [],
    weightG: x.weightG ?? '',
    price: x.price ?? '',
  };
}

/** 추출 결과에서 채워진 항목 수 (안내 문구용) */
export function filledFieldCount(x) {
  const keys = ['brand', 'name', 'origin', 'originRaw', 'farm', 'variety', 'process', 'processRaw',
    'roast', 'roastDate', 'description', 'blend', 'weightG', 'price'];
  return keys.filter((k) => x[k] != null).length + (x.cupNotes.length ? 1 : 0);
}
