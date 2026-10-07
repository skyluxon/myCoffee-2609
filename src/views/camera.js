// 앱 안에서 여는 카메라. 폰 카메라 앱으로 넘어가면 그 사이 브라우저가 페이지를 닫아
// 사진을 잃는 폰이 있다(삼성 갤럭시 등). 브라우저 안에서 찍으면 페이지가 그대로 남는다.
// 찍은 프레임은 바로 긴 변 1024px JPEG로 줄여 넘기고 어디에도 저장하지 않는다.
import { toJpegImage } from '../ai/extract-bean.js';

let active = null; // 열려 있는 카메라의 close 함수

/** 이 브라우저에서 앱 안 카메라를 쓸 수 있는지 */
export const canUseInAppCamera = () => !!navigator.mediaDevices?.getUserMedia;

/** 열려 있으면 닫는다 (화면을 떠날 때) */
export function closeCamera() {
  active?.();
}

/**
 * 카메라를 연다. 권한 거부·카메라 없음이면 예외를 던진다.
 * @param {{ remaining: number, onShot: (image) => void }} opts
 * @returns {Promise<void>} 닫히면 끝난다
 */
export async function openCamera({ remaining, onShot }) {
  closeCamera();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1920 } },
  });

  const el = document.createElement('div');
  el.className = 'camera';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', '사진 촬영');
  el.innerHTML = `
    <video playsinline muted autoplay></video>
    <div class="camera-top">
      <span class="camera-count" aria-live="polite"></span>
      <button type="button" class="camera-close" aria-label="닫기">✕</button>
    </div>
    <div class="camera-bottom">
      <span class="camera-hint">라벨 글자가 화면을 채우게 찍어 주세요</span>
      <div class="camera-actions">
        <span></span>
        <button type="button" class="camera-shutter" aria-label="찍기"></button>
        <button type="button" class="camera-done">완료</button>
      </div>
    </div>
  `;
  document.body.append(el);
  document.body.classList.add('camera-open');
  const video = el.querySelector('video');
  video.srcObject = stream;
  await video.play().catch(() => {});

  let shots = 0;
  const count = el.querySelector('.camera-count');
  const showCount = () => { count.textContent = `${shots}/${remaining}장`; };
  showCount();

  return new Promise((resolve) => {
    const close = () => {
      if (active !== close) return;
      active = null;
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      el.remove();
      document.body.classList.remove('camera-open');
      resolve();
    };
    active = close;

    el.querySelector('.camera-close').addEventListener('click', close);
    el.querySelector('.camera-done').addEventListener('click', close);
    el.querySelector('.camera-shutter').addEventListener('click', () => {
      if (!video.videoWidth) return; // 아직 화면이 안 나옴
      onShot(toJpegImage(video, video.videoWidth, video.videoHeight));
      shots += 1;
      showCount();
      el.classList.remove('flash');
      void el.offsetWidth; // 깜빡임 다시 시작
      el.classList.add('flash');
      if (shots >= remaining) setTimeout(close, 250);
    });
  });
}
