import { Component, Input, Output, EventEmitter } from '@angular/core';
import { AiAction } from '../../../../shared/models/ai-feature.model';
@Component({ selector: 'app-workspace-ai-features', imports: [], templateUrl: './workspace-ai-features.component.html', styleUrl: './workspace-ai-features.component.css' })
export class WorkspaceAiFeaturesComponent {
  @Input() workspaceId = '';
  @Input() disabled = false;
  @Output() actionClicked = new EventEmitter<AiAction>();
}
