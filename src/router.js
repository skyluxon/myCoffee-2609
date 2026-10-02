// 해시 기반 라우터. (Hosting 설정 없이 새로고침·뒤로가기가 동작)
const routes = [];
let current = null;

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
  if (replace) history.replaceState(null, '', `#${path}`);
  else if (currentPath() !== path) { location.hash = path; return; } // hashchange가 다시 그린다
  resolve();
}

export function resolve() {
  const path = currentPath();
  for (const r of routes) {
    const m = r.regex.exec(path);
    if (m) {
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      current?.cleanup?.();
      current = { cleanup: r.render(params) };
      window.scrollTo(0, 0);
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
}
