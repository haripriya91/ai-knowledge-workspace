import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteFooterComponent } from '../../shared/components/site-footer/site-footer.component';
import { PUBLIC_TOPICS } from '../../features/public-catalogue/public-catalogue.data';
import { PHOTO_CREDITS } from './photo-credits.data';
@Component({
  selector: 'app-credits',
  imports: [RouterLink, SiteFooterComponent],
  templateUrl: './credits.component.html',
})
export class CreditsComponent {
  readonly topics = PUBLIC_TOPICS;
  readonly photos = PHOTO_CREDITS;
}
