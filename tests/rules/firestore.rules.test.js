// Firestore 보안 규칙 테스트: "본인 데이터만 접근"
// 실행: npm run test:rules (Firestore 에뮬레이터를 띄운 뒤 이 파일을 실행)
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';

let env;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-mycoffee',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  // 규칙을 우회해 bob의 데이터를 미리 넣어 둔다.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/bob/beans/b1'), { brand: 'Bob Roasters', name: 'Bob Blend' });
    await setDoc(doc(db, 'users/bob/brews/r1'), { beanId: 'b1', doseG: 16 });
    await setDoc(doc(db, 'users/bob'), { createdAt: 1 });
  });
});

const alice = () => env.authenticatedContext('alice').firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('본인 데이터', () => {
  it('자기 원두를 쓰고 읽고 지울 수 있다', async () => {
    const ref = doc(alice(), 'users/alice/beans/a1');
    await assertSucceeds(setDoc(ref, { brand: 'Identity', name: 'No.2 Mid-century' }));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(deleteDoc(ref));
  });

  it('자기 레시피 목록을 조회할 수 있다', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/brews/r1'), { beanId: 'a1' }));
    await assertSucceeds(getDocs(collection(alice(), 'users/alice/brews')));
  });

  it('자기 사용자 문서도 읽고 쓸 수 있다', async () => {
    const ref = doc(alice(), 'users/alice');
    await assertSucceeds(setDoc(ref, { createdAt: 1 }));
    await assertSucceeds(getDoc(ref));
  });
});

describe('다른 사람 데이터', () => {
  it('남의 원두를 읽을 수 없다', async () => {
    await assertFails(getDoc(doc(alice(), 'users/bob/beans/b1')));
  });

  it('남의 레시피 목록을 조회할 수 없다', async () => {
    await assertFails(getDocs(collection(alice(), 'users/bob/brews')));
  });

  it('남의 원두를 쓰거나 지울 수 없다', async () => {
    await assertFails(setDoc(doc(alice(), 'users/bob/beans/b2'), { brand: 'x' }));
    await assertFails(setDoc(doc(alice(), 'users/bob/beans/b1'), { brand: 'x' }));
    await assertFails(deleteDoc(doc(alice(), 'users/bob/beans/b1')));
  });

  it('남의 사용자 문서를 읽을 수 없다', async () => {
    await assertFails(getDoc(doc(alice(), 'users/bob')));
  });

  it('전체 사용자 목록을 조회할 수 없다', async () => {
    await assertFails(getDocs(collection(alice(), 'users')));
  });
});

describe('로그인하지 않은 사용자', () => {
  it('어떤 사용자 데이터도 읽거나 쓸 수 없다', async () => {
    await assertFails(getDoc(doc(anon(), 'users/bob/beans/b1')));
    await assertFails(getDocs(collection(anon(), 'users/bob/beans')));
    await assertFails(setDoc(doc(anon(), 'users/bob/beans/b2'), { brand: 'x' }));
  });
});

describe('users 밖의 경로', () => {
  it('로그인해도 다른 최상위 컬렉션은 거부된다', async () => {
    await assertFails(setDoc(doc(alice(), 'beans/x'), { brand: 'x' }));
    await assertFails(getDoc(doc(alice(), 'beans/x')));
    await assertFails(setDoc(doc(alice(), 'public/x'), { a: 1 }));
  });
});
