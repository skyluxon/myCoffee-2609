// 레시피 결과 표시 (계산 직후 화면과 저장된 기록 화면이 함께 쓴다)
import { formatTime } from '../recipe/calc.js';
import { esc } from '../lib/dom.js';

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
  if (trust.status === 'verified') {
    return `<div class="trust ok">✔ ${esc(trust.label)}<small>${esc(trust.source)}</small></div>`;
  }
  if (trust.status === 'derived') {
    return `
    <div class="trust derived">
      <strong>↪ ${esc(trust.label)}</strong>
      <span>숫자는 같은 드리퍼·로스팅 정도의 기준 레시피와 같아요. 처음 내릴 땐 출발점으로만 보고, 물 빠지는 속도와 맛을 보며 조정하세요.</span>
      <small>${esc(trust.source)}</small>
    </div>`;
  }
  return `
    <div class="trust draft">
      <strong>⚠ ${esc(trust.label)}</strong>
      <span>아직 직접 내려서 확인하지 않은 수치예요. 처음 몇 잔은 단계표를 그대로 믿기보다, 물이 빠지는 속도와 맛을 보며 조정하세요. 맛있게 나온 날의 분쇄도와 분리 시간을 알려주시면 확정할게요.</span>
      <small>출처: ${esc(trust.source)}</small>
    </div>`;
}

/**
 * @param {object} r calculateRecipe 결과, 또는 저장된 brew에 표시용 값을 붙인 것
 *   { method, dripper, potSize, servings, iced, doseG, waterG, iceG, tempC, tempRange?, grindLabel,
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
    ${trustHtml(r.trust)}
    ${r.warnings?.length ? `<div class="notice warn">${r.warnings.map(esc).join('<br>')}</div>` : ''}
    <div class="stat-grid">
      <div class="stat"><span>원두</span><strong>${r.doseG}g</strong></div>
      <div class="stat"><span>물</span><strong>${water}</strong></div>
      <div class="stat"><span>물 온도</span><strong>${temp}</strong></div>
      <div class="stat"><span>분쇄</span><strong>${esc(r.grindLabel)}</strong></div>
      ${isDrip ? `<div class="stat wide"><span>드리퍼 분리</span><strong>${cutoff}</strong></div>` : ''}
    </div>

    <h3>단계</h3>
    <table class="steps-table">
      <thead><tr><th>시작</th><th>단계</th><th>${isDrip ? '누적' : '물'}</th></tr></thead>
      <tbody>${r.steps.map((s) => stepRow(s, r.cutoffMeasured)).join('')}</tbody>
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
