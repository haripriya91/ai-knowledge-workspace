import {
  Component,
  ElementRef,
  HostBinding,
  ViewChild,
  inject,
} from '@angular/core';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
@Component({
  selector: 'app-sidebar',
  imports: [RouterModule, NgTemplateOutlet],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  @HostBinding('class.collapsed') collapsed = false;
  @ViewChild('drawer') drawer?: ElementRef<HTMLDialogElement>;
  private router = inject(Router);
  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.closeMobile();
    });
  }
  get routerUrlIsWorkspace() {
    return (
      this.router.url.startsWith('/dashboard') ||
      this.router.url.startsWith('/workspace/')
    );
  }
  toggleCollapse() {
    this.collapsed = !this.collapsed;
  }
  openMobile() {
    this.drawer?.nativeElement.showModal();
  }
  closeMobile() {
    this.drawer?.nativeElement.close();
  }
}
