import { AssetController } from './asset.controller';
import { AssetService } from './asset.service';
describe('AssetController', () => {
  it('passes operation parameters to the service', async () => {
    const api = { deleteAsset: jest.fn().mockResolvedValue({ ok: true }) };
    const controller = new AssetController(api as unknown as AssetService);
    await controller.deleteAsset({ userId: 'owner' }, 'asset');
    expect(api.deleteAsset).toHaveBeenCalledWith('owner', 'asset');
  });
});
