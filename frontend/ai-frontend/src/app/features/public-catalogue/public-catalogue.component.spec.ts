import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { PublicCatalogueComponent } from './public-catalogue.component';
import { PublicCataloguePage, PublicTopic } from './public-catalogue.model';
const topics:PublicTopic[]=Array.from({length:18},(_,i)=>({id:`db-id-${i}`,slug:null,name:`Database topic ${i}`,description:'From database',category:i>=6&&i<9?'Travel':'Environment',thumbnail:'assets/photos/public/renewable.webp',url:'https://example.com/article',publisher:'Author',license:'CC BY',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',status:'ready',canCopy:true,hasSummary:true}));
describe('Database public catalogue',()=>{
 function create(){
  TestBed.configureTestingModule({imports:[PublicCatalogueComponent],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
  const fixture=TestBed.createComponent(PublicCatalogueComponent);fixture.detectChanges();const http=TestBed.inject(HttpTestingController);
  function respond(){const request=http.expectOne(req=>req.url==='/api/workspaces/public/catalogue');const page=Number(request.request.params.get('page'));const category=request.request.params.get('category');const filtered=topics.filter(t=>category==='All'||t.category===category);request.flush({items:filtered.slice((page-1)*6,page*6),page,pageSize:6,total:filtered.length,categories:['Environment','Travel']} satisfies PublicCataloguePage);fixture.detectChanges();}
  respond();return {fixture,http,respond,page:fixture.componentInstance};
 }
 it('renders only server records and requests six-item pages without duplicates',()=>{
  const {fixture,http,respond,page}=create();const ids=new Set<string>();
  for(let n=1;n<=3;n++){if(n>1){page.goToPage(n);respond();}expect(fixture.nativeElement.querySelectorAll('.topic-card').length).toBe(6);page.visible().forEach(topic=>ids.add(topic.id));}
  expect(ids.size).toBe(18);expect(page.pageCount()).toBe(3);http.verify();fixture.destroy();
 });
 it('requests a category from the API and resets page number',()=>{
  const {fixture,http,respond,page}=create();page.goToPage(3);respond();page.selectCategory('Travel');respond();expect(page.page()).toBe(1);expect(page.visible().length).toBe(3);expect(page.pageCount()).toBe(1);http.verify();fixture.destroy();
 });
 it('preserves original attribution links, details and dashboard-only copy controls',()=>{
  const {fixture,http}=create();const element=fixture.nativeElement as HTMLElement;expect(element.querySelectorAll('.source-link').length).toBe(6);
  for(const link of Array.from(element.querySelectorAll<HTMLAnchorElement>('.source-link'))){expect(link.href).toContain('https://example.com');expect(link.rel).toContain('noreferrer');}
  expect(element.querySelectorAll('a[href^="/public-workspaces/"]').length).toBe(12);expect(element.textContent).not.toContain('Copy to my workspaces');http.verify();fixture.destroy();
 });
 it('shows failure without falling back to hard-coded entries',()=>{
  const {fixture,http,page}=create();page.load();http.expectOne(req=>req.url==='/api/workspaces/public/catalogue').flush('Unavailable',{status:503,statusText:'Unavailable'});fixture.detectChanges();expect(page.visible()).toEqual([]);expect(page.unavailable()).toBeTrue();expect(fixture.nativeElement.querySelectorAll('.topic-card').length).toBe(0);http.verify();fixture.destroy();
 });
});
