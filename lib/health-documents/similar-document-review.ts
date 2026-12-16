import type {Document} from "@/lib/types";

export type SimilarDocumentDraft=Pick<Document,"category_id"|"type"|"title"|"metadata"|"vault_id"|"entidade_tipo"|"entidade_id">&{attachments?:readonly {name:string}[];clinicalGalleryFileKind?:"pdf"|"image"};
export type SimilarDocumentScope={userId:string;personId:string};
export type SimilarDocumentCandidate={id:string;title:string;date:string;reason:"identificador"|"vinculo"|"titulo"|"arquivo"|"titulo_formato";revision:string};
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
const draftKey=(d:SimilarDocumentDraft)=>JSON.stringify([d.category_id,d.type,normalize(d.title),d.vault_id?.trim()||"",relation(d),...(identifierKeys[d.type]??[]).map(k=>identifier(d.metadata?.[k])),...dateKeys.map(k=>metadataDate(d,k)),galleryNames(d),d.clinicalGalleryFileKind??""]);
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

/** Legacy clinical attachments lack original filenames and reliable document dates.
 * Title + known file format is a weak review signal, never identity or clinical equivalence.
 */
export function clinicalGalleryFileKind(nameOrUrl:unknown,explicit?:unknown):"pdf"|"image"|null{
 if(typeof explicit==="string"){
  if(explicit==="pdf"||explicit==="application/pdf")return "pdf";
  if(explicit==="image"||explicit.startsWith("image/"))return "image";
 }
 if(typeof nameOrUrl!=="string")return null;
 const path=nameOrUrl.split(/[?#]/)[0].toLowerCase();
 if(/\.pdf$/.test(path))return "pdf";
 if(/\.(?:jpg|jpeg|png|webp|gif|bmp|heic|heif|avif|tiff?)$/.test(path))return "image";
 return null;
}
type ClinicalGalleryRow={id?:string;user_id:string;person_id?:string;nome?:string;tipo?:string;url?:string;updated_at?:string;vault_id?:unknown};
export function findClinicalGalleryCandidates(scope:SimilarDocumentScope,draft:SimilarDocumentDraft,documents:readonly Document[],legacy:readonly ClinicalGalleryRow[]):SimilarDocumentCandidate[]{
 const kind=draft.clinicalGalleryFileKind,title=normalize(draft.title);
 if(!scope.userId||!scope.personId||draft.category_id!=="saude"||draft.type!=="outro"||draft.vault_id||!kind||!title)return [];
 const result:SimilarDocumentCandidate[]=[];
 for(const row of documents){
  if(!row.id||row.user_id!==scope.userId||row.person_id!==scope.personId||row.category_id!=="saude"||row.vault_id||normalize(row.title)!==title)continue;
  const files=(row.attachments??[]).filter(a=>Boolean(a.url)&&clinicalGalleryFileKind(a.url,a.type)===kind);
  if(!files.length)continue;
  result.push({id:"document:"+row.id,title:row.title,date:dateKeys.map(k=>metadataDate(row,k)).find(Boolean)||"",reason:"titulo_formato",revision:JSON.stringify([row.updated_at,row.title,row.type,files.map(a=>[a.id,a.url,a.type])])});
 }
 for(const row of legacy){
  const label=(typeof row.nome==="string"?row.nome.trim():"")||(typeof row.tipo==="string"?row.tipo.trim():"");
  if(!row.id||row.user_id!==scope.userId||row.person_id!==scope.personId||row.vault_id||normalize(label)!==title||clinicalGalleryFileKind(row.url)!==kind)continue;
  result.push({id:"anexo:"+row.id,title:label,date:"",reason:"titulo_formato",revision:JSON.stringify([row.updated_at,label,row.url])});
 }
 return result.sort((a,b)=>a.id.localeCompare(b.id));
}
export function assertClinicalGalleryApproval(approval:SimilarDocumentApproval|undefined,scope:SimilarDocumentScope,draft:SimilarDocumentDraft,documents:readonly Document[],legacy:readonly ClinicalGalleryRow[]):void{
 const hits=findClinicalGalleryCandidates(scope,draft,documents,legacy);
 if(!approval){if(hits.length)throw Error(DOCUMENT_REVIEW_CHANGED);return;}
 const current=documentSimilarityApproval(scope,draft,hits);
 if(approval.scope.userId!==scope.userId||approval.scope.personId!==scope.personId||approval.draft!==current.draft||approval.candidates!==current.candidates)throw Error(DOCUMENT_REVIEW_CHANGED);
}
