import { signIn, loginErrorMessage } from '../auth.js';

export function renderLogin(root) {
  root.innerHTML = `
    <div class="login">
      <div class="login-hero">
        <div class="login-logo">☕</div>
        <h1>myCoffee</h1>
        <p class="muted">원두 기록과 추출 레시피를 한곳에</p>
      </div>
      <button id="google-login" class="btn-google">
        <span class="g-mark" aria-hidden="true">G</span>
        Google로 로그인
      </button>
      <p id="login-error" class="err" role="alert"></p>
    </div>
  `;

  const btn = root.querySelector('#google-login');
  const errEl = root.querySelector('#login-error');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    errEl.textContent = '';
    try {
      await signIn();
    } catch (e) {
      console.error('[로그인]', e);
      errEl.textContent = loginErrorMessage(e) ?? '';
    } finally {
      btn.disabled = false;
    }
  });
}
