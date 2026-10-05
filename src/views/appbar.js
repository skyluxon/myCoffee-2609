// 갈색 상단 바 (모든 화면 공통). 기존 화면 코드가 쓰는 클래스(.back, .edit 등)를 그대로 둔다.
import { icon } from '../lib/icons.js';
import { esc } from '../lib/dom.js';

/**
 * @param {{ title: string, back?: string|false, actions?: string, tabs?: string, logo?: boolean }} o
 *   back: 뒤로 버튼의 접근성 이름 (예: '목록으로'), 없으면 버튼 없음
 *   actions: 오른쪽에 넣을 버튼 HTML
 *   tabs: 바 아래쪽에 붙는 알약 탭 HTML (barTabs로 만든다)
 */
export function appBar({ title, back = false, actions = '', tabs = '', logo = false }) {
  return `
    <header class="appbar">
      <div class="appbar-row">
        ${back ? `<button type="button" class="appbar-btn back" aria-label="${esc(back)}">${icon('back')}</button>` : ''}
        <h1 class="appbar-title">${logo ? icon('bean', { size: 22 }) : ''}${esc(title)}</h1>
        <span class="appbar-actions">${actions}</span>
      </div>
      ${tabs}
    </header>`;
}

/** 상단 바 안의 아이콘 버튼 */
export const barIconButton = (cls, name, label) =>
  `<button type="button" class="appbar-btn ${cls}" aria-label="${esc(label)}">${icon(name)}</button>`;

/** 상단 바 아래쪽의 알약 탭 (라디오 그룹) */
export function barTabs(name, items, current) {
  return `
    <div class="appbar-tabs" role="tablist">
      ${items.map(({ value, label }) => `<label><input type="radio" name="${name}" value="${esc(value)}" ${value === current ? 'checked' : ''} /><span>${esc(label)}</span></label>`).join('')}
    </div>`;
}
