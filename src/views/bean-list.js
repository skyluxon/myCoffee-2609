// 원두 목록 (홈): 마시는 중 / 다 마심
// - 원두가 하나도 없으면: 첫 등록 안내 + 앱 사용 3단계
// - 마시는 중이 비었으면: 상태 안내 + 등록 버튼 + "다시 살래요" 했던 원두의 다시 구매
// - 다 마심: 재구매 의사·별점, 한 줄 요약, 마신 기간, 맛 프로필 미니 레이더로 요약
import { appBar, barTabs } from './appbar.js';
import { icon } from '../lib/icons.js';
import { signOut } from '../auth.js';
import { REPURCHASE } from '../constants/options.js';
import { loadBeans } from '../beans/repo.js';
import { beanSummary, drinkPeriod, formatDate, repurchaseCandidates, splitByStatus } from '../beans/view-model.js';
import { esc } from '../lib/dom.js';
import { navigate } from '../router.js';
import { radarMini } from './radar.js';

// 탭 선택은 세션 동안 기억한다 (상세에서 돌아왔을 때 같은 탭)
let lastTab = 'active';

const stars = (n) => `<span class="stars" aria-label="평점 ${n}점">${'★'.repeat(n)}<span class="muted">${'☆'.repeat(5 - n)}</span></span>`;

function repurchaseBadge(bean) {
  const r = REPURCHASE.find((x) => x.value === bean.review?.repurchase);
  return r ? `<span class="badge" title="${esc(r.label)}" aria-label="재구매 의사: ${esc(r.label)}">${r.emoji}</span>` : '';
}

/** 마시는 중 카드 */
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

/** 다 마심 요약 카드: 왼쪽 재구매 의사·별점, 가운데 정보·한 줄 요약·마신 기간, 오른쪽 미니 레이더 */
function finishedCard(bean) {
  const r = bean.review;
  const rep = r && REPURCHASE.find((x) => x.value === r.repurchase);
  return `
    <li>
      <a class="fin-card" href="#/beans/${encodeURIComponent(bean.id)}">
        <span class="fin-left">
          ${r ? `<span class="fin-emoji" aria-label="재구매 의사: ${esc(rep?.label ?? '')}">${rep?.emoji ?? ''}</span>${stars(r.rating)}`
            : `<span class="fin-noreview">${icon('star', { size: 20 })}총평 쓰기</span>`}
        </span>
        <span class="fin-mid">
          <span class="bean-brand">${esc(bean.brand)}</span>
          <strong class="bean-name">${esc(bean.name)}</strong>
          <span class="muted small">${esc(beanSummary(bean))}</span>
          ${r?.summary ? `<span class="fin-summary">“${esc(r.summary)}”</span>` : ''}
          <span class="muted small">${drinkPeriod(bean)}${bean.weightG ? ` · ${bean.weightG}g` : ''}</span>
        </span>
        <span class="fin-right">${r?.tasting ? radarMini(r.tasting) : ''}</span>
      </a>
    </li>`;
}

/** ① 처음 사용 (원두 0개) */
function onboardingHtml() {
  return `
    <div class="empty-state">
      <span class="empty-icon">${icon('bean', { size: 40 })}</span>
      <h2>첫 원두를 등록해 볼까요?</h2>
      <p class="muted">봉투나 상품 페이지를 찍으면<br>원산지·로스팅·컵노트를 읽어 와요.</p>
      <button type="button" class="btn-primary empty-cta">${icon('camera', { size: 20 })}사진으로 원두 등록</button>
      <ol class="steps-intro">
        <li><b>원두 등록</b> — 사진 한 장이면 돼요</li>
        <li><b>레시피 만들기</b> — 드리퍼에 맞춘 분쇄·온도·분리 시간</li>
        <li><b>다 마시면 총평</b> — 다음에 살지 기억해 둬요</li>
      </ol>
    </div>`;
}

/** ② 마시는 중이 비었을 때 */
function noActiveHtml(candidates) {
  return `
    <div class="empty-state compact">
      <span class="empty-icon">${icon('cup', { size: 34 })}</span>
      <h2>마시는 중인 원두가 없어요</h2>
      <p class="muted">새 원두를 등록하거나, 좋았던 원두를 다시 사 보세요.</p>
      <button type="button" class="btn-primary empty-cta">${icon('camera', { size: 20 })}사진으로 원두 등록</button>
    </div>
    ${candidates.length ? `
      <h2 class="section-title">👍 다시 살래요 했던 원두</h2>
      <ul class="rebuy-list">
        ${candidates.map((b) => `
          <li class="rebuy">
            <a class="rebuy-info" href="#/beans/${encodeURIComponent(b.id)}">
              <strong>${esc(b.name)}</strong>
              <span class="muted small">${esc(b.brand)} · ${stars(b.review.rating)}${Object.keys(b.baseBrews ?? {}).length ? ' · 기준 레시피 있음' : ''}</span>
            </a>
            <button type="button" class="btn-rebuy" data-rebuy="${esc(b.id)}">다시 구매</button>
          </li>`).join('')}
      </ul>
      <p class="muted small center">'다시 구매'를 누르면 지난 정보가 채워진 등록 화면이 열려요.</p>` : ''}`;
}

export function renderBeanList(root, user) {
  root.innerHTML = `
    ${appBar({
      title: 'myCoffee',
      logo: true,
      actions: `
        <button type="button" class="btn-add new-bean">${icon('plus', { size: 18 })}원두 등록</button>
        <span class="menu-wrap">
          <button type="button" class="appbar-btn menu-toggle" aria-label="메뉴" aria-haspopup="true" aria-expanded="false">${icon('more')}</button>
          <span class="menu-pop" hidden>
            <span class="menu-user"></span>
            <button type="button" id="logout" class="menu-item">로그아웃</button>
          </span>
        </span>`,
      tabs: barTabs('tab', [{ value: 'active', label: '마시는 중' }, { value: 'finished', label: '다 마심' }], lastTab),
    })}
    <section class="bean-list-wrap"><p class="muted center">불러오는 중…</p></section>
  `;
  const $ = (s) => root.querySelector(s);
  $('#logout').addEventListener('click', () => signOut());
  // ⋮ 메뉴: 거의 안 쓰는 로그아웃은 여기에 (실수로 누르지 않게)
  $('.menu-user').textContent = user.email ?? user.displayName ?? '';
  const toggleMenu = (open) => {
    $('.menu-pop').hidden = !open;
    $('.menu-toggle').setAttribute('aria-expanded', String(open));
  };
  $('.menu-toggle').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu($('.menu-pop').hidden); });
  const closeMenu = (e) => { if (!e.target.closest('.menu-wrap')) toggleMenu(false); };
  document.addEventListener('click', closeMenu);
  $('.new-bean').addEventListener('click', () => navigate('/beans/new'));

  let all = [];
  let groups = { active: [], finished: [] };

  function render() {
    const wrap = $('.bean-list-wrap');
    // 마시는 중이 비었을 때만 다 마심 탭에 개수를 보여 기록이 사라진 게 아님을 알린다
    $('input[name="tab"][value="finished"] + span').textContent = !groups.active.length && groups.finished.length ? `다 마심 ${groups.finished.length}` : '다 마심';

    if (!all.length) {
      wrap.innerHTML = onboardingHtml();
    } else if (lastTab === 'active') {
      wrap.innerHTML = groups.active.length
        ? `<ul class="bean-list">${groups.active.map(beanCard).join('')}</ul>`
        : noActiveHtml(repurchaseCandidates(all));
    } else {
      wrap.innerHTML = groups.finished.length
        ? `<ul class="bean-list">${groups.finished.map(finishedCard).join('')}</ul>`
        : `<div class="empty-state compact"><span class="empty-icon">${icon('star', { size: 30 })}</span><h2>다 마신 원두가 아직 없어요</h2><p class="muted">원두 상세에서 "다 마심"을 누르면 여기에 총평과 함께 모여요.</p></div>`;
    }
  }

  root.querySelectorAll('input[name="tab"]').forEach((r) => r.addEventListener('change', () => {
    lastTab = r.value;
    render();
  }));
  $('.bean-list-wrap').addEventListener('click', (e) => {
    if (e.target.closest('.empty-cta')) navigate('/beans/new');
    const rebuy = e.target.closest('[data-rebuy]');
    if (rebuy) navigate(`/beans/${encodeURIComponent(rebuy.dataset.rebuy)}/repurchase`);
  });

  let alive = true;
  loadBeans(user.uid)
    .then((beans) => {
      if (!alive) return;
      all = beans;
      groups = splitByStatus(beans);
      render();
    })
    .catch((err) => {
      console.error('[원두 목록]', err);
      if (alive) $('.bean-list-wrap').innerHTML = '<p class="err center">목록을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>';
    });

  return () => {
    alive = false;
    document.removeEventListener('click', closeMenu);
  };
}
