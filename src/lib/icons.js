// 직접 그린 선 아이콘 (24×24, stroke = currentColor). 커피 도구 아이콘은 일반 아이콘 모음에 없어서 직접 그린다.
const PATHS = {
  bean: '<ellipse cx="12" cy="12" rx="6.5" ry="9" transform="rotate(35 12 12)"/><path d="M9 6.5c3 2.5 3 8.5 6 11"/>',
  drop: '<path d="M12 3.5c3.5 4.5 6 7.6 6 10.7a6 6 0 0 1-12 0c0-3.1 2.5-6.2 6-10.7Z"/>',
  temp: '<path d="M10 13.5V5a2 2 0 0 1 4 0v8.5a4 4 0 1 1-4 0Z"/><path d="M12 9v7"/>',
  timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M10 3h4M18 7l1.5-1.5"/>',
  // 칼리타 핸드밀: 원통형 나무 몸통 + 금속 깔때기 + 축에서 뻗은 손잡이 팔 + 나무 손잡이
  grinder: '<rect x="7" y="13" width="10" height="8.5" rx="1.4"/><path d="M7 15.2h10M7 19.3h10"/><path d="M5.6 9.2h12.8l-2.2 3.8H7.8L5.6 9.2Z"/><path d="M12 9.2V6.6"/><path d="M12 6.6l6.2-2"/><rect x="17.4" y="1.4" width="2.4" height="3.6" rx="1.2"/><circle cx="12" cy="6.6" r=".7"/>',
  v60: '<path d="M4 7h16l-6.5 9h-3L4 7Z"/><path d="M8 7l4 9M16 7l-4 9"/><path d="M7 16h10v2H7z"/><path d="M20 9.5h1.5a1.5 1.5 0 0 1 0 3h-3"/>',
  kalita: '<path d="M5 7h14l-3 9H8L5 7Z"/><path d="M6 16h12v2H6z"/><path d="M10 18v1.5M12 18v1.5M14 18v1.5"/><path d="M19 9h1.5a1.5 1.5 0 0 1 0 3H18"/>',
  moka: '<path d="M8 4h8l-1 6H9L8 4Z"/><path d="M9 10h6l2 9H7l2-9Z"/><path d="M8 4l-1.5-1M16 6.5h2.5v3l-2 1.5"/>',
  press: '<rect x="7" y="7" width="9" height="13" rx="1"/><path d="M11.5 2.5V7M9 2.5h5M7 11h9M16 9.5h2.5v6H16"/>',
  cup: '<path d="M5 9h12v4a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V9Z"/><path d="M17 10.5h1.5a2 2 0 0 1 0 4H17M9 3.5c0 1 1 1.5 1 2.5M13 3.5c0 1 1 1.5 1 2.5"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.3"/><path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  chart: '<path d="M4 20h16"/><rect x="5" y="11" width="3" height="7" rx="1"/><rect x="10.5" y="6" width="3" height="12" rx="1"/><rect x="16" y="13" width="3" height="5" rx="1"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  edit: '<path d="M5 19h4l10-10-4-4L5 15v4Z"/><path d="M13 7l4 4"/>',
  more: '<circle cx="12" cy="5.5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="18.5" r="1.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9Z"/><circle cx="12" cy="12.5" r="3.5"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M5 17l4.5-4.5 3 3L15 13l4 4"/>',
  star: '<path d="M12 4l2.4 5 5.4.7-4 3.7 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.7 5.4-.7L12 4Z"/>',
};

/** 아이콘 SVG 문자열. 장식용이라 aria-hidden (의미는 옆 글자가 전한다) */
export function icon(name, { size = 24, cls = '' } = {}) {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;
}

/** 추출 도구·드리퍼 → 아이콘 이름 */
export function brewerIcon(method, dripper) {
  if (method === '모카포트') return 'moka';
  if (method === '프렌치프레스') return 'press';
  if (dripper?.startsWith('하리오')) return 'v60';
  if (dripper?.startsWith('칼리타')) return 'kalita';
  return 'cup';
}
