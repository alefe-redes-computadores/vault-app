/** A11: inventário de compatibilidade. Não acessa nem altera bytes de documentos. */
export type A11StorageRisk = 'public_legacy_clinical'|'public_avatar'|'private_candidate'|'unrecognized';
const PUBLIC_CLINICAL=new Set(['vault-attachments','saude','documents']);
const PRIV=['clinical-private'];
export function classifyVaultStorageUrl(raw:unknown,expectedSupabaseOrigin:string):A11StorageRisk {
  if(typeof raw!=='string'||!raw.trim()||typeof expectedSupabaseOrigin!=='string')return 'unrecognized';
  let uri:URL,origin:URL;
  try{uri=new URL(raw);origin=new URL(expectedSupabaseOrigin);}catch{return 'unrecognized';}
  if(uri.origin!==origin.origin||uri.protocol!=='https:'||uri.username||uri.password||uri.hash)return 'unrecognized';
  const prefix='/storage/v1/object/';
  if(!uri.pathname.startsWith(prefix))return 'unrecognized';
  const rest=uri.pathname.slice(prefix.length);
  const parts=rest.split('/');
  if(parts.length<3||!parts[2]||parts.some(p=>p==='..'||p==='.'||/%2f|%5c/i.test(p)))return 'unrecognized';
  const [visibility,bucket]=parts;
  if(visibility==='public'&&PUBLIC_CLINICAL.has(bucket))return 'public_legacy_clinical';
  if(visibility==='public'&&bucket==='avatars')return 'public_avatar';
  if((visibility==='sign'||visibility==='authenticated')&&PRIV.includes(bucket))return 'private_candidate';
  return 'unrecognized';
}
export function summarizeA11StorageReferences(values:readonly unknown[],origin:string){
  const summary:Record<A11StorageRisk,number>={public_legacy_clinical:0,public_avatar:0,private_candidate:0,unrecognized:0};
  for(const v of values)summary[classifyVaultStorageUrl(v,origin)]++;
  return summary;
}
/** Não confundir URL assinada com prova de autorização; expiração requer renovação. */
export const A11_STORAGE_POLICY = Object.freeze({
  legacyMustStayReadableUntilMigrated:true,publicDownloadDoesNotRequireRlsSelect:true,
  noAutomaticBucketChange:true,privateMigrationRequiresLive2x2:true,
});

/** Destructive legacy callers must resolve an exact first-party public locator.
 * Classification alone is not authorization. Never guess from foreign, signed or relative URLs. */
export function resolveLegacyStorageObjectA11(raw:unknown,expectedOrigin:string,owner:string):{bucket:'vault-attachments'|'avatars';path:string}|null{
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(owner))return null;
 const kind=classifyVaultStorageUrl(raw,expectedOrigin);
 if(typeof raw!=='string'||(kind!=='public_legacy_clinical'&&kind!=='public_avatar'))return null;
 try{
   const prefix=new URL(expectedOrigin).origin+'/storage/v1/object/public/';
   if(!raw.startsWith(prefix)||raw.includes('?')||raw.includes('#')||raw.includes('\\'))return null;
   const [bucket,...encoded]=raw.slice(prefix.length).split('/');
   if(bucket!=='vault-attachments'&&bucket!=='avatars')return null;
   const parts=encoded.map(p=>decodeURIComponent(p));
   if(parts.length<(bucket==='avatars'?2:3)||parts[0]!==owner||
      parts.some(p=>!p||p==='.'||p==='..'||/[\\/%?#\u0000-\u001f\u007f]/.test(p)))return null;
   return {bucket,path:parts.join('/')};
 }catch{return null;}
}

/** Safe creation scope for legacy consumers. Preserve category IDs and old object reads. */
export function legacyUploadScopeA11(owner:string,folder:string):boolean {
 return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(owner)&&
   typeof folder==='string'&&folder.length>0&&folder.length<=128&&
   folder!=='.'&&folder!=='..'&&!/[\\/%?#\u0000-\u001f\u007f]/.test(folder);
}
export function legacyFileNameA11(name:string,mime:string,uuid:string,thumbnail=false):string {
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uuid))throw Error('Identidade de arquivo inválida.');
 const byMime:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
 const suffix=name.includes('.')?name.split('.').pop()??'':'';
 const ext=byMime[mime]||(/^[a-zA-Z0-9]{1,16}$/.test(suffix)?suffix.toLowerCase():'bin');
 return (thumbnail?'thumb_':'')+uuid+'.'+ext;
}
