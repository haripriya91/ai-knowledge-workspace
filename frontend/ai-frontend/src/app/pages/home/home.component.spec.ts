import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HomeComponent } from './home.component';
describe('Photographic landing page', () => {
  function create() {
    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [provideRouter([]),provideHttpClient(),provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).match(req=>req.url==='/api/workspaces/public/catalogue').forEach(req=>req.flush({items:[],total:0,page:1,pageSize:6,categories:[]}));
    fixture.detectChanges();
    return fixture;
  }
  it('renders a single hero image without slider controls or hero CTA', () => {
    const f = create();
    const e = f.nativeElement as HTMLElement;
    expect(e.querySelectorAll('.photo-hero img').length).toBe(1);
    expect(e.querySelector('.gallery-controls')).toBeNull();
    expect(e.querySelector('.hero-copy button')).toBeNull();
    expect(e.querySelector('.hero-copy')!.textContent).toContain(
      'your own sources.',
    );
    f.destroy();
  });
  it('renders source availability as editable HTML text', () => {
    const f = create();
    const e = f.nativeElement as HTMLElement;
    expect(e.querySelectorAll('.source-types article').length).toBe(4);
    expect(e.querySelector('.availability.available')!.textContent).toBe(
      'Available',
    );
    expect(e.querySelectorAll('.availability').item(3).textContent).toBe(
      'Later',
    );
    f.destroy();
  });
  it('keeps the interactive preview stable across chat follow-up and card flips', () => {
    const f = create();
    const p = f.componentInstance;
    const e = f.nativeElement as HTMLElement;
    const preview = e.querySelector('.study-preview')!;
    const height = preview.getBoundingClientRect().height;
    p.demoFollowUp.set(true);
    f.detectChanges();
    expect(preview.getBoundingClientRect().height).toBe(height);
    p.selectDemo('flashcards');
    f.detectChanges();
    p.demoFlipped.set(true);
    f.detectChanges();
    expect(preview.getBoundingClientRect().height).toBe(height);
    expect(
      e.querySelector('.demo-card-controls')!.getBoundingClientRect().bottom,
    ).toBeLessThanOrEqual(preview.getBoundingClientRect().bottom);
    p.nextDemoCard(1);
    expect(p.demoIndex()).toBe(1);
    expect(p.demoFlipped()).toBeFalse();
    f.destroy();
  });
  it('offers the prepared quiz and a meaningful privacy footer', () => {
    const f = create();
    f.componentInstance.selectDemo('quiz');
    f.detectChanges();
    const e = f.nativeElement as HTMLElement;
    expect(e.querySelectorAll('.demo-quiz input').length).toBe(3);
    expect(
      e.querySelector('app-site-footer a[href="/privacy"]'),
    ).not.toBeNull();
    f.destroy();
  });
  it('keeps hero copy within the quiet upper part of the photograph', async () => {
    const fixture = create();
    const element = fixture.nativeElement as HTMLElement;
    // Start layout/font loading before measuring the final headline position.
    void element.offsetHeight;
    await document.fonts.ready;
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const hero = element.querySelector('.photo-hero')!.getBoundingClientRect();
    const copy = element.querySelector('.hero-copy')!.getBoundingClientRect();
    expect(copy.bottom).toBeLessThan(hero.top + hero.height * 0.48);
    expect(element.querySelector('.hero-image')!.getAttribute('src')).toContain(
      'study-desk-hero.png',
    );
    fixture.destroy();
  });
  it('separates the summary heading from its first bullet', () => {
    const fixture = create();
    fixture.componentInstance.selectDemo('summary');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const heading = element
      .querySelector('.demo-summary h3')!
      .getBoundingClientRect();
    const bullet = element
      .querySelector('.demo-summary li')!
      .getBoundingClientRect();
    expect(bullet.top - heading.bottom).toBeGreaterThanOrEqual(16);
    fixture.destroy();
  });
});
