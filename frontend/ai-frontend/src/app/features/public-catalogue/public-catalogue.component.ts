import {
  Component,
  computed,
  signal,
  Input,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PUBLIC_CATEGORIES, PUBLIC_TOPICS } from './public-catalogue.data';
@Component({
  selector: 'app-public-catalogue',
  imports: [RouterLink],
  templateUrl: './public-catalogue.component.html',
  styleUrl: './public-catalogue.component.css',
})
export class PublicCatalogueComponent {
  @Input() view: 'grid' | 'list' = 'grid';
  @ViewChild('heading') heading?: ElementRef<HTMLElement>;
  readonly categories = PUBLIC_CATEGORIES;
  readonly pageSize = 6;
  category = signal('All');
  page = signal(1);
  filtered = computed(() =>
    PUBLIC_TOPICS.filter(
      (item) => this.category() === 'All' || item.category === this.category(),
    ),
  );
  pageCount = computed(() => Math.ceil(this.filtered().length / this.pageSize));
  visible = computed(() =>
    this.filtered().slice(
      (this.page() - 1) * this.pageSize,
      this.page() * this.pageSize,
    ),
  );
  start = computed(() => (this.page() - 1) * this.pageSize + 1);
  end = computed(() =>
    Math.min(this.page() * this.pageSize, this.filtered().length),
  );
  selectCategory(category: string) {
    this.category.set(category);
    this.page.set(1);
  }
  goToPage(page: number) {
    if (page < 1 || page > this.pageCount()) return;
    this.page.set(page);
    this.heading?.nativeElement.focus({ preventScroll: true });
    this.heading?.nativeElement.scrollIntoView({ block: 'start' });
  }
}
