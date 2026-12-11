import { createHash } from 'crypto';
// Bump whenever prompts/output semantics change. Content and model are also hashed.
export const PROMPT_VERSION = 'study-2026-12-09-v3';
export function studyCacheKey(
  action: string,
  content: string,
  model: string,
): string {
  return createHash('sha256')
    .update(JSON.stringify([PROMPT_VERSION, action, content, model]))
    .digest('hex');
}
