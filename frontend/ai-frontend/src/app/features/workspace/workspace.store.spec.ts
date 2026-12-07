import { WorkspaceStore } from './workspace.store';
import { Asset } from '../../shared/models/asset.model';
const source = (id: string, workspaceId: string, filePath = id) => ({ id, workspaceId, filePath, name: id, type: 'pdf', isPublic: false } as Asset);
describe('Workspace source selection', () => {
  it('does not retain an asset outside the loaded workspace', () => { const store = new WorkspaceStore(); store.setAssets([source('a', 'one')]); store.setAssets([source('b', 'two')]); expect(store.selectedAsset()?.id).toBe('b'); });
  it('refreshes the selected file after replacement', () => { const store = new WorkspaceStore(); store.setAssets([source('a', 'one', 'old')]); store.setAssets([source('a', 'one', 'new')]); expect(store.selectedAsset()?.filePath).toBe('new'); });
  it('clears selection after the last source is deleted', () => { const store = new WorkspaceStore(); store.setAssets([source('a', 'one')]); store.setAssets([]); expect(store.selectedAsset()).toBeNull(); });
});
