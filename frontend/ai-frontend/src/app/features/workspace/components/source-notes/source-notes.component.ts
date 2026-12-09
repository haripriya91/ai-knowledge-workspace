import {
  Component,
  ElementRef,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Asset } from '../../../../shared/models/asset.model';
import { SourceNote, StudyDataService } from '../../study-data.service';
type Draft = {
  title: string;
  body: string;
  color: string;
  pinned: boolean;
  noteId?: string;
  revision?: number;
  dirty: boolean;
};
@Component({
  selector: 'app-source-notes',
  imports: [FormsModule],
  templateUrl: './source-notes.component.html',
  styleUrl: './source-notes.component.css',
})
export class SourceNotesComponent implements OnChanges, OnDestroy {
  @Input() asset: Asset | null = null;
  @ViewChild('drawer') drawer?: ElementRef<HTMLDialogElement>;
  notes: SourceNote[] = [];
  count = 0;
  loading = false;
  saving = false;
  error = '';
  draft = this.empty();
  colors = ['cream', 'lavender', 'mint', 'peach', 'blue'];
  private subscription = new Subscription();
  private scope = '';
  private drafts = new Map<string, Draft>();
  constructor(private api: StudyDataService) {}
  empty(): Draft {
    return { title: '', body: '', color: 'cream', pinned: false, dirty: false };
  }
  ngOnChanges() {
    if (this.scope && this.draft.dirty)
      this.drafts.set(this.scope, { ...this.draft });
    this.subscription.unsubscribe();
    this.subscription = new Subscription();
    this.drawer?.nativeElement.close();
    this.scope = this.asset?.id || '';
    this.error = '';
    this.saving = false;
    this.loading = false;
    this.notes = [];
    this.count = 0;
    this.draft = this.drafts.get(this.scope) || this.empty();
    if (this.scope) this.load();
  }
  load(more = false) {
    const id = this.scope;
    if (!id) return;
    this.loading = true;
    this.error = '';
    this.subscription.add(
      this.api.notes(id, more ? this.notes.length : 0).subscribe({
        next: (page) => {
          if (id !== this.scope) return;
          this.notes = more ? [...this.notes, ...page.notes] : page.notes;
          this.count = page.count;
          this.loading = false;
        },
        error: (err) => {
          if (id === this.scope) {
            this.error =
              err.error?.message ||
              'Could not load notes. Your draft is retained.';
            this.loading = false;
          }
        },
      }),
    );
  }
  open() {
    this.drawer?.nativeElement.showModal();
  }
  close(event?: Event) {
    event?.preventDefault();
    if (!this.saving) this.drawer?.nativeElement.close();
  }
  edit(note?: SourceNote) {
    if (this.draft.dirty && !confirm('Discard the unsaved draft?')) return;
    this.drafts.delete(this.scope);
    this.draft = note
      ? {
          title: note.title,
          body: note.body,
          color: note.color,
          pinned: note.pinned,
          noteId: note.id,
          revision: note.revision,
          dirty: false,
        }
      : this.empty();
  }
  rebaseDraft() {
    const latest = this.notes.find((note) => note.id === this.draft.noteId);
    if (!latest) {
      this.error = 'Load the saved note before updating its revision.';
      return;
    }
    if (
      confirm(
        'After reviewing the latest saved note above, keep your draft and use that revision for the next save?',
      )
    ) {
      this.draft.revision = latest.revision;
      this.error = '';
      this.draft.dirty = true;
    }
  }
  save() {
    const id = this.scope;
    if (!id || !this.draft.body.trim() || this.saving) return;
    this.saving = true;
    this.error = '';
    const { dirty, noteId, ...body } = this.draft;
    this.subscription.add(
      this.api.saveNote(id, body, noteId).subscribe({
        next: () => {
          if (id !== this.scope) return;
          this.saving = false;
          this.draft = this.empty();
          this.drafts.delete(id);
          this.load();
        },
        error: (err) => {
          if (id === this.scope) {
            this.saving = false;
            this.error =
              err.error?.message || 'Save failed. Your draft is retained.';
          }
        },
      }),
    );
  }
  remove(note: SourceNote) {
    if (!this.scope || this.saving || !confirm('Delete this note?')) return;
    this.saving = true;
    this.subscription.add(
      this.api.deleteNote(this.scope, note.id).subscribe({
        next: () => {
          this.saving = false;
          if (this.draft.noteId === note.id) { this.draft = this.empty(); this.drafts.delete(this.scope); }
          this.load();
        },
        error: (err) => {
          this.saving = false;
          this.error = err.error?.message || 'Could not delete the note.';
        },
      }),
    );
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(
    event: BeforeUnloadEvent,
  ) {
    if (this.draft.dirty || this.drafts.size) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  ngOnDestroy() {
    this.subscription.unsubscribe();
    this.drawer?.nativeElement.close();
  }
}
