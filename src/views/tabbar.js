// 하단 탭 바: 원두 / 기록 / 통계. 엄지가 닿는 아래쪽에 주요 화면 이동을 둔다.
// 이 세 화면에서만 보이고, 상세·레시피·총평·등록 화면(아래에 저장 버튼이 있는 화면)에서는 숨긴다.
import { icon } from '../lib/icons.js';

const TABS = [
  { path: '/', label: '원두', icon: 'bean' },
  { path: '/brews', label: '기록', icon: 'list' },
  { path: '/stats', label: '통계', icon: 'chart' },
];

let nav = null;

function ensureNav() {
  if (nav) return nav;
  nav = document.createElement('nav');
  nav.className = 'tabbar';
  nav.setAttribute('aria-label', '주요 화면');
  nav.innerHTML = TABS.map((t) => `
    <a class="tab" href="#${t.path}" data-path="${t.path}">
      ${icon(t.icon)}
      <span>${t.label}</span>
    </a>`).join('');
  document.body.append(nav);
  return nav;
}

/** 라우터가 화면을 바꿀 때마다 호출. path가 null이면(로그아웃) 숨긴다 */
export function updateTabbar(path) {
  const el = ensureNav();
  const active = TABS.find((t) => t.path === path);
  el.hidden = !active;
  document.body.classList.toggle('has-tabbar', !!active);
  el.querySelectorAll('.tab').forEach((a) => {
    const on = a.dataset.path === path;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}
