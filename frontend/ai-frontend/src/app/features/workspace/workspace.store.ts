import { Injectable, signal } from '@angular/core';
import { Asset } from '../../shared/models/asset.model';
@Injectable({ providedIn: 'root' })
export class WorkspaceStore {
  private _assets = signal<Asset[]>([]);
  private _selectedAsset = signal<Asset | null>(null);
  private _loading = signal(false);
  assets = this._assets.asReadonly();
  selectedAsset = this._selectedAsset.asReadonly();
  loading = this._loading.asReadonly();
  setAssets(assets: Asset[]) {
    const current = this._selectedAsset();
    this._assets.set(assets);
    this._selectedAsset.set(assets.find(asset => asset.id === current?.id) || assets[0] || null);
  }
  selectAsset(asset: Asset) { this._selectedAsset.set(asset); }
  setLoading(value: boolean) { this._loading.set(value); }
  clear() { this._assets.set([]); this._selectedAsset.set(null); this._loading.set(false); }
}
