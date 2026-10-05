// 해시 기반 라우터. (Hosting 설정 없이 새로고침·뒤로가기가 동작)
const routes = [];
let current = null;
const routeListeners = [];

/** 화면이 바뀔 때마다 fn(path) 호출. 로그아웃으로 라우터가 멈추면 fn(null) */
export function onRouteChange(fn) {
  routeListeners.push(fn);
}
// 앱 안에서 몇 번째 화면인지 history.state.depth에 적어 둔다. (0 = 처음 연 화면)
// 뒤로 갈 앱 화면이 있는지 알아야 back()이 앱 밖으로 나가지 않는다.
let lastDepth = -1;

/** pattern 예: '/', '/beans/new', '/beans/:id' */
export function route(pattern, render) {
  const keys = [];
  const regex = new RegExp(
    '^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$',
  );
  routes.push({ regex, keys, render });
}

export function currentPath() {
  return location.hash.replace(/^#/, '') || '/';
}

export function navigate(path, { replace = false } = {}) {
  if (replace) history.replaceState({ depth: history.state?.depth ?? 0 }, '', `#${path}`);
  else if (currentPath() !== path) { location.hash = path; return; } // hashchange가 다시 그린다
  resolve();
}

/** 앱 안의 이전 화면으로. 이전 화면이 없으면(주소로 바로 연 경우) fallback으로 */
export function back(fallback = '/') {
  if ((history.state?.depth ?? 0) > 0) history.back();
  else navigate(fallback, { replace: true });
}

export function resolve() {
  // 상태가 없는 기록 = 새로 앞으로 이동한 화면
  const depth = history.state?.depth ?? lastDepth + 1;
  if (history.state?.depth == null) history.replaceState({ depth }, '');
  lastDepth = depth;
  const path = currentPath();
  for (const r of routes) {
    const m = r.regex.exec(path);
    if (m) {
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      current?.cleanup?.();
      current = { cleanup: r.render(params) };
      window.scrollTo(0, 0);
      routeListeners.forEach((fn) => fn(path));
      return;
    }
  }
  navigate('/', { replace: true });
}

export function startRouter() {
  window.removeEventListener('hashchange', resolve); // 중복 등록 방지
  window.addEventListener('hashchange', resolve);
  resolve();
}

export function stopRouter() {
  window.removeEventListener('hashchange', resolve);
  current?.cleanup?.();
  current = null;
  routeListeners.forEach((fn) => fn(null));
}
