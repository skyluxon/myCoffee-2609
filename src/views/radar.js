// 맛 프로필 레이더 차트 (원두 총평용, 1~5 다섯 축). SVG로 직접 그린다.
// - radarSvg: 원두 상세의 큰 차트 (축 이름·점수 표시)
// - radarMini: 다 마신 원두 목록 카드의 작은 차트 (모양만, 점수는 aria-label로)
import { TASTING_ITEMS } from '../beans/review.js';

function draw(tasting, { size, radius, labels, dots, rings }) {
  const C = size / 2;
  const vals = TASTING_ITEMS.map(({ key }) => Number(tasting?.[key]) || 0);
  const point = (i, v) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / TASTING_ITEMS.length;
    const r = (v / 5) * radius;
    return [C + r * Math.cos(a), C + r * Math.sin(a)];
  };
  const poly = (vs) => vs.map((v, i) => point(i, v).map((n) => n.toFixed(1)).join(',')).join(' ');
  const summary = TASTING_ITEMS.map(({ label }, i) => `${label} ${vals[i]}`).join(', ');

  const ringSvg = rings.map((lv) => `<polygon class="radar-ring${lv === 5 ? ' outer' : ''}" points="${poly(TASTING_ITEMS.map(() => lv))}"/>`).join('');
  const axes = labels ? TASTING_ITEMS.map((_, i) => {
    const [x, y] = point(i, 5);
    return `<line class="radar-axis" x1="${C}" y1="${C}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
  }).join('') : '';
  const labelSvg = labels ? TASTING_ITEMS.map(({ label }, i) => {
    const [x, y] = point(i, 6.6);
    const anchor = Math.abs(x - C) < 4 ? 'middle' : x > C ? 'start' : 'end';
    return `<text class="radar-label" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}">${label} <tspan class="radar-val">${vals[i] || '–'}</tspan></text>`;
  }).join('') : '';
  const dotSvg = dots ? vals.map((v, i) => {
    const [x, y] = point(i, v);
    return `<circle class="radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/>`;
  }).join('') : '';

  return `
    <svg class="radar${labels ? '' : ' radar-mini'}" viewBox="0 0 ${size} ${size}" role="img" aria-label="맛 프로필: ${summary} (5점 만점)">
      ${ringSvg}${axes}
      <polygon class="radar-shape" points="${poly(vals)}"/>
      ${dotSvg}${labelSvg}
    </svg>`;
}

/** @param {{ acidity, sweetness, body, bitterness, aftertaste }} tasting 각 1~5 */
export function radarSvg(tasting) {
  return draw(tasting, { size: 240, radius: 78, labels: true, dots: true, rings: [1, 2, 3, 4, 5] });
}

export function radarMini(tasting) {
  return draw(tasting, { size: 64, radius: 26, labels: false, dots: false, rings: [2.5, 5] });
}
