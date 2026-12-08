import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteFooterComponent } from '../../shared/components/site-footer/site-footer.component';
@Component({
  selector: 'app-privacy',
  imports: [RouterLink, SiteFooterComponent],
  templateUrl: './privacy.component.html',
})
export class PrivacyComponent {
  readonly email = 'geetpriya.k@gmail.com';
}
