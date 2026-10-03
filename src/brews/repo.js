// 레시피 기록(brews) Firestore 읽기·쓰기. 원두와 같이 세션 동안 캐시한다.
import { addDoc, collection, deleteDoc, doc, getDocs, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase.js';
import { asDate } from '../beans/view-model.js';

let cache = null; // { uid, brews: [{ id, ...data }] }

function brewsCol(uid) {
  return collection(db, 'users', uid, 'brews');
}

export async function loadBrews(uid) {
  if (cache?.uid === uid) return cache.brews;
  const snap = await getDocs(brewsCol(uid));
  cache = { uid, brews: snap.docs.map((d) => ({ id: d.id, ...d.data() })) };
  return cache.brews;
}

export async function addBrew(uid, brewDoc) {
  const ref = await addDoc(brewsCol(uid), { ...brewDoc, createdAt: serverTimestamp() });
  if (cache?.uid === uid) cache.brews.push({ id: ref.id, ...brewDoc, createdAt: new Date() });
  return ref.id;
}

export async function deleteBrew(uid, id) {
  await deleteDoc(doc(brewsCol(uid), id));
  if (cache?.uid === uid) cache.brews = cache.brews.filter((b) => b.id !== id);
}

export function clearBrewCache() {
  cache = null;
}

/** 최신순 */
export function sortBrewsNewest(brews) {
  return [...brews].sort((a, b) => (asDate(b.createdAt)?.getTime() ?? 0) - (asDate(a.createdAt)?.getTime() ?? 0));
}
