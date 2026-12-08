import { BadGatewayException } from '@nestjs/common';
import type { FlashCard, QuizItem } from './types/ai.type';
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
export function parseGeneratedArray(raw: string, kind: 'flashcards' | 'quiz'): FlashCard[] | QuizItem[] {
  let value: unknown;
  try { value = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
  catch { throw new BadGatewayException('AI returned incomplete JSON. Please retry.'); }
  if (!Array.isArray(value) || value.length !== 10 || !value.every(item => {
    if (!item || !text(item.question)) return false;
    if (kind === 'flashcards') return text(item.answer);
    return item.options && ['A', 'B', 'C', 'D'].every(key => text(item.options[key])) && ['A', 'B', 'C', 'D'].includes(item.answer) && text(item.hint) && text(item.explanation);
  })) throw new BadGatewayException('AI returned an invalid study set. Please retry.');
  return value;
}
