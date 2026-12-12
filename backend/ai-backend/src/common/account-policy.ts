import { integerSetting, registrationEnabled } from './demo-config';
export const PRIVACY_NOTICE_VERSION = '2026-12-11';
export function nextQuotaReset() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  ).toISOString();
}
export function accountPolicy() {
  return {
    dailyLimit: integerSetting('AI_USER_DAILY_LIMIT', 3),
    resetAt: nextQuotaReset(),
    inputTokenLimit: integerSetting('AI_MAX_INPUT_TOKENS', 8000, 1, 100000),
    registrationEnabled: registrationEnabled(),
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
  };
}
