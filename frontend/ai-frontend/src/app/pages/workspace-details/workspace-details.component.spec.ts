import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideMarkdown } from 'ngx-markdown';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { AppLayoutComponent } from '../../layouts/app-layout/app-layout.component';
import { WorkspaceDetailsComponent } from './workspace-details.component';
import { WorkspaceService } from '../../features/workspace/workspace.service';
import { AssetService } from '../../features/workspace/asset.service';
import { AuthService } from '../../features/auth/auth.service';
import { AiService } from '../../features/ai/ai.service';
@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class TestRoot {}
describe('Workspace viewport layout', () => {
  async function create() {
    await TestBed.configureTestingModule({
      imports: [TestRoot],
      providers: [
        provideRouter([
          {
            path: '',
            component: AppLayoutComponent,
            children: [
              { path: 'workspace/:id', component: WorkspaceDetailsComponent },
            ],
          },
        ]),
        provideHttpClient(),
        provideMarkdown(),
        {
          provide: WorkspaceService,
          useValue: {
            getWorkspaceDetails: () =>
              of({
                id: 'w',
                name: 'Study workspace',
                workspaceUsers: [],
                isPublic: true,
              }),
          },
        },
        { provide: AssetService, useValue: { getPublicAssets: () => of([]) } },
        {
          provide: AuthService,
          useValue: {
            isLoggedIn: () => true,
            user: signal({
              id: 'test',
              name: 'Test',
              email: 'test@example.invalid',
            }),
            status: signal('authenticated'),
          },
        },
        { provide: AiService, useValue: {} },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(TestRoot);
    Object.assign(fixture.nativeElement.style, {
      position: 'fixed',
      inset: '0',
    });
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/workspace/w');
    fixture.detectChanges();
    await fixture.whenStable();
    await document.fonts.ready;
    fixture.detectChanges();
    return fixture;
  }
  it('keeps the composer inside the viewport and gives long conversations an internal scroll area', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;
    const page = fixture.debugElement.query(
      By.directive(WorkspaceDetailsComponent),
    ).componentInstance as WorkspaceDetailsComponent;
    page.chatMessages.set(
      Array.from({ length: 20 }, () => ({
        role: 'assistant' as const,
        text: 'A detailed source explanation. '.repeat(30),
      })),
    );
    fixture.detectChanges();
    const panel = element.querySelector('.study-panel')!.getBoundingClientRect();
    const pageBounds = element.querySelector('.workspace-page')!.getBoundingClientRect();
    expect(pageBounds.right).toBeLessThanOrEqual(window.innerWidth + 1);
    expect(panel.right).toBeLessThanOrEqual(window.innerWidth + 1);
    expect(Math.abs((panel.left - pageBounds.left) - (pageBounds.right - panel.right))).toBeLessThanOrEqual(window.innerWidth < 768 ? 1 : window.innerWidth);
    const composer = element
      .querySelector('.chat-composer')!
      .getBoundingClientRect();
    const messages = element.querySelector('.study-content') as HTMLElement;
    expect(composer.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(composer.height).toBeGreaterThan(50);
    expect(messages.clientHeight).toBeGreaterThan(60);
    expect(messages.scrollHeight).toBeGreaterThan(messages.clientHeight);
    messages.scrollTop = messages.scrollHeight;
    expect(messages.scrollTop).toBeGreaterThan(0);
    expect(
      element.querySelector('.chat-composer')!.getBoundingClientRect().bottom,
    ).toBe(composer.bottom);
    const content = element.querySelector('.app-content') as HTMLElement;
    expect(content.scrollHeight).toBeLessThanOrEqual(content.clientHeight + 1);
    expect(
      element.querySelector('.app-content')!.scrollHeight,
    ).toBeLessThanOrEqual(window.innerHeight);
    fixture.destroy();
  });
  it('expands without losing drafts and restores focus and background on Escape', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;
    const page = fixture.debugElement.query(By.directive(WorkspaceDetailsComponent)).componentInstance as WorkspaceDetailsComponent;
    page.chatInput.set('Keep this draft');
    fixture.detectChanges();
    const panel = element.querySelector('.study-panel') as HTMLElement;
    const content = element.querySelector('.study-content') as HTMLElement;
    const normalHeight = content.clientHeight;
    const heading = element.querySelector('.workspace-heading') as HTMLElement;
    const button = element.querySelector('.study-expand-button') as HTMLButtonElement;
    button.focus(); button.click(); fixture.detectChanges();
    expect(panel.getAttribute('aria-modal')).toBe('true');
    expect(panel.getBoundingClientRect().top).toBe(0);
    expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight + 1);
    expect(content.clientHeight).toBeGreaterThan(normalHeight);
    expect(heading.inert).toBeTrue();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(panel.contains(document.activeElement)).toBeTrue();
    expect(document.activeElement).not.toBe(button);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(panel.getAttribute('aria-modal')).toBeNull();
    expect(heading.inert).toBeFalse();
    expect(document.activeElement).toBe(button);
    expect(page.chatInput()).toBe('Keep this draft');
    button.click(); fixture.detectChanges(); fixture.destroy();
    expect(heading.inert).toBeFalse();
  });
  it('flips the real study card without expanding the answer below it', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;
    const page = fixture.debugElement.query(
      By.directive(WorkspaceDetailsComponent),
    ).componentInstance as WorkspaceDetailsComponent;
    page.screen.set('flashcards');
    page.flashCards.set([
      {
        question: 'What is active recall?',
        answer: 'Retrieving an idea from memory.',
      },
    ]);
    fixture.detectChanges();
    const before = element
      .querySelector('.card-navigation')!
      .getBoundingClientRect().top;
    (element.querySelector('.flip-control') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      element.querySelector('.flashcard')!.classList.contains('flipped'),
    ).toBeTrue();
    expect(
      element.querySelector('.flashcard-back')!.getAttribute('aria-hidden'),
    ).toBe('false');
    expect(
      element.querySelector('.card-navigation')!.getBoundingClientRect().top,
    ).toBe(before);
    expect(element.querySelector('.card-answer')).toBeNull();
    fixture.destroy();
  });
});
