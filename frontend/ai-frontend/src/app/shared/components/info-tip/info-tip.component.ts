import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';
let nextId = 0;
@Component({
  selector: 'app-info-tip',
  template: `<span
    class="info-wrap"
    (pointerenter)="pointerEnter($event)"
    (pointerleave)="leave()"
    ><button
      #trigger
      type="button"
      class="info-trigger"
      [attr.aria-label]="label"
      [attr.aria-expanded]="shown"
      [attr.aria-describedby]="shown ? id : null"
      (focus)="onFocus($event)"
      (blur)="blur()"
      (click)="toggle()"
    >
      <span aria-hidden="true">i</span></button
    ><span
      #panel
      class="info-panel"
      popover="manual"
      [id]="id"
      role="tooltip"
      (pointerenter)="pointerEnter($event)"
      (pointerleave)="leave()"
      ><ng-content /></span
  ></span>`,
  styleUrl: './info-tip.component.css',
})
export class InfoTipComponent implements AfterViewInit, OnDestroy {
  @Input() label = 'More information';
  @ViewChild('trigger', { static: true })
  private trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('panel', { static: true }) private panel?: ElementRef<HTMLElement>;
  private host = inject(ElementRef<HTMLElement>);
  private document = inject(DOCUMENT);
  private leaveTimer?: ReturnType<typeof setTimeout>;
  private scrollListener = (event: Event) => {
    if (!this.panel?.nativeElement.contains(event.target as Node)) this.close();
  };
  id = 'info-tip-' + nextId++;
  hovered = false;
  keyboard = false;
  pinned = false;
  get shown() {
    return this.hovered || this.keyboard || this.pinned;
  }
  ngAfterViewInit() {
    // Capture nested scroll containers as well as document scrolling.
    this.document.addEventListener('scroll', this.scrollListener, true);
    this.sync();
  }
  onFocus(event: FocusEvent) {
    this.keyboard = (event.target as HTMLElement).matches(':focus-visible');
    this.sync();
  }
  pointerEnter(event: PointerEvent) {
    clearTimeout(this.leaveTimer);
    if (event.pointerType === 'mouse') this.hovered = true;
    this.sync();
  }
  leave() {
    clearTimeout(this.leaveTimer);
    // Permit the pointer to cross the small gap to the tooltip's text.
    this.leaveTimer = setTimeout(() => {
      this.hovered = false;
      this.sync();
    }, 120);
  }
  blur() {
    this.keyboard = false;
    this.pinned = false;
    this.sync();
  }
  toggle() {
    this.pinned = !this.pinned;
    this.hovered = false;
    this.keyboard = false;
    this.sync();
  }
  close() {
    clearTimeout(this.leaveTimer);
    this.hovered = false;
    this.keyboard = false;
    this.pinned = false;
    this.sync();
  }
  private sync() {
    const panel = this.panel?.nativeElement;
    if (!panel?.isConnected) return;
    if (typeof panel.showPopover === 'function') {
      // The browser top layer escapes sidebar stacking and overflow clipping.
      if (this.shown && !panel.matches(':popover-open')) panel.showPopover();
      if (!this.shown && panel.matches(':popover-open')) panel.hidePopover();
    } else panel.classList.toggle('fallback-open', this.shown);
    if (this.shown) this.position();
  }
  private position() {
    const panel = this.panel?.nativeElement;
    const trigger = this.trigger?.nativeElement;
    const win = this.document.defaultView;
    if (!panel || !trigger || !win) return;
    const padding = 12,
      gap = 6;
    const viewportWidth = this.document.documentElement.clientWidth;
    const viewportHeight = win.innerHeight;
    const content = this.host.nativeElement
      .closest('.app-content')
      ?.getBoundingClientRect();
    const leftEdge = Math.max(padding, (content?.left ?? 0) + padding);
    const rightEdge = Math.min(
      viewportWidth - padding,
      (content?.right ?? viewportWidth) - padding,
    );
    const width = Math.min(300, Math.max(0, rightEdge - leftEdge));
    panel.style.width = width + 'px';
    panel.style.maxHeight = Math.max(0, viewportHeight - padding * 2) + 'px';
    const rect = trigger.getBoundingClientRect();
    const height = panel.getBoundingClientRect().height;
    const below = viewportHeight - rect.bottom - padding - gap;
    const above = rect.top - padding - gap;
    const preferredTop =
      height > below && above > below
        ? rect.top - height - gap
        : rect.bottom + gap;
    panel.style.left =
      Math.max(leftEdge, Math.min(rect.left, rightEdge - width)) + 'px';
    panel.style.top =
      Math.max(
        padding,
        Math.min(preferredTop, viewportHeight - height - padding),
      ) + 'px';
  }
  @HostListener('document:keydown.escape') onEscape() {
    this.close();
  }
  @HostListener('window:resize') onResize() {
    this.close();
  }
  @HostListener('document:click', ['$event']) outside(event: MouseEvent) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }
  ngOnDestroy() {
    this.document.removeEventListener('scroll', this.scrollListener, true);
    this.close();
  }
}
