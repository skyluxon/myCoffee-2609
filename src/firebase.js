// Firebase 초기화: App → App Check → Auth · Firestore · AI Logic
// App Check는 AI 호출 전에 반드시 초기화되어야 한다. (토큰 없는 AI 요청은 403)
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getAI, GoogleAIBackend } from 'firebase/ai';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);

// 로컬 개발에서만 디버그 토큰 사용. 배포 빌드에서는 이 블록이 통째로 제거된다.
// .env.local에 콘솔에서 생성한 토큰이 있으면 그 값을 쓰고(모든 브라우저 공통),
// 없으면 true로 두어 SDK가 브라우저별 토큰을 만들어 콘솔에 출력하게 한다.
if (import.meta.env.DEV) {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
}

export const appCheck = initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_APPCHECK_SITE_KEY),
  isTokenAutoRefreshEnabled: true,
});

// `npm run dev:emu`: 로그인·DB를 로컬 에뮬레이터로 (실제 데이터에 영향 없음)
const useEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true';

export const auth = getAuth(app);

// 오프라인 캐시로 재조회(읽기 횟수)를 줄인다.
// 에뮬레이터 모드에서는 실제 프로젝트 캐시와 섞이지 않게 메모리 캐시를 쓴다.
export const db = initializeFirestore(app, {
  localCache: useEmulators
    ? memoryLocalCache()
    : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export const ai = getAI(app, { backend: new GoogleAIBackend() });
