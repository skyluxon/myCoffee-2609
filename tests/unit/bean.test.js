import { describe, expect, it } from 'vitest';
import {
  blendRatioSum,
  buildBeanDoc,
  isBlendRatioOk,
  isSameBean,
  parseDateInput,
  representativeOrigin,
  representativeProcess,
  suggestExistingBrand,
  toDateInput,
  validateBean,
} from '../../src/beans/bean.js';

// 기준 원두: Identity Coffee Lab No.2 Mid-century (docs/bean-extraction/expected-mid-century-full.json)
const midCenturyBlend = [
  { country: '에티오피아', region: '예가체프 아리차', grade: 'G1', process: '내추럴', processRaw: '내추럴', ratio: 40 },
  { country: '에티오피아', region: '케라모 산타와네', grade: 'G1', process: '내추럴', processRaw: '내추럴', ratio: 40 },
  { country: '에티오피아', region: '젤라나 아바야', grade: null, process: '무산소 발효', processRaw: '4일 무산소 내추럴', ratio: 20 },
];

const midCentury = {
  brand: 'Identity Coffee Lab',
  name: 'No.2 Mid-century',
  isBlend: true,
  country: '',
  region: '',
  originRaw: 'Blend coffee',
  farm: '',
  variety: '',
  process: '',
  processRaw: '',
  roast: '미디엄',
  roastDate: '',
  cupNotes: ['Apricot', 'Raspberry', 'Grape', 'Clean'],
  description: '잘 익은 과일들이 연상되는 새콤달콤한 플레이버',
  blend: midCenturyBlend,
  weightG: '500',
  price: '24000',
  shop: '',
  purchaseDate: '2026-10-02',
};

const singleOrigin = {
  ...midCentury,
  brand: 'Some Roasters',
  name: 'Ethiopia Yirgacheffe',
  isBlend: false,
  country: '에티오피아',
  region: ' 예가체프 ',
  originRaw: 'Ethiopia Yirgacheffe',
  process: '워시드',
  processRaw: 'Washed',
  blend: [],
};

describe('블렌드 대표값 규칙', () => {
  it('미드센추리: 에티오피아 내추럴 40+40 + 무산소 20 → 에티오피아, 내추럴', () => {
    expect(representativeOrigin(midCenturyBlend)).toBe('에티오피아');
    expect(representativeProcess(midCenturyBlend)).toBe('내추럴');
  });

  it('여러 나라가 섞이면 원산지는 블렌드', () => {
    const blend = [
      { country: '브라질', process: '내추럴', ratio: 60 },
      { country: '콜롬비아', process: '워시드', ratio: 40 },
    ];
    expect(representativeOrigin(blend)).toBe('블렌드');
    expect(representativeProcess(blend)).toBe('내추럴');
  });

  it('가공방식은 행 수가 아니라 비율 합계로 정한다', () => {
    const blend = [
      { country: '브라질', process: '내추럴', ratio: 20 },
      { country: '브라질', process: '내추럴', ratio: 20 },
      { country: '브라질', process: '워시드', ratio: 60 },
    ];
    expect(representativeProcess(blend)).toBe('워시드');
  });

  it('동률이면 구성표에 먼저 나온 가공방식', () => {
    const blend = [
      { country: '케냐', process: '워시드', ratio: 50 },
      { country: '케냐', process: '내추럴', ratio: 50 },
    ];
    expect(representativeProcess(blend)).toBe('워시드');
  });

  it('미상(null)도 하나의 값으로 합산: 미상이 가장 크면 대표값도 미상', () => {
    const noSurprise = [
      { country: '인도', process: null, ratio: 40 },
      { country: '온두라스', process: null, ratio: 40 },
      { country: '에티오피아', process: null, ratio: 20 },
    ];
    expect(representativeOrigin(noSurprise)).toBe('블렌드');
    expect(representativeProcess(noSurprise)).toBeNull();
    // 폼 값 "미상"도 같은 뜻
    expect(representativeProcess(noSurprise.map((b) => ({ ...b, process: '미상' })))).toBeNull();
    // 알려진 가공방식이 더 크면 그 값
    expect(representativeProcess([
      { country: '브라질', process: '내추럴', ratio: 60 },
      { country: '인도', process: null, ratio: 40 },
    ])).toBe('내추럴');
    expect(representativeProcess([
      { country: '브라질', process: '내추럴', ratio: 30 },
      { country: '인도', process: '미상', ratio: 70 },
    ])).toBeNull();
  });

  it('구성표가 없으면 원산지는 블렌드, 가공방식은 계산하지 않음', () => {
    expect(representativeOrigin(null)).toBe('블렌드');
    expect(representativeProcess([])).toBeNull();
  });
});

describe('블렌드 비율', () => {
  it('합계 계산과 100 여부', () => {
    expect(blendRatioSum(midCenturyBlend)).toBe(100);
    expect(isBlendRatioOk(midCenturyBlend)).toBe(true);
    expect(isBlendRatioOk([{ ratio: 60 }, { ratio: 30 }])).toBe(false);
    expect(isBlendRatioOk([{ ratio: 33.33 }, { ratio: 33.33 }, { ratio: 33.34 }])).toBe(true);
  });
});

describe('브랜드 표기', () => {
  const existing = ['Identity Coffee Lab', '프릳츠'];

  it('대소문자·공백만 다르면 기존 표기를 제안', () => {
    expect(suggestExistingBrand('identity coffeelab', existing)).toBe('Identity Coffee Lab');
    expect(suggestExistingBrand('IDENTITY  COFFEE LAB', existing)).toBe('Identity Coffee Lab');
  });

  it('완전히 같거나 다른 브랜드면 제안하지 않음', () => {
    expect(suggestExistingBrand('Identity Coffee Lab', existing)).toBeNull();
    expect(suggestExistingBrand(' Identity Coffee Lab ', existing)).toBeNull();
    expect(suggestExistingBrand('Identity Coffee', existing)).toBeNull();
    expect(suggestExistingBrand('', existing)).toBeNull();
  });

  it('같은 원두 판단은 brand + name, 대소문자·공백 무시', () => {
    expect(isSameBean(midCentury, { brand: 'identity coffee lab', name: 'No.2 Mid-Century' })).toBe(true);
    expect(isSameBean(midCentury, { brand: 'Identity Coffee Lab', name: 'No.1' })).toBe(false);
  });
});

describe('날짜', () => {
  it('YYYY-MM-DD ↔ Date (로컬 자정)', () => {
    const d = parseDateInput('2026-09-07');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 8, 7, 0]);
    expect(toDateInput(d)).toBe('2026-09-07');
  });

  it('잘못된 날짜는 null', () => {
    expect(parseDateInput('')).toBeNull();
    expect(parseDateInput('2026-02-30')).toBeNull();
    expect(parseDateInput('26.09.07')).toBeNull();
  });
});

describe('검증', () => {
  it('미드센추리와 싱글 오리진 예시는 통과', () => {
    expect(validateBean(midCentury)).toEqual({ errors: [], warnings: [] });
    expect(validateBean(singleOrigin)).toEqual({ errors: [], warnings: [] });
  });

  it('필수값이 없으면 오류 (중량·가격 포함)', () => {
    const { errors } = validateBean({ ...singleOrigin, brand: ' ', name: '', country: '', process: '', roast: '', purchaseDate: '', weightG: '', price: ' ' });
    expect(errors.map((e) => e.field)).toEqual(['brand', 'name', 'country', 'process', 'roast', 'purchaseDate', 'weightG', 'price']);
    expect(errors.find((e) => e.field === 'price').message).toBe('가격을 입력해 주세요.');
  });

  it('가격 0원(선물 등)은 허용', () => {
    expect(validateBean({ ...singleOrigin, price: '0' }).errors).toEqual([]);
  });

  it('싱글 오리진에서 원산지로 "블렌드"는 고를 수 없다', () => {
    const { errors } = validateBean({ ...singleOrigin, country: '블렌드' });
    expect(errors.map((e) => e.field)).toEqual(['country']);
  });

  it('구성표 없는 블렌드는 대표 가공방식이 필요 (미상도 가능)', () => {
    const { errors } = validateBean({ ...midCentury, blend: [] });
    expect(errors.map((e) => e.field)).toEqual(['process']);
    expect(validateBean({ ...midCentury, blend: [], process: '내추럴' }).errors).toEqual([]);
    expect(validateBean({ ...midCentury, blend: [], process: '미상' }).errors).toEqual([]);
  });

  it('싱글 오리진도 가공방식 미상으로 저장할 수 있다', () => {
    expect(validateBean({ ...singleOrigin, process: '미상' }).errors).toEqual([]);
    expect(buildBeanDoc({ ...singleOrigin, process: '미상' }).process).toBeNull();
    expect(validateBean({ ...singleOrigin, process: '모름' }).errors.map((e) => e.field)).toEqual(['process']);
  });

  it('구성 행의 원산지·가공방식·비율이 비면 오류, 완전히 빈 행은 무시', () => {
    const blend = [
      { country: '에티오피아', region: '', grade: '', process: '', processRaw: '', ratio: '' },
      { country: '', region: '', grade: '', process: '', processRaw: '', ratio: '' },
    ];
    const { errors } = validateBean({ ...midCentury, blend });
    expect(errors.map((e) => e.field)).toEqual(['blend.0.process', 'blend.0.ratio']);
  });

  it('비율 합계가 100이 아니면 저장은 되지만 경고', () => {
    const blend = midCenturyBlend.map((b, i) => (i === 2 ? { ...b, ratio: 10 } : b));
    const { errors, warnings } = validateBean({ ...midCentury, blend });
    expect(errors).toEqual([]);
    expect(warnings.map((w) => w.field)).toEqual(['blend']);
  });

  it('중량·가격은 숫자여야 한다', () => {
    const { errors } = validateBean({ ...singleOrigin, weightG: '0', price: '-1' });
    expect(errors.map((e) => e.field)).toEqual(['weightG', 'price']);
  });
});

describe('저장용 문서 만들기', () => {
  it('미드센추리: 대표값 계산, 숫자 변환, 빈 값은 null', () => {
    const doc = buildBeanDoc(midCentury);
    expect(doc).toMatchObject({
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
      weightG: 500,
      price: 24000,
      shop: null,
      status: 'active',
      reviewPromptShown: false,
      review: null,
    });
    expect(doc.blend).toHaveLength(3);
    expect(doc.blend[2]).toEqual({
      country: '에티오피아', region: '젤라나 아바야', grade: null,
      process: '무산소 발효', processRaw: '4일 무산소 내추럴', ratio: 20,
    });
    expect(toDateInput(doc.purchaseDate)).toBe('2026-10-02');
  });

  it('싱글 오리진: 입력한 원산지·가공방식 그대로, blend는 null', () => {
    const doc = buildBeanDoc({ ...singleOrigin, roastDate: '2026-09-20', price: '18000' });
    expect(doc.origin).toEqual({ country: '에티오피아', region: '예가체프' });
    expect(doc.process).toBe('워시드');
    expect(doc.processRaw).toBe('Washed');
    expect(doc.blend).toBeNull();
    expect(doc.price).toBe(18000);
    expect(toDateInput(doc.roastDate)).toBe('2026-09-20');
  });

  it('구성표 없는 블렌드: 원산지 블렌드 + 사용자가 고른 가공방식', () => {
    const doc = buildBeanDoc({ ...midCentury, blend: [], process: '워시드' });
    expect(doc.origin).toEqual({ country: '블렌드', region: null });
    expect(doc.process).toBe('워시드');
    expect(doc.blend).toBeNull();
  });

  it('컵노트는 공백 정리·중복 제거', () => {
    const doc = buildBeanDoc({ ...singleOrigin, cupNotes: [' Apricot', 'Apricot', '', 'Grape '] });
    expect(doc.cupNotes).toEqual(['Apricot', 'Grape']);
  });
});
