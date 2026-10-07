// 원두 등록 화면: 사진 → AI 추출로 폼을 채우고, 사용자가 확인·수정해 저장한다.
import { appBar } from './appbar.js';
import { icon } from '../lib/icons.js';
import { COUNTRIES, PROCESSES, ROASTS, REPURCHASE, UNKNOWN_PROCESS, processLabel } from '../constants/options.js';
import { MAX_PHOTOS, extractBean, prepareImage } from '../ai/extract-bean.js';
import { extractionToFormValues, filledFieldCount, suggestRoastDate } from '../beans/extraction.js';
import {
  blendRatioSum,
  buildBeanDoc,
  isBlendRatioOk,
  isSameBean,
  representativeOrigin,
  representativeProcess,
  suggestExistingBrand,
  toDateInput,
  validateBean,
} from '../beans/bean.js';
import { addBean, loadBeans, recentValues, toDate, updateBean } from '../beans/repo.js';
import { loadBrews } from '../brews/repo.js';
import { beanToFormValues, editableFields, formatDate, repurchaseFormValues } from '../beans/view-model.js';
import { esc, options, toast } from '../lib/dom.js';
import { back, currentPath, navigate } from '../router.js';
import { canUseInAppCamera, closeCamera, openCamera } from './camera.js';
import { clearPhotoPicking, consumeInterruptedNotice, markPhotoPicking } from '../lib/photo-return.js';

const ORIGIN_COUNTRIES = COUNTRIES.filter((c) => c !== '블렌드');
const PROCESS_CHOICES = [...PROCESSES, UNKNOWN_PROCESS];

const emptyBlendRow = () => ({ country: '', region: '', grade: '', process: '', processRaw: '', ratio: '' });

/** params.id가 있으면 그 원두를 수정하는 화면, 없으면 새 원두 등록 */
export function renderBeanForm(root, user, params = {}) {
  const editId = params.id ?? null;
  const repurchaseFrom = params.repurchaseFrom ?? null; // 다시 구매: 지난 원두 정보로 새 원두 등록
  let beans = [];
  let brews = []; // 같은 원두를 다시 살 때 지난 베스트 레시피를 보여주려고
  let blendRows = [];
  let saving = false;

  root.innerHTML = `
    ${appBar({ title: editId ? '원두 수정' : repurchaseFrom ? '다시 구매' : '원두 등록', back: '뒤로' })}
    ${repurchaseFrom ? '<div class="notice info rebuy-note" role="status"></div>' : ''}

    <section class="card photo-card"${editId ? ' hidden' : ''}>
      <h2>사진으로 입력</h2>
      <p class="muted">봉투 라벨, 정보 카드, 쇼핑몰 상세페이지 스크린샷을 최대 ${MAX_PHOTOS}장 올리면 AI가 읽어서 아래 칸을 채워요.</p>
      <div class="photo-thumbs"></div>
      <div class="row-2 photo-buttons">
        <label class="btn-secondary file-btn">${icon('camera', { size: 20 })} 촬영<input type="file" name="camera" accept="image/*" capture="environment" multiple hidden /></label>
        <label class="btn-secondary file-btn">${icon('image', { size: 20 })} 앨범<input type="file" name="gallery" accept="image/*" multiple hidden /></label>
      </div>
      <button type="button" class="btn-primary extract" disabled>사진에서 정보 읽기</button>
      <p class="extract-status" role="status" aria-live="polite"></p>
      <p class="privacy">⚠️ 사진은 Google Gemini로 보내지고 서비스 개선에 쓰일 수 있어요. 영수증·주소·전화번호 등 개인정보가 보이는 사진은 올리지 마세요. 사진은 앱에 저장되지 않아요.</p>
    </section>

    <form class="bean-form" novalidate>
      <section class="card">
        <h2>기본 정보</h2>
        <label class="field" data-field="brand">
          <span>브랜드 <em>*</em></span>
          <input name="brand" list="brand-list" autocomplete="off" placeholder="로스터리·브랜드" />
          <datalist id="brand-list"></datalist>
          <small class="hint brand-suggest" hidden></small>
          <small class="error"></small>
        </label>
        <label class="field" data-field="name">
          <span>상품명 <em>*</em></span>
          <input name="name" autocomplete="off" placeholder="예: No.2 Mid-century" />
          <small class="error"></small>
        </label>
        <div class="same-bean" hidden></div>

        <div class="segmented" role="radiogroup" aria-label="원두 종류">
          <label><input type="radio" name="isBlend" value="false" checked /><span>싱글 오리진</span></label>
          <label><input type="radio" name="isBlend" value="true" /><span>블렌드</span></label>
        </div>
      </section>

      <section class="card single-only">
        <h2>원산지</h2>
        <label class="field" data-field="country">
          <span>원산지 <em>*</em></span>
          <select name="country">${options(ORIGIN_COUNTRIES, '', '선택')}</select>
          <small class="error"></small>
        </label>
        <label class="field" data-field="region">
          <span>지역</span>
          <input name="region" autocomplete="off" placeholder="예: 예가체프" />
        </label>
        <label class="field" data-field="process">
          <span>가공방식 <em>*</em></span>
          <select name="process">${options(PROCESS_CHOICES, '', '선택')}</select>
          <small class="error"></small>
        </label>
        <label class="field" data-field="processRaw">
          <span>가공방식 원문</span>
          <input name="processRaw" autocomplete="off" placeholder="예: 4일 무산소 내추럴" />
        </label>
        <details class="more">
          <summary>상세 정보 (선택)</summary>
          <label class="field" data-field="farm"><span>농장</span><input name="farm" autocomplete="off" /></label>
          <label class="field" data-field="variety"><span>품종</span><input name="variety" autocomplete="off" placeholder="예: Heirloom" /></label>
          <label class="field" data-field="originRaw"><span>원산지 원문 표기</span><input name="originRaw" autocomplete="off" placeholder="예: Ethiopia Yirgacheffe" /></label>
        </details>
      </section>

      <section class="card blend-only" data-field="blend" hidden>
        <h2>블렌드 구성</h2>
        <div class="blend-rows"></div>
        <button type="button" class="btn-secondary add-row">+ 구성 추가</button>
        <p class="blend-summary muted"></p>
        <small class="error blend-warning"></small>
        <label class="field blend-process" data-field="process">
          <span>대표 가공방식 <em>*</em></span>
          <select name="blendProcess">${options(PROCESS_CHOICES, '', '선택')}</select>
          <small class="muted">구성표가 없을 때만 직접 골라요.</small>
          <small class="error"></small>
        </label>
        <label class="field" data-field="originRaw">
          <span>원산지 원문 표기</span>
          <input name="blendOriginRaw" autocomplete="off" placeholder="예: Blend coffee" />
        </label>
      </section>

      <section class="card">
        <h2>로스팅</h2>
        <div class="field" data-field="roast">
          <span>로스팅 정도 <em>*</em></span>
          <div class="chips roast-chips" role="radiogroup" aria-label="로스팅 정도">
            ${ROASTS.map((r) => `<label class="chip"><input type="radio" name="roast" value="${esc(r)}" /><span>${esc(r)}</span></label>`).join('')}
          </div>
          <small class="hint roast-raw" hidden></small>
          <small class="error"></small>
        </div>
        <label class="field" data-field="roastDate">
          <span>로스팅일</span>
          <input type="date" name="roastDate" />
          <small class="hint roast-date-suggest" hidden></small>
          <small class="error"></small>
        </label>
      </section>

      <section class="card">
        <h2>맛 설명</h2>
        <div class="field" data-field="cupNotes">
          <span>컵노트</span>
          <div class="chips cupnote-chips"></div>
          <div class="inline-add">
            <input name="cupNoteInput" autocomplete="off" placeholder="입력 후 추가 (쉼표로 여러 개)" enterkeyhint="done" />
            <button type="button" class="btn-secondary add-note">추가</button>
          </div>
        </div>
        <label class="field" data-field="description">
          <span>로스터리 설명</span>
          <textarea name="description" rows="3"></textarea>
        </label>
      </section>

      <section class="card">
        <h2>구매 정보</h2>
        <label class="field" data-field="purchaseDate">
          <span>구매일 <em>*</em></span>
          <input type="date" name="purchaseDate" />
          <small class="error"></small>
        </label>
        <label class="field">
          <span>구매처</span>
          <input name="shop" list="shop-list" autocomplete="off" placeholder="예: 스마트스토어" />
          <datalist id="shop-list"></datalist>
        </label>
        <div class="row-2">
          <label class="field" data-field="weightG">
            <span>중량 (g) <em>*</em></span>
            <input name="weightG" type="number" inputmode="numeric" min="1" step="any" />
            <small class="error"></small>
          </label>
          <label class="field" data-field="price">
            <span>가격 (원) <em>*</em></span>
            <input name="price" type="number" inputmode="numeric" min="0" step="any" />
            <small class="error"></small>
          </label>
        </div>
      </section>

      <div class="sticky-actions">
        <button type="submit" class="btn-primary save">저장</button>
      </div>
    </form>
  `;

  const form = root.querySelector('form');
  const $ = (sel) => root.querySelector(sel);
  const field = (name) => form.elements[name];
  let cupNotes = [];

  // ---------- 블렌드 / 싱글 전환 ----------
  function isBlend() {
    return form.querySelector('input[name="isBlend"]:checked').value === 'true';
  }

  function updateMode() {
    const blend = isBlend();
    $('.single-only').hidden = blend;
    $('.blend-only').hidden = !blend;
    updateBlendSummary();
  }

  form.querySelectorAll('input[name="isBlend"]').forEach((r) => r.addEventListener('change', updateMode));

  // ---------- 블렌드 구성 행 ----------
  function renderBlendRows() {
    $('.blend-rows').innerHTML = blendRows.map((b, i) => `
      <div class="blend-row" data-index="${i}">
        <div class="blend-row-head">
          <strong>구성 ${i + 1}</strong>
          <button type="button" class="btn-text remove-row" aria-label="구성 ${i + 1} 삭제">삭제</button>
        </div>
        <div class="row-2">
          <label class="field" data-field="blend.${i}.country">
            <span>원산지 <em>*</em></span>
            <select data-key="country">${options(ORIGIN_COUNTRIES, b.country, '선택')}</select>
            <small class="error"></small>
          </label>
          <label class="field" data-field="blend.${i}.ratio">
            <span>비율 (%) <em>*</em></span>
            <input data-key="ratio" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(b.ratio)}" />
            <small class="error"></small>
          </label>
        </div>
        <div class="row-2">
          <label class="field">
            <span>지역</span>
            <input data-key="region" autocomplete="off" value="${esc(b.region)}" />
          </label>
          <label class="field">
            <span>등급</span>
            <input data-key="grade" autocomplete="off" placeholder="예: G1" value="${esc(b.grade)}" />
          </label>
        </div>
        <div class="row-2">
          <label class="field" data-field="blend.${i}.process">
            <span>가공방식 <em>*</em></span>
            <select data-key="process">${options(PROCESS_CHOICES, b.process, '선택')}</select>
            <small class="error"></small>
          </label>
          <label class="field">
            <span>가공방식 원문</span>
            <input data-key="processRaw" autocomplete="off" value="${esc(b.processRaw)}" />
          </label>
        </div>
      </div>
    `).join('');
    updateBlendSummary();
  }

  $('.blend-rows').addEventListener('input', (e) => {
    const rowEl = e.target.closest('.blend-row');
    const key = e.target.dataset.key;
    if (!rowEl || !key) return;
    blendRows[Number(rowEl.dataset.index)][key] = e.target.value;
    clearError(e.target.closest('.field'));
    updateBlendSummary();
  });

  $('.blend-rows').addEventListener('click', (e) => {
    if (!e.target.classList.contains('remove-row')) return;
    blendRows.splice(Number(e.target.closest('.blend-row').dataset.index), 1);
    renderBlendRows();
  });

  $('.add-row').addEventListener('click', () => {
    blendRows.push(emptyBlendRow());
    renderBlendRows();
    $('.blend-rows .blend-row:last-child select')?.focus();
  });

  function filledRows() {
    return blendRows.filter((b) => b.country || b.process || b.ratio !== '' || b.region || b.grade || b.processRaw);
  }

  function updateBlendSummary() {
    const rows = filledRows();
    const hasRows = rows.length > 0;
    $('.blend-process').hidden = hasRows;
    if (!hasRows) {
      $('.blend-summary').textContent = '구성표가 있으면 구성 추가로 입력하세요. 없으면 원산지는 "블렌드"로 저장돼요.';
      $('.blend-warning').textContent = '';
      return;
    }
    const complete = rows.filter((b) => b.country && b.process);
    const origin = complete.length ? representativeOrigin(complete) : '—';
    const process = complete.length ? processLabel(representativeProcess(complete)) : '—';
    $('.blend-summary').textContent = `대표 원산지: ${origin} · 대표 가공방식: ${process} · 비율 합계 ${blendRatioSum(rows)}%`;
    $('.blend-warning').textContent = isBlendRatioOk(rows) ? '' : '비율 합계가 100%가 아니에요.';
  }

  // ---------- 컵노트 칩 ----------
  function renderCupNotes() {
    $('.cupnote-chips').innerHTML = cupNotes.map((n, i) => `
      <span class="chip chip-removable">${esc(n)}<button type="button" data-index="${i}" aria-label="${esc(n)} 삭제">×</button></span>
    `).join('');
  }

  function addCupNotes() {
    const input = field('cupNoteInput');
    const added = input.value.split(',').map((s) => s.trim()).filter(Boolean);
    for (const n of added) if (!cupNotes.includes(n)) cupNotes.push(n);
    input.value = '';
    renderCupNotes();
  }

  $('.add-note').addEventListener('click', addCupNotes);
  field('cupNoteInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCupNotes();
    }
  });
  $('.cupnote-chips').addEventListener('click', (e) => {
    const i = e.target.dataset.index;
    if (i == null) return;
    cupNotes.splice(Number(i), 1);
    renderCupNotes();
  });

  // ---------- 브랜드 표기 제안 · 같은 원두 안내 ----------
  function updateBrandSuggest() {
    const el = $('.brand-suggest');
    const existing = recentValues(beans, 'brand');
    const suggestion = suggestExistingBrand(field('brand').value, existing);
    el.hidden = !suggestion;
    if (suggestion) {
      el.innerHTML = `기존 표기 <strong>${esc(suggestion)}</strong>로 바꿀까요? <button type="button" class="btn-link">바꾸기</button>`;
      el.querySelector('button').addEventListener('click', () => {
        field('brand').value = suggestion;
        el.hidden = true;
        updateSameBean();
      });
    }
  }

  function updateSameBean() {
    const el = $('.same-bean');
    const brand = field('brand').value;
    const name = field('name').value;
    const prev = brand.trim() && name.trim()
      ? beans.filter((b) => b.id !== editId && isSameBean(b, { brand, name }))
        .sort((a, b) => (toDate(b.purchaseDate)?.getTime() ?? 0) - (toDate(a.purchaseDate)?.getTime() ?? 0))
      : [];
    el.hidden = prev.length === 0;
    if (!prev.length) return;
    const last = prev[0];
    const date = toDate(last.purchaseDate);
    const reviewed = prev.find((b) => b.review);
    const review = reviewed?.review;
    const rep = review && REPURCHASE.find((r) => r.value === review.repurchase);
    // 베스트 레시피: 총평에서 고른 레시피, 없으면 그 원두의 기준 레시피
    const bestId = review?.bestBrewId ?? prev.map((b) => Object.values(b.baseBrews ?? {})[0]).find(Boolean);
    const best = bestId ? brews.find((b) => b.id === bestId) : null;
    el.innerHTML = `
      <p><strong>이전에 산 원두예요</strong> · ${prev.length}번 구매${date ? `, 최근 ${toDateInput(date)}` : ''}</p>
      ${review ? `
        <ul class="review-brief">
          ${rep ? `<li>${rep.emoji} ${esc(rep.label)}</li>` : ''}
          ${review.rating ? `<li>평점 ${'★'.repeat(review.rating)}${'☆'.repeat(5 - review.rating)}</li>` : ''}
          ${review.summary ? `<li>“${esc(review.summary)}”</li>` : ''}
          ${review.nextTime ? `<li>다음엔: ${esc(review.nextTime)}</li>` : ''}
        </ul>` : '<p class="muted">아직 남긴 총평이 없어요.</p>'}
      ${best ? `<p>베스트 레시피: <a href="#/brews/${encodeURIComponent(best.id)}">${esc(best.method === '드립' ? best.dripper : best.method)} · ${best.doseG}g/${best.waterG}g${best.bypassG ? ` + 물 ${best.bypassG}g` : ''} · ${best.tempC}℃ · ${best.grindClicks}클릭</a></p>` : ''}
    `;
  }

  field('brand').addEventListener('change', () => { updateBrandSuggest(); updateSameBean(); });
  field('name').addEventListener('change', updateSameBean);

  // ---------- 값 읽기·채우기 ----------
  function getValues() {
    const blend = isBlend();
    return {
      brand: field('brand').value,
      name: field('name').value,
      isBlend: blend,
      country: field('country').value,
      region: field('region').value,
      originRaw: blend ? field('blendOriginRaw').value : field('originRaw').value,
      farm: blend ? '' : field('farm').value,
      variety: blend ? '' : field('variety').value,
      process: blend ? field('blendProcess').value : field('process').value,
      processRaw: blend ? '' : field('processRaw').value,
      roast: form.querySelector('input[name="roast"]:checked')?.value ?? '',
      roastDate: field('roastDate').value,
      cupNotes: [...cupNotes],
      description: field('description').value,
      blend: blend ? blendRows.map((b) => ({ ...b })) : [],
      weightG: field('weightG').value,
      price: field('price').value,
      shop: field('shop').value,
      purchaseDate: field('purchaseDate').value,
    };
  }

  /** AI 추출 결과(schema.json 모양)나 기존 값으로 폼을 채운다. 없는 키는 건드리지 않는다. */
  function setValues(v) {
    const set = (name, value) => { if (value !== undefined) field(name).value = value ?? ''; };
    set('brand', v.brand);
    set('name', v.name);
    if (v.isBlend !== undefined) {
      form.querySelector(`input[name="isBlend"][value="${v.isBlend ? 'true' : 'false'}"]`).checked = true;
    }
    if (v.origin !== undefined) {
      set('country', v.origin?.country && ORIGIN_COUNTRIES.includes(v.origin.country) ? v.origin.country : '');
      set('region', v.origin?.region);
    }
    set('country', v.country);
    set('region', v.region);
    set(v.isBlend ? 'blendOriginRaw' : 'originRaw', v.originRaw);
    set('farm', v.farm);
    set('variety', v.variety);
    set(v.isBlend ? 'blendProcess' : 'process', v.process);
    set('processRaw', v.processRaw);
    if (v.roast !== undefined) {
      form.querySelectorAll('input[name="roast"]').forEach((r) => { r.checked = r.value === v.roast; });
    }
    set('roastDate', v.roastDate);
    if (v.cupNotes !== undefined) {
      cupNotes = [...new Set((v.cupNotes ?? []).filter(Boolean))];
      renderCupNotes();
    }
    set('description', v.description);
    if (v.blend !== undefined) {
      blendRows = (v.blend ?? []).map((b) => ({
        country: b.country && ORIGIN_COUNTRIES.includes(b.country) ? b.country : '',
        region: b.region ?? '',
        grade: b.grade ?? '',
        process: b.process === null ? UNKNOWN_PROCESS : b.process ?? '',
        processRaw: b.processRaw ?? '',
        ratio: b.ratio ?? '',
      }));
      renderBlendRows();
    }
    set('weightG', v.weightG);
    set('price', v.price);
    set('shop', v.shop);
    set('purchaseDate', v.purchaseDate);
    updateMode();
    updateBrandSuggest();
    updateSameBean();
  }

  // ---------- 검증 표시 ----------
  function clearError(fieldEl) {
    if (!fieldEl) return;
    fieldEl.classList.remove('invalid');
    const e = fieldEl.querySelector(':scope > .error');
    if (e) e.textContent = '';
  }

  function showErrors(errors) {
    root.querySelectorAll('.field.invalid').forEach(clearError);
    let first = null;
    for (const { field: name, message } of errors) {
      const el = [...root.querySelectorAll(`[data-field="${name}"]`)].find((f) => !f.closest('[hidden]'));
      if (!el) continue;
      el.classList.add('invalid');
      const e = el.querySelector(':scope > .error');
      if (e) e.textContent = message;
      first ??= el;
    }
    first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function onFieldEdited(e) {
    const f = e.target.closest('.field.invalid');
    if (f && !e.target.dataset.key) clearError(f);
    // 사용자가 손댄 칸은 "확인 필요" 표시를 지운다
    e.target.closest('.uncertain')?.classList.remove('uncertain');
  }
  form.addEventListener('input', onFieldEdited);
  form.addEventListener('change', onFieldEdited);

  // ---------- 사진 → AI 추출 ----------
  // 사진은 받자마자 긴 변 1024px로 줄여 작은 사본만 메모리에 둔다. (원본 수천만 화소를 들고 있으면
  // 폰 메모리가 모자라 카메라에서 돌아올 때 페이지가 닫힐 수 있다) 어디에도 저장하지 않는다.
  let photos = []; // { image: { mimeType, data }, url }
  let extracting = false;
  let preparing = 0;
  let alive = true; // 화면을 떠나면 false (늦게 끝난 사진 준비를 버린다)
  const statusEl = $('.extract-status');

  function setStatus(message, kind = '') {
    statusEl.textContent = message;
    statusEl.className = `extract-status ${kind}`;
  }

  function renderPhotos() {
    $('.photo-thumbs').innerHTML = photos.map((p, i) => `
      <figure class="thumb">
        <img src="${p.url}" alt="사진 ${i + 1}" />
        <button type="button" data-index="${i}" aria-label="사진 ${i + 1} 빼기">×</button>
      </figure>
    `).join('');
    $('.extract').disabled = photos.length === 0 || extracting || preparing > 0;
    const full = photos.length + preparing >= MAX_PHOTOS;
    root.querySelectorAll('.file-btn').forEach((b) => b.classList.toggle('disabled', full || preparing > 0));
  }

  function releasePhotos() {
    photos = [];
  }

  async function addPhotos(fileList) {
    const files = [...fileList].filter((f) => f.type.startsWith('image/') || !f.type);
    const room = MAX_PHOTOS - photos.length;
    const picked = files.slice(0, room);
    if (!picked.length) return;
    preparing = picked.length;
    renderPhotos();
    setStatus('사진을 준비하고 있어요…');
    let failed = 0;
    for (const file of picked) { // 한 장씩: 큰 사진 여러 장을 한꺼번에 풀면 메모리가 모자란다
      try {
        const image = await prepareImage(file);
        if (!alive) return;
        photos.push({ image, url: `data:${image.mimeType};base64,${image.data}` });
      } catch (err) {
        console.error('[사진 준비]', err);
        failed += 1;
      }
      preparing -= 1;
      renderPhotos();
    }
    if (failed) setStatus('읽을 수 없는 사진이 있어요. 다른 사진으로 다시 골라 주세요.', 'err');
    else if (files.length > room) setStatus(`사진은 원두 1개당 최대 ${MAX_PHOTOS}장까지예요.`, 'warn');
    else setStatus('');
  }

  // "촬영"은 앱 안 카메라로 찍는다. 폰 카메라 앱으로 넘어가면 그 사이 페이지가 닫히는 폰이 있다.
  // 앱 안 카메라를 못 열면(권한 거부 등) 그다음부터는 폰 카메라 앱을 쓴다.
  let useInAppCamera = canUseInAppCamera();
  root.querySelector('input[name="camera"]').addEventListener('click', async (e) => {
    if (!useInAppCamera) return;
    e.preventDefault();
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0 || extracting) return;
    try {
      await openCamera({
        remaining,
        onShot: (image) => {
          photos.push({ image, url: `data:${image.mimeType};base64,${image.data}` });
          setStatus('');
          renderPhotos();
        },
      });
    } catch (err) {
      console.error('[카메라]', err);
      useInAppCamera = false;
      const denied = err?.name === 'NotAllowedError';
      setStatus(denied
        ? '카메라 권한이 없어 앱 안에서 찍을 수 없어요. 주소창 왼쪽 아이콘에서 카메라를 허용하거나, "촬영"을 다시 누르면 폰 카메라 앱으로 찍어요.'
        : '앱 안 카메라를 열지 못했어요. "촬영"을 다시 누르면 폰 카메라 앱으로 찍어요.', 'warn');
    }
  });

  root.querySelectorAll('.file-btn input').forEach((input) => {
    input.addEventListener('click', (e) => { if (!e.defaultPrevented) markPhotoPicking(currentPath()); });
    input.addEventListener('cancel', clearPhotoPicking);
    input.addEventListener('change', () => {
      clearPhotoPicking();
      const files = [...input.files];
      input.value = ''; // 같은 사진을 다시 골라도 change가 오도록
      addPhotos(files);
    });
  });
  if (consumeInterruptedNotice()) {
    setStatus('사진을 받는 사이 페이지가 새로 열렸어요. (폰 메모리 부족) 카메라 앱으로 먼저 찍은 뒤 "앨범"에서 골라 주세요.', 'warn');
  }

  $('.photo-thumbs').addEventListener('click', (e) => {
    const i = e.target.dataset.index;
    if (i == null || extracting) return;
    photos.splice(Number(i), 1);
    renderPhotos();
  });

  /** AI가 확신하지 못한 항목을 강조한다 */
  function markUncertain(fields) {
    root.querySelectorAll('.uncertain').forEach((el) => el.classList.remove('uncertain'));
    const alias = { origin: ['country', 'region'] };
    for (const f of fields) {
      for (const name of alias[f] ?? [f]) {
        root.querySelectorAll(`[data-field="${name}"]`).forEach((el) => el.classList.add('uncertain'));
      }
    }
  }

  function showRoastHints(x) {
    const rawEl = $('.roast-raw');
    rawEl.hidden = !x.roastRaw;
    rawEl.textContent = x.roastRaw ? `사진에서 읽은 근거: ${x.roastRaw}` : '';

    const el = $('.roast-date-suggest');
    el.hidden = true;
    if (x.roastDate || !x.roastDateRaw) return;
    const suggestion = suggestRoastDate(x.roastDateRaw);
    el.hidden = false;
    if (!suggestion) {
      el.textContent = `사진의 날짜 표기: "${x.roastDateRaw}" — 로스팅일을 직접 입력해 주세요.`;
      return;
    }
    el.innerHTML = `사진의 날짜 "${esc(x.roastDateRaw)}" → <strong>${suggestion}</strong>로 넣을까요? <button type="button" class="btn-link">넣기</button>`;
    el.querySelector('button').addEventListener('click', () => {
      field('roastDate').value = suggestion;
      el.hidden = true;
      $('[data-field="roastDate"]').classList.remove('uncertain');
    });
  }

  /** 정리된 추출 결과(normalizeExtraction의 data)를 화면에 반영한다 */
  function applyExtraction(x) {
    if (!x.isCoffeeBean) {
      setStatus('원두 사진이 아닌 것 같아요. 봉투 라벨이나 정보 카드가 잘 보이게 다시 찍어 주세요.', 'err');
      return;
    }
    setValues(extractionToFormValues(x));
    markUncertain(x.uncertainFields);
    showRoastHints(x);
    const n = filledFieldCount(x);
    const check = root.querySelectorAll('.uncertain').length ? ' 노란색 칸은 꼭 확인해 주세요.' : '';
    setStatus(`${n}개 항목을 채웠어요. 빠진 칸을 채우고 저장하세요.${check}`, 'ok');
  }

  $('.extract').addEventListener('click', async () => {
    if (!photos.length || extracting || preparing) return;
    extracting = true;
    renderPhotos();
    const btn = $('.extract');
    btn.textContent = '읽는 중…';
    try {
      let images = photos.map((p) => p.image);
      setStatus('AI가 사진을 읽고 있어요. 보통 20~40초 걸려요.');
      const x = await extractBean(images, {
        onRetry: (n) => setStatus(`AI가 붐벼서 다시 시도하고 있어요… (${n}/2)`),
      });
      images = null; // 보낸 사진 데이터는 바로 버린다

      applyExtraction(x);
    } catch (err) {
      console.error('[AI 추출]', err);
      setStatus(err.message || '사진을 읽지 못했어요. 직접 입력해 주세요.', 'err');
    } finally {
      extracting = false;
      btn.textContent = '사진에서 정보 읽기';
      renderPhotos();
    }
  });

  // ---------- 저장 ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return;
    if (field('cupNoteInput').value.trim()) addCupNotes(); // 추가 버튼을 안 누르고 저장한 경우

    const values = getValues();
    const { errors, warnings } = validateBean(values);
    if (errors.length) {
      showErrors(errors);
      return;
    }
    if (warnings.length && !confirm(`${warnings.map((w) => w.message).join('\n')}\n\n그래도 저장할까요?`)) return;

    saving = true;
    const btn = $('.save');
    btn.disabled = true;
    btn.textContent = '저장 중…';
    try {
      if (editId) {
        await updateBean(user.uid, editId, editableFields(buildBeanDoc(values)));
        toast('수정했어요.');
        back(`/beans/${encodeURIComponent(editId)}`);
      } else {
        await addBean(user.uid, buildBeanDoc(values));
        releasePhotos();
        toast('원두를 저장했어요.');
        back('/');
      }
    } catch (err) {
      console.error('[원두 저장]', err);
      toast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      saving = false;
      btn.disabled = false;
      btn.textContent = '저장';
    }
  });

  $('.back').addEventListener('click', () => back(editId ? `/beans/${encodeURIComponent(editId)}` : '/'));

  // ---------- 초기값 · 자동완성 ----------
  field('purchaseDate').value = toDateInput(new Date());
  updateMode();

  Promise.all([loadBeans(user.uid), loadBrews(user.uid)])
    .then(([list, brewList]) => {
      if (!alive) return;
      beans = list;
      brews = brewList;
      $('#brand-list').innerHTML = recentValues(beans, 'brand').map((b) => `<option value="${esc(b)}">`).join('');
      $('#shop-list').innerHTML = recentValues(beans, 'shop').map((s) => `<option value="${esc(s)}">`).join('');
      if (editId) {
        const bean = beans.find((b) => b.id === editId);
        if (!bean) {
          toast('원두를 찾지 못했어요.');
          navigate('/', { replace: true });
          return;
        }
        setValues(beanToFormValues(bean));
      } else if (repurchaseFrom) {
        const src = beans.find((b) => b.id === repurchaseFrom);
        if (src) {
          setValues(repurchaseFormValues(src));
          // 새 봉투마다 달라지는 값은 확인하도록 강조
          markUncertain(['roastDate', 'price', 'purchaseDate']);
          $('.rebuy-note').textContent = `${formatDate(src.purchaseDate)}에 산 원두 정보를 채웠어요. 노란 칸(로스팅일·가격·구매일)만 확인하고 저장하세요. 새 봉투 사진을 찍어 로스팅일을 읽어 와도 돼요.`;
        }
      }
      updateBrandSuggest();
      updateSameBean();
    })
    .catch((err) => console.error('[원두 목록]', err));

  return Object.assign(() => {
    alive = false;
    closeCamera();
    releasePhotos();
  }, { setValues, getValues, applyExtraction });
}
