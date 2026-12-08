import { AuthService } from './auth.service';
describe('Local registration pause', () => {
  it('does not insert an inactive user while email is disabled', async () => {
    const previous = process.env.MAIL_ENABLED; process.env.MAIL_ENABLED = 'false';
    const db = { user: { create: jest.fn() } };
    try { await expect(new AuthService(db as any, {} as any, {} as any).signup('dev@example.com', 'password')).rejects.toThrow('Registration is paused'); expect(db.user.create).not.toHaveBeenCalled(); }
    finally { if (previous === undefined) delete process.env.MAIL_ENABLED; else process.env.MAIL_ENABLED = previous; }
  });
});
