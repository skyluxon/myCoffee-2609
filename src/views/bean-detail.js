// 원두 상세: 사진에서 읽은 정보 + 구매 정보, 수정·삭제
// (남은 양·다 마심·총평은 7단계에서 붙인다)
import { REPURCHASE, processLabel } from '../constants/options.js';
import { deleteBean, getBean } from '../beans/repo.js';
import { loadBrews, sortBrewsNewest } from '../brews/repo.js';
import { brewRow, isBaseBrew } from './brews.js';
import { daysSinceRoast, formatDate, formatPrice, pricePer100g } from '../beans/view-model.js';
import { esc, toast } from '../lib/dom.js';
import { back, navigate } from '../router.js';

/** 값이 있는 행만 <dt>/<dd>로 */
function rows(pairs) {
  return pairs
    .filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => `<div class="kv"><dt>${esc(k)}</dt><dd>${v}</dd></div>`)
    .join('');
}

function blendTable(blend) {
  return `
    <table class="blend-table">
      <thead><tr><th>원산지</th><th>지역·등급</th><th>가공방식</th><th>비율</th></tr></thead>
      <tbody>
        ${blend.map((b) => `
          <tr>
            <td>${esc(b.country)}</td>
            <td>${esc([b.region, b.grade].filter(Boolean).join(' ')) || '—'}</td>
            <td>${esc(processLabel(b.process))}${b.processRaw && b.processRaw !== b.process ? `<br><small class="muted">${esc(b.processRaw)}</small>` : ''}</td>
            <td class="num">${b.ratio != null ? `${b.ratio}%` : '—'}</td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

function roastText(bean) {
  const parts = [esc(bean.roast)];
  const days = daysSinceRoast(bean.roastDate);
  if (bean.roastDate) parts.push(`${formatDate(bean.roastDate)} 로스팅${days != null && days >= 0 ? ` <span class="muted">(${days}일 지남)</span>` : ''}`);
  return parts.join(' · ');
}

export function renderBeanDetail(root, user, { id }) {
  root.innerHTML = '<p class="muted center">불러오는 중…</p>';
  let alive = true;

  Promise.all([getBean(user.uid, id), loadBrews(user.uid)])
    .then(([bean, allBrews]) => {
      if (!alive) return;
      if (!bean) {
        root.innerHTML = `
          <header class="topbar"><button type="button" class="btn-text back">‹ 목록</button></header>
          <p class="center">원두를 찾지 못했어요.</p>`;
        root.querySelector('.back').addEventListener('click', () => navigate('/'));
        return;
      }
      render(bean, sortBrewsNewest(allBrews.filter((b) => b.beanId === bean.id)));
    })
    .catch((err) => {
      console.error('[원두 상세]', err);
      if (alive) root.innerHTML = '<p class="err center">원두 정보를 불러오지 못했어요.</p>';
    });

  function render(bean, brews) {
    const isBlend = bean.origin?.country === '블렌드' || !!bean.blend?.length;
    const rep = REPURCHASE.find((r) => r.value === bean.review?.repurchase);
    const per100 = pricePer100g(bean.price, bean.weightG);

    root.innerHTML = `
      <header class="topbar">
        <button type="button" class="btn-text back">‹ 목록</button>
        <button type="button" class="btn-text edit">수정</button>
      </header>

      <section class="card detail-head">
        <span class="bean-brand">${esc(bean.brand)}</span>
        <h1 class="detail-name">${esc(bean.name)}</h1>
        <div class="tags">
          <span class="tag">${bean.status === 'finished' ? '다 마심' : '마시는 중'}</span>
          ${isBlend ? '<span class="tag">블렌드</span>' : ''}
          ${rep ? `<span class="tag">${rep.emoji} ${esc(rep.label)}</span>` : ''}
        </div>
      </section>

      <section class="card">
        <h2>레시피</h2>
        ${brews.length ? `<ul class="brew-list">${brews.slice(0, 5).map((b) => brewRow(b, null, isBaseBrew(b, bean))).join('')}</ul>` : '<p class="muted">아직 저장한 레시피가 없어요.</p>'}
        ${brews.length > 5 ? '<p class="small"><a href="#/brews">전체 기록 보기</a></p>' : ''}
        <button type="button" class="btn-primary make-recipe">레시피 만들기</button>
      </section>

      <section class="card">
        <h2>원두 정보</h2>
        <dl class="kv-list">
          ${rows([
            ['원산지', esc([bean.origin?.country, bean.origin?.region].filter(Boolean).join(' '))],
            ['가공방식', `${esc(processLabel(bean.process))}${bean.processRaw ? ` <span class="muted">(${esc(bean.processRaw)})</span>` : ''}`],
            ['로스팅', roastText(bean)],
            ['농장', esc(bean.farm)],
            ['품종', esc(bean.variety)],
            ['원문 표기', esc(bean.originRaw)],
          ])}
        </dl>
        ${bean.blend?.length ? `<h3>블렌드 구성</h3>${blendTable(bean.blend)}` : ''}
      </section>

      ${bean.cupNotes?.length || bean.description ? `
      <section class="card">
        <h2>맛 설명</h2>
        ${bean.cupNotes?.length ? `<div class="chips static">${bean.cupNotes.map((n) => `<span class="chip-static">${esc(n)}</span>`).join('')}</div>` : ''}
        ${bean.description ? `<p class="description">${esc(bean.description)}</p>` : ''}
      </section>` : ''}

      <section class="card">
        <h2>구매 정보</h2>
        <dl class="kv-list">
          ${rows([
            ['구매일', formatDate(bean.purchaseDate)],
            ['구매처', esc(bean.shop)],
            ['중량', bean.weightG ? `${bean.weightG}g` : ''],
            ['가격', bean.price != null ? `${formatPrice(bean.price)}${per100 != null ? ` <span class="muted">(100g당 ${formatPrice(per100)})</span>` : ''}` : ''],
          ])}
        </dl>
      </section>

      <button type="button" class="btn-danger delete">원두 삭제</button>
    `;

    root.querySelector('.back').addEventListener('click', () => back('/'));
    root.querySelector('.make-recipe').addEventListener('click', () => navigate(`/beans/${encodeURIComponent(bean.id)}/recipe`));
    root.querySelector('.edit').addEventListener('click', () => navigate(`/beans/${encodeURIComponent(bean.id)}/edit`));
    root.querySelector('.delete').addEventListener('click', async (e) => {
      const note = brews.length ? `\n이 원두로 저장한 레시피 ${brews.length}개는 기록에 남아요.` : '';
      if (!confirm(`"${bean.brand} ${bean.name}"을(를) 삭제할까요?\n삭제하면 되돌릴 수 없어요.${note}`)) return;
      e.target.disabled = true;
      try {
        await deleteBean(user.uid, bean.id);
        toast('원두를 삭제했어요.');
        back('/');
      } catch (err) {
        console.error('[원두 삭제]', err);
        toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.');
        e.target.disabled = false;
      }
    });
  }

  return () => { alive = false; };
}
