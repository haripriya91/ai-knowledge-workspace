export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 32)
    throw new Error(
      'Set JWT_SECRET to a random secret of at least 32 characters.',
    );
  return secret;
}
