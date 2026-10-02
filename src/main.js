import './style.css';
import { getToken } from 'firebase/app-check';
import { getGenerativeModel } from 'firebase/ai';
import { app, appCheck, ai } from './firebase.js';
import { GEMINI_MODEL } from './constants/ai.js';

// 1단계(프로젝트 뼈대) 확인 화면. 2단계에서 로그인 화면으로 바뀐다.
const root = document.querySelector('#app');
root.innerHTML = `
  <h1>☕ myCoffee</h1>
  <div class="card">
    <ul class="status-list">
      <li><span>Firebase 프로젝트</span><span>${app.options.projectId}</span></li>
      <li><span>App Check 토큰</span><span id="appcheck">확인 중…</span></li>
    </ul>
  </div>
  ${import.meta.env.DEV ? `
  <div class="card">
    <button id="ai-test">AI 연결 테스트</button>
    <p class="muted">디버그 토큰을 등록한 뒤 눌러보세요.</p>
    <pre id="ai-result"></pre>
  </div>` : ''}
`;

const appCheckEl = root.querySelector('#appcheck');
getToken(appCheck)
  .then(() => {
    appCheckEl.textContent = '정상';
    appCheckEl.className = 'ok';
  })
  .catch((e) => {
    appCheckEl.textContent = '실패';
    appCheckEl.className = 'err';
    console.error('[App Check]', e);
  });

if (import.meta.env.DEV) {
  const btn = root.querySelector('#ai-test');
  const out = root.querySelector('#ai-result');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    out.textContent = '요청 중…';
    try {
      const model = getGenerativeModel(ai, { model: GEMINI_MODEL });
      const result = await model.generateContent('한 문장으로 커피 인사를 해줘.');
      out.textContent = result.response.text();
      out.className = 'ok';
    } catch (e) {
      out.textContent = String(e?.message ?? e);
      out.className = 'err';
    } finally {
      btn.disabled = false;
    }
  });
}
