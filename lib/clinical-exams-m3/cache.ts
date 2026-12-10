/** M3 native app-private cache. NOT hardware encrypted. Never cache binary files in Dexie. */
import { Filesystem, Directory } from '@capacitor/filesystem';
import { isVaultNative } from '@/lib/native-runtime';
import { isUuidM3, fileExtensionM3 } from './policy';
import { sha256M3 } from './integrity';
const CACHE_ROOT='vault/clinical-m3';
export const hasNativeClinicalCacheM3=():boolean=>isVaultNative();
export function clinicalCachePathM3(uid:string,pid:string,id:string,mime:string,sha?:string):string {
 if(![uid,pid,id].every(isUuidM3))throw Error('Identificador inválido para o cache clínico.');
 if(sha!==undefined&&!/^[0-9a-f]{64}$/.test(sha))throw Error('Identidade binária inválida.');
 const base=`${CACHE_ROOT}/${uid}/${pid}/${id}`;
 return sha?`${base}/${sha}.${fileExtensionM3(mime)}`:`${base}.${fileExtensionM3(mime)}`;
}
const base64FromBytes=(buffer:Uint8Array):string=>{
 let str='';for(let i=0;i<buffer.length;i+=8192)str+=String.fromCharCode(...buffer.subarray(i,i+8192));return btoa(str);
};
const bytesFromBase64=(text:string):Uint8Array=>{
 const raw=atob(text);const out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out;
};
export async function writeClinicalCacheM3(uid:string,pid:string,id:string,mime:string,blob:Blob,sha:string):Promise<void>{
 if(!hasNativeClinicalCacheM3())return;
 const path=clinicalCachePathM3(uid,pid,id,mime,sha);
 if(await sha256M3(blob)!==sha)throw Error('Arquivo não corresponde à identidade do cache.');
 const data=base64FromBytes(new Uint8Array(await blob.arrayBuffer()));
 await Filesystem.writeFile({path,data,directory:Directory.Data,recursive:true});
}
async function readCacheFileM3(path:string,mime:string):Promise<Blob|null>{
 try{
  const row=await Filesystem.readFile({path,directory:Directory.Data});
  const data=row.data;
  if(typeof data==='string'){
   const bytes=bytesFromBase64(data);
   // Keep a concrete ArrayBuffer for current TypeScript BlobPart types.
   const exact=new ArrayBuffer(bytes.byteLength);
   new Uint8Array(exact).set(bytes);
   return new Blob([exact],{type:mime});
  }
  return data instanceof Blob?data:null;
 }catch{return null;}
}
async function findVerifiedCacheM3(uid:string,pid:string,id:string,mime:string,sha:string,size:number):Promise<{path:string;blob:Blob}|null>{
 if(!hasNativeClinicalCacheM3())return null;
 const candidates=[clinicalCachePathM3(uid,pid,id,mime,sha),clinicalCachePathM3(uid,pid,id,mime)];
 for(const path of candidates){
  const blob=await readCacheFileM3(path,mime);
  if(blob&&blob.size===size&&await sha256M3(blob)===sha)return {path,blob};
 }
 return null;
}
export async function readClinicalCacheM3(uid:string,pid:string,id:string,mime:string,sha:string,size:number):Promise<Blob|null>{
 return (await findVerifiedCacheM3(uid,pid,id,mime,sha,size))?.blob??null;
}
/** Logout/owner transition is intentionally destructive ONLY for app-private cache bytes. */
export async function clearClinicalCacheM3():Promise<void>{
 if(!hasNativeClinicalCacheM3())return;
 try{await Filesystem.rmdir({path:CACHE_ROOT,directory:Directory.Data,recursive:true});}catch{/* no cache */}
}
export async function cachedClinicalUriM3(uid:string,pid:string,id:string,mime:string,sha:string,size:number):Promise<string|null>{
 const cached=await findVerifiedCacheM3(uid,pid,id,mime,sha,size);
 if(!cached)return null;
 try{const row=await Filesystem.getUri({path:cached.path,directory:Directory.Data});return row.uri;}catch{return null;}
}
