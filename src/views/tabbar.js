// 하단 탭 바: 원두 / 기록 / 통계. 엄지가 닿는 아래쪽에 주요 화면 이동을 둔다.
// 이 세 화면에서만 보이고, 상세·레시피·총평·등록 화면(아래에 저장 버튼이 있는 화면)에서는 숨긴다.
const TABS = [
  { path: '/', label: '원두', icon: 'coffee' },
  { path: '/brews', label: '기록', icon: 'list' },
  { path: '/stats', label: '통계', icon: 'chart' },
];

// 아이콘 (선 아이콘, currentColor로 활성 색을 따른다)
const ICONS = {
  coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3c0 1 1 1.5 1 2.5S8 7 8 7M12 3c0 1 1 1.5 1 2.5S12 7 12 7"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  chart: '<path d="M4 20h16"/><rect x="5" y="11" width="3" height="7" rx="1"/><rect x="10.5" y="6" width="3" height="12" rx="1"/><rect x="16" y="13" width="3" height="5" rx="1"/>',
};

let nav = null;

function ensureNav() {
  if (nav) return nav;
  nav = document.createElement('nav');
  nav.className = 'tabbar';
  nav.setAttribute('aria-label', '주요 화면');
  nav.innerHTML = TABS.map((t) => `
    <a class="tab" href="#${t.path}" data-path="${t.path}">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[t.icon]}</svg>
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
