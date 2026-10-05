import { describe, expect, it } from 'vitest';
import { calculateRecipe, toBrewDoc } from '../../src/recipe/calc.js';
import { applyEdits, findBaseBrew, findPreviousBaseBrew, markFromPrevious, parseTime, previousBaseSetting, recipeFromBase, recipeKey } from '../../src/recipe/base.js';

const today = new Date(2026, 9, 6);
const neo = '하리오 V60 NEO(02)';
const noSurprise = { id: 'ns', brand: 'Coffee Libre', name: '노 서프라이즈', roast: '미디엄', roastDate: new Date(2026, 8, 28), origin: { country: '블렌드' } };
const input = (o = {}) => ({ method: '드립', dripper: neo, servings: 1, iced: false, roast: '미디엄', roastDate: noSurprise.roastDate, bean: noSurprise, today, ...o });

// 로스터리(커피리브레) 홈페이지 레시피를 직접 입력: 18g/280g, 94℃, 뜸 40g 30초 → 30초마다 80g
const roasterEdits = {
  doseG: 18, waterG: 280, tempC: 94, grindClicks: 200, cutoffSec: 125,
  steps: [
    { label: '뜸', waterG: 40, atSec: 0 },
    { label: '1차', waterG: 120, atSec: 30 },
    { label: '2차', waterG: 200, atSec: 60 },
    { label: '3차', waterG: 280, atSec: 90 },
  ],
};

describe('직접 수정', () => {
  const edited = applyEdits(calculateRecipe(input()), roasterEdits);

  it('입력한 값 그대로, 분리 단계는 분리 시각으로 다시 만든다', () => {
    expect(edited).toMatchObject({ doseG: 18, waterG: 280, tempC: 94, grindClicks: 200, cutoffSec: 125, edited: true });
    expect(edited.grindLabel).toBe('200클릭 (3바퀴 + 20)');
    expect(edited.steps.at(-1)).toEqual({ label: '분리', waterG: 280, atSec: 125, flow: null, pattern: null });
    expect(edited.trust.status).toBe('edited');
  });

  it('로스터리 레시피는 구조 문제가 없고, 규칙 범위를 벗어난 온도는 참고로만', () => {
    expect(edited.issues).toEqual([]);
    expect(edited.notes).toEqual([expect.stringContaining('94℃')]);
  });

  it('구조가 틀리면 경고', () => {
    const bad = applyEdits(calculateRecipe(input()), { ...roasterEdits, steps: [roasterEdits.steps[0], roasterEdits.steps[2], roasterEdits.steps[1], { ...roasterEdits.steps[3], waterG: 270 }] });
    expect(bad.issues.some((m) => m.includes('앞 단계보다'))).toBe(true);
    expect(bad.issues.some((m) => m.includes('전체 물량과 달라요'))).toBe(true);
    expect(applyEdits(calculateRecipe(input()), { ...roasterEdits, doseG: '' }).issues[0]).toContain('원두 값');
  });

  it('분리를 비우면 분리 단계 없음', () => {
    const r = applyEdits(calculateRecipe(input()), { ...roasterEdits, cutoffSec: null });
    expect(r.cutoffSec).toBeNull();
    expect(r.steps.at(-1).label).toBe('3차');
  });

  it('저장 문서에 직접 수정 표시', () => {
    expect(toBrewDoc(edited, noSurprise)).toMatchObject({ edited: true, fromBrewId: null, doseG: 18, waterG: 280 });
  });
});

describe('기준 레시피', () => {
  const baseBrew = { id: 'b1', beanId: 'ns', createdAt: new Date(2026, 9, 5), ...toBrewDoc(applyEdits(calculateRecipe(input()), roasterEdits), noSurprise) };
  const bean = { ...noSurprise, baseBrews: { [recipeKey('드립', neo)]: 'b1' } };

  it('드리퍼별로 찾는다', () => {
    expect(recipeKey('드립', neo)).toBe('드립:하리오 V60 NEO(02)');
    expect(recipeKey('프렌치프레스')).toBe('프렌치프레스');
    expect(findBaseBrew(bean, [baseBrew], '드립', neo)?.id).toBe('b1');
    expect(findBaseBrew(bean, [baseBrew], '드립', '칼리타 102')).toBeNull();
    expect(findBaseBrew(bean, [{ ...baseBrew, beanId: 'other' }], '드립', neo)).toBeNull(); // 다른 원두의 기록은 쓰지 않는다
  });

  it('같은 인원·핫이면 저장한 값 그대로, "이 원두로 직접 확인한 레시피"', () => {
    const r = recipeFromBase(baseBrew, input());
    expect(r).toMatchObject({ doseG: 18, waterG: 280, tempC: 94, grindClicks: 200, cutoffSec: 125, fromBrewId: 'b1', edited: false });
    expect(r.steps.map((s) => s.waterG)).toEqual([40, 120, 200, 280, 280]);
    expect(r.trust).toMatchObject({ status: 'base', label: '이 원두로 직접 확인한 레시피' });
    expect(r.trust.source).toContain('2026.10.05');
    expect(r.issues).toEqual([]);
    expect(r.notes.length).toBe(1); // 94℃는 참고
  });

  it('인원만 다르면 기준 레시피를 비례 확대 (비율·단계 간격 유지)', () => {
    const r = recipeFromBase(baseBrew, input({ servings: 2 }));
    expect(r.trust.status).toBe('baseAdapted');
    expect(r).toMatchObject({ doseG: 36, waterG: 560, tempC: 94, grindClicks: 200 }); // 1:15.6 그대로
    expect(r.steps.map((s) => [s.label, s.waterG, s.atSec])).toEqual([
      ['뜸', 80, 0], ['1차', 240, 35], ['2차', 400, 70], ['3차', 560, 105], ['분리', 560, 145], // 시점 ×1.15, 5초 단위
    ]);
    expect(r.trust.source).toContain('2인분으로');
    expect(r.issues).toEqual([]);
  });

  it('핫/아이스가 다르면 규칙 계산 + 분쇄·온도·분리 조정분만 반영', () => {
    const ruleIced = calculateRecipe(input({ iced: true }));
    const r = recipeFromBase(baseBrew, input({ iced: true }));
    expect(r.trust.status).toBe('baseAdapted');
    expect(r.doseG).toBe(ruleIced.doseG);
    expect(r.iceG).toBe(ruleIced.iceG);
    expect(r.grindClicks).toBe(ruleIced.grindClicks - 10); // 기준 200 vs 규칙 210
    expect(r.tempC).toBe(ruleIced.tempC + 2); // 기준 94 vs 규칙 92
    expect(r.cutoffSec).toBe(ruleIced.cutoffSec - 10); // 기준 125 vs 규칙 135
    expect(r.steps.at(-1)).toMatchObject({ label: '분리', atSec: r.cutoffSec });
    expect(r.trust.source).toContain('분쇄 -10클릭');
    expect(r.issues).toEqual([]);
  });
});

describe('사용자 확인 레시피: 노 서프라이즈 × 칼리타 102 (2026-10-05, CLAUDE.md 기준 레시피 2)', () => {
  const kalita = '칼리타 102';
  const kInput = (o = {}) => input({ dripper: kalita, ...o });
  // 16g/180g, 90℃, 230클릭, 뜸 35g 40초 → 0:40 110g → 1:10 180g, 분리 2:10, 추출 후 물 20g
  const confirmed = applyEdits(calculateRecipe(kInput()), {
    doseG: 16, waterG: 180, bypassG: 20, tempC: 90, grindClicks: 230, cutoffSec: 130,
    steps: [
      { label: '뜸', waterG: 35, atSec: 0 },
      { label: '1차', waterG: 110, atSec: 40, pattern: '작은 원' },
      { label: '2차', waterG: 180, atSec: 70 },
    ],
  });
  const baseBrew = { id: 'k1', beanId: 'ns', createdAt: new Date(2026, 9, 5), ...toBrewDoc(confirmed, noSurprise) };

  it('구조 문제는 없고, 진한 비율은 추출·최종 농도를 함께 참고로만', () => {
    expect(confirmed.issues).toEqual([]);
    expect(confirmed.notes).toEqual([expect.stringContaining('추출 1:11.25, 물 추가 포함 최종 1:12.50')]);
    expect(confirmed.grindLabel).toBe('230클릭 (3바퀴 + 50)');
    expect(confirmed.bypassG).toBe(20);
  });

  it('저장 문서에 추출 후 물 추가가 남는다', () => {
    expect(baseBrew.bypassG).toBe(20);
  });

  it('기준 레시피로 불러오면 저장한 값 그대로 (물 추가 포함)', () => {
    const r = recipeFromBase(baseBrew, kInput());
    expect(r.trust.status).toBe('base');
    expect(r).toMatchObject({ doseG: 16, waterG: 180, bypassG: 20, tempC: 90, grindClicks: 230, cutoffSec: 130 });
    expect(r.steps.map((s) => [s.label, s.waterG, s.atSec])).toEqual([['뜸', 35, 0], ['1차', 110, 40], ['2차', 180, 70], ['분리', 180, 130]]);
  });

  it('2인분이면 물 추가도 비례 (40g), 아이스로 바꾸면 물 추가는 빼고 알린다', () => {
    expect(recipeFromBase(baseBrew, kInput({ servings: 2 })).bypassG).toBe(40);
    const iced = recipeFromBase(baseBrew, kInput({ iced: true }));
    expect(iced.bypassG).toBeNull();
    expect(iced.trust.source).toContain('물 추가(20g)는 핫/아이스가 달라 넣지 않았어요');
  });

  it('물 추가를 비우거나 0이면 없음, 음수는 경고', () => {
    const base = calculateRecipe(kInput());
    const edits = { doseG: 16, waterG: 260, tempC: 92, grindClicks: 230, cutoffSec: 170, steps: base.steps.filter((s) => s.label !== '분리') };
    expect(applyEdits(base, { ...edits, bypassG: '' }).bypassG).toBeNull();
    expect(applyEdits(base, { ...edits, bypassG: '0' }).bypassG).toBeNull();
    expect(applyEdits(base, { ...edits, bypassG: '-5' }).issues[0]).toContain('물 추가');
    expect(calculateRecipe(kInput()).bypassG).toBeNull(); // 계산값에는 물 추가가 없다
  });
});

describe('시간 입력', () => {
  it('m:ss 또는 초', () => {
    expect(parseTime('2:15')).toBe(135);
    expect(parseTime('0:05')).toBe(5);
    expect(parseTime('90')).toBe(90);
    expect(parseTime('')).toBeNull();
    expect(parseTime('2:75')).toBeNaN();
    expect(parseTime('abc')).toBeNaN();
  });
});

describe('다시 산 원두: 지난번 같은 원두의 기준 레시피에서 시작', () => {
  const kalita = '칼리타 102';
  const oldBag = { id: 'old', brand: 'Coffee Libre', name: '노 서프라이즈', purchaseDate: new Date(2026, 9, 1), baseBrews: { [recipeKey('드립', kalita)]: 'k1' } };
  const olderBag = { id: 'older', brand: 'coffee libre', name: '노 서프라이즈', purchaseDate: new Date(2026, 7, 1), baseBrews: { [recipeKey('드립', kalita)]: 'k0' } };
  const newBag = { id: 'new', brand: 'Coffee Libre', name: '노 서프라이즈', roast: '미디엄', purchaseDate: new Date(2026, 9, 20), origin: { country: '블렌드' } };
  const k1 = { id: 'k1', beanId: 'old', method: '드립', dripper: kalita, servings: 1, iced: false, potSize: null, createdAt: new Date(2026, 9, 5), doseG: 16, waterG: 180, bypassG: 20, tempC: 90, grindClicks: 230, cutoffSec: 130, steps: [{ label: '뜸', waterG: 35, atSec: 0 }, { label: '1차', waterG: 110, atSec: 40 }, { label: '2차', waterG: 180, atSec: 70 }, { label: '분리', waterG: 180, atSec: 130 }] };
  const k0 = { ...k1, id: 'k0', beanId: 'older', grindClicks: 240 };
  const beans = [olderBag, oldBag, newBag];
  const brews = [k0, k1];

  it('가장 최근에 산 같은 원두의 기준 레시피를 찾는다', () => {
    const p = findPreviousBaseBrew(newBag, beans, brews, '드립', kalita);
    expect(p.brew.id).toBe('k1');
    expect(p.fromBean.id).toBe('old');
    expect(findPreviousBaseBrew(newBag, beans, brews, '드립', '하리오 V60 NEO(02)')).toBeNull();
    expect(findPreviousBaseBrew({ ...newBag, name: '다른 원두' }, beans, brews, '드립', kalita)).toBeNull();
  });

  it('처음 열 때 설정도 지난번 기준 레시피를 따른다', () => {
    expect(previousBaseSetting(newBag, beans, brews)).toEqual({ method: '드립', dripper: kalita, servings: 1, iced: false, potSize: null });
  });

  it('값은 지난번 기준 레시피 그대로, 출처는 "지난번 같은 원두"로 표시', () => {
    const p = findPreviousBaseBrew(newBag, beans, brews, '드립', kalita);
    const r = markFromPrevious(recipeFromBase(p.brew, input({ dripper: kalita, bean: newBag, roastDate: null })), p.fromBean, p.brew);
    expect(r).toMatchObject({ doseG: 16, waterG: 180, bypassG: 20, tempC: 90, grindClicks: 230, cutoffSec: 130, fromBrewId: 'k1' });
    expect(r.trust).toMatchObject({ status: 'basePrev', label: '지난번 같은 원두의 기준 레시피', forThisBean: false });
    expect(r.trust.source).toContain('2026.10.01에 산 같은 원두');
    expect(r.trust.source).toContain('로스팅일이 달라');
  });
});
