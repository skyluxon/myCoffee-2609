import { describe, expect, it } from 'vitest';
import {
  beanSummary,
  beanToFormValues,
  daysSinceRoast,
  editableFields,
  formatDate,
  formatPrice,
  pricePer100g,
  sortByRecentPurchase,
  splitByStatus,
  drinkPeriod,
  formatShortDate,
  repurchaseCandidates,
  repurchaseFormValues,
} from '../../src/beans/view-model.js';
import { buildBeanDoc, validateBean } from '../../src/beans/bean.js';

const d = (s) => new Date(`${s}T00:00:00`);
const ts = (s) => ({ toDate: () => d(s) }); // Firestore Timestamp 흉내

const midCentury = {
  brand: 'Identity Coffee Lab',
  name: 'No.2 Mid-century',
  origin: { country: '에티오피아', region: null },
  originRaw: 'Blend coffee',
  farm: null,
  variety: null,
  process: '내추럴',
  processRaw: null,
  roast: '미디엄',
  roastDate: null,
  cupNotes: ['Apricot', 'Raspberry', 'Grape', 'Clean'],
  description: '새콤달콤한 플레이버',
  blend: [
    { country: '에티오피아', region: '예가체프 아리차', grade: 'G1', process: '내추럴', processRaw: '내추럴', ratio: 40 },
    { country: '에티오피아', region: '케라모 산타와네', grade: 'G1', process: '내추럴', processRaw: '내추럴', ratio: 40 },
    { country: '에티오피아', region: '젤라나 아바야', grade: null, process: '무산소 발효', processRaw: '4일 무산소 내추럴', ratio: 20 },
  ],
  weightG: 500,
  price: 24000,
  shop: '스마트스토어',
  purchaseDate: d('2026-10-02'),
  status: 'active',
  reviewPromptShown: false,
  review: null,
};

const noSurprise = {
  ...midCentury,
  brand: '커피리브레',
  name: '노 서프라이즈',
  origin: { country: '블렌드', region: null },
  originRaw: null,
  process: null,
  blend: [
    { country: '인도', region: null, grade: null, process: null, processRaw: null, ratio: 40 },
    { country: '온두라스', region: null, grade: null, process: null, processRaw: null, ratio: 40 },
    { country: '에티오피아', region: null, grade: null, process: null, processRaw: null, ratio: 20 },
  ],
  roastDate: d('2026-09-28'),
};

const kenya = {
  ...midCentury,
  brand: 'Some Roasters',
  name: 'Kenya AA',
  origin: { country: '케냐', region: '니에리' },
  originRaw: null,
  process: '워시드',
  processRaw: 'Washed',
  blend: null,
};

const blendNoTable = { ...midCentury, name: '하우스 블렌드', origin: { country: '블렌드', region: null }, process: null, blend: null };

describe('목록 정렬·분류', () => {
  const beans = [
    { id: 'a', purchaseDate: ts('2026-09-01'), createdAt: ts('2026-09-01'), status: 'finished' },
    { id: 'b', purchaseDate: ts('2026-10-02'), createdAt: ts('2026-10-02') },
    { id: 'c', purchaseDate: d('2026-10-02'), createdAt: d('2026-10-03'), status: 'active' },
    { id: 'd', purchaseDate: ts('2026-09-20'), status: 'active' },
  ];

  it('최근 구매순, 같은 날이면 나중에 등록한 것 먼저', () => {
    expect(sortByRecentPurchase(beans).map((b) => b.id)).toEqual(['c', 'b', 'd', 'a']);
  });

  it('마시는 중(상태 없음 포함) / 다 마심', () => {
    const { active, finished } = splitByStatus(beans);
    expect(active.map((b) => b.id)).toEqual(['c', 'b', 'd']);
    expect(finished.map((b) => b.id)).toEqual(['a']);
  });
});

describe('표시 형식', () => {
  it('로스팅 후 날수 (당일 0일)', () => {
    expect(daysSinceRoast(ts('2026-09-28'), new Date(2026, 9, 3, 21, 0))).toBe(5);
    expect(daysSinceRoast(d('2026-10-03'), new Date(2026, 9, 3, 23, 59))).toBe(0);
    expect(daysSinceRoast(null)).toBeNull();
  });

  it('날짜·가격', () => {
    expect(formatDate(ts('2026-10-02'))).toBe('2026.10.02');
    expect(formatDate(null)).toBe('');
    expect(formatPrice(24000)).toBe('24,000원');
    expect(formatPrice(null)).toBe('');
    expect(pricePer100g(24000, 500)).toBe(4800);
    expect(pricePer100g(24000, null)).toBeNull();
    expect(pricePer100g(null, 500)).toBeNull();
  });

  it('한 줄 요약: 싱글은 지역 포함, 가공방식 미상 표시', () => {
    expect(beanSummary(midCentury)).toBe('에티오피아 · 내추럴 · 미디엄');
    expect(beanSummary(kenya)).toBe('케냐 니에리 · 워시드 · 미디엄');
    expect(beanSummary(noSurprise)).toBe('블렌드 · 미상 · 미디엄');
  });
});

describe('수정 화면: 저장값 → 폼 값 → 다시 저장', () => {
  const content = (bean) => editableFields(bean);

  for (const [label, bean] of [['블렌드 구성표', midCentury], ['가공방식 미상 블렌드', noSurprise], ['싱글 오리진', kenya], ['구성표 없는 블렌드', blendNoTable]]) {
    it(`${label}: 그대로 되돌아온다`, () => {
      const values = beanToFormValues(bean);
      expect(validateBean(values).errors).toEqual([]);
      expect(content(buildBeanDoc(values))).toEqual(content(bean));
    });
  }

  it('미상(null)은 폼에서 "미상"으로 보인다', () => {
    const values = beanToFormValues(noSurprise);
    expect(values.blend.map((b) => b.process)).toEqual(['미상', '미상', '미상']);
    expect(beanToFormValues(blendNoTable).process).toBe('미상');
  });

  it('수정 저장 시 상태·총평은 덮어쓰지 않는다', () => {
    const fields = editableFields(buildBeanDoc(beanToFormValues(kenya)));
    for (const k of ['status', 'review', 'reviewPromptShown', 'createdAt']) expect(fields).not.toHaveProperty(k);
  });
});

describe('다 마심 · 다시 구매', () => {
  const today = new Date(2026, 9, 20);
  const fin = (id, name, purchase, repurchase, extra = {}) => ({ id, brand: 'B', name, status: 'finished', purchaseDate: d(purchase), review: repurchase ? { repurchase, rating: 4 } : null, ...extra });

  it('마신 기간: 다 마신 날이 있으면 기간, 없으면 구매일', () => {
    expect(drinkPeriod({ purchaseDate: d('2026-10-01'), finishedAt: d('2026-10-20') }, today)).toBe('10.01 ~ 10.20');
    expect(drinkPeriod({ purchaseDate: d('2026-10-01'), finishedAt: null }, today)).toBe('10.01 구매');
    expect(formatShortDate(d('2025-12-20'), today)).toBe('25.12.20');
  });

  it('다시 살래요 원두: 같은 원두는 최근 것 하나, 마시는 중인 같은 원두는 제외', () => {
    const beans = [
      fin('a1', '노 서프라이즈', '2026-08-01', 'yes'),
      fin('a2', '노 서프라이즈', '2026-10-01', 'yes'),
      fin('b', 'Kenya', '2026-07-01', 'maybe'),
      fin('c', 'Mid-century', '2026-09-01', 'yes'),
      fin('e', '코스타리카', '2026-06-01', 'yes'),
      { id: 'e2', brand: 'B', name: '코스타리카', status: 'active', purchaseDate: d('2026-10-15') },
    ];
    expect(repurchaseCandidates(beans).map((b) => b.id)).toEqual(['a2', 'c']);
  });

  it('다시 구매 폼: 지난 정보 그대로, 구매일은 오늘, 로스팅일은 비움', () => {
    const v = repurchaseFormValues({ ...noSurprise, price: 13000 }, today);
    expect(v).toMatchObject({ brand: '커피리브레', name: '노 서프라이즈', purchaseDate: '2026-10-20', roastDate: '', price: 13000, isBlend: true });
    expect(v.blend).toHaveLength(3);
  });

  it('수정 저장 시 다 마신 날은 덮어쓰지 않는다', () => {
    expect(editableFields({ finishedAt: d('2026-10-20'), brand: 'x' })).toEqual({ brand: 'x' });
  });
});
