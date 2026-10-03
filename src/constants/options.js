// 선택 목록 (통계 정합성을 위해 자유 입력 금지). 목록 값은 이 파일에서만 관리한다.

export const COUNTRIES = [
  '에티오피아', '케냐', '르완다', '부룬디', '탄자니아',
  '콜롬비아', '브라질', '과테말라', '코스타리카', '파나마',
  '엘살바도르', '온두라스', '니카라과', '페루', '볼리비아',
  '멕시코', '인도네시아', '예멘', '인도', '블렌드', '기타',
];

export const PROCESSES = ['워시드', '내추럴', '허니', '무산소 발효', '기타'];

// 사진에 가공방식이 없을 때 고르는 값. 폼에서만 쓰고 저장할 때는 null이 된다. ("기타"는 알지만 목록에 없는 경우)
export const UNKNOWN_PROCESS = '미상';

/** 저장된 가공방식(null 포함)을 화면 표시용 글자로 */
export const processLabel = (p) => p ?? UNKNOWN_PROCESS;

export const ROASTS = ['라이트', '미디엄라이트', '미디엄', '미디엄다크', '다크'];

export const METHODS = ['드립', '모카포트', '프렌치프레스'];

export const DRIPPERS = ['하리오 V60 NEO(02)', '칼리타 102', '기타'];

export const REPURCHASE = [
  { value: 'yes', emoji: '👍', label: '다시 살래요' },
  { value: 'maybe', emoji: '🤔', label: '고민' },
  { value: 'no', emoji: '👎', label: '안 살래요' },
];
