export interface PublicTopic {
 id:string;slug:string|null;name:string;description:string|null;category:string;thumbnail:string|null;
 url:string|null;publisher:string|null;license:string|null;licenseUrl:string|null;
 status:string;canCopy:boolean;hasSummary:boolean;
}
export interface PublicCataloguePage {items:PublicTopic[];total:number;page:number;pageSize:number;categories:string[];}
