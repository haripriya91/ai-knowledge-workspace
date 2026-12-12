import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
} from '@angular/core';
export interface SourceInput {
  file?: File;
  name: string;
  text?: string;
  url?: string;
}
@Component({
  selector: 'app-upload-source',
  standalone: true,
  templateUrl: './upload-source.component.html',
  styleUrl: './upload-source.component.css',
})
export class UploadSourceComponent implements AfterViewInit {
  @ViewChild('dialog') dialog!: ElementRef<HTMLDialogElement>;
  @Input() busy = false;
  @Input() serverError = '';
  @Output() close = new EventEmitter<void>();
  @Output() upload = new EventEmitter<SourceInput>();
  mode: 'file' | 'text' | 'url' = 'file';
  file: File | null = null;
  name = '';
  text = '';
  url = '';
  error = '';
  ngAfterViewInit() {
    this.dialog.nativeElement.showModal();
  }
  cancel(event: Event) {
    event.preventDefault();
    if (!this.busy) this.close.emit();
  }
  onFileChange(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.error = '';
    this.file = null;
    if (!file) return;
    if (!/\.(pdf|docx|txt)$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      this.error = 'Choose a PDF, DOCX or TXT file up to 5 MB.';
      return;
    }
    this.file = file;
  }
  submit() {
    if (this.busy) return;
    if (this.mode === 'url') {
      try {
        const address = new URL(this.url);
        if (address.protocol !== 'https:' || address.username || address.password || this.url.length > 2048) throw new Error();
      } catch { this.error = 'Enter a public HTTPS article URL without login credentials.'; return; }
      this.upload.emit({ name: this.name.trim(), url: this.url.trim() });
    } else if (this.mode === 'text') {
      if (!this.text.trim() || this.text.length > 120000) {
        this.error = 'Enter between 1 and 120,000 characters.';
        return;
      }
      this.upload.emit({
        name: this.name.trim() || 'Text source',
        text: this.text,
      });
    } else if (this.file)
      this.upload.emit({
        name: this.name.trim() || this.file.name,
        file: this.file,
      });
    else this.error = 'Choose a source file first.';
  }
}
