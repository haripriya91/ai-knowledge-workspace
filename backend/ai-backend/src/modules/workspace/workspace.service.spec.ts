import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
import { WorkspaceService } from './workspace.service';
describe('Workspace management', () => {
  const storage = { deleteFile: jest.fn() };
  const db = {
    workspaceUser: { findUnique: jest.fn() },
    workspace: {
      findUnique: jest.fn().mockResolvedValue({ id: 'w', isPublic: false }),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    asset: { findMany: jest.fn(), deleteMany: jest.fn() },
    collection: { deleteMany: jest.fn() },
    workspaceUserDelete: jest.fn(),
    $transaction: jest.fn(),
  };
  let service: WorkspaceService;
  beforeEach(() => {
    jest.resetAllMocks();
    db.workspace.findUnique.mockResolvedValue({ id: 'w', isPublic: false });
    service = new WorkspaceService(
      db as any,
      storage as any,
      new WorkspaceAccessService(db as any),
    );
  });
  it('always assigns the creator as owner', async () => {
    await service.create('owner', { name: 'Test', isPublic: true });
    expect(
      db.workspace.create.mock.calls[0][0].data.workspaceUsers.create,
    ).toEqual({ userId: 'owner', role: 'OWNER' });
  });
  it('rejects rename by a non-owner', async () => {
    db.workspaceUser.findUnique.mockResolvedValue({ role: 'MEMBER' });
    await expect(service.rename('member', 'w', 'New')).rejects.toThrow(
      'Only the workspace owner',
    );
    expect(db.workspace.update).not.toHaveBeenCalled();
  });
  it('trims a valid name and updates the owned workspace', async () => {
    db.workspaceUser.findUnique.mockResolvedValue({ role: 'OWNER' });
    await service.rename('owner', 'w', ' New ');
    expect(db.workspace.update).toHaveBeenCalledWith({
      where: { id: 'w' },
      data: { name: 'New' },
    });
  });
  it('retains database references if storage cleanup fails', async () => {
    db.workspaceUser.findUnique.mockResolvedValue({ role: 'OWNER' });
    db.asset.findMany.mockResolvedValue([{ filePath: 'key' }]);
    storage.deleteFile.mockRejectedValue(new Error('storage offline'));
    await expect(service.remove('owner', 'w')).rejects.toThrow(
      'storage offline',
    );
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
