import {safeReturnTarget,withReturnTarget} from '@/lib/navigation/return-context';

export const VITAL_ROOT='/saude/vital';
export const VITAL_FALLBACK='/saude/minha-saude';
const ROOT_PARAM='vital_origin';
const isVital=(href:string)=>{const path=href.split(/[?#]/)[0];return path===VITAL_ROOT||path.startsWith(VITAL_ROOT+'/');};
/** Keep the external origin separately from the immediate internal parent.
 * Never use an external URL or carry a nested return_to chain. */
export function vitalExternalOrigin(value:string|null,immediate:string):string{
 const candidate=safeReturnTarget(value,'');
 if(candidate&&!isVital(candidate))return candidate;
 const parent=safeReturnTarget(immediate,'');
 if(parent&&!isVital(parent))return parent;
 if(parent&&isVital(parent)){
  const inherited=safeReturnTarget(new URL(parent,'https://vault.local').searchParams.get(ROOT_PARAM),'');
  if(inherited&&!isVital(inherited))return inherited;
 }
 return VITAL_FALLBACK;
}
export function withVitalOrigin(href:string,root:string):string{
 const safe=safeReturnTarget(href,VITAL_ROOT);
 const url=new URL(safe,'https://vault.local');
 if(!isVital(safe))return safe;
 url.searchParams.set(ROOT_PARAM,vitalExternalOrigin(root,VITAL_FALLBACK));
 return url.pathname+url.search+url.hash;
}
export function vitalTabTarget(href:string,root:string):string{
 return withReturnTarget(withVitalOrigin(href,root),root);
}
export function vitalSubflowTarget(href:string,parent:string,root:string):string{
 return withReturnTarget(withVitalOrigin(href,root),withVitalOrigin(parent,root));
}
export function vitalBackTarget(current:string,parent:string,root:string):string{
 const back=safeReturnTarget(parent,root);
 if(back===safeReturnTarget(current,root))return root;
 return isVital(back)?vitalTabTarget(back,root):back;
}
