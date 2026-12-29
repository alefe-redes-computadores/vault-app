import type { Attachment, Document } from '@/lib/types';

type Context=Pick<Document,'category_id'|'type'|'title'|'metadata'>;
const definitions:Partial<Record<Document['type'],{label:string;day:string}>>={
 receita:{label:'Receita',day:'prescription_date'},consulta:{label:'Consulta',day:'date'},
 exame_sangue:{label:'Exame',day:'data_exame'},exame_imagem:{label:'Exame',day:'data_exame'},
 cirurgia:{label:'Cirurgia',day:'date'},prontuario:{label:'Prontuário',day:'date'},
 laudo:{label:'Laudo',day:'date'},encaminhamento:{label:'Encaminhamento',day:'date'},
 documento_sus:{label:'Documento SUS',day:'date'},lme:{label:'LME',day:'date'},
};
const text=(value:unknown)=>typeof value==='string'?value.trim().replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' '):'';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function day(value:unknown){
 if(typeof value!=='string')return null;
 const civil=/^\d{2}\/\d{2}\/\d{4}$/.test(value)?value.split('/').reverse().join('-'):value;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(civil))return null;
 const date=new Date(civil+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===civil?civil.split('-').reverse().join('-'):null;
}
/** Only unequivocal generated file names are eligible for automatic relabeling.
 * A descriptive name may be a manual choice; leave it intact. Original name,
 * URL, storage object, attachment ID and extension are never rewritten. */
export function isGenericClinicalAttachmentName(name:string){
 const base=name.replace(/\.[a-z0-9]{1,8}$/i,'').replace(/\.MP$/i,'');
 return uuid.test(base)||/^(?:IMG|DSC|PXL|SCAN|Screenshot|receita|documento|exame|consulta|laudo|foto_saude|foto|photo|image|file|doc|page|pagina|p[aá]gina)[ _-]?\d{3,}(?:[ _-]\d{2,})*(?:\s*\(\d+\))?$/i.test(base)
 ||/^(?:WhatsApp (?:Image|Document)|Telegram) \d{4}-\d{2}-\d{2}(?: (?:at|às) [\d.:]+)?(?:\s*\(\d+\))?$/i.test(base);
}
export function clinicalAttachmentDisplayName(attachment:Attachment):string{
 return text(attachment.display_name)||attachment.name;
}
export function contextualAttachmentName(doc:Context,attachment:Attachment):string|null{
 const config=definitions[doc.type];if(doc.category_id!=='saude'||!config||attachment.display_name!==undefined||attachment.display_name_origin!==undefined||!isGenericClinicalAttachmentName(attachment.name))return null;
 const recordedDay=day(doc.metadata?.[config.day]);if(!recordedDay)return null;
 const subject=text(doc.title).replace(new RegExp('^'+config.label+'(?:\\s+(?:médica|médico|de sangue|de imagem))?\\s*[-—–:]\\s*','i'),'').trim();
 if(!subject||subject.length>120||uuid.test(subject)||/[\\/<>]/.test(subject))return null;
 const extension=(attachment.original_name||attachment.name).match(/\.[a-z0-9]{1,8}$/i)?.[0]??'';
 return config.label+' — '+subject+' · '+recordedDay+extension;
}
export function planClinicalAttachmentNames(doc:Context,attachments:readonly Attachment[],at:string,onlyIds?:ReadonlySet<string>){
 const ids=new Set<string>();for(const a of attachments){if(!a?.id||ids.has(a.id))return {attachments:[...attachments],changed:0};ids.add(a.id);}
 let changed=0;const result=attachments.map(a=>{
  if(onlyIds&&!onlyIds.has(a.id))return a;
  const display_name=contextualAttachmentName(doc,a);if(!display_name)return a;
  changed++;return {...a,display_name,display_name_origin:'document_context_v1' as const,display_name_at:at};
 });
 return {attachments:result,changed};
}

/** Preserve presentation metadata when a legacy form returns the same attachment. A changed name is an explicit manual choice and takes precedence. */
export function preserveClinicalAttachmentNames(previous:readonly Attachment[],incoming:readonly Attachment[]):Attachment[]{
 const byId=new Map(previous.map(a=>[a.id,a]));
 return incoming.map(a=>{
  const old=byId.get(a.id);
  if(!old||old.url!==a.url)return a;
  if(old.name!==a.name)return {...a,original_name:old.original_name||old.name,display_name:a.name,display_name_origin:'manual'};
  if(a.display_name_origin==='manual')return a;
  return {...a,...(old.original_name?{original_name:old.original_name}:{}),...(old.display_name!==undefined?{display_name:old.display_name,display_name_origin:old.display_name_origin,display_name_at:old.display_name_at}:{})};
 });
}

const ALL_DOC_TYPE_LABELS:Partial<Record<Document['type'],string>>={
 receita:'Receita Médica',
 prontuario:'Prontuário Médico',
 documento_sus:'Documento SUS',
 lme:'LME',
 laudo:'Laudo',
 encaminhamento:'Encaminhamento',
 consulta:'Consulta',
 cirurgia:'Cirurgia',
 exame_sangue:'Exame Laboratorial',
 exame_imagem:'Exame de Imagem',
 outro:'Documento',
};

function sanitizeFilenameSegment(raw:string):string{
 return text(raw).replace(/[\\/:*?"<>|]/g,'-').replace(/\s+/g,' ').trim();
}

export function isGenericAttachmentName(name:string){
 if(isGenericClinicalAttachmentName(name))return true;
 const base=name.replace(/\.[a-z0-9]{1,8}$/i,'').replace(/\.MP$/i,'').trim();
 if(!base)return true;
 return /^(?:IMG[-_]?\d{6,}(?:[-_]WA\d+|[-_]\d+)?|PXL[-_]\d{6,}.*|Screenshot[_-]\d{6,}(?:[_-]\d{4,6})?(?:[_-][A-Za-z0-9]+)*|CamScanner(?:[_ -].*)?|Adobe\s+Scan(?:[_ -].*)?|Scan(?:[_ -].*)?|Untitled(?:[_ -]\d+)?|Sem\s+t[ií]tulo(?:[_ -]\d+)?|\d{5,}(?:[_-].*)?|\d{4}[-_]?\d{2}[-_]?\d{2}[_-]\d{4,6}(?:[_-].*)?|download(?:\s*\(\d+\))?|arquivo(?:\s*\(\d+\))?|documento(?:\s*\(\d+\))?|anexo(?:\s*\(\d+\))?|image(?:[_ -]*\d+)?(?:\s*\(\d+\))?|photo(?:[_ -]*\d+)?(?:\s*\(\d+\))?|foto(?:[_ -]*\d+)?(?:\s*\(\d+\))?|file(?:[_ -]*\d+)?(?:\s*\(\d+\))?|doc(?:[_ -]*\d+)?(?:\s*\(\d+\))?|pdf(?:\s*\(\d+\))?|comprovante(?:\s*\(\d+\))?|laudo(?:\s*\(\d+\))?|exame(?:\s*\(\d+\))?|Receita(?:\s+Médica)?)$/i.test(base);
}

export function buildIntelligentAttachmentName({
 docType,
 docTitle,
 entityName,
 presentation,
 dateIso,
 originalName,
 index,
 total,
}:{
 docType?:Document['type']|null;
 docTitle?:string|null;
 entityName?:string|null;
 presentation?:string|null;
 dateIso?:string|null;
 originalName:string;
 index?:number;
 total?:number;
}):string{
 const ext=(originalName.match(/\.[a-z0-9]{1,8}$/i)?.[0]??'').toLowerCase();
 const typeLabel=sanitizeFilenameSegment((docType&&ALL_DOC_TYPE_LABELS[docType])||'Documento');
 const cleanEntity=sanitizeFilenameSegment(entityName??'');
 const cleanPres=sanitizeFilenameSegment(presentation??'');
 const cleanTitle=sanitizeFilenameSegment(docTitle??'').replace(new RegExp('^'+typeLabel.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*[-—–:]\\s*','i'),'').trim();
 const formattedDay=day(dateIso??undefined);

 const parts:string[]=[typeLabel];
 if(cleanEntity&&!uuid.test(cleanEntity)){
  parts.push(cleanEntity);
  if(cleanPres&&!cleanEntity.toLowerCase().includes(cleanPres.toLowerCase()))parts.push(cleanPres);
 }else if(cleanTitle&&!uuid.test(cleanTitle)&&!/^(?:receita|documento|exame|laudo)$/i.test(cleanTitle)){
  parts.push(cleanTitle.slice(0,80));
 }
 if(formattedDay)parts.push(formattedDay);
 if(typeof index==='number'&&typeof total==='number'&&total>1)parts.push(`Anexo ${index+1}`);

 if(parts.length<=1){
  const fallbackBase=sanitizeFilenameSegment(originalName.replace(/\.[a-z0-9]{1,8}$/i,''))||typeLabel;
  return `${fallbackBase}${ext}`;
 }
 return `${parts.join(' — ')}${ext}`;
}

export function attachmentCanonicalFilename(attachment:Attachment,doc?:Partial<Document>|null):string{
 const ext=(attachment.original_name||attachment.name).match(/\.[a-z0-9]{1,8}$/i)?.[0]??'';
 const explicitDisplay=text(attachment.display_name);
 if(attachment.display_name_origin==='manual'||(explicitDisplay&&!isGenericAttachmentName(explicitDisplay))){
  const chosen=explicitDisplay||text(attachment.name);
  if(chosen)return chosen.match(/\.[a-z0-9]{1,8}$/i)?chosen:`${chosen}${ext}`;
 }
 const meta=(doc?.metadata??{}) as Record<string,unknown>;
 const entityName=text(meta.medication_name)||text(meta.medicamento_nome)||text(meta.medicamento)||text(meta.entity_name)||text(meta.profissional)||text(meta.medico)||text(meta.doctor_name)||text(meta.hospital)||text(meta.laboratorio)||text(meta.farmacia)||text(meta.pharmacy_name)||undefined;
 const presentation=text(meta.presentation)||text(meta.apresentacao)||text(meta.concentracao)||undefined;
 const dateIso=typeof meta.prescription_date==='string'?meta.prescription_date:typeof meta.data_exame==='string'?meta.data_exame:typeof meta.date==='string'?meta.date:typeof meta.data==='string'?meta.data:doc?.created_at?.slice(0,10);
 const built=buildIntelligentAttachmentName({
  docType:doc?.type,
  docTitle:doc?.title,
  entityName,
  presentation,
  dateIso,
  originalName:attachment.original_name||attachment.name,
 });
 if(doc&&(entityName||text(doc.title)||dateIso)&&!isGenericAttachmentName(built)){
  return built;
 }
 const preferred=explicitDisplay||text(attachment.name);
 if(preferred&&!isGenericAttachmentName(preferred)){
  return preferred.match(/\.[a-z0-9]{1,8}$/i)?preferred:`${preferred}${ext}`;
 }
 return built;
}

export function attachmentUiLabel(attachment:Attachment,doc?:Partial<Document>|null):string{
 const canonical=attachmentCanonicalFilename(attachment,doc);
 return canonical.replace(/\.[a-z0-9]{1,8}$/i,'');
}
