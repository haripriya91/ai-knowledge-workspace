import { StudyDataService } from '../../features/workspace/study-data.service';
import { SourceNotesComponent } from '../../features/workspace/components/source-notes/source-notes.component';
import {
  Component,
  HostListener,
  DestroyRef,
  ElementRef,
  ViewChild,
  effect,
  inject,
  signal,
  computed,
  OnDestroy,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { distinctUntilChanged, map, switchMap, Subscription } from 'rxjs';
import { MarkdownComponent } from 'ngx-markdown';
import { WorkspaceSourcesComponent } from '../../features/workspace/components/workspace-sources/workspace-sources.component';
import { WorkspaceService } from '../../features/workspace/workspace.service';
import { WorkspaceStore } from '../../features/workspace/workspace.store';
import { AuthService } from '../../features/auth/auth.service';
import { AiService } from '../../features/ai/ai.service';
import {
  AiAction,
  AiMetadata,
  ChatMessage,
  FlashCard,
  QuizItem,
} from '../../shared/models/ai-feature.model';
type StudyScreen = 'chat' | 'flashcards' | 'quiz';
@Component({
  selector: 'app-workspace-details',
  imports: [
    WorkspaceSourcesComponent,
    MarkdownComponent,
    RouterLink,
    SourceNotesComponent,
  ],
  templateUrl: './workspace-details.component.html',
  styleUrl: './workspace-details.component.css',
})
export class WorkspaceDetailsComponent implements OnDestroy {
  private destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private workspaceApi = inject(WorkspaceService);
  private ai = inject(AiService);
  private studyData = inject(StudyDataService);
  public auth = inject(AuthService);
  public store = inject(WorkspaceStore);
  @ViewChild('workspaceActions') actionMenu?: ElementRef<HTMLDetailsElement>;
  @ViewChild('renameDialog') renameDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('sourcesToggle') sourcesToggle?: ElementRef<HTMLButtonElement>;
  @ViewChild('studyContent') studyContent?: ElementRef<HTMLElement>;
  @ViewChild('quizScore') quizScore?: ElementRef<HTMLElement>;
  @ViewChild('studyPanel') studyPanel?: ElementRef<HTMLElement>;
  @ViewChild('expandStudyButton') expandStudyButton?: ElementRef<HTMLButtonElement>;
  studyExpanded = signal(false);
  private hiddenSiblings: HTMLElement[] = [];
  toggleStudyExpanded() {
    if (this.studyExpanded()) { this.restoreStudy(); return; }
    this.studyExpanded.set(true);
    let branch = this.studyPanel?.nativeElement;
    while (branch && branch !== document.body) {
      for (const sibling of Array.from(branch.parentElement?.children || [])) {
        if (sibling !== branch && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          this.hiddenSiblings.push(sibling);
        }
      }
      branch = branch.parentElement || undefined;
    }
  }
  restoreStudy() {
    if (!this.studyExpanded()) return;
    this.studyExpanded.set(false);
    for (const element of this.hiddenSiblings) element.inert = false;
    this.hiddenSiblings = [];
    this.expandStudyButton?.nativeElement.focus();
  }
  @HostListener('document:keydown', ['$event'])
  expandedStudyKey(event: KeyboardEvent) {
    if (!this.studyExpanded() || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') { event.preventDefault(); this.restoreStudy(); }
    if (event.key !== 'Tab') return;
    const controls = Array.from(this.studyPanel?.nativeElement.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
    ) || []).filter(element => element.getClientRects().length && !element.closest('[inert]'));
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  workspace: any = null;
  workspaceId = '';
  workspaceName = '';
  loading = false;
  managing = false;
  error = signal('');
  toolErrors = signal<Partial<Record<StudyScreen, string>>>({});
  statusMessage = signal('');
  screen = signal<StudyScreen>('chat');
  tabs: { id: StudyScreen; label: string }[] = [
    { id: 'chat', label: 'Chat & summary' },
    { id: 'flashcards', label: 'Flashcards' },
    { id: 'quiz', label: 'Quiz' },
  ];
  chatMessages = signal<ChatMessage[]>([]);
  historyLoading = signal(false);
  historyPending = signal(false);
  historyError = signal('');
  historyVersions = signal<number[]>([]);
  chatVersion = signal(1);
  hasOlderMessages = signal(false);
  beforeTurn?: number;
  private historyRequest?: Subscription;
  private historyTimer?: ReturnType<typeof setTimeout>;
  private historyPoll = 0;
  get previousVersion() {
    return (
      this.chatVersion() !== (this.store.selectedAsset()?.contentVersion || 1)
    );
  }

  chatInput = signal('');
  streaming = signal(false);
  generating = signal(false);
  pendingAction = signal<AiAction | null>(null);
  busy = computed(
    () =>
      this.streaming() ||
      this.generating() ||
      this.store.loading() ||
      this.historyLoading() ||
      this.historyPending(),
  );
  summaryText = signal('');
  summaryReady = signal(false);
  summaryVisible = signal(false);
  summaryMeta = signal<AiMetadata | null>(null);
  flashCards = signal<FlashCard[]>([]);
  quizItems = signal<QuizItem[]>([]);
  cardIndex = signal(0);
  revealed = signal<Record<number, boolean>>({});
  answers = signal<Record<number, string>>({});
  hints = signal<Record<number, boolean>>({});
  submitted = signal(false);
  studyMeta = signal<Partial<Record<StudyScreen, AiMetadata>>>({});
  sourcesCollapsed = signal(false);
  mobileSources = signal(false);
  score = computed(
    () =>
      this.quizItems().filter(
        (item, index) => this.answers()[index] === item.answer,
      ).length,
  );
  answered = computed(() => Object.keys(this.answers()).length);
  canSubmitQuiz = computed(
    () =>
      this.quizItems().length > 0 &&
      this.quizItems().every((_, index) => !!this.answers()[index]),
  );
  private controller?: AbortController;
  private studyRequest?: Subscription;
  private selectedKey = '';
  options = ['A', 'B', 'C', 'D'] as const;
  constructor() {
    effect(() => {
      const asset = this.store.selectedAsset();
      const key = asset
        ? `${asset.workspaceId}:${asset.id}:${asset.filePath}:${asset.contentVersion || 1}`
        : '';
      if (key !== this.selectedKey) {
        this.selectedKey = key;
        this.resetStudy();
        if (asset && !this.workspace?.isPublic && this.auth.isLoggedIn())
          this.loadHistory(asset.contentVersion || 1);
      }
    });
    this.route.paramMap
      .pipe(
        map((params) => params.get('id')!),
        distinctUntilChanged(),
        switchMap((id) => {
          this.stop();
          this.store.clear();
          this.workspace = null;
          this.workspaceId = id;
          this.loading = true;
          this.error.set('');
          return this.workspaceApi.getWorkspaceDetails(id);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (data) => {
          this.workspace = data;
          this.workspaceName = data.name;
          this.loading = false;
        },
        error: (err) => {
          this.loading = false;
          this.error.set(
            err.error?.message ||
              'Could not load workspace. Return to your workspaces and try again.',
          );
        },
      });
  }
  get canManageWorkspace() {
    return this.workspace?.workspaceUsers?.some(
      (member: any) =>
        member.userId === this.auth.user()?.id && member.role === 'OWNER',
    );
  }
  ngOnDestroy() {
    this.restoreStudy();
    this.stop();
    this.historyRequest?.unsubscribe();
    clearTimeout(this.historyTimer);
    this.store.clear();
  }
  stop() {
    this.controller?.abort();
    this.controller = undefined;
    this.studyRequest?.unsubscribe();
    this.streaming.set(false);
    this.generating.set(false);
    this.pendingAction.set(null);
  }
  stopResponse() {
    const wasChat = this.pendingAction() === 'chat';
    this.stop();
    if (wasChat) {
      this.historyLoading.set(true);
      this.historyTimer = setTimeout(() => this.loadHistory(), 250);
    }
    this.statusMessage.set(
      wasChat
        ? 'Response stopped. Received chat text is retained as incomplete.'
        : 'Response stopped. Partial text has not been saved as a summary.',
    );
    if (!this.summaryReady()) this.summaryText.set('');
  }
  resetStudy() {
    this.stop();
    this.historyRequest?.unsubscribe();
    clearTimeout(this.historyTimer);
    this.historyPoll = 0;
    this.historyLoading.set(false);
    this.historyPending.set(false);
    this.historyError.set('');
    this.historyVersions.set([]);
    this.hasOlderMessages.set(false);
    this.chatMessages.set([]);
    this.chatInput.set('');
    this.flashCards.set([]);
    this.quizItems.set([]);
    this.answers.set({});
    this.hints.set({});
    this.revealed.set({});
    this.submitted.set(false);
    this.cardIndex.set(0);
    this.screen.set('chat');
    this.error.set('');
    this.toolErrors.set({});
    this.summaryText.set('');
    this.summaryReady.set(false);
    this.summaryVisible.set(false);
    this.summaryMeta.set(null);
    this.studyMeta.set({});
    this.statusMessage.set('');
  }
  loadHistory(version?: number, older = false) {
    const asset = this.store.selectedAsset();
    if (!asset || this.workspace?.isPublic) return;
    const selected = version ?? this.chatVersion();
    this.historyRequest?.unsubscribe();
    clearTimeout(this.historyTimer);
    this.historyLoading.set(true);
    this.historyError.set('');
    this.historyRequest = this.studyData
      .chat(asset.id, selected, older ? this.beforeTurn : undefined)
      .subscribe({
        next: (page) => {
          if (this.store.selectedAsset()?.id !== asset.id) return;
          this.chatVersion.set(page.sourceVersion);
          this.historyVersions.set(
            [...new Set([page.currentVersion, ...page.versions])].sort(
              (a, b) => b - a,
            ),
          );
          this.chatMessages.set(
            older ? [...page.messages, ...this.chatMessages()] : page.messages,
          );
          this.hasOlderMessages.set(page.hasMore);
          this.beforeTurn = page.beforeTurn;
          this.historyLoading.set(false);
          const pending = page.messages.some((m) => m.status === 'pending');
          this.historyPending.set(pending);
          if (!pending) this.historyPoll = 0;
          if (pending && this.historyPoll++ < 60)
            this.historyTimer = setTimeout(() => this.loadHistory(), 2000);
        },
        error: (err) => {
          this.historyLoading.set(false);
          this.historyPending.set(false);
          this.historyError.set(
            err.error?.message ||
              'Could not restore chat. Retry before sending a message.',
          );
        },
      });
  }
  clearChat() {
    const asset = this.store.selectedAsset();
    if (
      !asset ||
      this.streaming() ||
      this.generating() ||
      this.historyLoading() ||
      !confirm(
        'Delete the saved chat for this source version? Notes and study results will remain.',
      )
    )
      return;
    this.historyLoading.set(true);
    this.historyError.set('');
    this.historyRequest?.unsubscribe();
    clearTimeout(this.historyTimer);
    this.historyRequest = this.studyData
      .clearChat(asset.id, this.chatVersion())
      .subscribe({
        next: () => {
          this.historyLoading.set(false);
          this.historyPending.set(false);
          this.chatMessages.set([]);
          this.hasOlderMessages.set(false);
          this.toolErrors.update((v) => ({ ...v, chat: '' }));
          this.statusMessage.set(
            'Saved chat deleted. Notes and study results remain available.',
          );
        },
        error: (err) => {
          this.historyLoading.set(false);
          this.historyPending.set(false);
          this.historyError.set(
            err.error?.message || 'Could not delete saved chat.',
          );
        },
      });
  }
  selectScreen(screen: StudyScreen) {
    this.screen.set(screen);
  }
  tabKey(event: KeyboardEvent, index: number) {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % this.tabs.length;
    else if (event.key === 'ArrowLeft')
      next = (index + this.tabs.length - 1) % this.tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = this.tabs.length - 1;
    else return;
    event.preventDefault();
    document.getElementById(`study-tab-${this.tabs[next].id}`)?.focus();
  }
  closeActions() {
    if (this.actionMenu) {
      this.actionMenu.nativeElement.open = false;
      this.actionMenu.nativeElement.querySelector('summary')?.focus();
    }
  }
  openRename() {
    this.closeActions();
    this.workspaceName = this.workspace.name;
    this.renameDialog?.nativeElement.showModal();
  }
  rename() {
    const name = this.workspaceName.trim();
    if (!name || this.managing || this.busy()) return;
    this.managing = true;
    this.error.set('');
    this.workspaceApi
      .update(this.workspaceId, name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.workspace.name = name;
          this.managing = false;
          this.renameDialog?.nativeElement.close();
          this.statusMessage.set('Workspace renamed.');
        },
        error: (err) => {
          this.managing = false;
          this.error.set(err.error?.message || 'Rename failed.');
        },
      });
  }
  deleteWorkspace() {
    this.closeActions();
    if (
      this.managing ||
      this.busy() ||
      !confirm(
        'Delete this workspace and all its sources? This cannot be undone.',
      )
    )
      return;
    this.managing = true;
    this.workspaceApi
      .delete(this.workspaceId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.router.navigate(['/dashboard']),
        error: (err) => {
          this.managing = false;
          this.error.set(
            err.error?.message || 'Deletion failed. Please retry.',
          );
        },
      });
  }
  collapseSources() {
    this.sourcesCollapsed.set(true);
    setTimeout(() => document.getElementById('expand-sources')?.focus(), 0);
  }
  expandSources() {
    this.sourcesCollapsed.set(false);
    setTimeout(() => document.getElementById('collapse-sources')?.focus(), 0);
  }
  closeSources() {
    this.mobileSources.set(false);
    if (window.matchMedia('(max-width:767px)').matches)
      this.sourcesToggle?.nativeElement.focus();
  }
  sendMessage() {
    const question = this.chatInput().trim();
    if (
      question &&
      !this.busy() &&
      !this.previousVersion &&
      !this.historyError() &&
      this.auth.isLoggedIn()
    ) {
      this.chatInput.set('');
      void this.runStream('chat', question);
    }
  }
  private async runStream(action: 'summary' | 'chat', question?: string) {
    const asset = this.store.selectedAsset();
    if (!asset || this.busy() || this.managing || !this.auth.isLoggedIn())
      return;
    if (action === 'summary' && this.summaryReady()) {
      this.summaryVisible.set(true);
      this.statusMessage.set(
        'Showing the summary already loaded for this source.',
      );
      return;
    }
    const history = this.chatMessages()
      .filter((item) => item.text.trim())
      .slice(-12);
    this.screen.set('chat');
    this.toolErrors.update((value) => ({ ...value, chat: '' }));
    this.streaming.set(true);
    this.pendingAction.set(action);
    this.statusMessage.set(
      action === 'summary'
        ? 'Loading the source summary…'
        : 'Generating an answer…',
    );
    let index = -1;
    if (action === 'summary') {
      this.summaryText.set('');
      this.summaryVisible.set(true);
      this.summaryMeta.set(null);
    } else {
      index = this.chatMessages().length + 1;
      this.chatMessages.update((list) => [
        ...list,
        { role: 'user', text: question! },
        { role: 'assistant', text: '', status: 'pending' },
      ]);
    }
    const controller = new AbortController();
    this.controller = controller;
    try {
      await this.ai.stream(
        action,
        this.workspaceId,
        asset.id,
        question,
        history,
        controller.signal,
        (chunk) => {
          if (controller.signal.aborted) return;
          if (action === 'summary')
            this.summaryText.update((text) => text + chunk);
          else
            this.chatMessages.update((list) =>
              list.map((item, i) =>
                i === index ? { ...item, text: item.text + chunk } : item,
              ),
            );
        },
        (meta) => {
          if (!controller.signal.aborted && action === 'summary')
            this.summaryMeta.set(meta);
        },
      );
      if (controller.signal.aborted) return;
      if (action === 'summary') this.summaryReady.set(true);
      else
        this.chatMessages.update((list) =>
          list.map((item, i) =>
            i === index ? { ...item, status: 'complete' } : item,
          ),
        );
      this.statusMessage.set(
        action === 'summary'
          ? this.summaryMeta()?.source === 'cache'
            ? 'Saved summary loaded. No new AI generation was needed.'
            : 'Summary ready and saved.'
          : 'Answer ready.',
      );
    } catch (error) {
      if (!controller.signal.aborted) {
        this.toolErrors.update((value) => ({
          ...value,
          chat: error instanceof Error ? error.message : 'AI request failed.',
        }));
        this.statusMessage.set('Request failed. Please retry.');
        if (action === 'summary') {
          this.summaryText.set('');
          this.summaryVisible.set(false);
        }
      }
    } finally {
      if (this.controller === controller) {
        this.streaming.set(false);
        this.pendingAction.set(null);
        this.controller = undefined;
        if (action === 'chat' && this.store.selectedAsset()?.id === asset.id)
          this.loadHistory();
      }
    }
  }
  handleAiAction(action: AiAction) {
    if (this.busy() || this.managing || !this.auth.isLoggedIn()) return;
    if (action === 'summary') {
      void this.runStream('summary');
      return;
    }
    const asset = this.store.selectedAsset();
    if (!asset || !['flashcards', 'quiz'].includes(action)) return;
    const target = action as 'flashcards' | 'quiz';
    this.screen.set(target);
    if (
      (target === 'flashcards' && this.flashCards().length) ||
      (target === 'quiz' && this.quizItems().length)
    )
      return;
    this.generating.set(true);
    this.pendingAction.set(target);
    this.toolErrors.update((value) => ({ ...value, [target]: '' }));
    this.statusMessage.set(`Loading ${target}…`);
    this.studyRequest = this.ai
      .processAsset(action, this.workspaceId, asset)
      .subscribe({
        next: (result) => {
          if (!Array.isArray(result.data)) {
            this.toolErrors.update((value) => ({
              ...value,
              [target]: 'Invalid study result. Please retry.',
            }));
            this.generating.set(false);
            this.pendingAction.set(null);
            return;
          }
          if (target === 'flashcards') {
            this.flashCards.set(result.data as FlashCard[]);
            this.revealed.set({});
            this.cardIndex.set(0);
          } else {
            this.quizItems.set(result.data as QuizItem[]);
            this.answers.set({});
            this.hints.set({});
            this.submitted.set(false);
          }
          if (result.meta)
            this.studyMeta.update((value) => ({
              ...value,
              [target]: result.meta,
            }));
          this.generating.set(false);
          this.pendingAction.set(null);
          this.statusMessage.set(
            `${target === 'quiz' ? 'Quiz' : 'Flashcards'} ready.`,
          );
        },
        error: (err) => {
          this.generating.set(false);
          this.pendingAction.set(null);
          this.toolErrors.update((value) => ({
            ...value,
            [target]: err.error?.message || 'Generation failed. Please retry.',
          }));
          this.statusMessage.set('Generation failed. Please retry.');
        },
      });
  }
  reveal(index: number) {
    this.revealed.update((value) => ({ ...value, [index]: !value[index] }));
  }
  choose(index: number, answer: string) {
    if (!this.submitted())
      this.answers.update((value) => ({ ...value, [index]: answer }));
  }
  hint(index: number) {
    this.hints.update((value) => ({ ...value, [index]: !value[index] }));
  }
  submitQuiz() {
    if (!this.canSubmitQuiz()) return;
    this.submitted.set(true);
    this.statusMessage.set(
      `Quiz complete. Score ${this.score()} out of ${this.quizItems().length}.`,
    );
    this.studyContent?.nativeElement.scrollTo({ top: 0 });
    setTimeout(() => this.quizScore?.nativeElement.focus(), 0);
  }
  retryQuiz() {
    this.answers.set({});
    this.hints.set({});
    this.submitted.set(false);
    this.studyContent?.nativeElement.scrollTo({ top: 0 });
  }
}
