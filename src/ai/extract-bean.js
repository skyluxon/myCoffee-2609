// 사진 → Gemini → 원두 정보. 사진은 메모리에서만 다루고 어디에도 저장하지 않는다.
import { getGenerativeModel } from 'firebase/ai';
import { getToken } from 'firebase/app-check';
import { ai, appCheck } from '../firebase.js';
import { GEMINI_MODEL } from '../constants/ai.js';
import { SYSTEM_INSTRUCTION, userMessage } from './bean-prompt.js';
import { beanExtractionSchema } from './bean-schema.js';
import { normalizeExtraction } from '../beans/extraction.js';

export const MAX_PHOTOS = 4;
const MAX_EDGE = 1024;
const JPEG_QUALITY = 0.85;

let model = null;
function getModel() {
  model ??= getGenerativeModel(
    ai,
    {
      model: GEMINI_MODEL,
      systemInstruction: SYSTEM_INSTRUCTION,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: beanExtractionSchema,
        temperature: 0, // 같은 사진이면 같은 결과가 나오도록
      },
    },
    { timeout: 90_000 }, // 모델이 붐빌 때 40~60초 걸리는 경우가 있다
  );
  return model;
}

/**
 * 그림(이미지·영상 프레임) → 긴 변 1024px JPEG(base64).
 * @returns {{ mimeType: 'image/jpeg', data: string, width: number, height: number }}
 */
export function toJpegImage(source, srcWidth, srcHeight) {
  const scale = Math.min(1, MAX_EDGE / Math.max(srcWidth, srcHeight));
  const w = Math.round(srcWidth * scale);
  const h = Math.round(srcHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // 투명 PNG 스크린샷 대비
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  canvas.width = canvas.height = 0; // 메모리 해제
  return { mimeType: 'image/jpeg', data: dataUrl.slice(dataUrl.indexOf(',') + 1), width: w, height: h };
}

/**
 * 사진 파일 → 긴 변 1024px JPEG(base64). EXIF 회전을 반영해 똑바로 선 사진으로 만든다.
 * @returns {Promise<{ mimeType: 'image/jpeg', data: string }>}
 */
export async function prepareImage(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return toJpegImage(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

export class ExtractError extends Error {
  /** kind: 'quota' | 'busy' | 'network' | 'denied' | 'blocked' | 'invalid' | 'unknown' */
  constructor(kind, message, cause) {
    super(message);
    this.kind = kind;
    this.cause = cause;
  }
}

function classify(e) {
  const msg = String(e?.message ?? e);
  // 무료 등급 하루 한도(모델별 요청 수) 초과. 다시 시도해도 소용없으니 재시도하지 않는다.
  if (/quota|RESOURCE_EXHAUSTED|\b429\b/i.test(msg)) {
    return new ExtractError('quota', '오늘 쓸 수 있는 AI 사용량을 다 썼어요. 내일 다시 시도하거나 직접 입력해 주세요.', e);
  }
  if (/timeout|timed out/i.test(msg)) {
    return new ExtractError('busy', 'AI 응답이 너무 늦어요. 잠시 후 다시 시도해 주세요.', e);
  }
  if (/\b(503|500)\b|high demand|overloaded|UNAVAILABLE/i.test(msg)) {
    return new ExtractError('busy', 'AI가 지금 바빠요. 잠시 후 다시 시도해 주세요.', e);
  }
  if (/\b403\b|PERMISSION_DENIED|app.?check/i.test(msg)) {
    return new ExtractError('denied', 'AI 요청이 거부됐어요. (App Check 확인 필요)', e);
  }
  if (/SAFETY|blocked/i.test(msg)) {
    return new ExtractError('blocked', '이 사진은 AI가 처리하지 못했어요. 다른 사진으로 시도해 주세요.', e);
  }
  // 요청 자체가 잘못된 경우(400/404). 메시지에 "fetch"가 들어 있어 아래 네트워크 오류로 잘못 분류되던 것을 막는다.
  if (/\b(400|404)\b|INVALID_ARGUMENT|NOT_FOUND/i.test(msg)) {
    return new ExtractError('unknown', '사진을 읽지 못했어요. 직접 입력해 주세요.', e);
  }
  if (/fetch|network/i.test(msg) || !navigator.onLine) {
    return new ExtractError('network', '네트워크 연결을 확인하고 다시 시도해 주세요.', e);
  }
  return new ExtractError('unknown', '사진을 읽지 못했어요. 직접 입력해 주세요.', e);
}

// SDK는 App Check 토큰을 받는 시간까지 요청 제한 시간(90초)에 넣는다. 배포본(reCAPTCHA)에서 토큰 발급이
// 늦으면 AI가 느린 것처럼 "시간 초과"로 보인다. 토큰을 먼저 따로 받아 시간을 재고, 오래 걸리면 따로 알린다.
const APPCHECK_TIMEOUT_MS = 20_000;

/** @returns {Promise<number>} 토큰을 받는 데 걸린 시간(ms) */
async function warmAppCheckToken() {
  const t0 = performance.now();
  let timer;
  try {
    const result = await Promise.race([
      getToken(appCheck, false),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('appcheck-timeout')), APPCHECK_TIMEOUT_MS);
      }),
    ]);
    if (result?.error) throw result.error;
    return performance.now() - t0;
  } catch (e) {
    const sec = Math.round((performance.now() - t0) / 1000);
    console.error('[AI 추출] App Check 토큰 실패', e);
    throw new ExtractError(
      'denied',
      `AI 인증(App Check)을 받지 못했어요. 잠시 후 다시 시도해 주세요. (진단: 인증 ${sec}초 / ${e?.code || e?.message})`,
      e,
    );
  } finally {
    clearTimeout(timer);
  }
}

// 과부하(500/503)로 바로 거절된 경우에만 다시 시도한다. 시간 초과는 다시 시도하지 않는다.
const RETRY_DELAYS_MS = [3_000, 8_000];

/**
 * 준비된 이미지들을 한 번의 요청으로 보내 원두 정보를 받는다.
 * @param {{ mimeType: string, data: string }[]} images
 * @param {{ onRetry?: (attempt: number) => void }} [options]
 * @returns {Promise<object>} normalizeExtraction을 거친 결과(data)
 */
export async function extractBean(images, { onRetry } = {}) {
  if (!images.length) throw new ExtractError('invalid', '사진을 먼저 선택해 주세요.');
  const request = [
    userMessage(images.length),
    ...images.map(({ mimeType, data }) => ({ inlineData: { mimeType, data } })),
  ];
  const tokenMs = await warmAppCheckToken();
  if (import.meta.env.DEV) console.info(`[AI 진단] App Check 토큰 ${Math.round(tokenMs)}ms`);
  let text;
  for (let attempt = 0; ; attempt++) {
    const t0 = performance.now();
    try {
      const result = await getModel().generateContent(request);
      text = result.response.text();
      if (import.meta.env.DEV) {
        // 테스트 1~3 대조용: 응답 원문(JSON). 사진 데이터는 포함되지 않는다.
        console.info('[AI 응답 JSON]\n' + text);
        console.info(
          `[AI 진단] 성공 ${Math.round(performance.now() - t0)}ms ` +
            JSON.stringify({
              model: GEMINI_MODEL,
              photos: images.length,
              imageKB: images.map((i) => Math.round((i.data.length * 3) / 4 / 1024)),
              usage: result.response.usageMetadata,
              finishReason: result.response.candidates?.[0]?.finishReason,
            }),
        );
      }
      break;
    } catch (e) {
      if (import.meta.env.DEV) {
        // 원문 오류 확인용(개발 모드에서만). 사진 데이터는 찍지 않는다.
        console.error(`[AI 진단] 실패 ${Math.round(performance.now() - t0)}ms`, {
          model: GEMINI_MODEL,
          photos: images.length,
          imageKB: images.map((i) => Math.round((i.data.length * 3) / 4 / 1024)),
          name: e?.name,
          code: e?.code,
          message: e?.message,
          customErrorData: e?.customErrorData,
        });
      }
      const err = classify(e);
      // 폰에는 콘솔이 없어 화면에서 원인을 볼 수 있게 한다. (인증 = App Check 토큰, 요청 = AI 응답 대기)
      err.message += ` (진단: 인증 ${(tokenMs / 1000).toFixed(1)}초 / 요청 ${Math.round((performance.now() - t0) / 1000)}초)`;
      const retryable = err.kind === 'busy' && !/timeout|timed out/i.test(String(e?.message));
      if (!retryable || attempt >= RETRY_DELAYS_MS.length) throw err;
      onRetry?.(attempt + 1);
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
    }
  }
  const r = normalizeExtraction(text);
  if (!r.ok) {
    console.warn('[AI 추출] 응답 형식 오류', r, text);
    throw new ExtractError('invalid', 'AI 응답을 이해하지 못했어요. 다시 시도하거나 직접 입력해 주세요.');
  }
  return r.data;
}
