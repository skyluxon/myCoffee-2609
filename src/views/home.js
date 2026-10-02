import { signOut } from '../auth.js';

// 임시 홈 화면. 5단계에서 원두 목록으로 바뀐다.
export function renderHome(root, user) {
  root.innerHTML = `
    <header class="topbar">
      <h1>☕ myCoffee</h1>
      <button id="logout" class="btn-text">로그아웃</button>
    </header>
    <div class="card">
      <p><strong class="user-name"></strong>님, 반가워요.</p>
      <p class="muted">원두 등록·목록은 다음 단계에서 만들어요.</p>
    </div>
  `;
  root.querySelector('.user-name').textContent = user.displayName || user.email || '사용자';
  root.querySelector('#logout').addEventListener('click', () => signOut());
}
