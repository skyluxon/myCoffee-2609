// 원두 정보 추출 프롬프트. 기준 문서(docs/bean-extraction/prompt.md)에서 직접 읽어
// 문서와 앱의 프롬프트가 갈라지지 않게 한다.
import promptDoc from '../../docs/bean-extraction/prompt.md?raw';

/** prompt.md의 `## {n}.` 섹션 안 첫 코드 블록 내용 */
function codeBlockOfSection(doc, n) {
  const text = doc.replace(/\r\n/g, '\n');
  const m = new RegExp(`^## ${n}\\.[^\\n]*\\n[\\s\\S]*?\`\`\`\\n([\\s\\S]*?)\\n\`\`\``, 'm').exec(text);
  if (!m) throw new Error(`prompt.md에서 ${n}번 섹션의 코드 블록을 찾지 못했어요.`);
  return m[1];
}

export const PROMPT_VERSION = /^# .*\b(v\d+)\s*$/m.exec(promptDoc)?.[1] ?? 'unknown';

export const SYSTEM_INSTRUCTION = codeBlockOfSection(promptDoc, 1);

const USER_MESSAGE_TEMPLATE = codeBlockOfSection(promptDoc, 2);

/** 사진 장수를 넣은 사용자 메시지 */
export function userMessage(photoCount) {
  return USER_MESSAGE_TEMPLATE.replace('{N}', String(photoCount));
}
