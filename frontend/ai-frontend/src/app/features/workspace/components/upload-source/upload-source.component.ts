import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
} from '@angular/core';
@Component({
  selector: 'app-upload-source',
  standalone: true,
  templateUrl: './upload-source.component.html',
  styleUrl: './upload-source.component.css',
})
export class UploadSourceComponent implements AfterViewInit {
  @ViewChild('dialog') dialog!: ElementRef<HTMLDialogElement>;
  ngAfterViewInit() {
    this.dialog.nativeElement.showModal();
  }
  cancel(event: Event) {
    event.preventDefault();
    if (!this.busy) this.close.emit();
  }
  @Input() busy = false;
  @Input() serverError = '';
  @Output() close = new EventEmitter<void>();
  @Output() upload = new EventEmitter<{ file: File; name?: string }>();
  file: File | null = null;
  name = '';
  error = '';
  onFileChange(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.error = '';
    this.file = null;
    if (!file) return;
    if (
      !file.name.toLowerCase().endsWith('.pdf') ||
      file.size > 5 * 1024 * 1024
    ) {
      this.error = 'Choose a PDF up to 5 MB.';
      return;
    }
    this.file = file;
  }
  submit() {
    if (this.busy) return;
    if (!this.file) {
      this.error = 'Choose a PDF first.';
      return;
    }
    this.upload.emit({
      file: this.file,
      name: this.name.trim() || this.file.name,
    });
  }
}
