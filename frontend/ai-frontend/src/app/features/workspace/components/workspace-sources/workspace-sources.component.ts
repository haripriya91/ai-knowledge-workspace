import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  OnDestroy,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { AssetService } from '../../asset.service';
import { WorkspaceStore } from '../../workspace.store';
import { AuthService } from '../../../auth/auth.service';
import { UploadSourceComponent } from '../upload-source/upload-source.component';
import { Asset } from '../../../../shared/models/asset.model';
@Component({
  selector: 'app-workspace-sources',
  imports: [UploadSourceComponent],
  templateUrl: './workspace-sources.component.html',
  styleUrl: './workspace-sources.component.css',
})
export class WorkspaceSourcesComponent implements OnChanges, OnDestroy {
  @Output() sourceSelected = new EventEmitter<void>();
  selectSource(asset: Asset) {
    this.store.selectAsset(asset);
    this.sourceSelected.emit();
  }
  @Input() workspaceId = '';
  @Input() isPublicWorkspace = false;
  assets: Asset[] = [];
  loading = false;
  busy = false;
  error = '';
  showUploadModal = false;
  private requests = new Subscription();
  constructor(
    private api: AssetService,
    public store: WorkspaceStore,
    public auth: AuthService,
  ) {}
  ngOnChanges() {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.store.clear();
    this.assets = [];
    this.showUploadModal = false;
    this.busy = false;
    this.store.setLoading(false);
    this.loadAssets();
  }
  ngOnDestroy() {
    this.requests.unsubscribe();
  }
  loadAssets() {
    if (!this.workspaceId) return;
    this.loading = true;
    this.store.setLoading(true);
    this.error = '';
    const request = this.isPublicWorkspace
      ? this.api.getPublicAssets(this.workspaceId)
      : this.api.getMyAssets(this.workspaceId);
    this.requests.add(
      request.subscribe({
        next: (data: Asset[]) => {
          this.assets = data;
          this.store.setAssets(data);
          this.loading = false;
          this.store.setLoading(false);
        },
        error: (err) => {
          this.error = err.error?.message || 'Could not load sources.';
          this.loading = false;
          this.store.setLoading(false);
        },
      }),
    );
  }
  uploadFile(data: { file: File; name?: string }) {
    if (this.busy) return;
    const form = new FormData();
    form.append('workspaceId', this.workspaceId);
    form.append('type', 'pdf');
    form.append('name', data.name || data.file.name);
    form.append('file', data.file);
    this.busy = true;
    this.store.setLoading(true);
    this.error = '';
    this.requests.add(
      this.api.createAsset(form).subscribe({
        next: () => {
          this.busy = false;
          this.store.setLoading(false);
          this.showUploadModal = false;
          this.loadAssets();
        },
        error: (err) => {
          this.error =
            err.error?.message || 'PDF upload failed. Check S3 configuration.';
          this.busy = false;
          this.store.setLoading(false);
        },
      }),
    );
  }
  deleteAsset(asset: Asset) {
    if (this.busy || !confirm(`Delete "${asset.name}"?`)) return;
    this.busy = true;
    this.store.setLoading(true);
    this.error = '';
    this.requests.add(
      this.api.delete(asset.id).subscribe({
        next: () => {
          this.busy = false;
          this.store.setLoading(false);
          this.assets = this.assets.filter((item) => item.id !== asset.id);
          this.store.setAssets(this.assets);
        },
        error: (err) => {
          this.error = err.error?.message || 'Could not delete source.';
          this.busy = false;
          this.store.setLoading(false);
        },
      }),
    );
  }
  replaceAsset(asset: Asset, event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy) return;
    if (
      !file.name.toLowerCase().endsWith('.pdf') ||
      file.size > 5 * 1024 * 1024
    ) {
      this.error = 'Choose a PDF up to 5 MB.';
      return;
    }
    this.busy = true;
    this.store.setLoading(true);
    this.error = '';
    this.requests.add(
      this.api.replace(asset.id, file).subscribe({
        next: () => {
          this.busy = false;
          this.store.setLoading(false);
          this.loadAssets();
        },
        error: (err) => {
          this.error =
            err.error?.message ||
            'Replacement failed; original source retained.';
          this.busy = false;
          this.store.setLoading(false);
        },
      }),
    );
  }
}
