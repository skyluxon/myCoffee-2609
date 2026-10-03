// 레시피 만들기 + 결과: 입력을 바꾸면 바로 다시 계산하고, 마음에 들면 저장한다.
import { DRIPPERS as DRIPPER_NAMES, METHODS } from '../constants/options.js';
import { MOKA_POTS } from '../recipe/rules.js';
import { calculateRecipe, recommendedPotSize, referenceDripperFor, toBrewDoc } from '../recipe/calc.js';
import { getBean } from '../beans/repo.js';
import { addBrew, loadBrews, sortBrewsNewest } from '../brews/repo.js';
import { beanSummary } from '../beans/view-model.js';
import { esc, toast } from '../lib/dom.js';
import { back, navigate } from '../router.js';
import { recipeResultHtml } from './recipe-result.js';

const radios = (name, values, labelOf = (v) => v) =>
  values.map((v) => `<label class="chip"><input type="radio" name="${name}" value="${esc(v)}" /><span>${esc(labelOf(v))}</span></label>`).join('');

export function renderRecipe(root, user, { id }) {
  root.innerHTML = '<p class="muted center">불러오는 중…</p>';
  let alive = true;

  Promise.all([getBean(user.uid, id), loadBrews(user.uid)])
    .then(([bean, brews]) => {
      if (!alive) return;
      if (!bean) {
        toast('원두를 찾지 못했어요.');
        navigate('/', { replace: true });
        return;
      }
      const last = sortBrewsNewest(brews.filter((b) => b.beanId === id))[0];
      render(bean, last);
    })
    .catch((err) => {
      console.error('[레시피]', err);
      if (alive) root.innerHTML = '<p class="err center">정보를 불러오지 못했어요.</p>';
    });

  function render(bean, last) {
    // 이 원두로 마지막에 저장한 설정이 있으면 그대로 시작
    const state = {
      method: last?.method ?? '드립',
      // 마지막 저장 설정 → 이 원두용으로 만든 드리퍼 → 첫 드리퍼
      dripper: last?.dripper ?? referenceDripperFor(bean) ?? DRIPPER_NAMES[0],
      servings: last?.servings ?? 1,
      iced: last?.iced ?? false,
      potSize: last?.potSize ?? null,
    };

    root.innerHTML = `
      <header class="topbar">
        <button type="button" class="btn-text back">‹ 원두</button>
        <h1>레시피</h1>
        <span class="topbar-spacer"></span>
      </header>

      <section class="card">
        <p class="recipe-bean"><span class="bean-brand">${esc(bean.brand)}</span><br><strong>${esc(bean.name)}</strong><br><small class="muted">${esc(beanSummary(bean))}</small></p>

        <div class="field"><span>추출 도구</span><div class="chips">${radios('method', METHODS)}</div></div>
        <div class="field drip-only"><span>드리퍼</span><div class="chips">${radios('dripper', DRIPPER_NAMES)}</div></div>
        <div class="field moka-only"><span>포트 크기</span><div class="chips">${radios('potSize', Object.keys(MOKA_POTS), (v) => `${v}컵`)}</div><small class="muted pot-hint"></small></div>

        <div class="row-2">
          <div class="field">
            <span>인원</span>
            <div class="stepper">
              <button type="button" class="step-btn minus" aria-label="한 명 줄이기">−</button>
              <output class="servings" aria-live="polite"></output>
              <button type="button" class="step-btn plus" aria-label="한 명 늘리기">+</button>
            </div>
          </div>
          <div class="field drip-only">
            <span>온도</span>
            <div class="segmented">
              <label><input type="radio" name="iced" value="false" /><span>핫</span></label>
              <label><input type="radio" name="iced" value="true" /><span>아이스</span></label>
            </div>
          </div>
        </div>
      </section>

      <section class="card result" aria-live="polite"></section>

      <div class="sticky-actions">
        <button type="button" class="btn-primary save">이 레시피 저장</button>
      </div>
    `;

    const $ = (s) => root.querySelector(s);
    const check = (name, value) => {
      const el = root.querySelector(`input[name="${name}"][value="${value}"]`);
      if (el) el.checked = true;
    };

    function update() {
      const recipe = calculateRecipe({ ...state, roast: bean.roast, roastDate: bean.roastDate, bean });
      if (state.method === '모카포트') state.potSize = recipe.potSize;

      check('method', state.method);
      check('dripper', state.dripper);
      check('iced', String(state.iced));
      if (state.potSize) check('potSize', state.potSize);
      root.querySelectorAll('.drip-only').forEach((el) => { el.hidden = state.method !== '드립'; });
      root.querySelectorAll('.moka-only').forEach((el) => { el.hidden = state.method !== '모카포트'; });
      $('.pot-hint').textContent = `${state.servings}인분 추천: ${recommendedPotSize(state.servings)}컵`;
      $('.servings').textContent = `${state.servings}인분`;
      $('.minus').disabled = state.servings <= 1;
      $('.result').innerHTML = recipeResultHtml(recipe);
      return recipe;
    }

    root.querySelectorAll('input[name="method"]').forEach((el) => el.addEventListener('change', () => {
      state.method = el.value;
      if (state.method === '모카포트') state.potSize = recommendedPotSize(state.servings);
      update();
    }));
    root.querySelectorAll('input[name="dripper"]').forEach((el) => el.addEventListener('change', () => { state.dripper = el.value; update(); }));
    root.querySelectorAll('input[name="iced"]').forEach((el) => el.addEventListener('change', () => { state.iced = el.value === 'true'; update(); }));
    root.querySelectorAll('input[name="potSize"]').forEach((el) => el.addEventListener('change', () => { state.potSize = Number(el.value); update(); }));
    $('.minus').addEventListener('click', () => { state.servings = Math.max(1, state.servings - 1); update(); });
    $('.plus').addEventListener('click', () => { state.servings = Math.min(10, state.servings + 1); update(); });
    $('.back').addEventListener('click', () => back(`/beans/${encodeURIComponent(bean.id)}`));

    $('.save').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '저장 중…';
      try {
        await addBrew(user.uid, toBrewDoc(update(), bean));
        toast('레시피를 저장했어요.');
        back(`/beans/${encodeURIComponent(bean.id)}`);
      } catch (err) {
        console.error('[레시피 저장]', err);
        toast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
        btn.disabled = false;
        btn.textContent = '이 레시피 저장';
      }
    });

    update();
  }

  return () => { alive = false; };
}
