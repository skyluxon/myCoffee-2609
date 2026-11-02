// Gemini 모델 이름은 이 상수 하나로 관리한다.
// 2026-10-02 AI Studio에서 프롬프트 v1로 테스트 1~3 합격 (docs/bean-extraction/prompt.md)
// 2026-11-02 gemini-3.8-flash에서 응답이 17~70초로 들쭉날쭉해 시간 초과가 나서 flash-lite로 바꿨다.
// 같은 요청이 flash-lite는 약 3초. 테스트 1~3 합격(사용자 확인). 기록은 docs/bean-extraction/prompt.md
export const GEMINI_MODEL = 'gemini-3.5-flash-lite';
