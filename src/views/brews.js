// 기록: 저장된 레시피 이력과 레시피 하나 보기
import { DRIPPERS as DRIPPER_RULES } from '../recipe/rules.js';
import { checkRecipe, formatClicks, formatTime, tasteAdjustments, trustFor } from '../recipe/calc.js';
import { loadBeans } from '../beans/repo.js';
import { deleteBrew, loadBrews, sortBrewsNewest } from '../brews/repo.js';
import { formatDate } from '../beans/view-model.js';
import { esc, toast } from '../lib/dom.js';
import { back, navigate } from '../router.js';
import { recipeResultHtml } from './recipe-result.js';

/** "드립 · 칼리타 102 · 1인분 · 아이스" */
export function brewSummary(brew) {
  return [
    brew.method,
    brew.method === '드립' ? brew.dripper : null,
    brew.method === '모카포트' ? `${brew.potSize}컵` : null,
    `${brew.servings}인분`,
    brew.iced ? '아이스' : null,
  ].filter(Boolean).join(' · ');
}

/** 저장된 기록 하나를 링크 줄로 */
export function brewRow(brew, beanName) {
  return `
    <li>
      <a class="brew-row" href="#/brews/${encodeURIComponent(brew.id)}">
        <span>
          ${beanName != null ? `<strong>${esc(beanName)}</strong><br>` : ''}
          <span class="muted">${esc(brewSummary(brew))}</span>
        </span>
        <span class="brew-row-side muted">
          ${formatDate(brew.createdAt)}<br>${brew.grindClicks}클릭${brew.cutoffSec != null ? ` · ${formatTime(brew.cutoffSec)}` : ''}
        </span>
      </a>
    </li>`;
}

export function renderBrewList(root, user) {
  root.innerHTML = `
    <header class="topbar">
      <button type="button" class="btn-text back">‹ 원두</button>
      <h1>기록</h1>
      <span class="topbar-spacer"></span>
    </header>
    <section class="brew-list-wrap"><p class="muted center">불러오는 중…</p></section>
  `;
  root.querySelector('.back').addEventListener('click', () => back('/'));

  let alive = true;
  Promise.all([loadBrews(user.uid), loadBeans(user.uid)])
    .then(([brews, beans]) => {
      if (!alive) return;
      const names = new Map(beans.map((b) => [b.id, `${b.brand} ${b.name}`]));
      const list = sortBrewsNewest(brews);
      root.querySelector('.brew-list-wrap').innerHTML = list.length
        ? `<ul class="brew-list card">${list.map((b) => brewRow(b, names.get(b.beanId) ?? `${b.brand} (삭제된 원두)`)).join('')}</ul>`
        : '<div class="card empty"><p class="muted">저장한 레시피가 없어요. 원두 상세에서 레시피를 만들어 보세요.</p></div>';
    })
    .catch((err) => {
      console.error('[기록]', err);
      if (alive) root.querySelector('.brew-list-wrap').innerHTML = '<p class="err center">기록을 불러오지 못했어요.</p>';
    });
  return () => { alive = false; };
}

export function renderBrewDetail(root, user, { id }) {
  root.innerHTML = '<p class="muted center">불러오는 중…</p>';
  let alive = true;

  Promise.all([loadBrews(user.uid), loadBeans(user.uid)])
    .then(([brews, beans]) => {
      if (!alive) return;
      const brew = brews.find((b) => b.id === id);
      if (!brew) {
        toast('기록을 찾지 못했어요.');
        navigate('/brews', { replace: true });
        return;
      }
      const bean = beans.find((b) => b.id === brew.beanId);
      const dripperRule = DRIPPER_RULES[brew.dripper];
      const view = {
        ...brew,
        grindLabel: formatClicks(brew.grindClicks),
        cutoffMeasured: dripperRule?.cutoffMeasured ?? true,
        adjustments: tasteAdjustments(brew.grindClicks, brew.cutoffSec != null),
        trust: trustFor(brew.method, brew.dripper, bean),
      };
      view.issues = checkRecipe(view);

      root.innerHTML = `
        <header class="topbar">
          <button type="button" class="btn-text back">‹ 뒤로</button>
          <h1>저장한 레시피</h1>
          <span class="topbar-spacer"></span>
        </header>
        <section class="card">
          <p class="recipe-bean">
            ${bean ? `<a href="#/beans/${encodeURIComponent(bean.id)}"><span class="bean-brand">${esc(bean.brand)}</span><br><strong>${esc(bean.name)}</strong></a>` : `<strong>${esc(brew.brand)}</strong> <small class="muted">(삭제된 원두)</small>`}
            <br><small class="muted">${esc(brewSummary(brew))} · ${formatDate(brew.createdAt)}</small>
          </p>
          ${recipeResultHtml(view)}
        </section>
        ${bean ? '<button type="button" class="btn-primary again">이 원두로 다시 만들기</button>' : ''}
        <button type="button" class="btn-danger delete">기록 삭제</button>
      `;
      root.querySelector('.back').addEventListener('click', () => back(bean ? `/beans/${encodeURIComponent(bean.id)}` : '/brews'));
      root.querySelector('.again')?.addEventListener('click', () => navigate(`/beans/${encodeURIComponent(bean.id)}/recipe`));
      root.querySelector('.delete').addEventListener('click', async (e) => {
        if (!confirm('이 레시피 기록을 삭제할까요?')) return;
        e.target.disabled = true;
        try {
          await deleteBrew(user.uid, brew.id);
          toast('기록을 삭제했어요.');
          back('/brews');
        } catch (err) {
          console.error('[기록 삭제]', err);
          toast('삭제하지 못했어요.');
          e.target.disabled = false;
        }
      });
    })
    .catch((err) => {
      console.error('[기록]', err);
      if (alive) root.innerHTML = '<p class="err center">기록을 불러오지 못했어요.</p>';
    });

  return () => { alive = false; };
}
