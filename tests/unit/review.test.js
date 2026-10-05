import { describe, expect, it } from 'vitest';
import { buildReview, feltNoteChoices, initialReviewValues, validateReview } from '../../src/beans/review.js';

const bean = { id: 'b', weightG: 200, status: 'active', review: null, reviewPromptShown: false, cupNotes: ['Apricot', 'Grape'], baseBrews: { '드립:칼리타 102': 'k2' } };
const brews = [
  { id: 'k1', beanId: 'b', doseG: 16 },
  { id: 'k2', beanId: 'b', doseG: 16 },
  { id: 'x', beanId: 'other', doseG: 30 },
];

describe('총평 검증·저장', () => {
  const full = {
    repurchase: 'yes', rating: '4',
    tasting: { acidity: 2, sweetness: 4, body: 4, bitterness: 2, aftertaste: 3 },
    feltNotes: ['Grape', ' 다크초콜릿 ', 'Grape', ''],
    bestBrewId: 'k2', summary: ' 부드럽고 달다 ', nextTime: '',
  };

  it('재구매 의사·평점·맛 프로필 5개는 필수', () => {
    expect(validateReview(full)).toEqual([]);
    const errors = validateReview({ ...full, repurchase: null, rating: '', tasting: { acidity: 2, sweetness: 6 } });
    expect(errors.map((e) => e.field)).toEqual(['repurchase', 'rating', 'tasting.sweetness', 'tasting.body', 'tasting.bitterness', 'tasting.aftertaste']);
  });

  it('저장 값: 숫자 변환, 향미 정리, 빈 글은 null', () => {
    const now = new Date(2026, 9, 6);
    expect(buildReview(full, now)).toEqual({
      repurchase: 'yes', rating: 4,
      tasting: { acidity: 2, sweetness: 4, body: 4, bitterness: 2, aftertaste: 3 },
      feltNotes: ['Grape', '다크초콜릿'],
      bestBrewId: 'k2', summary: '부드럽고 달다', nextTime: null, updatedAt: now,
    });
  });
});

describe('총평 폼 시작 값', () => {
  it('처음이면 비어 있고 베스트 레시피는 기준 레시피로 미리 선택', () => {
    expect(initialReviewValues(bean, brews.filter((b) => b.beanId === 'b'))).toMatchObject({ repurchase: null, rating: null, bestBrewId: 'k2', feltNotes: [] });
  });

  it('기존 총평이 있으면 그대로 (수정)', () => {
    const review = { repurchase: 'maybe', rating: 3, tasting: { acidity: 3 }, feltNotes: ['Apricot'], bestBrewId: 'k1' };
    expect(initialReviewValues({ ...bean, review }, [])).toMatchObject(review);
  });

  it('향미 칩: 라벨 컵노트 + 직접 추가했던 향미', () => {
    expect(feltNoteChoices(bean, ['Grape', '다크초콜릿'])).toEqual(['Apricot', 'Grape', '다크초콜릿']);
  });
});
