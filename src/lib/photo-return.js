// 카메라·앨범에서 돌아오다 페이지가 새로 열린 경우를 알아챈다.
// 폰은 카메라 앱이 떠 있는 동안 메모리가 모자라면 브라우저 페이지를 닫았다가 다시 연다.
// (홈 화면 아이콘으로 연 앱은 시작 주소인 첫 화면으로 열린다) 사진 자체는 저장하지 않고,
// "사진을 고르러 나갔다"는 표시와 돌아갈 화면 주소만 남긴다.
const KEY = 'mycoffee.photoPicking';
const MAX_AGE_MS = 15 * 60_000;

let interrupted = false;

/** 사진을 고르러 나가기 직전에 부른다 */
export function markPhotoPicking(path) {
  try { localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() })); } catch { /* 저장소를 못 써도 앱은 동작 */ }
}

/** 사진을 받았거나 취소했으면 표시를 지운다 */
export function clearPhotoPicking() {
  try { localStorage.removeItem(KEY); } catch { /* 무시 */ }
}

/**
 * 앱 시작 때 한 번 부른다. 사진을 고르다 페이지가 새로 열렸으면 돌아갈 화면 주소를 돌려준다.
 * @returns {string|null}
 */
export function takeInterruptedPhotoPath(now = Date.now()) {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    localStorage.removeItem(KEY);
  } catch { return null; }
  if (!saved?.path || typeof saved.path !== 'string' || !saved.path.startsWith('/')) return null;
  if (!(now - saved.at >= 0 && now - saved.at <= MAX_AGE_MS)) return null;
  interrupted = true;
  return saved.path;
}

/** 원두 등록 화면이 안내 문구를 한 번 보여주려고 부른다 */
export function consumeInterruptedNotice() {
  const v = interrupted;
  interrupted = false;
  return v;
}
