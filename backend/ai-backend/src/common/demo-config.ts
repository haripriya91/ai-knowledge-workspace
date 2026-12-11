/** Invalid safety settings fail closed rather than silently disabling limits. */
export function integerSetting(
  name: string,
  fallback: number,
  min = 0,
  max = 2147483647,
): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`Invalid ${name}`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new Error(`Invalid ${name}`);
  return value;
}
export function flagSetting(name: string, fallback = true): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new Error(`Invalid ${name}`);
}
export function registrationEnabled() {
  return flagSetting('REGISTRATION_ENABLED');
}
