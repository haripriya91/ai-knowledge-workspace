import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workspace } from '../../../../shared/models/workspace.model';
@Component({
  selector: 'app-workspace-card',
  imports: [RouterLink],
  templateUrl: './workspace-card.component.html',
  styleUrl: './workspace-card.component.css',
})
export class WorkspaceCardComponent {
  @Input({ required: true }) workspace!: Workspace;
  @Input() view: 'grid' | 'list' = 'grid';
  @Input() showArtwork = true;
  @Input() appearance: 'compact' | 'editorial' = 'compact';
  thumbnailFailed = false;
  useFallback(_event: Event) {
    this.thumbnailFailed = true;
  }
  get monogram() {
    return this.workspace.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase();
  }
}
