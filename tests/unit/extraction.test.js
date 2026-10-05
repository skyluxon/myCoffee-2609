import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  extractionToFormValues,
  filledFieldCount,
  normalizeExtraction,
  suggestRoastDate,
} from '../../src/beans/extraction.js';
import { buildBeanDoc, validateBean } from '../../src/beans/bean.js';

const load = (name) => JSON.parse(readFileSync(`docs/bean-extraction/${name}`, 'utf8'));
const full = load('expected-mid-century-full.json');
const front = load('expected-mid-century-front.json');
const notCoffee = load('results/test3-gemini-3.8-flash.json');

describe('응답 검증', () => {
  it('기대 결과는 그대로 통과한다', () => {
    for (const x of [full, front, notCoffee]) {
      const r = normalizeExtraction(JSON.stringify(x));
      expect(r.ok).toBe(true);
      expect(r.data).toEqual(x);
    }
  });

  it('JSON이 아니거나 필수 필드가 빠지면 실패', () => {
    expect(normalizeExtraction('```json {}')).toEqual({ ok: false, reason: 'parse' });
    expect(normalizeExtraction('[]').ok).toBe(false);
    const { brand, ...noBrand } = full;
    expect(normalizeExtraction(noBrand)).toMatchObject({ ok: false, reason: 'shape', missing: ['brand'] });
    expect(normalizeExtraction({ ...full, isCoffeeBean: 'yes' }).ok).toBe(false);
  });

  it('목록 밖 값은 비우고 확인 대상으로 표시', () => {
    const r = normalizeExtraction({ ...front, roast: '시티', process: 'Washed' });
    expect(r.data.roast).toBeNull();
    expect(r.data.process).toBeNull();
    expect(r.data.uncertainFields).toEqual(expect.arrayContaining(['roast', 'process']));
  });

  it('블렌드 비율 합계가 100이 아니거나 비율이 없으면 blend를 확인 대상으로', () => {
    const bad = { ...full, blend: full.blend.map((b, i) => (i === 2 ? { ...b, ratio: 10 } : b)) };
    expect(normalizeExtraction(bad).data.uncertainFields).toContain('blend');
    const noRatio = { ...full, blend: full.blend.map((b) => ({ ...b, ratio: null })) };
    expect(normalizeExtraction(noRatio).data.uncertainFields).toContain('blend');
    expect(normalizeExtraction(full).data.uncertainFields).toEqual([]);
  });

  it('형식이 틀린 로스팅일은 비우고 확인 대상으로', () => {
    const r = normalizeExtraction({ ...front, roastDate: '2026-13-40' });
    expect(r.data.roastDate).toBeNull();
    expect(r.data.uncertainFields).toContain('roastDate');
  });

  it('공백·빈 문자열은 null, 컵노트 중복 제거, 음수 가격은 null', () => {
    const r = normalizeExtraction({ ...front, farm: '  ', cupNotes: ['Apricot', ' Apricot ', ''], price: -1 });
    expect(r.data.farm).toBeNull();
    expect(r.data.cupNotes).toEqual(['Apricot']);
    expect(r.data.price).toBeNull();
  });
});

describe('로스팅일 연도 제안', () => {
  const today = new Date(2026, 9, 2); // 2026-10-02

  it('월·일만 있으면 오늘 이전 가장 가까운 날짜', () => {
    expect(suggestRoastDate('9/7 로스팅', today)).toBe('2026-09-07');
    expect(suggestRoastDate('9월 7일', today)).toBe('2026-09-07');
    expect(suggestRoastDate('10.02', today)).toBe('2026-10-02');
    expect(suggestRoastDate('12/20', today)).toBe('2025-12-20'); // 아직 안 온 날짜면 작년
  });

  it('연도가 있으면 그 날짜', () => {
    expect(suggestRoastDate('26.09.07', today)).toBe('2026-09-07');
    expect(suggestRoastDate('제조일 2026.09.08', today)).toBe('2026-09-08');
  });

  it('날짜가 아니거나 미래면 null', () => {
    expect(suggestRoastDate(null, today)).toBeNull();
    expect(suggestRoastDate('로스팅', today)).toBeNull();
    expect(suggestRoastDate('2/30', today)).toBeNull();
    expect(suggestRoastDate('27.01.01', today)).toBeNull();
  });
});

describe('폼 값 변환', () => {
  it('테스트 1(미드센추리 전체) → 저장하면 에티오피아·내추럴 블렌드', () => {
    const values = { ...extractionToFormValues(normalizeExtraction(full).data), purchaseDate: '2026-10-02', shop: '', country: '', region: '', price: '24000' };
    expect(validateBean(values)).toEqual({ errors: [], warnings: [] });
    const doc = buildBeanDoc(values);
    expect(doc.origin).toEqual({ country: '에티오피아', region: null });
    expect(doc.process).toBe('내추럴');
    expect(doc.roast).toBe('미디엄');
    expect(doc.blend).toHaveLength(3);
    expect(doc.weightG).toBe(500);
  });

  it('테스트 2(앞면만) → 대표 가공방식은 미상, 로스팅은 사용자가 골라야 저장된다', () => {
    const values = { ...extractionToFormValues(normalizeExtraction(front).data), purchaseDate: '2026-10-02', shop: '', country: '', region: '', price: '24000' };
    expect(values.roast).toBe('');
    expect(values.blend).toEqual([]);
    expect(values.process).toBe('미상');
    expect(validateBean(values).errors.map((e) => e.field)).toEqual(['roast']);
    expect(buildBeanDoc({ ...values, roast: '미디엄' })).toMatchObject({ origin: { country: '블렌드', region: null }, process: null });
  });

  it('가공방식 없는 구성표(노 서프라이즈) → 구성별 미상, 대표값도 미상', () => {
    const x = normalizeExtraction({
      ...front,
      brand: '커피리브레', name: '노 서프라이즈', originRaw: null, roast: '미디엄', cupNotes: [], description: null,
      blend: [
        { country: '인도', region: null, grade: null, process: null, processRaw: null, ratio: 40 },
        { country: '온두라스', region: null, grade: null, process: null, processRaw: null, ratio: 40 },
        { country: '에티오피아', region: null, grade: null, process: null, processRaw: null, ratio: 20 },
      ],
    }).data;
    const values = { ...extractionToFormValues(x), purchaseDate: '2026-10-03', shop: '', country: '', region: '', price: '13000', weightG: '200' };
    expect(values.blend.map((b) => b.process)).toEqual(['미상', '미상', '미상']);
    expect(validateBean(values).errors).toEqual([]);
    const doc = buildBeanDoc(values);
    expect(doc.origin).toEqual({ country: '블렌드', region: null });
    expect(doc.process).toBeNull();
    expect(doc.blend.map((b) => b.process)).toEqual([null, null, null]);
  });

  it('싱글 오리진인데 가공방식이 없으면 미상', () => {
    const x = normalizeExtraction({ ...front, isBlend: false, origin: { country: '케냐', region: null } }).data;
    expect(extractionToFormValues(x).process).toBe('미상');
  });

  it('채워진 항목 수', () => {
    expect(filledFieldCount(normalizeExtraction(notCoffee).data)).toBe(0);
    expect(filledFieldCount(normalizeExtraction(front).data)).toBe(6); // brand, name, originRaw, description, weightG, cupNotes
  });
});
