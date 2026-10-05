// 기록: 저장된 레시피 이력과 레시피 하나 보기
import { appBar } from './appbar.js';
import { brewerIcon, icon } from '../lib/icons.js';
import { DRIPPERS as DRIPPER_RULES, TRUST_LABEL } from '../recipe/rules.js';
import { checkRanges, checkRecipe, checkStructure, formatClicks, formatTime, tasteAdjustments, trustFor } from '../recipe/calc.js';
import { recipeKey } from '../recipe/base.js';
import { loadBeans, setBaseBrew } from '../beans/repo.js';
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

/** 이 brew가 원두의 기준 레시피로 지정돼 있는지 */
export function isBaseBrew(brew, bean) {
  return !!bean && Object.values(bean.baseBrews ?? {}).includes(brew.id);
}

/** 저장된 기록 하나를 카드로: 왼쪽 드리퍼 아이콘, 오른쪽 아이콘+값 */
export function brewRow(brew, beanName, isBase = false) {
  const mini = (ic, v) => `<span class="bmini">${icon(ic, { size: 15 })}${v}</span>`;
  return `
    <li>
      <a class="brew-card" href="#/brews/${encodeURIComponent(brew.id)}">
        <span class="brew-card-icon">
          <span class="icon-circle">${icon(brewerIcon(brew.method, brew.dripper), { size: 28 })}</span>
          ${isBase ? '<span class="base-badge">★ 기준</span>' : ''}
        </span>
        <span class="brew-card-body">
          ${beanName != null ? `<strong class="brew-card-title">${esc(beanName)}</strong>` : ''}
          <span class="brew-card-sub">${esc(brewSummary(brew))}${brew.edited ? ' · <span class="edited-badge">직접 수정</span>' : ''}</span>
          <span class="brew-card-vals">
            ${mini('bean', `${brew.doseG}g`)}
            ${mini('drop', `${brew.waterG}${brew.bypassG ? `+${brew.bypassG}` : ''}g`)}
            ${mini('temp', `${brew.tempC}℃`)}
            ${mini('timer', brew.cutoffSec != null ? formatTime(brew.cutoffSec) : '—')}
            ${mini('grinder', `${brew.grindClicks}`)}
            <span class="bmini muted">${formatDate(brew.createdAt)}</span>
          </span>
        </span>
      </a>
    </li>`;
}

export function renderBrewList(root, user) {
  root.innerHTML = `
    ${appBar({ title: '기록' })}
    <section class="brew-list-wrap"><p class="muted center">불러오는 중…</p></section>
  `;
  let alive = true;
  Promise.all([loadBrews(user.uid), loadBeans(user.uid)])
    .then(([brews, beans]) => {
      if (!alive) return;
      const byId = new Map(beans.map((b) => [b.id, b]));
      const list = sortBrewsNewest(brews);
      const nameOf = (b) => (byId.has(b.beanId) ? `${byId.get(b.beanId).brand} ${byId.get(b.beanId).name}` : `${b.brand} (삭제된 원두)`);
      root.querySelector('.brew-list-wrap').innerHTML = list.length
        ? `<ul class="brew-list card">${list.map((b) => brewRow(b, nameOf(b), isBaseBrew(b, byId.get(b.beanId)))).join('')}</ul>`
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
      };
      const base = isBaseBrew(brew, bean);
      if (base) {
        view.trust = { status: 'base', label: TRUST_LABEL.base, source: '이 원두의 기준 레시피로 지정돼 있어요. 다음에 레시피를 만들면 이 값에서 시작해요.' };
      } else if (brew.edited) {
        view.trust = { status: 'edited', label: TRUST_LABEL.edited, source: '직접 수정해서 저장한 레시피예요. 맛있었다면 기준 레시피로 지정하세요.' };
      } else {
        view.trust = trustFor(brew.method, brew.dripper, bean);
      }
      // 사용자가 정한 값(기준·직접 수정)은 규칙 범위를 벗어나도 참고로만
      if (base || brew.edited) {
        view.issues = checkStructure(view);
        view.notes = checkRanges(view);
      } else {
        view.issues = checkRecipe(view);
      }
      const key = recipeKey(brew.method, brew.dripper);

      root.innerHTML = `
        ${appBar({ title: '저장한 레시피', back: '뒤로' })}
        <section class="card">
          <p class="recipe-bean">
            ${bean ? `<a href="#/beans/${encodeURIComponent(bean.id)}"><span class="bean-brand">${esc(bean.brand)}</span><br><strong>${esc(bean.name)}</strong></a>` : `<strong>${esc(brew.brand)}</strong> <small class="muted">(삭제된 원두)</small>`}
            <br><small class="muted">${esc(brewSummary(brew))} · ${formatDate(brew.createdAt)}</small>
          </p>
          ${recipeResultHtml(view)}
        </section>
        ${bean ? `<button type="button" class="btn-secondary toggle-base">${base ? '기준 레시피 해제' : `★ 이 원두의 ${brew.method === '드립' ? brew.dripper : brew.method} 기준 레시피로 지정`}</button>` : ''}
        ${bean ? '<button type="button" class="btn-primary again">이 원두로 다시 만들기</button>' : ''}
        <button type="button" class="btn-danger delete">기록 삭제</button>
      `;
      root.querySelector('.back').addEventListener('click', () => back(bean ? `/beans/${encodeURIComponent(bean.id)}` : '/brews'));
      root.querySelector('.again')?.addEventListener('click', () => navigate(`/beans/${encodeURIComponent(bean.id)}/recipe`));
      root.querySelector('.toggle-base')?.addEventListener('click', async (e) => {
        e.target.disabled = true;
        try {
          await setBaseBrew(user.uid, bean.id, key, base ? null : brew.id);
          toast(base ? '기준 레시피를 해제했어요.' : '기준 레시피로 지정했어요.');
          renderBrewDetail(root, user, { id });
        } catch (err) {
          console.error('[기준 레시피]', err);
          toast('바꾸지 못했어요. 잠시 후 다시 시도해 주세요.');
          e.target.disabled = false;
        }
      });
      root.querySelector('.delete').addEventListener('click', async (e) => {
        if (!confirm(base ? '이 원두의 기준 레시피예요. 삭제하면 기준 지정도 풀려요. 삭제할까요?' : '이 레시피 기록을 삭제할까요?')) return;
        e.target.disabled = true;
        try {
          if (base) await setBaseBrew(user.uid, bean.id, key, null);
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
