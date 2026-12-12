import { AuthService } from './auth.service';
import * as bcrypt from 'bcrypt';
function setup(count = 0, existing?: unknown) {
  const tx = {
    $queryRaw: jest.fn(),
    user: {
      count: jest.fn().mockResolvedValue(count),
      findUnique: jest.fn().mockResolvedValue(existing),
      create: jest.fn(),
    },
  };
  const db = { $transaction: jest.fn((fn) => fn(tx)), user: tx.user };
  const mail = {
    sendActivationEmail: jest.fn(),
    sendForgotPassword: jest.fn(),
  };
  const service = new AuthService(
    db as any,
    { sign: jest.fn().mockReturnValue('token') } as any,
    mail as any,
  );
  return { service, tx, db, mail };
}
describe('Demo registration without email', () => {
  afterEach(() => {
    delete process.env.REGISTRATION_ENABLED;
    delete process.env.DEMO_MAX_USERS;
  });
  it('normalises email, hashes password, creates active unverified user without mailing', async () => {
    const { service, tx, mail } = setup();
    const result = await service.signup(
      '  PERSON@EXAMPLE.COM ',
      'a unique passphrase',
      '  Hari  ',
    );
    const data = tx.user.create.mock.calls[0][0].data;
    expect(data.email).toBe('person@example.com');
    expect(data.isActive).toBe(true);
    expect(data.emailVerified).toBe(false);
    expect(data.name).toBe('Hari');
    expect(await bcrypt.compare('a unique passphrase', data.password)).toBe(
      true,
    );
    expect(data.password).not.toBe('a unique passphrase');
    expect(mail.sendActivationEmail).not.toHaveBeenCalled();
    expect(result.emailVerified).toBe(false);
  });
  it('blocks capacity, duplicate and disabled registration', async () => {
    await expect(
      setup(50).service.signup('a@example.com', 'long-password-2026'),
    ).rejects.toThrow('capacity');
    await expect(
      setup(0, {}).service.signup('a@example.com', 'long-password-2026'),
    ).rejects.toThrow('Unable to register');
    process.env.REGISTRATION_ENABLED = 'false';
    const { service, db } = setup();
    await expect(
      service.signup('a@example.com', 'long-password-2026'),
    ).rejects.toThrow('closed');
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it('rejects short passwords and bcrypt-truncated multibyte passwords', async () => {
    const { service, db } = setup();
    await expect(service.signup('a@example.com', 'short')).rejects.toThrow(
      '12 characters',
    );
    await expect(
      service.signup('a@example.com', '😀'.repeat(20)),
    ).rejects.toThrow('72 UTF-8');
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it('disables activation and recovery even with MAIL_ENABLED=true', async () => {
    const { service, mail } = setup();
    await expect(service.activate('legacy')).rejects.toThrow('not required');
    await expect(service.forgotPassword('a@example.com')).rejects.toThrow(
      'being developed',
    );
    await expect(service.resetPassword('token', 'password')).rejects.toThrow(
      'being developed',
    );
    expect(mail.sendForgotPassword).not.toHaveBeenCalled();
  });
  it('uses the same credential error for inactive, missing and incorrect-password accounts', async () => {
    const { service, tx } = setup();
    await expect(service.login(' NONE@EXAMPLE.COM ', 'wrong')).rejects.toThrow(
      'Invalid credentials',
    );
    expect(tx.user.findUnique).toHaveBeenLastCalledWith({
      where: { email: 'none@example.com' },
    });
    tx.user.findUnique.mockResolvedValue({
      isActive: false,
      password: await bcrypt.hash('correct', 4),
    });
    await expect(service.login('none@example.com', 'correct')).rejects.toThrow(
      'Invalid credentials',
    );
  });
});
