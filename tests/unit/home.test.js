import { describe, expect, it } from 'vitest';
import { nextTimeMemos, purchaseCycle, relativeDay, todaysBrew } from '../../src/beans/home.js';

const d = (s) => new Date(`${s}T00:00:00`);
const today = new Date(2026, 9, 14, 21, 0); // 2026-10-14 저녁

describe('오늘의 한 잔', () => {
  const beans = [
    { id: 'ns', status: 'active', baseBrews: { '드립:칼리타 102': 'b2' } },
    { id: 'mc', status: 'active' },
    { id: 'old', status: 'finished' },
  ];
  const brews = [
    { id: 'b1', beanId: 'ns', createdAt: d('2026-10-10') },
    { id: 'b2', beanId: 'ns', createdAt: d('2026-10-13') },
    { id: 'b3', beanId: 'old', createdAt: d('2026-10-14') }, // 다 마신 원두는 제외
  ];

  it('마시는 중인 원두로 가장 최근에 저장한 레시피', () => {
    const t = todaysBrew(beans, brews);
    expect(t.brew.id).toBe('b2');
    expect(t.bean.id).toBe('ns');
    expect(t.isBase).toBe(true);
  });

  it('저장한 레시피가 없으면 null', () => {
    expect(todaysBrew(beans, [])).toBeNull();
  });

  it('오늘 / 어제 / N일 전', () => {
    expect(relativeDay(d('2026-10-14'), today)).toBe('오늘');
    expect(relativeDay(d('2026-10-13'), today)).toBe('어제');
    expect(relativeDay(d('2026-10-10'), today)).toBe('4일 전');
  });
});

describe('구매 주기', () => {
  const bean = (date) => ({ purchaseDate: d(date) });

  it('서로 다른 구매일 간격의 평균으로 다음 구매일을 예상', () => {
    const c = purchaseCycle([bean('2026-08-31'), bean('2026-09-15'), bean('2026-10-01'), bean('2026-10-01')], today);
    // 간격 15일, 16일 → 평균 16일(반올림), 같은 날 두 봉은 한 번의 구매
    expect(c).toMatchObject({ enough: true, purchases: 3, avgDays: 16, sinceLast: 13, daysLeft: 3, alert: true });
    expect(c.next).toEqual(d('2026-10-17'));
    expect(c.progress).toBeCloseTo(13 / 16);
  });

  it('예상일까지 3일보다 많이 남으면 강조하지 않는다', () => {
    const c = purchaseCycle([bean('2026-08-31'), bean('2026-09-15'), bean('2026-10-10')], today);
    expect(c.daysLeft).toBeGreaterThan(3);
    expect(c.alert).toBe(false);
  });

  it('예상일이 지나면 남은 날이 음수, 진행 막대는 100%에서 멈춘다', () => {
    const c = purchaseCycle([bean('2026-08-01'), bean('2026-08-11'), bean('2026-08-21')], today);
    expect(c.daysLeft).toBeLessThan(0);
    expect(c.progress).toBe(1);
  });

  it('구매일이 3번 미만이면 계산하지 않는다', () => {
    expect(purchaseCycle([bean('2026-09-15'), bean('2026-10-01')], today)).toEqual({ enough: false, purchases: 2 });
  });
});

describe('다음엔 이렇게 메모', () => {
  it('최근 구매순, 같은 원두는 하나, 빈 메모는 빼고 2개까지', () => {
    const beans = [
      { brand: 'A', name: 'x', purchaseDate: d('2026-09-01'), review: { nextTime: '오래된 메모' } },
      { brand: 'A', name: 'x', purchaseDate: d('2026-10-01'), review: { nextTime: '200g으로 사기' } },
      { brand: 'B', name: 'y', purchaseDate: d('2026-09-20'), review: { nextTime: '  ' } },
      { brand: 'C', name: 'z', purchaseDate: d('2026-08-01'), review: { nextTime: '칼리타로 진하게' } },
      { brand: 'D', name: 'w', purchaseDate: d('2026-07-01'), review: { nextTime: '세 번째' } },
    ];
    expect(nextTimeMemos(beans).map((m) => m.memo)).toEqual(['200g으로 사기', '칼리타로 진하게']);
  });
});
