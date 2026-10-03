// 원두 Firestore 읽기·쓰기. 세션 동안 목록을 메모리에 캐시해 화면 진입마다 재조회하지 않는다.
import { FieldPath, addDoc, collection, deleteDoc, deleteField, doc, getDocs, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase.js';

let cache = null; // { uid, beans: [{ id, ...data }] }

function beansCol(uid) {
  return collection(db, 'users', uid, 'beans');
}

export async function loadBeans(uid) {
  if (cache?.uid === uid) return cache.beans;
  const snap = await getDocs(beansCol(uid));
  cache = { uid, beans: snap.docs.map((d) => ({ id: d.id, ...d.data() })) };
  return cache.beans;
}

export async function addBean(uid, beanDoc) {
  const ref = await addDoc(beansCol(uid), { ...beanDoc, createdAt: serverTimestamp() });
  if (cache?.uid === uid) cache.beans.push({ id: ref.id, ...beanDoc, createdAt: new Date() });
  return ref.id;
}

export async function getBean(uid, id) {
  const beans = await loadBeans(uid);
  return beans.find((b) => b.id === id) ?? null;
}

/** 원두 정보 수정. fields에 든 필드만 바꾼다. */
export async function updateBean(uid, id, fields) {
  await updateDoc(doc(beansCol(uid), id), fields);
  const bean = cache?.uid === uid && cache.beans.find((b) => b.id === id);
  if (bean) Object.assign(bean, fields);
}

/**
 * 원두의 기준 레시피 지정·해제. key는 recipeKey(method, dripper) ("드립:하리오 V60 NEO(02)" 등).
 * key에 공백·괄호가 있어 FieldPath로 지정한다.
 */
export async function setBaseBrew(uid, beanId, key, brewId) {
  await updateDoc(doc(beansCol(uid), beanId), new FieldPath('baseBrews', key), brewId ?? deleteField());
  const bean = cache?.uid === uid && cache.beans.find((b) => b.id === beanId);
  if (bean) {
    bean.baseBrews = { ...(bean.baseBrews ?? {}) };
    if (brewId) bean.baseBrews[key] = brewId;
    else delete bean.baseBrews[key];
  }
}

export async function deleteBean(uid, id) {
  await deleteDoc(doc(beansCol(uid), id));
  if (cache?.uid === uid) cache.beans = cache.beans.filter((b) => b.id !== id);
}

export function clearBeanCache() {
  cache = null;
}

/** 이전 입력값 자동완성 목록: 최근 구매순, 중복 제거 */
export function recentValues(beans, field) {
  const sorted = [...beans].sort((a, b) => toMillis(b.purchaseDate) - toMillis(a.purchaseDate));
  return [...new Set(sorted.map((b) => b[field]).filter(Boolean))];
}

export function toMillis(v) {
  if (!v) return 0;
  if (typeof v.toMillis === 'function') return v.toMillis(); // Firestore Timestamp
  if (v instanceof Date) return v.getTime();
  return 0;
}

export function toDate(v) {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate();
  return v instanceof Date ? v : null;
}
