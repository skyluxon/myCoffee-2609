// 맛 프로필 레이더 차트 (원두 총평용, 1~5 다섯 축). SVG로 직접 그린다.
import { TASTING_ITEMS } from '../beans/review.js';

const SIZE = 240;
const C = SIZE / 2;
const R = 78; // 5점일 때 반지름 (축 이름 자리를 남긴다)

/** 축 i(0=위)에서 값 v(0~5)의 좌표 */
function point(i, v) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / TASTING_ITEMS.length;
  const r = (v / 5) * R;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}
const poly = (vals) => vals.map((v, i) => point(i, v).map((n) => n.toFixed(1)).join(',')).join(' ');

/**
 * @param {{ acidity, sweetness, body, bitterness, aftertaste }} tasting 각 1~5
 * @returns {string} SVG (값은 축 이름 옆에 숫자로도 적어 색만으로 읽지 않게 한다)
 */
export function radarSvg(tasting) {
  const vals = TASTING_ITEMS.map(({ key }) => Number(tasting?.[key]) || 0);
  const summary = TASTING_ITEMS.map(({ label }, i) => `${label} ${vals[i]}`).join(', ');
  const rings = [1, 2, 3, 4, 5].map((lv) => `<polygon class="radar-ring${lv === 5 ? ' outer' : ''}" points="${poly(TASTING_ITEMS.map(() => lv))}"/>`).join('');
  const axes = TASTING_ITEMS.map((_, i) => {
    const [x, y] = point(i, 5);
    return `<line class="radar-axis" x1="${C}" y1="${C}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
  }).join('');
  const labels = TASTING_ITEMS.map(({ label }, i) => {
    const [x, y] = point(i, 6.6);
    const anchor = Math.abs(x - C) < 4 ? 'middle' : x > C ? 'start' : 'end';
    return `<text class="radar-label" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}">${label} <tspan class="radar-val">${vals[i] || '–'}</tspan></text>`;
  }).join('');
  const dots = vals.map((v, i) => {
    const [x, y] = point(i, v);
    return `<circle class="radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/>`;
  }).join('');
  return `
    <svg class="radar" viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="맛 프로필: ${summary} (5점 만점)">
      ${rings}${axes}
      <polygon class="radar-shape" points="${poly(vals)}"/>
      ${dots}${labels}
    </svg>`;
}
