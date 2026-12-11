import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PublicCatalogueComponent } from '../../features/public-catalogue/public-catalogue.component';
import {
  LearningArtComponent,
  LearningArt,
} from '../../shared/components/learning-art/learning-art.component';
import { SiteFooterComponent } from '../../shared/components/site-footer/site-footer.component';
@Component({
  selector: 'app-home',
  imports: [
    RouterLink,
    PublicCatalogueComponent,
    LearningArtComponent,
    SiteFooterComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  readonly sourceTypes: {
    label: string;
    kind: LearningArt;
    status: string;
    copy: string;
  }[] = [
    {
      label: 'PDF documents',
      kind: 'documents',
      status: 'Available',
      copy: 'Upload a PDF and explore it with your study tools.',
    },
    {
      label: 'DOCX & text',
      kind: 'documents',
      status: 'Available',
      copy: 'Upload DOCX or UTF-8 TXT files, or paste your own text.',
    },
    {
      label: 'Websites & blogs',
      kind: 'web',
      status: 'Available',
      copy: 'Learn from publicly accessible articles and pages.',
    },
    {
      label: 'YouTube videos',
      kind: 'video',
      status: 'Later',
      copy: 'A future way to study from video transcripts.',
    },
  ];
  demoTools = [
    { id: 'chat', label: 'Chat' },
    { id: 'summary', label: 'Summary' },
    { id: 'flashcards', label: 'Flashcards' },
    { id: 'quiz', label: 'Quiz' },
  ];
  demoTool = signal('chat');
  demoFollowUp = signal(false);
  demoFlipped = signal(false);
  demoIndex = signal(0);
  demoChoice = signal<number | null>(null);
  demoCards = [
    {
      question: 'How does active recall support learning?',
      answer:
        'It lets you check what you can retrieve from memory before reviewing the material.',
    },
    {
      question: 'What is spaced practice?',
      answer:
        'Revisiting material across separate study sessions rather than in one long session.',
    },
  ];
  selectDemo(id: string) {
    this.demoTool.set(id);
  }
  nextDemoCard(direction: number) {
    this.demoIndex.update(
      (index) =>
        (index + direction + this.demoCards.length) % this.demoCards.length,
    );
    this.demoFlipped.set(false);
  }
}
