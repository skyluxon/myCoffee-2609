// 원두 목록 (홈): 마시는 중 / 다 마심
// - 마시는 중: A 오늘의 한 잔(최근 레시피 바로 보기) · B 마시는 중 원두(로스팅 경과일, 레시피 버튼) · C 다음 원두 준비(구매 주기, 다시 살 원두, 다음엔 이렇게)
// - 원두가 하나도 없으면: 첫 등록 안내 + 앱 사용 3단계
// - 마시는 중이 비었으면: 상태 안내 + 등록 버튼 + "다시 살래요" 했던 원두의 다시 구매
// - 다 마심: 재구매 의사·별점, 한 줄 요약, 마신 기간, 맛 프로필 미니 레이더로 요약
import { appBar, barTabs } from './appbar.js';
import { brewerIcon, icon } from '../lib/icons.js';
import { signOut } from '../auth.js';
import { REPURCHASE } from '../constants/options.js';
import { loadBeans } from '../beans/repo.js';
import { loadBrews } from '../brews/repo.js';
import { nextTimeMemos, purchaseCycle, relativeDay, todaysBrew } from '../beans/home.js';
import { formatTime } from '../recipe/calc.js';
import { beanSummary, daysSinceRoast, drinkPeriod, formatPrice, formatShortDate, repurchaseCandidates, splitByStatus } from '../beans/view-model.js';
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

/** B. 마시는 중 카드: 로스팅 경과일과 레시피 바로 가기 */
function beanCard(bean) {
  const days = daysSinceRoast(bean.roastDate);
  const age = [days != null && days >= 0 ? `로스팅 ${days}일째` : null, `${relativeDay(bean.purchaseDate)} 구매`].filter(Boolean).join(' · ');
  return `
    <li class="active-card">
      <a class="active-info" href="#/beans/${encodeURIComponent(bean.id)}">
        <span class="bean-brand">${esc(bean.brand)}</span>
        <strong class="bean-name">${esc(bean.name)}</strong>
        <span class="muted small">${esc(beanSummary(bean))}</span>
        <span class="age-chip">${age}</span>
      </a>
      <span class="active-side">
        ${repurchaseBadge(bean)}
        <button type="button" class="btn-pill" data-recipe="${esc(bean.id)}">레시피</button>
      </span>
    </li>`;
}

/** A. 오늘의 한 잔: 마시는 중인 원두로 가장 최근에 저장한 레시피 */
function todayHtml(t) {
  if (!t) return '';
  const { brew, bean, isBase } = t;
  const v = (ic, text) => `<span class="bmini">${icon(ic, { size: 14 })}${text}</span>`;
  return `
    <h2 class="section-title">오늘의 한 잔</h2>
    <a class="today-card" href="#/brews/${encodeURIComponent(brew.id)}">
      <span class="icon-circle">${icon(brewerIcon(brew.method, brew.dripper), { size: 26 })}</span>
      <span class="today-body">
        <span class="muted small">${relativeDay(brew.createdAt)} 내린 레시피${isBase ? ' · ★ 기준' : ''}</span>
        <strong>${esc(bean.name)} · ${esc(brew.method === '드립' ? brew.dripper : brew.method)}</strong>
        <span class="today-vals">${v('bean', `${brew.doseG}g`)}${v('temp', `${brew.tempC}℃`)}${v('grinder', `${brew.grindClicks}`)}${brew.cutoffSec != null ? v('timer', formatTime(brew.cutoffSec)) : ''}</span>
      </span>
      <span class="today-go">바로 내리기</span>
    </a>`;
}

/** C. 다음 원두 준비: 구매 주기 + 다시 살 원두 + 다음엔 이렇게 메모 */
function nextBeanHtml(cycle, candidates, memos) {
  let head;
  if (!cycle.enough) {
    head = `<p class="next-head">${icon('timer', { size: 18 })}구매 기록이 3번 쌓이면 다음 구매일을 알려드려요 <span class="muted small">(지금 ${cycle.purchases}번)</span></p>`;
  } else {
    const msg = cycle.daysLeft > 0 ? `다음 구매까지 ${cycle.daysLeft}일 남았어요.${cycle.alert ? ' 이번엔 무엇을 살까요?' : ''}`
      : cycle.daysLeft === 0 ? '오늘쯤 원두를 살 때예요. 이번엔 무엇을 살까요?'
        : `예상 구매일이 ${-cycle.daysLeft}일 지났어요.`;
    head = `
      <p class="next-head">${icon('timer', { size: 18 })}보통 ${cycle.avgDays}일마다 원두를 샀어요</p>
      <div class="cycle-bar" role="img" aria-label="마지막 구매 후 ${cycle.sinceLast}일, 평균 주기 ${cycle.avgDays}일"><i style="width:${cycle.progress * 100}%"></i><b style="left:${cycle.progress * 100}%"></b></div>
      <div class="cycle-labels"><span>${formatShortDate(cycle.last)} 마지막 구매</span><span class="now">오늘 · ${cycle.sinceLast}일째</span><span>${formatShortDate(cycle.next)}쯤 다음 구매</span></div>
      <p class="next-msg">${msg}</p>`;
  }
  return `
    <h2 class="section-title">다음 원두 준비</h2>
    <section class="next-card${cycle.enough && cycle.alert ? ' alert' : ''}">
      ${head}
      ${candidates.length ? `<ul class="next-rebuy">${candidates.slice(0, 3).map((b) => `
        <li>
          <a href="#/beans/${encodeURIComponent(b.id)}">👍 <b>${esc(b.name)}</b> <span class="muted small">· ${'★'.repeat(b.review.rating)}${b.price != null ? ` · ${formatPrice(b.price)}` : ''}</span></a>
          <button type="button" class="btn-rebuy" data-rebuy="${esc(b.id)}">다시 구매</button>
        </li>`).join('')}</ul>` : ''}
      ${memos.map((m) => `<p class="next-memo">📝 ${esc(m.bean.name)} 총평 · "${esc(m.memo)}"</p>`).join('')}
    </section>`;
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
  let brews = [];
  let groups = { active: [], finished: [] };

  function render() {
    const wrap = $('.bean-list-wrap');
    // 마시는 중이 비었을 때만 다 마심 탭에 개수를 보여 기록이 사라진 게 아님을 알린다
    $('input[name="tab"][value="finished"] + span').textContent = !groups.active.length && groups.finished.length ? `다 마심 ${groups.finished.length}` : '다 마심';

    if (!all.length) {
      wrap.innerHTML = onboardingHtml();
    } else if (lastTab === 'active') {
      wrap.innerHTML = groups.active.length
        ? todayHtml(todaysBrew(all, brews))
          + `<h2 class="section-title">마시는 중 <span class="count">${groups.active.length}</span></h2><ul class="bean-list">${groups.active.map(beanCard).join('')}</ul>`
          + nextBeanHtml(purchaseCycle(all), repurchaseCandidates(all), nextTimeMemos(all))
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
    const recipe = e.target.closest('[data-recipe]');
    if (recipe) navigate(`/beans/${encodeURIComponent(recipe.dataset.recipe)}/recipe`);
  });

  let alive = true;
  Promise.all([loadBeans(user.uid), loadBrews(user.uid)])
    .then(([beans, brewList]) => {
      if (!alive) return;
      all = beans;
      brews = brewList;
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
