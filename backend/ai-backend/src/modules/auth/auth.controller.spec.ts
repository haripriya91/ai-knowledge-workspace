import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
describe('AuthController', () => {
  it('passes operation parameters to the service', async () => {
    const api = { login: jest.fn().mockResolvedValue({ ok: true }) };
    const controller = new AuthController(api as unknown as AuthService);
    await controller.login({ email: 'dev@example.com', password: 'a-password' });
    expect(api.login).toHaveBeenCalledWith('dev@example.com', 'a-password');
  });
});
