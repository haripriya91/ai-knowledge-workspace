import { AiAllowanceComponent } from '../../shared/components/ai-allowance/ai-allowance.component';
import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PublicCatalogueComponent } from '../../features/public-catalogue/public-catalogue.component';
import { ActivatedRoute, Router } from '@angular/router';
import { WorkspaceListComponent } from '../../features/workspace/components/workspace-list/workspace-list.component';
import { WorkspaceService } from '../../features/workspace/workspace.service';
import { Workspace } from '../../shared/models/workspace.model';
@Component({
  selector: 'app-dashboard',
  imports: [
    WorkspaceListComponent,
    PublicCatalogueComponent,
    AiAllowanceComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent {
  private api = inject(WorkspaceService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  view: 'grid' | 'list' = 'grid';
  activeTab: 'private' | 'public' =
    inject(ActivatedRoute).snapshot.queryParamMap.get('tab') === 'public'
      ? 'public'
      : 'private';
  privateWorkspaces: Workspace[] = [];
  error = '';
  loading = true;
  creating = false;
  constructor() {
    this.load();
  }
  load() {
    this.loading = true;
    this.error = '';
    this.api
      .getMyWorkspaces()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.privateWorkspaces = data.filter(
            (workspace: Workspace) => !workspace.isPublic,
          );
          this.loading = false;
        },
        error: () => {
          this.loading = false;
          this.error =
            'Could not load workspaces. Check your connection and try again.';
        },
      });
  }
  createWorkspace() {
    if (this.creating) return;
    this.creating = true;
    this.error = '';
    this.api
      .create('Untitled Workspace')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.creating = false;
          void this.router.navigate(['/workspace', data.id]);
        },
        error: (err) => {
          this.creating = false;
          this.error = err.error?.message || 'Could not create workspace.';
        },
      });
  }
}
