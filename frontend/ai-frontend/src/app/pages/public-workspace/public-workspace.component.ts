import { Component, DestroyRef, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { switchMap, catchError, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MarkdownComponent } from 'ngx-markdown';
import { AuthService } from '../../features/auth/auth.service';
interface PublicDetails {id:string;name:string;description:string;thumbnail:string;url:string;publisher:string;license:string;licenseUrl:string;status:string;sourceTitle:string|null;fetchedAt:string|null;summary:string|null;sources:{id:string;name:string;sourceTitle:string|null;author:string|null;url:string|null;publisher:string|null;license:string|null;licenseUrl:string|null;fetchedAt:string|null;status:string;summary:string|null;}[];}
@Component({selector:'app-public-workspace',imports:[RouterLink,DatePipe,MarkdownComponent],templateUrl:'./public-workspace.component.html',styleUrl:'./public-workspace.component.css'})
export class PublicWorkspaceComponent {
  private http=inject(HttpClient);private route=inject(ActivatedRoute);private destroyRef=inject(DestroyRef);
  auth=inject(AuthService);details=signal<PublicDetails|null>(null);error=signal('');loading=signal(true);
  constructor(){
    this.auth.restore().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.route.paramMap.pipe(switchMap(params=>{this.loading.set(true);this.error.set('');this.details.set(null);return this.http.get<PublicDetails>(`/api/workspaces/public/details/${encodeURIComponent(params.get('slug')||'')}`).pipe(catchError(err=>{this.error.set(err.status===404?'This public workspace was not found.':'Public details could not be loaded. Please try again later.');return of(null);}));}),takeUntilDestroyed(this.destroyRef)).subscribe({next:value=>{this.details.set(value);this.loading.set(false);},error:err=>{this.loading.set(false);this.error.set(err.status===404?'This public workspace was not found.':'Public details could not be loaded. Please try again later.');}});
  }
}
