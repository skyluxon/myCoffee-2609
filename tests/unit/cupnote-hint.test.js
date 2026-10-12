import { describe, expect, it } from 'vitest';
import { dripperHintFromCupNotes, KALITA, NEO } from '../../src/recipe/cupnote-hint.js';

describe('컵노트 → 드리퍼 참고 문구', () => {
  it('과일·꽃 계열이 많으면 NEO', () => {
    const h = dripperHintFromCupNotes(['블루베리', '자스민', '레몬', '밀크초콜릿']);
    expect(h).toMatchObject({ dripper: NEO, kind: 'bright', notes: ['블루베리', '자스민', '레몬'], other: ['밀크초콜릿'] });
  });

  it('초콜릿·견과·캐러멜 계열이 많으면 칼리타 102', () => {
    const h = dripperHintFromCupNotes(['다크초콜릿', 'Hazelnut', '흑설탕']);
    expect(h).toMatchObject({ dripper: KALITA, kind: 'sweet', notes: ['다크초콜릿', 'Hazelnut', '흑설탕'] });
  });

  it('두 계열이 비슷하게 섞였으면 안내하지 않는다', () => {
    expect(dripperHintFromCupNotes(['체리', '초콜릿'])).toBeNull();
    expect(dripperHintFromCupNotes(['오렌지', '자두', '캐러멜', '아몬드'])).toBeNull();
  });

  it('컵노트가 없거나 모르는 단어뿐이면 안내하지 않는다', () => {
    expect(dripperHintFromCupNotes([])).toBeNull();
    expect(dripperHintFromCupNotes(undefined)).toBeNull();
    expect(dripperHintFromCupNotes(['클린컵', '  '])).toBeNull();
  });

  it('두 계열이 한 단어에 다 들어가면 어느 쪽에도 세지 않는다', () => {
    expect(dripperHintFromCupNotes(['꿀사과'])).toBeNull();
  });
});
