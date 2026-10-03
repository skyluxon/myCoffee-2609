// 원두 목록 (홈): 마시는 중 / 다 마심, 최근 구매순, 재구매 의사 배지
import { signOut } from '../auth.js';
import { REPURCHASE } from '../constants/options.js';
import { loadBeans } from '../beans/repo.js';
import { beanSummary, formatDate, splitByStatus } from '../beans/view-model.js';
import { esc } from '../lib/dom.js';
import { navigate } from '../router.js';

// 탭 선택은 세션 동안 기억한다 (상세에서 돌아왔을 때 같은 탭)
let lastTab = 'active';

function repurchaseBadge(bean) {
  const r = REPURCHASE.find((x) => x.value === bean.review?.repurchase);
  return r ? `<span class="badge" title="${esc(r.label)}" aria-label="재구매 의사: ${esc(r.label)}">${r.emoji}</span>` : '';
}

function beanCard(bean) {
  return `
    <li>
      <a class="bean-card" href="#/beans/${encodeURIComponent(bean.id)}">
        <div class="bean-card-main">
          <span class="bean-brand">${esc(bean.brand)}</span>
          <strong class="bean-name">${esc(bean.name)}</strong>
          <span class="muted">${esc(beanSummary(bean))}</span>
        </div>
        <div class="bean-card-side">
          ${repurchaseBadge(bean)}
          <span class="muted small">${formatDate(bean.purchaseDate)}</span>
        </div>
      </a>
    </li>`;
}

export function renderBeanList(root, user) {
  root.innerHTML = `
    <header class="topbar">
      <h1>☕ myCoffee</h1>
      <span class="topbar-actions">
        <a class="btn-text" href="#/brews">기록</a>
        <button id="logout" class="btn-text">로그아웃</button>
      </span>
    </header>
    <div class="segmented tabs" role="tablist" aria-label="원두 상태">
      <label><input type="radio" name="tab" value="active" /><span>마시는 중 <b class="count-active"></b></span></label>
      <label><input type="radio" name="tab" value="finished" /><span>다 마심 <b class="count-finished"></b></span></label>
    </div>
    <section class="bean-list-wrap"><p class="muted center">불러오는 중…</p></section>
    <div class="sticky-actions">
      <button class="btn-primary new-bean">+ 원두 등록</button>
    </div>
  `;
  const $ = (s) => root.querySelector(s);
  $('#logout').addEventListener('click', () => signOut());
  $('.new-bean').addEventListener('click', () => navigate('/beans/new'));
  root.querySelector(`input[name="tab"][value="${lastTab}"]`).checked = true;

  let groups = { active: [], finished: [] };

  function render() {
    const list = groups[lastTab];
    $('.count-active').textContent = groups.active.length || '';
    $('.count-finished').textContent = groups.finished.length || '';
    if (list.length) {
      $('.bean-list-wrap').innerHTML = `<ul class="bean-list">${list.map(beanCard).join('')}</ul>`;
    } else if (lastTab === 'active') {
      $('.bean-list-wrap').innerHTML = `<div class="card empty"><p>마시는 중인 원두가 없어요.</p><p class="muted">봉투 사진을 찍어 원두를 등록해 보세요.</p></div>`;
    } else {
      $('.bean-list-wrap').innerHTML = `<div class="card empty"><p class="muted">다 마신 원두가 아직 없어요.</p></div>`;
    }
  }

  root.querySelectorAll('input[name="tab"]').forEach((r) => r.addEventListener('change', () => {
    lastTab = r.value;
    render();
  }));

  let alive = true;
  loadBeans(user.uid)
    .then((beans) => {
      if (!alive) return;
      groups = splitByStatus(beans);
      render();
    })
    .catch((err) => {
      console.error('[원두 목록]', err);
      if (alive) $('.bean-list-wrap').innerHTML = '<p class="err center">목록을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>';
    });

  return () => { alive = false; };
}
