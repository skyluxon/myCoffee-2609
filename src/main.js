import './style.css';
import './firebase.js'; // App Check를 가장 먼저 초기화
import { watchUser } from './auth.js';
import { clearBeanCache } from './beans/repo.js';
import { route, startRouter, stopRouter } from './router.js';
import { renderLogin } from './views/login.js';
import { renderHome } from './views/home.js';
import { renderBeanForm } from './views/bean-form.js';

const root = document.querySelector('#app');
root.innerHTML = '<p class="muted center">불러오는 중…</p>';

let user = null;
route('/', () => renderHome(root, user));
route('/beans/new', () => renderBeanForm(root, user));

watchUser((u) => {
  if (u) {
    user = u;
    startRouter();
  } else {
    user = null;
    stopRouter();
    clearBeanCache();
    renderLogin(root);
  }
});
