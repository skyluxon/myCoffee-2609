// 원두 정보 추출 응답 스키마. docs/bean-extraction/schema.json과 같은 구조를 Schema 클래스로 옮긴 것.
// enum 값은 src/constants/options.js에서 가져온다. (문서와의 일치는 tests/unit/bean-schema.test.js가 확인)
import { Schema } from 'firebase/ai';
import { COUNTRIES, PROCESSES, ROASTS } from '../constants/options.js';

// 추출 단계에서는 "블렌드"를 원산지로 고르지 않는다. (대표값은 앱이 계산)
const EXTRACT_COUNTRIES = COUNTRIES.filter((c) => c !== '블렌드');

const nullableString = (description) =>
  Schema.string({ nullable: true, ...(description ? { description } : {}) });

const BLEND_ITEM_FIELDS = ['country', 'region', 'grade', 'process', 'processRaw', 'ratio'];

const blendItem = Schema.object({
  properties: {
    country: Schema.enumString({ enum: EXTRACT_COUNTRIES }),
    region: nullableString(),
    grade: nullableString('등급 표기 (G1, AA, SHB 등).'),
    process: Schema.enumString({ enum: PROCESSES, nullable: true }),
    processRaw: nullableString(),
    ratio: Schema.number({ nullable: true, description: '구성 비율(%). 표기가 없으면 null.' }),
  },
  propertyOrdering: BLEND_ITEM_FIELDS,
});

export const BEAN_FIELDS = [
  'isCoffeeBean', 'brand', 'name', 'isBlend', 'origin', 'originRaw', 'farm', 'variety',
  'process', 'processRaw', 'roast', 'roastRaw', 'roastDate', 'roastDateRaw', 'cupNotes',
  'description', 'blend', 'weightG', 'price', 'uncertainFields',
];

export const beanExtractionSchema = Schema.object({
  properties: {
    isCoffeeBean: Schema.boolean({
      description: '사진이 원두 봉투·라벨·정보 카드·원두 상세페이지이면 true. 아니면 false로 두고 나머지는 모두 null 또는 [].',
    }),
    brand: nullableString('로스터리·브랜드 이름. 전부 대문자 로고는 일반 표기로. 슬로건은 넣지 않는다.'),
    name: nullableString('상품명. 번호가 있으면 포함 (예: No.2 Mid-century).'),
    isBlend: Schema.boolean({ description: 'Blend/블렌드 표기가 있거나 여러 원두 구성이 나열되면 true.' }),
    origin: Schema.object({
      properties: {
        country: Schema.enumString({ enum: EXTRACT_COUNTRIES }),
        region: nullableString('지역·마을·워싱스테이션 이름, 원문 그대로.'),
      },
      propertyOrdering: ['country', 'region'],
      description: '싱글 오리진일 때만 채운다. 블렌드면 null.',
      nullable: true,
    }),
    originRaw: nullableString('원산지 원문 표기 (예: Ethiopia Yirgacheffe, Blend coffee).'),
    farm: nullableString('농장 이름 원문.'),
    variety: nullableString('품종 원문 (예: Heirloom, 게이샤).'),
    process: Schema.enumString({
      enum: PROCESSES,
      description: '싱글 오리진의 가공방식. 블렌드면 null (구성별 가공방식은 blend에).',
      nullable: true,
    }),
    processRaw: nullableString('가공방식 원문 (예: 4일 무산소 내추럴).'),
    roast: Schema.enumString({
      enum: ROASTS,
      description: '로스팅 정도. 글자 또는 눈금·슬라이더 그림이 있을 때만. 없으면 null.',
      nullable: true,
    }),
    roastRaw: nullableString('로스팅 판단 근거를 짧게 (예: 슬라이더 MEDIUM 위치, 중배전).'),
    roastDate: nullableString('로스팅 날짜. 연·월·일이 모두 보일 때만 YYYY-MM-DD. 형식: YYYY-MM-DD.'),
    roastDateRaw: nullableString('날짜 원문 (예: 26.09.07, 9/7 로스팅). 연도가 없어도 원문은 남긴다.'),
    cupNotes: Schema.array({
      description: '컵노트·테이스트노트·Flavor Notes 원문, 표시 순서대로, 중복 없이. 없으면 [].',
      items: Schema.string(),
    }),
    description: nullableString('원두 맛·특징 설명 문장 원문. 한국어와 영어가 모두 있으면 한국어.'),
    blend: Schema.array({
      items: blendItem,
      description: '블렌드 구성표가 사진에 있을 때만. 없으면 null.',
      nullable: true,
    }),
    weightG: Schema.number({
      description: '중량을 g 숫자로 (500g → 500, 1kg → 1000, 12oz → 340).',
      nullable: true,
    }),
    price: Schema.number({
      description: '스크린샷의 상품 최종 판매가(원). 배송비·적립금·쿠폰은 제외. 없으면 null.',
      nullable: true,
    }),
    uncertainFields: Schema.array({
      description: '확신이 낮은 필드 이름 (예: roastDate, blend). 없으면 [].',
      items: Schema.string(),
    }),
  },
  propertyOrdering: BEAN_FIELDS,
});
