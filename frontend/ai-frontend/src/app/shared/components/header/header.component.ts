import {
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  inject,
} from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { AuthService } from '../../../features/auth/auth.service';
@Component({
  selector: 'app-header',
  imports: [RouterLink],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
})
export class HeaderComponent {
  scrollY = window.scrollY;
  viewportHeight = window.innerHeight;
  get overHero() {
    return (
      this.router.url.split(/[?#]/)[0] === '/' &&
      this.scrollY < this.viewportHeight - 80
    );
  }
  @HostListener('window:scroll') updateScroll() {
    this.scrollY = window.scrollY;
  }
  @HostListener('window:resize') updateViewport() {
    this.viewportHeight = window.innerHeight;
    this.scrollY = window.scrollY;
  }

  auth = inject(AuthService);
  private router = inject(Router);
  profileOpen = false;
  @ViewChild('profile') profile?: ElementRef<HTMLElement>;
  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @HostListener('document:click', ['$event']) outside(event: MouseEvent) {
    if (!this.profile?.nativeElement.contains(event.target as Node))
      this.profileOpen = false;
  }
  @HostListener('document:keydown.escape') close() {
    if (this.profileOpen) {
      this.profileOpen = false;
      this.trigger?.nativeElement.focus();
    }
  }
  logout() {
    this.auth.logout();
    this.profileOpen = false;
    void this.router.navigate(['/']);
  }
  retry() {
    this.auth.restore(true).subscribe((state) => {
      if (state === 'authenticated') void this.router.navigate(['/dashboard']);
    });
  }
}
