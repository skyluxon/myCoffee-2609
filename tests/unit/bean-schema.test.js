// 앱의 추출 스키마·프롬프트가 기준 문서(docs/bean-extraction/)와 같은지 확인
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beanExtractionSchema } from '../../src/ai/bean-schema.js';
import { PROMPT_VERSION, SYSTEM_INSTRUCTION, userMessage } from '../../src/ai/bean-prompt.js';

/** SDK가 기본값으로 붙이는 nullable:false를 지워 문서 형식과 비교할 수 있게 한다 */
function stripDefaults(node) {
  if (Array.isArray(node)) return node.map(stripDefaults);
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === 'nullable' && v === false) continue;
      out[k] = stripDefaults(v);
    }
    return out;
  }
  return node;
}

describe('추출 스키마', () => {
  it('docs/bean-extraction/schema.json과 같다', () => {
    const doc = JSON.parse(readFileSync('docs/bean-extraction/schema.json', 'utf8'));
    const app = stripDefaults(JSON.parse(JSON.stringify(beanExtractionSchema.toJSON())));
    expect(app).toEqual(doc);
  });
});

describe('추출 프롬프트', () => {
  it('prompt.md에서 버전·시스템 지침·사용자 메시지를 읽는다', () => {
    expect(PROMPT_VERSION).toBe('v1');
    expect(SYSTEM_INSTRUCTION.startsWith('당신은 커피 원두 정보 추출기입니다.')).toBe(true);
    expect(SYSTEM_INSTRUCTION.trimEnd().endsWith('없으면 [].')).toBe(true);
    expect(SYSTEM_INSTRUCTION).not.toContain('```');
    expect(userMessage(2)).toBe('첨부한 사진 2장은 모두 같은 원두입니다. 원두 정보를 추출해 주세요.');
  });
});
