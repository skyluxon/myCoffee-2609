import './style.css';
import './firebase.js'; // App Check를 가장 먼저 초기화
import { watchUser } from './auth.js';
import { renderLogin } from './views/login.js';
import { renderHome } from './views/home.js';

const root = document.querySelector('#app');
root.innerHTML = '<p class="muted center">불러오는 중…</p>';

watchUser((user) => {
  if (user) renderHome(root, user);
  else renderLogin(root);
});
