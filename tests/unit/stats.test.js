import { describe, expect, it } from 'vitest';
import {
  byBrand, byOrigin, byShop, cupNoteMatch, filterByPeriod, isBlendBean, missingValues, monthlySpend,
  processDistribution, ratingByOrigin, ratingByProcess, ratingByRoast, repurchaseShares, roastDistribution,
  sampleLevel, summary, tasteCompare, topWithOthers,
} from '../../src/stats/stats.js';

const today = new Date(2026, 9, 5); // 2026-10-05
const d = (s) => new Date(`${s}T00:00:00`);
const review = (rating, repurchase, tasting = [3, 3, 3, 3, 3], feltNotes = []) => ({
  rating, repurchase, feltNotes,
  tasting: { acidity: tasting[0], sweetness: tasting[1], body: tasting[2], bitterness: tasting[3], aftertaste: tasting[4] },
});

// 예시 원두: 한 나라 블렌드(미드센추리), 여러 나라 블렌드(노 서프라이즈), 싱글 오리진들
const midCentury = { id: 'mc', brand: 'Identity Coffee Lab', origin: { country: '에티오피아' }, process: '내추럴', roast: '미디엄', blend: [{ country: '에티오피아', ratio: 80 }, { country: '에티오피아', ratio: 20 }], weightG: 500, price: 24000, shop: '스마트스토어', purchaseDate: d('2026-09-09'), cupNotes: ['Apricot', 'Grape'], review: review(5, 'yes', [3, 4, 3, 2, 4], ['Apricot', 'Grape', '꿀']) };
const noSurprise = { id: 'ns', brand: 'Coffee Libre', origin: { country: '블렌드' }, process: null, roast: '미디엄', blend: [{ country: '인도', ratio: 40 }, { country: '온두라스', ratio: 40 }, { country: '에티오피아', ratio: 20 }], weightG: 200, price: 13000, shop: '마켓컬리', purchaseDate: d('2026-10-03'), cupNotes: [], review: review(4, 'yes', [2, 4, 4, 2, 3], ['다크초콜릿']) };
const kenya = { id: 'ke', brand: 'Some Roasters', origin: { country: '케냐' }, process: '워시드', roast: '라이트', blend: null, weightG: 200, price: 18000, shop: '스마트스토어', purchaseDate: d('2026-06-10'), cupNotes: ['Blackcurrant'], review: review(3, 'maybe', [4, 2, 2, 3, 2], ['Blackcurrant', '토마토']) };
const guji = { id: 'gu', brand: 'Identity Coffee Lab', origin: { country: '에티오피아' }, process: '내추럴', roast: '미디엄라이트', blend: null, weightG: 200, price: 17000, shop: null, purchaseDate: d('2025-12-20'), cupNotes: ['Peach'], review: review(4, 'yes', [3, 5, 3, 1, 4], ['Peach']) };
const guatemala = { id: 'gt', brand: '테라로사', origin: { country: '과테말라' }, process: null, roast: '미디엄', blend: null, weightG: null, price: null, shop: '매장', purchaseDate: d('2026-08-01'), cupNotes: [], review: null };
const all = [midCentury, noSurprise, kenya, guji, guatemala];

describe('기간 (구매일 기준)', () => {
  it('전체 / 올해 / 최근 6개월', () => {
    expect(filterByPeriod(all, 'all', today)).toHaveLength(5);
    expect(filterByPeriod(all, 'year', today).map((b) => b.id)).toEqual(['mc', 'ns', 'ke', 'gt']);
    expect(filterByPeriod(all, '6m', today).map((b) => b.id)).toEqual(['mc', 'ns', 'ke', 'gt']); // 2026-04-05 이후
    expect(filterByPeriod([guji], '6m', today)).toEqual([]);
  });
});

describe('구매 통계', () => {
  it('요약: 가격·중량이 있는 원두로만 지출·100g당 계산, 평점은 총평 있는 원두', () => {
    expect(summary(all)).toEqual({ count: 5, spend: 72000, per100g: 6545, avgRating: 4, reviewedCount: 4 });
    expect(missingValues(all).map((b) => b.id)).toEqual(['gt']);
  });

  it('월별 지출: 기간 안의 달을 빠짐없이', () => {
    const m = monthlySpend(filterByPeriod(all, '6m', today), '6m', today);
    expect(m.map((x) => [x.label, x.spend])).toEqual([['5월', 0], ['6월', 18000], ['7월', 0], ['8월', 0], ['9월', 24000], ['10월', 13000]]);
    expect(monthlySpend(all, 'all', today)).toHaveLength(11); // 2025-12 ~ 2026-10
  });

  it('원산지: 한 나라 블렌드는 그 나라, 여러 나라 블렌드는 "블렌드"', () => {
    const rows = Object.fromEntries(byOrigin(all).map((r) => [r.key, [r.count, r.weightG, r.spend]]));
    expect(rows).toEqual({ 에티오피아: [2, 700, 41000], 블렌드: [1, 200, 13000], 케냐: [1, 200, 18000], 과테말라: [1, 0, 0] });
  });

  it('브랜드·구매처, 상위 5개 + 기타', () => {
    expect(byBrand(all).find((r) => r.key === 'Identity Coffee Lab')).toMatchObject({ count: 2, spend: 41000 });
    expect(byShop(all).map((r) => r.key)).toContain('구매처 미입력');
    const many = Array.from({ length: 8 }, (_, i) => ({ key: `b${i}`, count: 1, weightG: 0, spend: (8 - i) * 1000 }));
    const top = topWithOthers(many, 5);
    expect(top.map((r) => r.key)).toEqual(['b0', 'b1', 'b2', 'b3', 'b4', '기타 3곳']);
    expect(top.at(-1).spend).toBe(6000);
    expect(topWithOthers(many.slice(0, 6), 5)).toHaveLength(6); // 하나만 남으면 묶지 않는다
  });

  it('로스팅·가공방식 분포: 블렌드(한 나라 블렌드 포함) 제외, 미상은 따로, 원두 목록 포함', () => {
    expect(isBlendBean(midCentury)).toBe(true);
    const roast = roastDistribution(all);
    expect(roast.total).toBe(3);
    expect(roast.rows.map((r) => [r.key, r.beans.map((b) => b.id)])).toEqual([
      ['라이트', ['ke']], ['미디엄라이트', ['gu']], ['미디엄', ['gt']], ['미디엄다크', []], ['다크', []],
    ]);
    const proc = processDistribution(all);
    expect(proc.rows.map((r) => [r.key, r.beans.length])).toEqual([['워시드', 1], ['내추럴', 1], ['미상', 1]]);
  });
});

describe('취향 분석 (총평 기준)', () => {
  it('표본 수 표시 기준', () => {
    expect([1, 2, 3, 4, 5].map(sampleLevel)).toEqual(['hidden', 'hidden', 'ref', 'ref', 'ok']);
  });

  it('원산지별 평균 평점 (블렌드 규칙 동일), 가공방식·로스팅은 블렌드 제외', () => {
    expect(ratingByOrigin(all).find((r) => r.key === '에티오피아')).toMatchObject({ avg: 4.5, n: 2, level: 'hidden' });
    expect(ratingByProcess(all).map((r) => r.key).sort()).toEqual(['내추럴', '워시드']); // 미드센추리 내추럴 제외
    expect(ratingByRoast(all).map((r) => r.key)).toEqual(['라이트', '미디엄라이트']); // 라이트→다크 순서
  });

  it('재구매 의사: 전체 + 브랜드별', () => {
    const r = repurchaseShares(all);
    expect(r.overall).toMatchObject({ n: 4, counts: { yes: 3, maybe: 1, no: 0 }, yesRate: 0.75, level: 'ref' });
    expect(r.brands[0]).toMatchObject({ key: 'Identity Coffee Lab', n: 2, yesRate: 1 });
  });

  it('맛 프로필: 좋았던(★4 이상) vs 아쉬웠던(★3 이하), 겹치지 않는다', () => {
    const t = tasteCompare(all);
    expect(t.good.n).toBe(3);
    expect(t.meh.n).toBe(1);
    expect(t.good.means.sweetness).toBeCloseTo((4 + 4 + 5) / 3);
    expect(t.meh.means.acidity).toBe(4);
    expect(t.meh.level).toBe('hidden');
  });

  it('컵노트 일치율: 느낀 향미 중 라벨에 있던 비율, 계산할 수 없는 원두는 뺀다', () => {
    const rows = Object.fromEntries(cupNoteMatch(all).map((r) => [r.key, [r.rate, r.n]]));
    // Identity: 미드센추리 3개 중 2개 + 구지 1개 중 1개 = 3/4
    expect(rows['Identity Coffee Lab']).toEqual([0.75, 2]);
    expect(rows['Some Roasters']).toEqual([0.5, 1]);
    expect(rows['Coffee Libre']).toBeUndefined(); // 라벨 컵노트 없음
  });
});
