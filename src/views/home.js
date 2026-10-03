import { signOut } from '../auth.js';
import { loadBeans, toDate, toMillis } from '../beans/repo.js';
import { toDateInput } from '../beans/bean.js';
import { esc } from '../lib/dom.js';
import { processLabel } from '../constants/options.js';
import { navigate } from '../router.js';

// 임시 홈 화면. 5단계에서 원두 목록으로 바뀐다.
export function renderHome(root, user) {
  root.innerHTML = `
    <header class="topbar">
      <h1>☕ myCoffee</h1>
      <button id="logout" class="btn-text">로그아웃</button>
    </header>
    <button class="btn-primary new-bean">+ 원두 등록</button>
    <section class="card recent">
      <h2>최근 등록한 원두</h2>
      <p class="muted">불러오는 중…</p>
    </section>
  `;
  root.querySelector('#logout').addEventListener('click', () => signOut());
  root.querySelector('.new-bean').addEventListener('click', () => navigate('/beans/new'));

  let alive = true;
  loadBeans(user.uid)
    .then((beans) => {
      if (!alive) return;
      const recent = [...beans].sort((a, b) => toMillis(b.purchaseDate) - toMillis(a.purchaseDate)).slice(0, 5);
      root.querySelector('.recent').innerHTML = `
        <h2>최근 등록한 원두</h2>
        ${recent.length ? `<ul class="bean-mini">${recent.map((b) => `
          <li>
            <strong>${esc(b.brand)}</strong> ${esc(b.name)}
            <span class="muted">${esc(b.origin?.country)} · ${esc(processLabel(b.process))} · ${esc(b.roast)} · ${toDate(b.purchaseDate) ? toDateInput(toDate(b.purchaseDate)) : ''}</span>
          </li>`).join('')}</ul>` : '<p class="muted">아직 등록한 원두가 없어요.</p>'}
      `;
    })
    .catch((err) => {
      console.error('[원두 목록]', err);
      if (alive) root.querySelector('.recent p').textContent = '목록을 불러오지 못했어요.';
    });

  return () => { alive = false; };
}
