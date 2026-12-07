import { WorkspaceController } from './workspace.controller';
import { WorkspaceService } from './workspace.service';
describe('WorkspaceController', () => {
  it('passes operation parameters to the service', async () => {
    const api = { rename: jest.fn().mockResolvedValue({ ok: true }) };
    const controller = new WorkspaceController(api as unknown as WorkspaceService);
    await controller.rename({ userId: 'owner' }, 'workspace', 'Renamed');
    expect(api.rename).toHaveBeenCalledWith('owner', 'workspace', 'Renamed');
  });
});
