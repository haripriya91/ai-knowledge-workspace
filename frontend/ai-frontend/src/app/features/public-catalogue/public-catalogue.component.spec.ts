import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PublicCatalogueComponent } from './public-catalogue.component';
import { PUBLIC_TOPICS } from './public-catalogue.data';
describe('Curated public catalogue', () => {
  function create() {
    TestBed.configureTestingModule({
      imports: [PublicCatalogueComponent],
      providers: [provideRouter([])],
    });
    const f = TestBed.createComponent(PublicCatalogueComponent);
    f.detectChanges();
    return f;
  }
  it('shows six entries initially and no duplicate entries across three pages', () => {
    const f = create();
    const p = f.componentInstance;
    const e = f.nativeElement as HTMLElement;
    expect(e.querySelectorAll('.topic-card').length).toBe(6);
    expect(p.pageCount()).toBe(3);
    const ids = new Set<string>();
    for (let page = 1; page <= 3; page++) {
      p.goToPage(page);
      f.detectChanges();
      p.visible().forEach((topic) => ids.add(topic.id));
      expect(e.querySelectorAll('.topic-card').length).toBe(6);
    }
    expect(ids.size).toBe(18);
    expect(
      e
        .querySelector('.pagination button:last-child')!
        .hasAttribute('disabled'),
    ).toBeTrue();
    f.destroy();
  });
  it('resets to page one when the category changes and clamps page navigation', () => {
    const f = create();
    const p = f.componentInstance;
    p.goToPage(3);
    p.selectCategory('Travel');
    f.detectChanges();
    expect(p.page()).toBe(1);
    expect(p.visible().map((t) => t.name)).toEqual([
      'Munich',
      'Bavaria',
      'Switzerland',
    ]);
    expect(p.pageCount()).toBe(1);
    p.goToPage(2);
    expect(p.page()).toBe(1);
    expect(
      f.nativeElement.querySelectorAll('.pagination button[disabled]').length,
    ).toBe(2);
    f.destroy();
  });
  it('links to original sources without referrer leakage or pretending details are implemented', () => {
    const f = create();
    const links = Array.from(
      f.nativeElement.querySelectorAll('.source-link'),
    ) as HTMLAnchorElement[];
    expect(links.length).toBe(6);
    for (const link of links) {
      expect(link.href.startsWith('https://')).toBeTrue();
      expect(link.rel).toContain('noreferrer');
      expect(link.referrerPolicy).toBe('no-referrer');
      expect(link.href).not.toContain('/workspace/');
    }
    expect(
      PUBLIC_TOPICS.every(
        (t) =>
          t.licenseUrl.startsWith('https://creativecommons.org/') &&
          t.thumbnail.startsWith('assets/'),
      ),
    ).toBeTrue();
    f.destroy();
  });
});
