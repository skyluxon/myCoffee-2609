import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
} from 'firebase/auth';
import { auth } from './firebase.js';

auth.languageCode = 'ko';

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

// 팝업을 기본으로 쓴다. (authDomain(firebaseapp.com)과 호스팅 도메인(web.app)이 달라
// 리디렉션 방식은 최신 브라우저의 서드파티 저장소 차단에 걸릴 수 있음)
// 팝업이 막힌 환경에서만 리디렉션으로 대체한다.
export async function signIn() {
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw e;
  }
}

export function signOut() {
  return fbSignOut(auth);
}

export function watchUser(callback) {
  return onAuthStateChanged(auth, callback);
}

export function loginErrorMessage(e) {
  switch (e?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null; // 사용자가 직접 닫은 경우는 안내하지 않는다
    case 'auth/network-request-failed':
      return '네트워크 연결을 확인해 주세요.';
    case 'auth/unauthorized-domain':
      return '이 주소에서는 로그인할 수 없어요. (Firebase 승인된 도메인 확인 필요)';
    default:
      return '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}
