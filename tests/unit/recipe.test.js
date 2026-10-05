import { describe, expect, it } from 'vitest';
import { calculateRecipe, checkRecipe, formatClicks, formatTime, recommendedPotSize, referenceDripperFor, toBrewDoc } from '../../src/recipe/calc.js';

const today = new Date(2026, 9, 4); // 2026-10-04
const neo = '하리오 V60 NEO(02)';
const kalita = '칼리타 102';

describe('기준 레시피: 미드센추리 × V60 NEO (CLAUDE.md)', () => {
  const r = calculateRecipe({ method: '드립', dripper: neo, servings: 1, iced: false, roast: '미디엄', roastDate: null, today });

  it('원두 16g / 물 260g (1:16.25)', () => {
    expect(r.doseG).toBe(16);
    expect(r.waterG).toBe(260);
    expect(r.iceG).toBeNull();
  });

  it('물 온도 91~92℃ 안', () => {
    expect(r.tempC).toBeGreaterThanOrEqual(91);
    expect(r.tempC).toBeLessThanOrEqual(92);
  });

  it('분쇄 210클릭 (3바퀴 + 30)', () => {
    expect(r.grindClicks).toBe(210);
    expect(r.grindLabel).toBe('210클릭 (3바퀴 + 30)');
  });

  it('단계: 뜸 40 → 1차 140 → 2차 200 → 3차 260 → 분리 2:15', () => {
    expect(r.steps).toEqual([
      { label: '뜸', waterG: 40, atSec: 0, flow: null, pattern: null },
      { label: '1차', waterG: 140, atSec: 35, flow: '굵게', pattern: '원형(안→밖)' },
      { label: '2차', waterG: 200, atSec: 70, flow: '중간', pattern: '원형(안→밖)' },
      { label: '3차', waterG: 260, atSec: 85, flow: '중간', pattern: '센터' },
      { label: '분리', waterG: 260, atSec: 135, flow: null, pattern: null },
    ]);
    expect(r.cutoffSec).toBe(135);
    expect(formatTime(r.cutoffSec)).toBe('2:15');
  });

  it('맛 조정 안내: 10클릭·10초', () => {
    expect(r.adjustments).toEqual([
      { taste: '시큼하고 밍밍함', change: '200클릭으로 가늘게, 또는 분리를 10초 늦추기' },
      { taste: '쓰고 떫은 여운', change: '220클릭으로 굵게, 또는 분리를 10초 앞당기기' },
    ]);
  });

  it('같은 입력이면 같은 결과', () => {
    expect(calculateRecipe({ method: '드립', dripper: neo, servings: 1, roast: '미디엄', roastDate: null, today })).toEqual(r);
  });
});

describe('드리퍼별 차이', () => {
  it('칼리타 102: 230클릭, 분리 약 2:50(미측정), 작은 원으로 붓기', () => {
    const r = calculateRecipe({ method: '드립', dripper: kalita, servings: 1, roast: '미디엄', roastDate: null, today });
    expect(r.grindLabel).toBe('230클릭 (3바퀴 + 50)');
    expect(r.cutoffSec).toBe(170);
    expect(r.cutoffMeasured).toBe(false);
    expect(r.steps.map((s) => [s.label, s.waterG, s.atSec, s.pattern])).toEqual([
      ['뜸', 35, 0, '센터'],
      ['1차', 125, 40, '작은 원'],
      ['2차', 195, 80, '작은 원'],
      ['3차', 260, 110, '센터'],
      ['분리', 260, 170, null],
    ]);
    expect(r.tips.some((t) => t.includes('필터 벽'))).toBe(true);
    expect(r.tips.some((t) => t.includes('출발점'))).toBe(true);
  });

  it('기타 드리퍼: 분리 시점을 모르면 분리 단계 없이 안내만', () => {
    const r = calculateRecipe({ method: '드립', dripper: '기타', servings: 1, roast: '미디엄', today });
    expect(r.cutoffSec).toBeNull();
    expect(r.steps.at(-1).label).toBe('3차');
    expect(r.tips.some((t) => t.includes('떨어지는 속도가 느려지면'))).toBe(true);
    expect(r.adjustments[0].change).not.toContain('분리');
  });
});

describe('분쇄도', () => {
  it('로스팅 보정과 범위 제한', () => {
    const g = (roast, dripper = neo) => calculateRecipe({ method: '드립', dripper, servings: 1, roast, today }).grindClicks;
    expect(g('라이트')).toBe(200);
    expect(g('미디엄라이트')).toBe(205);
    expect(g('미디엄다크')).toBe(215);
    expect(g('다크', kalita)).toBe(240); // 230 + 10
    expect(formatClicks(240)).toBe('240클릭 (4바퀴)');
    expect(formatClicks(95)).toBe('95클릭 (1바퀴 + 35)');
  });

  it('로스팅 정도별 물 온도', () => {
    const t = (roast) => calculateRecipe({ method: '드립', dripper: neo, servings: 1, roast, today });
    expect(t('라이트').tempRange).toEqual({ min: 93, max: 96 });
    expect(t('다크').tempC).toBeGreaterThanOrEqual(85);
    expect(t('다크').tempC).toBeLessThanOrEqual(90);
  });
});

describe('인원수·아이스', () => {
  it('2인분: 물량은 비례, 시작·분리 시점은 늦춘다', () => {
    const r = calculateRecipe({ method: '드립', dripper: neo, servings: 2, roast: '미디엄', today });
    expect(r.doseG).toBe(32);
    expect(r.waterG).toBe(520);
    expect(r.steps.map((s) => s.waterG)).toEqual([80, 280, 400, 520, 520]);
    expect(r.steps.map((s) => s.atSec)).toEqual([0, 40, 80, 100, 155]); // ×1.15, 5초 단위
  });

  it('드리퍼 용량을 넘으면 경고', () => {
    expect(calculateRecipe({ method: '드립', dripper: neo, servings: 5, roast: '미디엄', today }).warnings).toHaveLength(1);
    expect(calculateRecipe({ method: '드립', dripper: neo, servings: 4, roast: '미디엄', today }).warnings).toHaveLength(0);
  });

  it('아이스: 전체 물의 40%를 얼음으로', () => {
    const r = calculateRecipe({ method: '드립', dripper: neo, servings: 1, iced: true, roast: '미디엄', today });
    expect(r.iceG).toBe(105);
    expect(r.waterG).toBe(155);
    expect(r.waterG + r.iceG).toBe(260);
    expect(r.steps.at(-2).waterG).toBe(155);
    // 뜸 물은 얼음과 상관없이 원두를 다 적실 만큼 (핫과 같은 40g)
    expect(r.steps[0].waterG).toBe(40);
    expect(r.issues).toEqual([]);
  });

  it('아이스는 드립에만 적용', () => {
    expect(calculateRecipe({ method: '프렌치프레스', servings: 1, iced: true, roast: '미디엄', today }).iced).toBe(false);
  });
});

describe('갓 볶은 원두', () => {
  it('로스팅 5일 미만이면 뜸 45초, 이후 단계·분리도 같이 늦춘다', () => {
    const r = calculateRecipe({ method: '드립', dripper: neo, servings: 1, roast: '미디엄', roastDate: new Date(2026, 9, 1), today }); // 3일째
    expect(r.freshDays).toBe(3);
    expect(r.steps.map((s) => s.atSec)).toEqual([0, 45, 80, 95, 145]); // +10초
    expect(r.tips[0]).toContain('3일째');
  });

  it('칼리타는 뜸이 40초라 5초만 늦춘다', () => {
    const r = calculateRecipe({ method: '드립', dripper: kalita, servings: 1, roast: '미디엄', roastDate: new Date(2026, 9, 1), today });
    expect(r.steps.map((s) => s.atSec)).toEqual([0, 45, 85, 115, 175]);
  });

  it('5일 이상이면 그대로', () => {
    const r = calculateRecipe({ method: '드립', dripper: neo, servings: 1, roast: '미디엄', roastDate: new Date(2026, 8, 28), today }); // 6일째
    expect(r.freshDays).toBeNull();
    expect(r.cutoffSec).toBe(135);
  });
});

describe('프렌치프레스·모카포트', () => {
  it('프렌치프레스: 1:14, 250클릭, 4:00에 누르기', () => {
    const r = calculateRecipe({ method: '프렌치프레스', servings: 1, roast: '미디엄', today });
    expect(r.waterG).toBe(250);
    expect(r.doseG).toBe(18);
    expect(r.grindClicks).toBe(250);
    expect(r.cutoffSec).toBeNull();
    expect(r.steps.at(-1)).toMatchObject({ label: '누르고 따르기', atSec: 240 });
  });

  it('모카포트: 인원수로 포트 크기를 추천, 고른 크기의 양으로 계산', () => {
    expect(recommendedPotSize(1)).toBe(3);
    expect(recommendedPotSize(3)).toBe(6);
    const r = calculateRecipe({ method: '모카포트', servings: 1, roast: '다크', today });
    expect(r.potSize).toBe(3);
    expect(r.doseG).toBe(16);
    expect(r.grindClicks).toBe(100); // 95 + 10 → 범위 90~100
    const small = calculateRecipe({ method: '모카포트', servings: 3, potSize: 1, roast: '미디엄', today });
    expect(small.potSize).toBe(1);
    expect(small.warnings[0]).toContain('6컵');
  });
});

describe('저장용 문서', () => {
  it('brews 스키마 필드만 담고, 평점·메모 필드는 없다', () => {
    const r = calculateRecipe({ method: '드립', dripper: neo, servings: 1, roast: '미디엄', today });
    const doc = toBrewDoc(r, { id: 'bean1', brand: 'Identity Coffee Lab', origin: { country: '에티오피아' } });
    expect(Object.keys(doc).sort()).toEqual([
      'beanId', 'brand', 'bypassG', 'cutoffBeverageG', 'cutoffSec', 'doseG', 'dripper', 'edited', 'fromBrewId', 'grindClicks', 'iceG', 'iced',
      'method', 'origin', 'potSize', 'servings', 'steps', 'tempC', 'waterG',
    ]);
    expect(doc).toMatchObject({ beanId: 'bean1', origin: '에티오피아', dripper: neo, potSize: null, cutoffSec: 135 });
    const moka = toBrewDoc(calculateRecipe({ method: '모카포트', servings: 1, roast: '미디엄', today }), { id: 'b', brand: 'x', origin: { country: '브라질' } });
    expect(moka).toMatchObject({ dripper: null, potSize: 3 });
  });
});

describe('신뢰성: 검증 상태·근거·자동 점검', () => {
  const calc = (o) => calculateRecipe({ servings: 1, roast: '미디엄', roastDate: null, today, ...o });

  const midCentury = { brand: 'Identity Coffee Lab', name: 'No.2 Mid-century' };
  const noSurprise = { brand: 'Coffee Libre', name: '노 서프라이즈' };

  it('검증은 원두 단위: NEO는 미드센추리일 때만 직접 확인한 레시피', () => {
    expect(calc({ method: '드립', dripper: neo, bean: midCentury }).trust).toMatchObject({ status: 'verified', label: '직접 확인한 레시피', forThisBean: true });
    // 대소문자·공백·점이 달라도 같은 원두
    expect(calc({ method: '드립', dripper: neo, bean: { name: 'no2 mid century' } }).trust.status).toBe('verified');
  });

  it('다른 원두에 NEO 기준을 쓰면 옮겨 온 출발점(derived)으로 표시', () => {
    const t = calc({ method: '드립', dripper: neo, bean: noSurprise }).trust;
    expect(t).toMatchObject({ status: 'derived', label: '다른 원두로 확인한 레시피를 옮긴 출발점', forThisBean: false });
    expect(t.source).toContain('No.2 Mid-century로 확인한 레시피');
    expect(calc({ method: '드립', dripper: neo }).trust.status).toBe('derived'); // 원두 정보가 없어도 확인됐다고 하지 않는다
  });

  it('칼리타 초안: 노 서프라이즈용, 다른 원두에 쓰면 출처에 그 사실을 밝힌다', () => {
    expect(calc({ method: '드립', dripper: kalita, bean: noSurprise }).trust).toMatchObject({ status: 'draft', forThisBean: true });
    expect(calc({ method: '드립', dripper: kalita, bean: midCentury }).trust.source).toContain('노 서프라이즈용으로 제안받은 초안');
  });

  it('원두에 맞는 기본 드리퍼', () => {
    expect(referenceDripperFor(noSurprise)).toBe(kalita);
    expect(referenceDripperFor(midCentury)).toBe(neo);
    expect(referenceDripperFor({ name: 'Kenya AA' })).toBeNull();
  });

  it('초안 도구들', () => {
    expect(calc({ method: '드립', dripper: kalita }).trust).toMatchObject({ status: 'draft', label: '아직 확인하지 않은 초안' });
    expect(calc({ method: '드립', dripper: '기타' }).trust.status).toBe('draft');
    expect(calc({ method: '프렌치프레스' }).trust.status).toBe('draft');
    expect(calc({ method: '모카포트' }).trust.status).toBe('draft');
  });

  it('숫자마다 근거가 붙는다', () => {
    const r = calc({ method: '드립', dripper: kalita, roast: '다크' });
    expect(r.basis.map((b) => b.item)).toEqual(['원두·물', '물 온도', '분쇄', '단계', '분리']);
    expect(r.basis.find((b) => b.item === '분쇄').basis).toBe('칼리타 102 기준 230클릭 + 로스팅(다크) 보정 +10');
    expect(r.basis.find((b) => b.item === '분리').basis).toContain('출발점(측정 전)');
    expect(calc({ method: '드립', dripper: neo }).basis.find((b) => b.item === '분리').basis).toContain('사용자 실측 2:15');
  });

  it('모든 입력 조합에서 계산 결과가 상식 범위 안이다', () => {
    const roasts = ['라이트', '미디엄라이트', '미디엄', '미디엄다크', '다크'];
    const combos = [];
    for (const roast of roasts) {
      for (const servings of [1, 2, 3, 4]) {
        for (const roastDate of [null, new Date(2026, 9, 2), new Date(2026, 8, 1)]) {
          for (const dripper of [neo, kalita, '기타']) {
            for (const iced of [false, true]) combos.push({ method: '드립', dripper, iced, roast, servings, roastDate });
          }
          combos.push({ method: '프렌치프레스', roast, servings, roastDate });
          for (const potSize of [1, 3, 6]) combos.push({ method: '모카포트', potSize, roast, servings, roastDate });
        }
      }
    }
    const broken = combos.map((c) => ({ c, issues: calculateRecipe({ ...c, today }).issues })).filter((x) => x.issues.length);
    expect(broken).toEqual([]);
    expect(combos.length).toBeGreaterThan(400);
  });

  it('잘못된 수치가 들어가면 점검에 걸린다', () => {
    const r = calc({ method: '드립', dripper: neo });
    expect(checkRecipe({ ...r, waterG: 200 })).toEqual(expect.arrayContaining([
      expect.stringContaining('비율'),
      expect.stringContaining('마지막 붓기'),
    ]));
    const swapped = { ...r, steps: [r.steps[0], r.steps[2], r.steps[1], ...r.steps.slice(3)] };
    expect(checkRecipe(swapped).some((m) => m.includes('앞 단계보다'))).toBe(true);
    expect(checkRecipe({ ...r, tempC: 98 })[0]).toContain('물 온도');
    expect(checkRecipe({ ...r, steps: [{ ...r.steps[0], waterG: 20 }, ...r.steps.slice(1)] }).some((m) => m.includes('뜸 물'))).toBe(true);
    expect(checkRecipe({ ...r, cutoffSec: 100 }).some((m) => m.includes('30초'))).toBe(true);
  });
});
