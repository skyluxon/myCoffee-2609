// 레시피 결과 표시 (계산 직후 화면과 저장된 기록 화면이 함께 쓴다)
import { formatTime } from '../recipe/calc.js';
import { esc } from '../lib/dom.js';
import { icon } from '../lib/icons.js';

const stat = (ic, label, value, cls = '') => `<div class="stat${cls}">${icon(ic, { size: 22 })}<span class="stat-body"><span>${label}</span><strong>${value}</strong></span></div>`;

function stepRow(s, cutoffMeasured) {
  const isCutoff = s.label === '분리';
  const how = [s.flow, s.pattern].filter(Boolean).join(' · ');
  return `
    <tr class="${isCutoff ? 'cutoff-row' : ''}">
      <td class="num">${isCutoff && !cutoffMeasured ? '약 ' : ''}${formatTime(s.atSec)}</td>
      <td><strong>${esc(s.label)}</strong>${how ? `<br><small class="muted">${esc(how)}</small>` : ''}</td>
      <td class="num">${isCutoff ? '드리퍼 떼기' : `${s.waterG}g`}</td>
    </tr>`;
}

function trustHtml(trust) {
  if (!trust) return '';
  const box = (cls, icon, body = '') => `
    <div class="trust ${cls}">
      <strong>${icon} ${esc(trust.label)}</strong>${body}
      <small>${esc(trust.source)}</small>
    </div>`;
  switch (trust.status) {
    case 'verified':
    case 'base':
      return box('ok', '✔');
    case 'baseAdapted':
    case 'basePrev':
      return box('derived', '↪');
    case 'edited':
      return box('edited', '✎');
    case 'derived':
      return box('derived', '↪', '<span>숫자는 같은 드리퍼·로스팅 정도의 기준 레시피와 같아요. 처음 내릴 땐 출발점으로만 보고, 물 빠지는 속도와 맛을 보며 조정하세요.</span>');
    default:
      return box('draft', '⚠', '<span>아직 직접 내려서 확인하지 않은 수치예요. 처음 몇 잔은 단계표를 그대로 믿기보다, 물이 빠지는 속도와 맛을 보며 조정하세요. 맛있게 나온 값은 직접 수정해서 기준 레시피로 저장하세요.</span>');
  }
}

/**
 * @param {object} r calculateRecipe 결과, 또는 저장된 brew에 표시용 값을 붙인 것
 *   { method, dripper, potSize, servings, iced, doseG, waterG, iceG, bypassG?, tempC, tempRange?, grindLabel,
 *     cutoffSec, cutoffMeasured, steps, warnings?, tips?, adjustments?, trust?, basis?, issues? }
 */
export function recipeResultHtml(r) {
  const water = r.iceG ? `${r.waterG}g + 얼음 ${r.iceG}g` : `${r.waterG}g`;
  const temp = r.tempRange ? `${r.tempC}℃ <small class="muted">(${r.tempRange.min}~${r.tempRange.max})</small>` : `${r.tempC}℃`;
  const cutoff = r.cutoffSec != null
    ? `${r.cutoffMeasured ? '' : '약 '}${formatTime(r.cutoffSec)}`
    : r.method === '드립' ? '방울로 떨어지기 시작하면' : '—';
  const isDrip = r.method === '드립';

  return `
    ${r.issues?.length ? `<div class="notice error"><strong>계산 결과에 이상이 있어요. 이 레시피는 그대로 따르지 마세요.</strong><br>${r.issues.map(esc).join('<br>')}</div>` : ''}
    ${r.notes?.length ? `<div class="notice info">규칙 범위와 달라요. 의도한 값이면 괜찮아요.<br>${r.notes.map(esc).join('<br>')}</div>` : ''}
    ${trustHtml(r.trust)}
    ${r.warnings?.length ? `<div class="notice warn">${r.warnings.map(esc).join('<br>')}</div>` : ''}
    <div class="stat-grid">
      ${stat('bean', '원두', `${r.doseG}g`)}
      ${stat('drop', '물', water)}
      ${stat('temp', '물 온도', temp)}
      ${stat('grinder', '분쇄', esc(r.grindLabel))}
      ${isDrip ? stat('timer', '드리퍼 분리', cutoff, r.bypassG ? '' : ' wide') : ''}
      ${r.bypassG ? stat('drop', '추출 후 물 추가', `${r.bypassG}g`, isDrip ? '' : ' wide') : ''}
    </div>

    <h3>단계</h3>
    <table class="steps-table">
      <thead><tr><th>시작</th><th>단계</th><th>${isDrip ? '누적' : '물'}</th></tr></thead>
      <tbody>${r.steps.map((s) => stepRow(s, r.cutoffMeasured)).join('')}${r.bypassG ? `
        <tr class="bypass-row"><td class="num">${isDrip ? '분리 후' : '마지막'}</td><td><strong>물 추가</strong><br><small class="muted">뜨거운 물을 추출액에 섞기</small></td><td class="num">+${r.bypassG}g</td></tr>` : ''}</tbody>
    </table>

    ${r.adjustments?.length ? `
      <h3>맛에 따라 조정 <small class="muted">(한 번에 하나만 바꾸세요)</small></h3>
      <ul class="adjust-list">
        ${r.adjustments.map((a) => `<li><strong>${esc(a.taste)}</strong> → ${esc(a.change)}</li>`).join('')}
      </ul>` : ''}

    ${r.tips?.length ? `
      <h3>팁</h3>
      <ul class="tip-list">${r.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}

    ${r.basis?.length ? `
      <details class="basis">
        <summary>이 숫자의 근거</summary>
        <ul>${r.basis.map((b) => `<li><strong>${esc(b.item)}</strong>: ${esc(b.basis)}</li>`).join('')}</ul>
      </details>` : ''}
  `;
}
