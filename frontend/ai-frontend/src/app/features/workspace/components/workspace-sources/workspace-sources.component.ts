import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  OnDestroy,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { AssetService } from '../../asset.service';
import { WorkspaceStore } from '../../workspace.store';
import { AuthService } from '../../../auth/auth.service';
import {
  SourceInput,
  UploadSourceComponent,
} from '../upload-source/upload-source.component';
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
    this.closeMenus();
    this.store.selectAsset(asset);
    this.sourceSelected.emit();
  }
  @Input() workspaceId = '';
  @Input() isPublicWorkspace = false;
  @ViewChild('sourceList') sourceList?: ElementRef<HTMLElement>;
  @ViewChild('textDialog') textDialog?: ElementRef<HTMLDialogElement>;
  previewAsset: Asset | null = null;
  previewText = '';
  previewOriginal = '';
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
  loadAssets(selectId?: string, preview = false) {
    if (!this.workspaceId) return;
    this.closeMenus();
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
          const selected = data.find((asset) => asset.id === selectId);
          if (selected) { this.store.selectAsset(selected); if (preview) this.viewText(selected); }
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
  uploadFile(data: SourceInput) {
    if (this.busy) return;
    const form = new FormData();
    form.append('workspaceId', this.workspaceId);
    const extension = data.file?.name.toLowerCase().split('.').pop();
    form.append(
      'type',
      data.file ? (extension === 'txt' ? 'text' : extension!) : 'text',
    );
    form.append('name', data.name);
    if (data.file) form.append('file', data.file);
    else form.append('text', data.text || '');
    this.busy = true;
    this.store.setLoading(true);
    this.error = '';
    this.requests.add(
      (data.url ? this.api.importUrl(this.workspaceId, data.name, data.url) : this.api.createAsset(form)).subscribe({
        next: (created) => {
          this.busy = false;
          this.store.setLoading(false);
          this.showUploadModal = false;
          this.loadAssets(created.id, !!data.url);
        },
        error: (err) => {
          this.error =
            err.error?.message ||
            'Could not add this source. Check the file and storage configuration.';
          this.busy = false;
          this.store.setLoading(false);
        },
      }),
    );
  }
  refreshUrl(asset: Asset) {
    this.closeMenus();
    if(this.busy || !confirm('Refresh this article? Changed text starts a new source version; earlier chat remains available.')) return;
    this.busy=true; this.error=''; this.store.setLoading(true);
    this.requests.add(this.api.refreshUrl(asset.id).subscribe({
      next: () => {this.busy=false;this.store.setLoading(false);this.loadAssets(asset.id);},
      error: err => {this.busy=false;this.store.setLoading(false);this.error=err.error?.message||'Refresh failed; saved content was retained.';},
    }));
  }
  deleteAsset(asset: Asset) {
    if (
      this.busy ||
      !confirm(`Delete "${asset.name}" and its notes and saved chats?`)
    )
      return;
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
    if (!/\.(pdf|docx|txt)$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      this.error = 'Choose a PDF, DOCX or TXT file up to 5 MB.';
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
  closeMenus() {
    this.sourceList?.nativeElement
      .querySelectorAll<HTMLDetailsElement>('.source-actions[open]')
      .forEach((menu) => (menu.open = false));
  }
  viewText(asset: Asset) {
    this.closeMenus();
    this.error = '';
    this.busy = true;
    this.requests.add(
      this.api.text(asset.id).subscribe({
        next: (result) => {
          this.busy = false;
          this.previewAsset = asset;
          this.previewText = result.text;
          this.previewOriginal = result.text;
          this.textDialog?.nativeElement.showModal();
        },
        error: (err) => {
          this.busy = false;
          this.error = err.error?.message || 'Could not load source text.';
        },
      }),
    );
  }
  saveText() {
    if (!this.previewAsset || this.busy || !this.previewText.trim()) return;
    this.busy = true;
    this.requests.add(
      this.api
        .updateText(
          this.previewAsset.id,
          this.previewAsset.name,
          this.previewText,
        )
        .subscribe({
          next: () => {
            this.busy = false;
            this.textDialog?.nativeElement.close();
            this.loadAssets();
          },
          error: (err) => {
            this.busy = false;
            this.error = err.error?.message || 'Could not save text.';
          },
        }),
    );
  }
  closeText(event?: Event) {
    event?.preventDefault();
    if (this.busy) return;
    if (
      this.previewText !== this.previewOriginal &&
      !confirm('Discard unsaved source changes?')
    )
      return;
    this.textDialog?.nativeElement.close();
    this.previewAsset = null;
  }
}
