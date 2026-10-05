// 통계 화면: [구매] [취향] 탭, 기간 선택. 차트는 HTML 막대로 그린다. (기준: CLAUDE.md "통계")
import { appBar, barTabs } from './appbar.js';
import { REPURCHASE, ROASTS } from '../constants/options.js';
import { TASTING_ITEMS } from '../beans/review.js';
import { loadBeans } from '../beans/repo.js';
import { formatDate, formatPrice } from '../beans/view-model.js';
import {
  PERIODS, SHOW_PERCENT_MIN, byBrand, byOrigin, byShop, cupNoteMatch, filterByPeriod, missingValues, monthlySpend,
  processDistribution, ratingByOrigin, ratingByProcess, ratingByRoast, repurchaseShares, roastDistribution,
  summary, tasteCompare, topWithOthers,
} from '../stats/stats.js';
import { esc } from '../lib/dom.js';

// 화면을 다시 열어도 마지막 선택을 유지
const ui = { period: 'year', tab: 'buy', originMetric: 'count', place: 'brand', ratingBy: 'origin', roast: null, process: null };

const won = (n) => formatPrice(n);
const METRIC = {
  count: { label: '구매 횟수', fmt: (v) => `${v}봉` },
  weightG: { label: '중량', fmt: (v) => `${v.toLocaleString('ko-KR')}g` },
  spend: { label: '지출', fmt: won },
};

const seg = (name, items, current) => `
  <div class="segmented stats-seg" role="tablist">
    ${items.map(({ value, label }) => `<label><input type="radio" name="${name}" value="${value}" ${value === current ? 'checked' : ''} /><span>${esc(label)}</span></label>`).join('')}
  </div>`;

/** 작은 칩 선택 (기간처럼 화면 안에서 범위를 바꾸는 것) */
const chips = (name, items, current) => `
  <div class="chip-row" role="radiogroup">
    ${items.map(({ value, label }) => `<label class="chip-sm"><input type="radio" name="${name}" value="${value}" ${value === current ? 'checked' : ''} /><span>${esc(label)}</span></label>`).join('')}
  </div>`;

/** 가로 막대 줄들 */
function barRows(rows, fmt, { key = 'key', value = 'value' } = {}) {
  const max = Math.max(1, ...rows.map((r) => r[value]));
  return rows.map((r) => `
    <div class="srow">
      <span class="slabel">${esc(r[key])}</span>
      <span class="strack"><span class="sfill${r.muted ? ' muted-fill' : ''}" style="width:${(r[value] / max) * 100}%"></span></span>
      <span class="sval">${fmt(r[value])}</span>
    </div>`).join('');
}

/** 표본 표시: 1~2개 숨김, 3~4개 참고(흐리게), 5개 이상 정상 */
const sampleTag = (r) => (r.level === 'ok' ? `<span class="stag">n=${r.n}</span>` : `<span class="stag">참고 n=${r.n}</span>`);
const hiddenRow = (label, n) => `<div class="srow"><span class="slabel">${esc(label)}</span><span class="snodata">데이터 부족 (n=${n})</span><span></span></div>`;

/** 1~5 눈금 위의 점 */
const dotScale = (v) => `
  <span class="sdot-track"><span class="sdot-line"></span><span class="sdot" style="left:calc(${((v - 1) / 4) * 100}% - 6px)"></span></span>`;

/** 원두 목록 (로스팅·가공방식 칸을 눌렀을 때) */
function beanListHtml(title, beans) {
  if (!beans.length) return `<p class="muted small">${esc(title)}: 해당 원두가 없어요.</p>`;
  return `<p class="slist-title">${esc(title)} · ${beans.length}봉</p>` + beans.map((b) => `
    <a class="slist-item" href="#/beans/${encodeURIComponent(b.id)}">
      <span class="slist-main"><span class="bean-brand">${esc(b.brand)}</span><span class="slist-name">${esc(b.name)}</span></span>
      <span class="slist-side">${b.review ? `<span class="stars">${'★'.repeat(b.review.rating)}<span class="muted">${'☆'.repeat(5 - b.review.rating)}</span></span>` : '<span class="muted small">총평 없음</span>'}<span class="muted small">${formatDate(b.purchaseDate)}</span></span>
    </a>`).join('');
}

export function renderStats(root, user) {
  root.innerHTML = '<p class="muted center">불러오는 중…</p>';
  let alive = true;
  let allBeans = [];

  loadBeans(user.uid)
    .then((beans) => {
      if (!alive) return;
      allBeans = beans;
      render();
    })
    .catch((err) => {
      console.error('[통계]', err);
      if (alive) root.innerHTML = '<p class="err center">통계를 불러오지 못했어요.</p>';
    });

  function buyTab(beans) {
    const s = summary(beans);
    const missing = missingValues(beans);
    const months = monthlySpend(beans, ui.period);
    const mmax = Math.max(1, ...months.map((m) => m.spend));
    const origins = byOrigin(beans).sort((a, b) => b[ui.originMetric] - a[ui.originMetric] || b.count - a.count);
    const places = topWithOthers(ui.place === 'brand' ? byBrand(beans) : byShop(beans), 5);
    const roast = roastDistribution(beans);
    const proc = processDistribution(beans);
    const roastCounts = roast.rows.map((r) => r.beans.length);
    const pct = (n, total) => (total >= SHOW_PERCENT_MIN ? ` (${Math.round((n / total) * 100)}%)` : '');

    return `
      ${missing.length ? `
        <div class="card notice warn stats-missing">
          가격·중량이 없는 원두 ${missing.length}개는 합계에서 빠졌어요.
          ${missing.map((b) => `<a href="#/beans/${encodeURIComponent(b.id)}/edit">${esc(b.name)} 입력하기 →</a>`).join('')}
        </div>` : ''}

      <div class="kpi-grid">
        <div class="kpi"><span>구매</span><strong>${s.count}봉</strong></div>
        <div class="kpi"><span>지출</span><strong>${won(s.spend)}</strong></div>
        <div class="kpi"><span>평균 100g당</span><strong>${s.per100g != null ? won(s.per100g) : '—'}</strong></div>
        <div class="kpi"><span>평균 평점${s.reviewedCount ? ` (n=${s.reviewedCount})` : ''}</span><strong>${s.reviewedCount >= 3 ? s.avgRating.toFixed(1) : '—'}</strong></div>
      </div>

      <section class="card">
        <h2>월별 지출</h2>
        <p class="muted small">막대를 누르면 금액이 보여요</p>
        <div class="months" style="--cols:${months.length}">
          ${months.map((m, i) => `<button type="button" class="mbar${i === months.length - 1 ? ' on' : ''}" data-i="${i}" aria-label="${m.year}년 ${m.label} ${won(m.spend)}"><span style="height:${(m.spend / mmax) * 100}%"></span></button>`).join('')}
        </div>
        <div class="mlabels" style="--cols:${months.length}">
          ${months.map((m) => `<span>${m.label}</span>`).join('')}
        </div>
        <p class="mvalue">${months.length ? `${months.at(-1).year}년 ${months.at(-1).label}: <strong>${won(months.at(-1).spend)}</strong>` : ''}</p>
      </section>

      <section class="card">
        <h2>원산지별</h2>
        <p class="muted small">여러 나라 블렌드는 '블렌드' 한 줄 · 한 나라 블렌드는 그 나라</p>
        ${seg('originMetric', Object.entries(METRIC).map(([value, m]) => ({ value, label: m.label })), ui.originMetric)}
        ${origins.length ? barRows(origins.map((o) => ({ key: o.key, value: o[ui.originMetric] })), METRIC[ui.originMetric].fmt) : '<p class="muted">원두가 없어요.</p>'}
      </section>

      <section class="card">
        <h2>브랜드·구매처별 지출</h2>
        <p class="muted small">상위 5개 + 기타</p>
        ${seg('place', [{ value: 'brand', label: '브랜드' }, { value: 'shop', label: '구매처' }], ui.place)}
        ${places.length ? barRows(places.map((p) => ({ key: p.key, value: p.spend, muted: p.isOthers })), won) : '<p class="muted">원두가 없어요.</p>'}
      </section>

      <section class="card">
        <h2>로스팅 정도 분포</h2>
        <p class="muted small">블렌드 제외 · 싱글 오리진 ${roast.total}봉 · 칸을 누르면 원두가 보여요</p>
        ${roast.total ? `
          <div class="roast-bar">
            ${roast.rows.map((r, i) => (r.beans.length ? `<button type="button" class="rseg r${i + 1}${ui.roast && ui.roast !== r.key ? ' dim' : ''}" data-roast="${esc(r.key)}" style="flex:${r.beans.length}" aria-label="${esc(r.key)} ${r.beans.length}봉"></button>` : '')).join('')}
          </div>
          <div class="roast-legend">
            ${ROASTS.map((r, i) => `<span class="${ui.roast === r ? 'on' : ''}"><b class="r${i + 1}"></b>${esc(r)} ${roastCounts[i]}${pct(roastCounts[i], roast.total)}</span>`).join('')}
          </div>
          <div class="slist">${ui.roast ? beanListHtml(ui.roast, roast.rows.find((r) => r.key === ui.roast)?.beans ?? []) : ''}</div>` : '<p class="muted">싱글 오리진 원두가 없어요.</p>'}
      </section>

      <section class="card">
        <h2>가공방식 분포</h2>
        <p class="muted small">블렌드 제외${proc.total < SHOW_PERCENT_MIN ? ' · 10봉 미만이라 개수로 표시' : ''} · 막대를 누르면 원두가 보여요</p>
        ${proc.rows.length ? `
          <div class="proc-bars">
            ${proc.rows.map((r) => {
              const max = Math.max(...proc.rows.map((x) => x.beans.length));
              return `<button type="button" class="srow sbtn${ui.process && ui.process !== r.key ? ' dim' : ''}" data-process="${esc(r.key)}">
                <span class="slabel">${esc(r.key)}</span>
                <span class="strack"><span class="sfill${r.key === '미상' ? ' muted-fill' : ''}" style="width:${(r.beans.length / max) * 100}%"></span></span>
                <span class="sval">${r.beans.length}봉${pct(r.beans.length, proc.total)}</span>
              </button>`;
            }).join('')}
          </div>
          <div class="slist">${ui.process ? beanListHtml(ui.process, proc.rows.find((r) => r.key === ui.process)?.beans ?? []) : ''}</div>` : '<p class="muted">싱글 오리진 원두가 없어요.</p>'}
      </section>`;
  }

  function tasteTab(beans) {
    const ratingRows = ui.ratingBy === 'process' ? ratingByProcess(beans) : ui.ratingBy === 'roast' ? ratingByRoast(beans) : ratingByOrigin(beans);
    const rep = repurchaseShares(beans);
    const taste = tasteCompare(beans);
    const cups = cupNoteMatch(beans);
    const repRow = (label, r) => (r.level === 'hidden' ? hiddenRow(label, r.n) : `
      <div class="srow${r.level === 'ref' ? ' faded' : ''}">
        <span class="slabel">${esc(label)}</span>
        <span class="stack100">${REPURCHASE.map((x) => (r.counts[x.value] ? `<span class="rp-${x.value}" style="flex:${r.counts[x.value]}"></span>` : '')).join('')}</span>
        <span class="sval">${Math.round(r.yesRate * 100)}%${sampleTag(r)}</span>
      </div>`);
    const tasteRow = ({ key, label }) => {
      const g = taste.good.level !== 'hidden' ? taste.good.means[key] : null;
      const m = taste.meh.level !== 'hidden' ? taste.meh.means[key] : null;
      const pos = (v) => ((v - 1) / 4) * 100;
      return `
        <div class="srow">
          <span class="slabel">${label}</span>
          <span class="sdot-track">
            <span class="sdot-line"></span>
            ${g != null && m != null ? `<span class="sdot-gap" style="left:${Math.min(pos(g), pos(m))}%;width:${Math.abs(pos(g) - pos(m))}%"></span>` : ''}
            ${m != null ? `<span class="sdot hollow" style="left:calc(${pos(m)}% - 6px)"></span>` : ''}
            ${g != null ? `<span class="sdot" style="left:calc(${pos(g)}% - 6px)"></span>` : ''}
          </span>
          <span class="sval">${g != null ? g.toFixed(1) : '–'} <span class="stag">/ ${m != null ? m.toFixed(1) : '–'}</span></span>
        </div>`;
    };

    return `
      <section class="card">
        <h2>평균 평점</h2>
        <p class="muted small">점 = 평균 · 3~4개는 흐리게(참고) · 1~2개는 숨김${ui.ratingBy !== 'origin' ? ' · 블렌드 제외' : ''}</p>
        ${seg('ratingBy', [{ value: 'origin', label: '원산지' }, { value: 'process', label: '가공방식' }, { value: 'roast', label: '로스팅' }], ui.ratingBy)}
        ${ratingRows.length ? ratingRows.map((r) => (r.level === 'hidden' ? hiddenRow(r.key, r.n) : `
          <div class="srow${r.level === 'ref' ? ' faded' : ''}">
            <span class="slabel">${esc(r.key)}</span>${dotScale(r.avg)}<span class="sval">${r.avg.toFixed(1)}${sampleTag(r)}</span>
          </div>`)).join('') : '<p class="muted">총평을 남긴 원두가 없어요.</p>'}
        <div class="srow scale-note"><span></span><span class="scale-ends"><span>1</span><span>5</span></span><span></span></div>
      </section>

      <section class="card">
        <h2>재구매 의사</h2>
        <div class="rp-legend"><span><b class="rp-yes"></b>다시 살래요</span><span><b class="rp-maybe"></b>고민</span><span><b class="rp-no"></b>안 살래요</span></div>
        ${rep.overall.n ? repRow('전체', rep.overall) + rep.brands.map((b) => repRow(b.key, b)).join('') : '<p class="muted">총평을 남긴 원두가 없어요.</p>'}
      </section>

      <section class="card">
        <h2>맛 프로필 평균</h2>
        <div class="taste-legend">
          <span><b class="sdot-legend"></b>좋았던 원두 ★4 이상 (n=${taste.good.n})</span>
          <span><b class="sdot-legend hollow"></b>아쉬웠던 원두 ★3 이하 (n=${taste.meh.n})</span>
        </div>
        ${taste.good.level === 'hidden' && taste.meh.level === 'hidden'
          ? `<p class="muted">비교하려면 좋았던 원두와 아쉬웠던 원두가 각각 3개 이상 필요해요. (지금 ${taste.good.n}개 / ${taste.meh.n}개)</p>`
          : `${[taste.good, taste.meh].some((x) => x.level === 'hidden') ? `<p class="muted small">${taste.good.level === 'hidden' ? '좋았던' : '아쉬웠던'} 원두가 3개 미만이라 그쪽 점은 숨겼어요.</p>` : ''}
             <div class="${[taste.good, taste.meh].some((x) => x.level === 'ref') ? 'faded' : ''}">${TASTING_ITEMS.map(tasteRow).join('')}</div>
             <div class="srow scale-note"><span></span><span class="scale-ends"><span>1 약함</span><span>5 강함</span></span><span></span></div>
             <p class="muted small">두 점이 멀수록 그 맛이 취향을 가른다는 뜻이에요. 0.5점 미만 차이는 우연일 수 있어요.</p>`}
      </section>

      <section class="card">
        <h2>로스터리별 컵노트 일치율</h2>
        <p class="muted small">느낀 향미 중 라벨 컵노트에 있던 비율</p>
        ${cups.length ? cups.map((c) => (c.level === 'hidden' ? hiddenRow(c.key, c.n) : `
          <div class="srow${c.level === 'ref' ? ' faded' : ''}">
            <span class="slabel">${esc(c.key)}</span>
            <span class="strack"><span class="sfill" style="width:${c.rate * 100}%"></span></span>
            <span class="sval">${Math.round(c.rate * 100)}%${sampleTag(c)}</span>
          </div>`)).join('') : '<p class="muted">총평에서 느낀 향미를 고른 원두가 없어요.</p>'}
      </section>`;
  }

  function render() {
    const beans = filterByPeriod(allBeans, ui.period);
    root.innerHTML = `
      ${appBar({ title: '통계', tabs: barTabs('tab', [{ value: 'buy', label: '구매' }, { value: 'taste', label: '취향' }], ui.tab) })}
      ${chips('period', PERIODS, ui.period)}
      ${beans.length ? (ui.tab === 'buy' ? buyTab(beans) : tasteTab(beans)) : '<div class="card empty"><p class="muted">이 기간에 구매한 원두가 없어요.</p></div>'}
    `;
  }

  // 화면 안의 선택은 위임으로 처리 (다시 그려도 리스너 유지)
  const onChange = (e) => {
    const { name, value } = e.target;
    if (!(name in ui)) return;
    ui[name] = value;
    if (name === 'period' || name === 'tab') { ui.roast = null; ui.process = null; }
    render();
  };
  const onClick = (e) => {
    const roastBtn = e.target.closest('[data-roast]');
    const procBtn = e.target.closest('[data-process]');
    const month = e.target.closest('.mbar');
    if (roastBtn) {
      ui.roast = ui.roast === roastBtn.dataset.roast ? null : roastBtn.dataset.roast;
      render();
    } else if (procBtn) {
      ui.process = ui.process === procBtn.dataset.process ? null : procBtn.dataset.process;
      render();
    } else if (month) {
      root.querySelectorAll('.mbar').forEach((b) => b.classList.toggle('on', b === month));
      root.querySelector('.mvalue').innerHTML = month.getAttribute('aria-label').replace(/ (\S+원)$/, ': <strong>$1</strong>');
    }
  };
  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);

  return () => {
    alive = false;
    root.removeEventListener('change', onChange);
    root.removeEventListener('click', onClick);
  };
}
