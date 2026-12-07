import { Component, Input } from '@angular/core';
export type LearningArt =
  | 'chat'
  | 'quiz'
  | 'flashcards'
  | 'notes'
  | 'collections'
  | 'pdf'
  | 'documents'
  | 'web'
  | 'video';
@Component({
  selector: 'app-learning-art',
  template:
    '<span class="art" aria-hidden="true" [style.background-position]="position"></span>',
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        max-width: 320px;
        aspect-ratio: 1;
      }
      .art {
        display: block;
        width: 100%;
        height: 100%;
        background-image: url('/assets/learning/learning-illustrations.png');
        background-size: 300% 300%;
        background-repeat: no-repeat;
      }
    `,
  ],
})
export class LearningArtComponent {
  @Input({ required: true }) kind!: LearningArt;
  get position() {
    const index = [
      'chat',
      'quiz',
      'flashcards',
      'notes',
      'collections',
      'pdf',
      'documents',
      'web',
      'video',
    ].indexOf(this.kind);
    return `${(index % 3) * 50}% ${Math.floor(index / 3) * 50}%`;
  }
}
