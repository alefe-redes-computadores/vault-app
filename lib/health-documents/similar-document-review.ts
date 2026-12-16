import type {Document} from "@/lib/types";

export type SimilarDocumentDraft=Pick<Document,"category_id"|"type"|"title"|"metadata"|"vault_id"|"entidade_tipo"|"entidade_id">&{attachments?:readonly {name:string}[]};
export type SimilarDocumentScope={userId:string;personId:string};
export type SimilarDocumentCandidate={id:string;title:string;date:string;reason:"identificador"|"vinculo"|"titulo"|"arquivo";revision:string};
export type SimilarDocumentApproval={scope:SimilarDocumentScope;draft:string;candidates:string};
export class DocumentReviewCancelled extends Error {constructor(){super("Revisão de documento cancelada.");this.name="DocumentReviewCancelled";}}
export const DOCUMENT_REVIEW_CHANGED="Os documentos existentes mudaram durante a revisão. Confira novamente antes de salvar.";
const normalize=(v:unknown)=>typeof v==="string"||typeof v==="number"?String(v).trim().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," "):"";
const identifier=(v:unknown)=>normalize(v).replace(/[^a-z0-9]/g,"");
const identifierKeys:Partial<Record<Document["type"],readonly string[]>>={rg:["cpf","rg_number"],cpf:["number"],cnh:["number"],titulo_eleitor:["number"],certidao_nascimento:["matricula"],carteira_trabalho:["numero"],passaporte:["numero"],dispensa_militar:["numero"],documento_sus:["protocol"],lme:["protocol"]};
const dateKeys=["prescription_date","date","data_exame","issue_date","data_emissao","data_nascimento"];
const metadataDate=(d:SimilarDocumentDraft,key:string)=>{const value=normalize(d.metadata?.[key]);return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:"";};
const sameNonempty=(a:string,b:string)=>Boolean(a&&a===b);
const relation=(d:SimilarDocumentDraft)=>[d.entidade_tipo?.trim()||"",d.entidade_id?.trim()||""];
// A gallery filename is weak evidence only when the recorded title also agrees.
const galleryNames=(d:SimilarDocumentDraft)=>d.category_id==='pessoal'&&d.type==='outro'?[...new Set((d.attachments??[]).map(a=>normalize(a.name)).filter(Boolean))].sort():[];
const draftKey=(d:SimilarDocumentDraft)=>JSON.stringify([d.category_id,d.type,normalize(d.title),d.vault_id?.trim()||"",relation(d),...(identifierKeys[d.type]??[]).map(k=>identifier(d.metadata?.[k])),...dateKeys.map(k=>metadataDate(d,k)),galleryNames(d)]);
/** Local suggestions, not proof of identity; never changes an existing record. */
export function findSimilarDocuments(scope:SimilarDocumentScope,draft:SimilarDocumentDraft,rows:readonly Document[]):SimilarDocumentCandidate[]{
 if(!scope.userId||!scope.personId)return [];
 const result:SimilarDocumentCandidate[]=[];
 for(const row of rows){
  if(!row.id||row.user_id!==scope.userId||row.person_id!==scope.personId||row.type!==draft.type||row.category_id!==draft.category_id||(row.vault_id?.trim()||"")!==(draft.vault_id?.trim()||""))continue;
  const ids=identifierKeys[draft.type]??[];
  const sameId=ids.some(k=>sameNonempty(identifier(draft.metadata?.[k]),identifier(row.metadata?.[k])));
  const differentId=ids.some(k=>{const a=identifier(draft.metadata?.[k]),b=identifier(row.metadata?.[k]);return Boolean(a&&b&&a!==b);});
  const [kind,id]=relation(draft),[otherKind,otherId]=relation(row);
  const sameRelation=sameNonempty(kind,otherKind)&&sameNonempty(id,otherId);
  const differentRelation=Boolean(kind&&id&&otherKind&&otherId&&!sameRelation);
  const date=dateKeys.map(k=>metadataDate(draft,k)).find((d,i)=>sameNonempty(d,metadataDate(row,dateKeys[i])))||"";
  const sameFile=galleryNames(draft).some(name=>galleryNames(row).includes(name));
  const reason=sameId?"identificador":!differentId&&date&&sameRelation?"vinculo":!differentId&&!differentRelation&&date&&sameNonempty(normalize(draft.title),normalize(row.title))?"titulo":!differentId&&!differentRelation&&sameFile&&sameNonempty(normalize(draft.title),normalize(row.title))?"arquivo":null;
  if(reason)result.push({id:row.id,title:row.title,date:date||dateKeys.map(k=>metadataDate(row,k)).find(Boolean)||"",reason,revision:JSON.stringify([row.updated_at,draftKey(row)])});
 }
 return result.sort((a,b)=>a.id.localeCompare(b.id));
}
export function documentSimilarityApproval(scope:SimilarDocumentScope,draft:SimilarDocumentDraft,candidates:readonly SimilarDocumentCandidate[]):SimilarDocumentApproval{
 return {scope:{...scope},draft:draftKey(draft),candidates:JSON.stringify(candidates.map(c=>[c.id,c.reason,c.revision]))};
}
export function assertDocumentSimilarityApproval(approval:SimilarDocumentApproval,scope:SimilarDocumentScope,draft:SimilarDocumentDraft,rows:readonly Document[]):void{
 const current=documentSimilarityApproval(scope,draft,findSimilarDocuments(scope,draft,rows));
 if(approval.scope.userId!==scope.userId||approval.scope.personId!==scope.personId||approval.draft!==current.draft||approval.candidates!==current.candidates)throw Error(DOCUMENT_REVIEW_CHANGED);
}
