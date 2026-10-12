// 라벨 컵노트로 드리퍼 고르기 참고 문구를 만든다. (순수 함수)
// 레시피 숫자에는 쓰지 않는다. 컵노트는 로스터리마다 표현이 달라 검증된 수치 기준이 없기 때문이다.
// CLAUDE.md "드리퍼 고르기 참고": 밝은 산미·과일 향 → NEO, 단맛·바디·균형 → 칼리타 102

export const NEO = '하리오 V60 NEO(02)';
export const KALITA = '칼리타 102';

/** 밝은 산미·과일·꽃 계열 */
const BRIGHT = [
  '베리', '블루베리', '딸기', '라즈베리', '블랙베리', '크랜베리', '체리', '자두', '복숭아', '살구', '천도',
  '레몬', '라임', '오렌지', '자몽', '귤', '감귤', '유자', '시트러스', '사과', '청사과', '배', '청포도', '포도', '머스캣', '키위',
  '파인애플', '망고', '패션후르츠', '패션프루트', '열대과일', '트로피컬', '리치', '석류',
  '꽃', '플로럴', '자스민', '재스민', '장미', '라벤더', '홍차', '얼그레이', '베르가못', '히비스커스', '와인', '산미',
  'berry', 'cherry', 'plum', 'peach', 'apricot', 'lemon', 'lime', 'orange', 'grapefruit', 'citrus', 'apple', 'grape',
  'pineapple', 'mango', 'tropical', 'lychee', 'floral', 'flower', 'jasmine', 'rose', 'bergamot', 'hibiscus', 'black tea', 'wine',
];

/** 단맛·바디·고소함 계열 */
const SWEET = [
  '초콜릿', '초콜렛', '쵸콜릿', '카카오', '코코아', '견과', '너트', '넛', '아몬드', '헤이즐넛', '땅콩', '호두', '피칸', '마카다미아',
  '캐러멜', '카라멜', '흑설탕', '황설탕', '브라운슈거', '설탕', '메이플', '꿀', '허니', '토피', '바닐라', '시럽', '당밀', '연유',
  '고소', '구운', '토스트', '비스킷', '쿠키', '빵', '곡물', '시리얼', '건포도', '대추', '무화과', '말린', '스모키', '향신료', '시나몬',
  'chocolate', 'cocoa', 'cacao', 'nut', 'almond', 'hazelnut', 'peanut', 'walnut', 'pecan', 'caramel', 'brown sugar', 'sugar',
  'maple', 'honey', 'toffee', 'vanilla', 'syrup', 'molasses', 'toast', 'biscuit', 'cookie', 'cereal', 'raisin', 'date', 'fig', 'spice', 'cinnamon',
];

// '흑설탕'이 '설탕'에도 걸리는 식의 중복을 피하려고 긴 단어부터 본다
const byLength = (a, b) => b.length - a.length;
const BRIGHT_SORTED = [...BRIGHT].sort(byLength);
const SWEET_SORTED = [...SWEET].sort(byLength);

function matchGroup(note, words) {
  const n = note.toLowerCase().replace(/\s+/g, ' ');
  return words.some((w) => n.includes(w));
}

/**
 * @param {string[]} cupNotes 라벨 컵노트
 * @returns {null | { dripper: string, kind: 'bright'|'sweet', notes: string[], other: string[] }}
 *   컵노트가 없거나 두 계열이 비슷하게 섞였으면 null (참고 문구를 보여주지 않는다)
 */
export function dripperHintFromCupNotes(cupNotes) {
  const bright = [];
  const sweet = [];
  for (const raw of cupNotes ?? []) {
    const note = String(raw ?? '').trim();
    if (!note) continue;
    const isSweet = matchGroup(note, SWEET_SORTED);
    const isBright = matchGroup(note, BRIGHT_SORTED);
    // '꿀사과'처럼 두 계열이 다 들어간 단어는 어느 쪽에도 세지 않는다
    if (isBright && !isSweet) bright.push(note);
    else if (isSweet && !isBright) sweet.push(note);
  }
  const total = bright.length + sweet.length;
  if (!total) return null;
  // 한쪽이 확실히 많을 때만 (2/3 이상) 안내한다
  if (bright.length * 3 >= total * 2) return { dripper: NEO, kind: 'bright', notes: bright, other: sweet };
  if (sweet.length * 3 >= total * 2) return { dripper: KALITA, kind: 'sweet', notes: sweet, other: bright };
  return null;
}
