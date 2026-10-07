import { beforeEach, describe, expect, it } from 'vitest';
import { clearPhotoPicking, consumeInterruptedNotice, markPhotoPicking, takeInterruptedPhotoPath } from '../../src/lib/photo-return.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

describe('사진 고르다 페이지가 새로 열린 경우', () => {
  beforeEach(() => { store.clear(); consumeInterruptedNotice(); });

  it('표시가 남아 있으면 돌아갈 화면을 한 번만 알려준다', () => {
    markPhotoPicking('/beans/new');
    expect(takeInterruptedPhotoPath()).toBe('/beans/new');
    expect(consumeInterruptedNotice()).toBe(true);
    expect(consumeInterruptedNotice()).toBe(false);
    expect(takeInterruptedPhotoPath()).toBeNull();
  });

  it('사진을 받았으면(표시를 지웠으면) 아무것도 하지 않는다', () => {
    markPhotoPicking('/beans/new');
    clearPhotoPicking();
    expect(takeInterruptedPhotoPath()).toBeNull();
    expect(consumeInterruptedNotice()).toBe(false);
  });

  it('오래된 표시와 이상한 값은 무시한다', () => {
    markPhotoPicking('/beans/new');
    expect(takeInterruptedPhotoPath(Date.now() + 16 * 60_000)).toBeNull();
    store.set('mycoffee.photoPicking', '{"path":"https://evil","at":1}');
    expect(takeInterruptedPhotoPath()).toBeNull();
    store.set('mycoffee.photoPicking', 'not json');
    expect(takeInterruptedPhotoPath()).toBeNull();
  });
});
