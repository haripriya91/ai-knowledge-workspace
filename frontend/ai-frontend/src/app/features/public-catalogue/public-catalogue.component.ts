import { HttpClient, HttpParams } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, inject, OnInit, DestroyRef, computed, signal, Input, ViewChild, ElementRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { PublicCataloguePage, PublicTopic } from './public-catalogue.model';
@Component({selector:'app-public-catalogue',imports:[RouterLink],templateUrl:'./public-catalogue.component.html',styleUrl:'./public-catalogue.component.css'})
export class PublicCatalogueComponent implements OnInit {
 @Input() allowCopy=false;@Input() view:'grid'|'list'='grid';
 @ViewChild('heading') heading?:ElementRef<HTMLElement>;
 private http=inject(HttpClient);private router=inject(Router);private destroyRef=inject(DestroyRef);private request?:Subscription;
 categories=signal<string[]>(['All']);category=signal('All');page=signal(1);total=signal(0);visible=signal<PublicTopic[]>([]);
 loading=signal(true);unavailable=signal(false);copyBusy=signal('');copyError=signal('');
 pageCount=computed(()=>Math.max(1,Math.ceil(this.total()/6)));
 start=computed(()=>this.total()?(this.page()-1)*6+1:0);end=computed(()=>Math.min(this.page()*6,this.total()));
 ngOnInit(){this.load();}
 load(){
  this.request?.unsubscribe();this.loading.set(true);this.unavailable.set(false);this.visible.set([]);
  const params=new HttpParams().set('page',this.page()).set('category',this.category());
  this.request=this.http.get<PublicCataloguePage>('/api/workspaces/public/catalogue',{params}).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
   next: result=>{this.visible.set(result.items);this.total.set(result.total);this.page.set(result.page);this.categories.set(['All',...result.categories]);this.loading.set(false);},
   error: ()=>{this.loading.set(false);this.unavailable.set(true);this.total.set(0);},
  });
 }
 selectCategory(category:string){this.category.set(category);this.page.set(1);this.load();}
 goToPage(page:number){if(this.loading()||page<1||page>this.pageCount())return;this.page.set(page);this.load();this.heading?.nativeElement.focus({preventScroll:true});this.heading?.nativeElement.scrollIntoView({block:'start'});}
 copy(id:string){
  if(!this.allowCopy||this.copyBusy())return;this.copyBusy.set(id);this.copyError.set('');
  this.http.post<{id:string}>(`/api/workspaces/public/${id}/copy`,{}).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:result=>{this.copyBusy.set('');void this.router.navigate(['/workspace',result.id]);},error:err=>{this.copyBusy.set('');this.copyError.set(err.error?.message||'Could not copy this workspace.');}});
 }
}
