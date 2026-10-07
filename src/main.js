import './style.css';
import './firebase.js'; // App Check를 가장 먼저 초기화
import { watchUser } from './auth.js';
import { clearBeanCache } from './beans/repo.js';
import { clearBrewCache } from './brews/repo.js';
import { onRouteChange, route, startRouter, stopRouter } from './router.js';
import { updateTabbar } from './views/tabbar.js';
import { takeInterruptedPhotoPath } from './lib/photo-return.js';
import { renderLogin } from './views/login.js';
import { renderBeanList } from './views/bean-list.js';
import { renderBeanDetail } from './views/bean-detail.js';
import { renderBeanForm } from './views/bean-form.js';
import { renderRecipe } from './views/recipe.js';
import { renderReview } from './views/review.js';
import { renderStats } from './views/stats.js';
import { renderBrewDetail, renderBrewList } from './views/brews.js';

const root = document.querySelector('#app');
root.innerHTML = '<p class="muted center">불러오는 중…</p>';

let user = null;
route('/', () => renderBeanList(root, user));
route('/beans/new', () => renderBeanForm(root, user)); // '/beans/:id'보다 먼저
route('/beans/:id', (p) => renderBeanDetail(root, user, p));
route('/beans/:id/edit', (p) => renderBeanForm(root, user, p));
route('/beans/:id/repurchase', (p) => renderBeanForm(root, user, { repurchaseFrom: p.id }));
route('/beans/:id/recipe', (p) => renderRecipe(root, user, p));
route('/beans/:id/review', (p) => renderReview(root, user, p));
route('/brews', () => renderBrewList(root, user));
route('/stats', () => renderStats(root, user));
route('/brews/:id', (p) => renderBrewDetail(root, user, p));

onRouteChange(updateTabbar);

watchUser((u) => {
  if (u) {
    user = u;
    // 사진을 고르다 페이지가 새로 열렸으면 등록 화면으로 되돌린다
    const back = takeInterruptedPhotoPath();
    if (back) history.replaceState({ depth: 0 }, '', `#${back}`);
    startRouter();
  } else {
    user = null;
    stopRouter();
    clearBeanCache();
    clearBrewCache();
    renderLogin(root);
  }
});
