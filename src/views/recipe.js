// 레시피 만들기 + 결과: 입력을 바꾸면 바로 다시 계산하고, 마음에 들면 저장한다.
// - 이 원두·드리퍼의 기준 레시피가 있으면 거기서 시작한다.
// - "직접 수정"으로 수치·단계를 고쳐 저장하고, 기준 레시피로 지정할 수 있다.
import { appBar } from './appbar.js';
import { brewerIcon, icon } from '../lib/icons.js';
import { DRIPPERS as DRIPPER_NAMES, METHODS } from '../constants/options.js';
import { MOKA_POTS } from '../recipe/rules.js';
import { calculateRecipe, formatTime, roundTo, recommendedPotSize, referenceDripperFor, toBrewDoc } from '../recipe/calc.js';
import { applyEdits, findBaseBrew, findPreviousBaseBrew, markFromPrevious, previousBaseSetting, parseTime, recipeFromBase, recipeKey } from '../recipe/base.js';
import { getBean, loadBeans, setBaseBrew } from '../beans/repo.js';
import { addBrew, loadBrews, sortBrewsNewest } from '../brews/repo.js';
import { beanSummary } from '../beans/view-model.js';
import { dripperHintFromCupNotes } from '../recipe/cupnote-hint.js';
import { esc, options, toast } from '../lib/dom.js';
import { back, navigate } from '../router.js';
import { recipeResultHtml } from './recipe-result.js';

const FLOWS = ['가늘게', '중간', '굵게'];
const PATTERNS = ['원형(안→밖)', '작은 원', '센터'];

/** 동그라미 아이콘 타일로 고르기 (추출 도구·드리퍼) */
const iconTiles = (name, items) => `
  <div class="icon-tiles" role="radiogroup">
    ${items.map(({ value, label, ic }) => `<label class="icon-tile"><input type="radio" name="${name}" value="${esc(value)}" /><span class="icon-circle">${icon(ic, { size: 30 })}</span><span class="icon-tile-label">${esc(label)}</span></label>`).join('')}
  </div>`;
const DRIPPER_SHORT = { '하리오 V60 NEO(02)': 'V60 NEO', '칼리타 102': '칼리타 102', 기타: '기타' };

const radios = (name, values, labelOf = (v) => v) =>
  values.map((v) => `<label class="chip"><input type="radio" name="${name}" value="${esc(v)}" /><span>${esc(labelOf(v))}</span></label>`).join('');

// 단계 물은 "이번에 붓는 양"으로 입력받는다. (로스터리 레시피·사용자 습관이 붓는 양 기준)
// 저장값(steps.waterG)은 누적 물량이라 읽을 때 누적으로 바꾸고, 칸 아래에 누적을 보여준다.
function editStepRow(s, i, prevWaterG = 0) {
  const pour = Number(s.waterG) - prevWaterG;
  return `
    <tr data-index="${i}">
      <td><input class="e-at" inputmode="numeric" value="${esc(formatTime(s.atSec))}" aria-label="${i + 1}단계 시작 (분:초)" /></td>
      <td><input class="e-label" value="${esc(s.label)}" aria-label="${i + 1}단계 이름" /></td>
      <td><input class="e-pour" type="number" inputmode="numeric" value="${Number.isFinite(pour) ? esc(pour) : ''}" aria-label="${i + 1}단계 붓는 물(g)" /><small class="e-cum muted">누적 ${esc(s.waterG)}g</small></td>
      <td>
        <select class="e-flow" aria-label="물줄기">${options(FLOWS, s.flow ?? '', '—')}</select>
        <select class="e-pattern" aria-label="붓는 방식">${options(PATTERNS, s.pattern ?? '', '—')}</select>
      </td>
      <td><button type="button" class="btn-text e-remove" aria-label="${i + 1}단계 삭제">×</button></td>
    </tr>`;
}

function editFormHtml(r) {
  const pours = r.steps.filter((s) => s.label !== '분리');
  const isDrip = r.method === '드립';
  return `
    <div class="edit-form">
      <p class="muted small">계산값에서 바꾸고 싶은 칸만 고치세요. 분쇄·분리는 ±10 버튼으로 맛 조정 안내대로 바꿀 수 있어요.</p>
      <div class="row-2">
        <label class="field"><span>원두 (g)</span><input name="e-dose" type="number" inputmode="decimal" step="any" value="${r.doseG}" /></label>
        <label class="field"><span>${r.iceG != null ? '뜨거운 물' : '물'} (g)</span><input name="e-water" type="number" inputmode="numeric" value="${r.waterG}" /></label>
      </div>
      <div class="row-2">
        ${r.iceG != null ? `<label class="field"><span>얼음 (g)</span><input name="e-ice" type="number" inputmode="numeric" value="${r.iceG}" /></label>` : ''}
        <label class="field"><span>물 온도 (℃)</span><input name="e-temp" type="number" inputmode="numeric" value="${r.tempC}" /></label>
        <label class="field"><span>추출 후 물 추가 (g)</span><input name="e-bypass" type="number" inputmode="numeric" placeholder="없으면 비움" value="${r.bypassG ?? ''}" /></label>
      </div>
      <div class="field">
        <span>분쇄 (클릭)</span>
        <div class="stepper wide">
          <button type="button" class="step-btn" data-adjust="e-grind" data-by="-10">−10</button>
          <input name="e-grind" type="number" inputmode="numeric" value="${r.grindClicks}" />
          <button type="button" class="step-btn" data-adjust="e-grind" data-by="10">+10</button>
        </div>
        <small class="muted e-grind-label"></small>
      </div>
      ${isDrip ? `
      <div class="field">
        <span>드리퍼 분리 (분:초, 비우면 다 빠질 때까지)</span>
        <div class="stepper wide">
          <button type="button" class="step-btn" data-adjust="e-cutoff" data-by="-10">−10초</button>
          <input name="e-cutoff" inputmode="numeric" value="${esc(formatTime(r.cutoffSec))}" />
          <button type="button" class="step-btn" data-adjust="e-cutoff" data-by="10">+10초</button>
        </div>
      </div>` : ''}
      <h3>단계 <small class="muted">(시작 · 이름 · 붓는 물(g) · 물줄기/방식)</small></h3>
      <table class="steps-table edit-steps"><tbody>${pours.map((s, i) => editStepRow(s, i, pours[i - 1]?.waterG ?? 0)).join('')}</tbody></table>
      <button type="button" class="btn-secondary e-add">+ 단계 추가</button>
      <div class="edit-check" aria-live="polite"></div>
    </div>`;
}

export function renderRecipe(root, user, { id }) {
  root.innerHTML = '<p class="muted center">불러오는 중…</p>';
  let alive = true;

  Promise.all([getBean(user.uid, id), loadBrews(user.uid), loadBeans(user.uid)])
    .then(([bean, brews, beans]) => {
      if (!alive) return;
      if (!bean) {
        toast('원두를 찾지 못했어요.');
        navigate('/', { replace: true });
        return;
      }
      render(bean, brews, beans);
    })
    .catch((err) => {
      console.error('[레시피]', err);
      if (alive) root.innerHTML = '<p class="err center">정보를 불러오지 못했어요.</p>';
    });

  function render(bean, brews, beans) {
    // 이 원두로 마지막에 저장한 설정 → (다시 산 원두면) 지난번 같은 원두의 기준 레시피 설정 → 이 원두용으로 만든 드리퍼 → 첫 드리퍼
    const last = sortBrewsNewest(brews.filter((b) => b.beanId === bean.id))[0] ?? previousBaseSetting(bean, beans, brews);
    const state = {
      method: last?.method ?? '드립',
      dripper: last?.dripper ?? referenceDripperFor(bean) ?? DRIPPER_NAMES[0],
      servings: last?.servings ?? 1,
      iced: last?.iced ?? false,
      potSize: last?.potSize ?? null,
      editing: false,
    };
    let current = null; // 화면에 보이는 레시피 (저장 대상)
    let computed = null; // 편집 전 계산(또는 기준) 레시피

    root.innerHTML = `
      ${appBar({ title: '레시피', back: '원두로' })}

      <section class="card">
        <p class="recipe-bean"><span class="bean-brand">${esc(bean.brand)}</span><br><strong>${esc(bean.name)}</strong><br><small class="muted">${esc(beanSummary(bean))}</small></p>

        <div class="field"><span>추출 도구</span>${iconTiles('method', METHODS.map((m) => ({ value: m, label: m, ic: m === '드립' ? 'cup' : brewerIcon(m) })))}</div>
        <div class="field drip-only"><span>드리퍼</span>${iconTiles('dripper', DRIPPER_NAMES.map((d) => ({ value: d, label: DRIPPER_SHORT[d] ?? d, ic: brewerIcon('드립', d) })))}<p class="cupnote-hint" hidden></p></div>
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
      <button type="button" class="btn-secondary toggle-edit">✎ 직접 수정</button>

      <div class="sticky-actions save-area">
        <label class="base-check"><input type="checkbox" name="setBase" /> <span class="base-check-label"></span></label>
        <button type="button" class="btn-primary save">이 레시피 저장</button>
      </div>
    `;

    const $ = (s) => root.querySelector(s);
    const check = (name, value) => {
      const el = root.querySelector(`input[name="${name}"][value="${value}"]`);
      if (el) el.checked = true;
    };
    const dripperName = () => (state.method === '드립' ? state.dripper : state.method);

    function compute() {
      const input = { ...state, roast: bean.roast, roastDate: bean.roastDate, bean };
      const base = findBaseBrew(bean, brews, state.method, state.dripper);
      if (base) return recipeFromBase(base, input);
      // 다시 산 원두: 이 원두의 기준 레시피가 없으면 지난번 같은 원두의 기준 레시피에서 시작
      const prev = findPreviousBaseBrew(bean, beans, brews, state.method, state.dripper);
      if (prev) return markFromPrevious(recipeFromBase(prev.brew, input), prev.fromBean, prev.brew);
      return calculateRecipe(input);
    }

    /** 편집 폼의 값 읽기 */
    function readEdits() {
      const num = (name) => root.querySelector(`[name="${name}"]`)?.value;
      return {
        doseG: num('e-dose'),
        waterG: num('e-water'),
        iceG: num('e-ice'),
        bypassG: num('e-bypass'),
        tempC: num('e-temp'),
        grindClicks: num('e-grind'),
        cutoffSec: computed.method === '드립' ? parseTime(num('e-cutoff')) : null,
        steps: readStepRows(),
      };
    }

    /** 단계 칸 읽기: 붓는 양 → 누적 물량. 칸 아래 누적 표시도 함께 고친다 */
    function readStepRows() {
      let total = 0;
      return [...root.querySelectorAll('.edit-steps tbody tr')].map((tr) => {
        const raw = tr.querySelector('.e-pour').value.trim();
        const pour = raw === '' ? NaN : Number(raw);
        total += pour;
        tr.querySelector('.e-cum').textContent = Number.isFinite(total) ? `누적 ${roundTo(total, 1)}g` : '';
        return {
          atSec: parseTime(tr.querySelector('.e-at').value),
          label: tr.querySelector('.e-label').value,
          waterG: Number.isFinite(total) ? roundTo(total, 1) : '',
          flow: tr.querySelector('.e-flow').value,
          pattern: tr.querySelector('.e-pattern').value,
        };
      });
    }

    function refreshEditCheck() {
      current = applyEdits(computed, readEdits());
      const cutoffText = root.querySelector('[name="e-cutoff"]')?.value ?? '';
      if (Number.isNaN(parseTime(cutoffText))) current.issues.unshift('분리 시각은 2:15처럼 분:초로 입력해 주세요.');
      $('.e-grind-label').textContent = Number.isFinite(current.grindClicks) ? current.grindLabel : '';
      $('.edit-check').innerHTML = `
        ${current.issues.length ? `<div class="notice error"><strong>이대로는 레시피가 맞지 않아요.</strong><br>${current.issues.map(esc).join('<br>')}</div>` : '<div class="notice ok-note">구조 점검 통과</div>'}
        ${current.notes?.length ? `<div class="notice info">규칙 범위와 달라요. 의도한 값이면 괜찮아요.<br>${current.notes.map(esc).join('<br>')}</div>` : ''}`;
    }

    function update() {
      computed = compute();
      if (state.method === '모카포트') state.potSize = computed.potSize;

      check('method', state.method);
      check('dripper', state.dripper);
      check('iced', String(state.iced));
      if (state.potSize) check('potSize', state.potSize);
      root.querySelectorAll('.drip-only').forEach((el) => { el.hidden = state.method !== '드립'; });
      root.querySelectorAll('.moka-only').forEach((el) => { el.hidden = state.method !== '모카포트'; });
      showCupnoteHint();
      $('.pot-hint').textContent = `${state.servings}인분 추천: ${recommendedPotSize(state.servings)}컵`;
      $('.servings').textContent = `${state.servings}인분`;
      $('.minus').disabled = state.servings <= 1;

      const isBase = computed.trust.status === 'base';
      $('.base-check-label').textContent = `맛있게 마셨어요 — 이 원두의 ${dripperName()} 기준 레시피로 지정`;
      $('.base-check').hidden = isBase && !state.editing; // 이미 기준 레시피 그대로면 다시 지정할 필요 없음

      if (state.editing) {
        $('.result').innerHTML = editFormHtml(computed);
        $('.toggle-edit').textContent = '편집 취소 (계산값으로)';
        refreshEditCheck();
      } else {
        current = computed;
        $('.result').innerHTML = recipeResultHtml(computed);
        $('.toggle-edit').textContent = '✎ 직접 수정';
      }
      return current;
    }

    // 라벨 컵노트로 드리퍼 고르기 참고 문구 (숫자는 바꾸지 않는다)
    const hint = dripperHintFromCupNotes(bean.cupNotes);
    function showCupnoteHint() {
      const el = $('.cupnote-hint');
      el.hidden = !hint || state.method !== '드립';
      if (el.hidden) return;
      const kind = hint.kind === 'bright' ? '과일·꽃 계열' : '단맛·고소한 계열';
      const goal = hint.kind === 'bright' ? '밝은 산미와 향을 살리려면' : '단맛과 바디를 살리려면';
      const name = DRIPPER_SHORT[hint.dripper] ?? hint.dripper;
      const now = state.dripper === hint.dripper ? ' 지금 고른 드리퍼예요.' : '';
      el.innerHTML = `<strong>컵노트 참고</strong> ${esc(hint.notes.slice(0, 3).join('·'))} — ${kind}이라 ${goal} <strong>${esc(name)}</strong>가 어울려요.${now}<br><small>참고용이에요. 레시피 숫자는 컵노트로 바뀌지 않아요.</small>`;
    }

    const leaveEditing = () => { state.editing = false; };
    root.querySelectorAll('input[name="method"]').forEach((el) => el.addEventListener('change', () => {
      state.method = el.value;
      if (state.method === '모카포트') state.potSize = recommendedPotSize(state.servings);
      leaveEditing();
      update();
    }));
    root.querySelectorAll('input[name="dripper"]').forEach((el) => el.addEventListener('change', () => { state.dripper = el.value; leaveEditing(); update(); }));
    root.querySelectorAll('input[name="iced"]').forEach((el) => el.addEventListener('change', () => { state.iced = el.value === 'true'; leaveEditing(); update(); }));
    root.querySelectorAll('input[name="potSize"]').forEach((el) => el.addEventListener('change', () => { state.potSize = Number(el.value); leaveEditing(); update(); }));
    $('.minus').addEventListener('click', () => { state.servings = Math.max(1, state.servings - 1); leaveEditing(); update(); });
    $('.plus').addEventListener('click', () => { state.servings = Math.min(10, state.servings + 1); leaveEditing(); update(); });
    $('.back').addEventListener('click', () => back(`/beans/${encodeURIComponent(bean.id)}`));

    $('.toggle-edit').addEventListener('click', () => {
      state.editing = !state.editing;
      update();
      if (state.editing) $('.result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // 편집 폼: 입력할 때마다 점검만 다시 (폼은 다시 그리지 않아 입력 중인 칸이 유지된다)
    $('.result').addEventListener('input', () => { if (state.editing) refreshEditCheck(); });
    $('.result').addEventListener('change', () => { if (state.editing) refreshEditCheck(); });
    $('.result').addEventListener('click', (e) => {
      if (!state.editing) return;
      const adj = e.target.closest('[data-adjust]');
      if (adj) {
        const input = root.querySelector(`[name="${adj.dataset.adjust}"]`);
        const by = Number(adj.dataset.by);
        if (adj.dataset.adjust === 'e-cutoff') {
          const sec = parseTime(input.value);
          input.value = formatTime(Math.max(0, (Number.isFinite(sec) ? sec : computed.cutoffSec ?? 0) + by));
        } else {
          input.value = (Number(input.value) || 0) + by;
        }
        refreshEditCheck();
        return;
      }
      if (e.target.closest('.e-remove')) {
        e.target.closest('tr').remove();
        refreshEditCheck();
        return;
      }
      if (e.target.closest('.e-add')) {
        const rows = root.querySelectorAll('.edit-steps tbody tr');
        const prev = rows[rows.length - 1];
        const lastAt = prev ? parseTime(prev.querySelector('.e-at').value) || 0 : 0;
        const lastWater = readStepRows().at(-1)?.waterG || 0;
        root.querySelector('.edit-steps tbody').insertAdjacentHTML('beforeend',
          editStepRow({ label: `${rows.length}차`, atSec: lastAt + 30, waterG: lastWater, flow: null, pattern: null }, rows.length, lastWater));
        refreshEditCheck();
      }
    });

    $('.save').addEventListener('click', async (e) => {
      const recipe = current;
      if (recipe.issues?.length && !confirm(`점검에서 문제가 나왔어요.\n${recipe.issues.join('\n')}\n\n그래도 저장할까요?`)) return;
      const setBase = root.querySelector('input[name="setBase"]').checked;
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '저장 중…';
      try {
        const brewId = await addBrew(user.uid, toBrewDoc(recipe, bean));
        if (setBase) await setBaseBrew(user.uid, bean.id, recipeKey(state.method, state.dripper), brewId);
        toast(setBase ? '저장하고 기준 레시피로 지정했어요.' : '레시피를 저장했어요.');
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
