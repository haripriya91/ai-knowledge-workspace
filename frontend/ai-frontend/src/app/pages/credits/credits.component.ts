import { Component, inject, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteFooterComponent } from '../../shared/components/site-footer/site-footer.component';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PHOTO_CREDITS } from './photo-credits.data';
@Component({
  selector: 'app-credits',
  imports: [RouterLink, SiteFooterComponent],
  templateUrl: './credits.component.html',
})
export class CreditsComponent {
  topics: {id:string;name:string;url:string|null;publisher:string|null;license:string|null;licenseUrl:string|null}[]=[];
  error=false;
  constructor(){inject(HttpClient).get<typeof this.topics>('/api/workspaces/public/credits').pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe({next:rows=>this.topics=rows,error:()=>this.error=true});}
  readonly photos = PHOTO_CREDITS;
}
