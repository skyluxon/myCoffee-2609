// 원두 총평 작성·수정: 대부분 탭으로 끝나게. 글은 선택.
import { REPURCHASE } from '../constants/options.js';
import { getBean, updateBean } from '../beans/repo.js';
import { loadBrews, sortBrewsNewest } from '../brews/repo.js';
import { TASTING_ITEMS, buildReview, feltNoteChoices, initialReviewValues, validateReview } from '../beans/review.js';
import { formatDate } from '../beans/view-model.js';
import { esc, toast } from '../lib/dom.js';
import { back, navigate } from '../router.js';
import { brewSummary } from './brews.js';

const scoreRow = (name, value, labels = ['1', '2', '3', '4', '5']) => `
  <div class="score-row" role="radiogroup">
    ${labels.map((l, i) => `<label class="score"><input type="radio" name="${name}" value="${i + 1}" ${Number(value) === i + 1 ? 'checked' : ''} /><span>${l}</span></label>`).join('')}
  </div>`;

export function renderReview(root, user, { id }) {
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
      render(bean, sortBrewsNewest(brews.filter((b) => b.beanId === bean.id)));
    })
    .catch((err) => {
      console.error('[총평]', err);
      if (alive) root.innerHTML = '<p class="err center">정보를 불러오지 못했어요.</p>';
    });

  function render(bean, beanBrews) {
    const v = initialReviewValues(bean, beanBrews);
    let felt = [...v.feltNotes];
    const baseIds = Object.values(bean.baseBrews ?? {});

    root.innerHTML = `
      <header class="topbar">
        <button type="button" class="btn-text back">‹ 원두</button>
        <h1>${bean.review ? '총평 수정' : '원두 총평'}</h1>
        <span class="topbar-spacer"></span>
      </header>
      <p class="recipe-bean"><span class="bean-brand">${esc(bean.brand)}</span><br><strong>${esc(bean.name)}</strong></p>

      <form class="review-form" novalidate>
        <section class="card">
          <div class="field" data-field="repurchase">
            <span>다시 살래요?</span>
            <div class="repurchase-row">
              ${REPURCHASE.map((r) => `<label class="repurchase"><input type="radio" name="repurchase" value="${r.value}" ${v.repurchase === r.value ? 'checked' : ''} /><span><b>${r.emoji}</b>${esc(r.label)}</span></label>`).join('')}
            </div>
            <small class="error"></small>
          </div>
          <div class="field" data-field="rating">
            <span>평점</span>
            ${scoreRow('rating', v.rating, ['★', '★★', '★★★', '★★★★', '★★★★★'])}
            <small class="error"></small>
          </div>
        </section>

        <section class="card">
          <h2>맛 프로필 <small class="muted">(1 약함 ~ 5 강함)</small></h2>
          ${TASTING_ITEMS.map(({ key, label }) => `
            <div class="field tasting" data-field="tasting.${key}">
              <span>${label}</span>
              ${scoreRow(`tasting.${key}`, v.tasting?.[key])}
              <small class="error"></small>
            </div>`).join('')}
        </section>

        <section class="card">
          <h2>실제로 느낀 향미</h2>
          <p class="muted small">라벨 컵노트 중 느낀 것만 고르고, 없는 향미는 직접 추가하세요.</p>
          <div class="chips felt-chips"></div>
          <div class="inline-add">
            <input name="feltInput" autocomplete="off" placeholder="예: 다크초콜릿 (쉼표로 여러 개)" enterkeyhint="done" />
            <button type="button" class="btn-secondary add-felt">추가</button>
          </div>
        </section>

        ${beanBrews.length ? `
        <section class="card">
          <h2>베스트 레시피</h2>
          <div class="best-list">
            <label class="best"><input type="radio" name="bestBrewId" value="" ${!v.bestBrewId ? 'checked' : ''} /><span>고르지 않음</span></label>
            ${beanBrews.map((b) => `
              <label class="best">
                <input type="radio" name="bestBrewId" value="${esc(b.id)}" ${v.bestBrewId === b.id ? 'checked' : ''} />
                <span>${baseIds.includes(b.id) ? '<span class="base-badge">★ 기준</span> ' : ''}${esc(brewSummary(b))}<br><small class="muted">${formatDate(b.createdAt)} · ${b.doseG}g/${b.waterG}g · ${b.tempC}℃ · ${b.grindClicks}클릭</small></span>
              </label>`).join('')}
          </div>
        </section>` : ''}

        <section class="card">
          <label class="field"><span>한 줄 요약 <em class="optional">(선택)</em></span><input name="summary" maxlength="80" value="${esc(v.summary ?? '')}" placeholder="예: 부드럽고 달아서 매일 마시기 좋음" /></label>
          <label class="field"><span>다음엔 이렇게 <em class="optional">(선택)</em></span><textarea name="nextTime" rows="2" maxlength="200" placeholder="예: 다음엔 200g으로 사기, 칼리타로 진하게">${esc(v.nextTime ?? '')}</textarea></label>
        </section>

        <div class="sticky-actions">
          <button type="submit" class="btn-primary save">총평 저장</button>
        </div>
      </form>
    `;

    const $ = (s) => root.querySelector(s);
    const form = $('form');

    function renderFelt() {
      $('.felt-chips').innerHTML = feltNoteChoices(bean, felt).map((n) => `
        <label class="chip"><input type="checkbox" value="${esc(n)}" ${felt.includes(n) ? 'checked' : ''} /><span>${esc(n)}</span></label>`).join('')
        || '<p class="muted small">라벨에 컵노트가 없어요. 느낀 향미를 직접 추가하세요.</p>';
    }
    $('.felt-chips').addEventListener('change', (e) => {
      const n = e.target.value;
      felt = e.target.checked ? [...felt, n] : felt.filter((x) => x !== n);
    });
    function addFelt() {
      const input = form.elements.feltInput;
      for (const n of input.value.split(',').map((s) => s.trim()).filter(Boolean)) if (!felt.includes(n)) felt.push(n);
      input.value = '';
      renderFelt();
    }
    $('.add-felt').addEventListener('click', addFelt);
    form.elements.feltInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); addFelt(); }
    });

    form.addEventListener('change', (e) => {
      const f = e.target.closest('.field.invalid');
      if (f) { f.classList.remove('invalid'); f.querySelector('.error').textContent = ''; }
    });

    const picked = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value ?? null;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.elements.feltInput.value.trim()) addFelt();
      const values = {
        repurchase: picked('repurchase'),
        rating: picked('rating'),
        tasting: Object.fromEntries(TASTING_ITEMS.map(({ key }) => [key, picked(`tasting.${key}`)])),
        feltNotes: felt,
        bestBrewId: picked('bestBrewId'),
        summary: form.elements.summary.value,
        nextTime: form.elements.nextTime.value,
      };
      const errors = validateReview(values);
      root.querySelectorAll('.field.invalid').forEach((f) => f.classList.remove('invalid'));
      if (errors.length) {
        for (const { field, message } of errors) {
          const el = root.querySelector(`[data-field="${field}"]`);
          el?.classList.add('invalid');
          if (el) el.querySelector('.error').textContent = message;
        }
        root.querySelector('.field.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      const btn = $('.save');
      btn.disabled = true;
      btn.textContent = '저장 중…';
      try {
        await updateBean(user.uid, bean.id, { review: buildReview(values) });
        toast('총평을 저장했어요.');
        back(`/beans/${encodeURIComponent(bean.id)}`);
      } catch (err) {
        console.error('[총평 저장]', err);
        toast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
        btn.disabled = false;
        btn.textContent = '총평 저장';
      }
    });

    $('.back').addEventListener('click', () => back(`/beans/${encodeURIComponent(bean.id)}`));
    renderFelt();
  }

  return () => { alive = false; };
}
