import { jwtSecret } from './jwt-secret';

describe('JWT signing configuration', () => {
  const original = process.env.JWT_SECRET;
  afterEach(() => {
    if (original === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = original;
  });
  it.each([undefined, '', 'super-secret'])(
    'rejects a missing or weak secret: %s',
    (value) => {
      if (value === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = value;
      expect(() => jwtSecret()).toThrow('JWT_SECRET');
    },
  );
  it('uses the explicitly configured secret', () => {
    process.env.JWT_SECRET = 'unit-test-only-secret-of-at-least-32-characters';
    expect(jwtSecret()).toBe(process.env.JWT_SECRET);
  });
});
