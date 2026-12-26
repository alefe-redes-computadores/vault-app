// lib/supabase/storage.ts
import { supabase } from "./client";
import { resolveLegacyStorageObjectA11, legacyUploadScopeA11, legacyFileNameA11 } from "@/lib/a11/storage-compat";

const DEFAULT_BUCKET = "vault-attachments";

// Gerador de UUID compatível
function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * Tipos suportados de documentos clínicos para separação em pastas (aceita strings como 'saude')
 */
export type DocumentFolder = "receitas" | "laudos" | "prontuarios" | "exames" | "atestados" | "docs" | "avatars" | "saude" | string;

/** Local scope is a guard against account switches; Storage RLS remains remote authority. */
async function assertLegacySession(userId:string):Promise<void>{
  const {data,error}=await supabase.auth.getSession();
  if(error||data.session?.user.id!==userId)throw Error('Sessão alterada durante o arquivo.');
}

/** Shared legacy transport. Public URL contract retained until all readers are migrated.
 * File name is generated here, never interpreted as a user-controlled storage path.
 * An optional stable id groups a gallery original and thumbnail without another transport.
 */
export async function uploadLegacyFile(userId:string,file:File,folder:DocumentFolder="docs",options?:{id:string;thumbnail?:boolean}):Promise<{url:string;error:Error|null}>{
  try {
    if(!legacyUploadScopeA11(userId,folder))throw Error('Escopo de arquivo inválido.');
    await assertLegacySession(userId);
    const bucketName=folder==="avatars"?"avatars":DEFAULT_BUCKET;
    const fileName=legacyFileNameA11(file.name,file.type,options?.id??generateId(),options?.thumbnail===true);
    const filePath=folder==="avatars"?`${userId}/${fileName}`:`${userId}/${folder}/${fileName}`;
    const bucket=supabase.storage.from(bucketName);
    const {error}=await bucket.upload(filePath,file,{cacheControl:folder==="avatars"?"3600":"0",upsert:false});
    if(error)throw error;
    await assertLegacySession(userId);
    const {data}=bucket.getPublicUrl(filePath);
    const target=resolveLegacyStorageObjectA11(data.publicUrl,process.env.NEXT_PUBLIC_SUPABASE_URL??'',userId);
    if(!target||target.bucket!==bucketName||target.path!==filePath)throw Error('Referência de arquivo divergente.');
    return {url:data.publicUrl,error:null};
  }catch{
    return {url:"",error:new Error("Não foi possível enviar o arquivo.")};
  }
}
export async function uploadFile(userId:string,file:File,folder:DocumentFolder="docs"):Promise<{url:string;error:Error|null}>{
  return uploadLegacyFile(userId,file,folder);
}

/**
 * Deleta um arquivo do Supabase Storage a partir da URL pública
 */
export async function deleteFile(url: string, bucket: string = DEFAULT_BUCKET): Promise<{ error: Error | null }> {
  try {
    const {data,error}=await supabase.auth.getUser();
    const owner=data.user?.id;
    if(error||!owner) return {error:new Error('Sessão não validada para remover arquivo.')};
    const target=resolveLegacyStorageObjectA11(url,process.env.NEXT_PUBLIC_SUPABASE_URL??'',owner);
    if(!target||(bucket!==DEFAULT_BUCKET&&bucket!==target.bucket))
      return {error:new Error('Referência de arquivo não reconhecida.')};
    await assertLegacySession(owner);
    const result=await supabase.storage.from(target.bucket).remove([target.path]);
    if(result.error)throw result.error;
    return {error:null};
  }catch{
    return {error:new Error('Não foi possível confirmar a remoção do arquivo.')};
  }
}

export async function deleteFiles(urls: string[]): Promise<{ errors: Error[] }> {
  const errors: Error[] = [];
  for (const url of urls) {
    const { error } = await deleteFile(url);
    if (error) errors.push(error);
  }
  return { errors };
}

export async function listFiles(userId: string, folder: DocumentFolder = "docs") {
  try{
    if(!legacyUploadScopeA11(userId,folder))throw Error('Escopo inválido.');
    await assertLegacySession(userId);
    const {data,error}=await supabase.storage.from(DEFAULT_BUCKET).list(`${userId}/${folder}`);
    await assertLegacySession(userId);
    return error?{data:null,error:new Error('Não foi possível listar os arquivos.')}:{data,error:null};
  }catch{return {data:null,error:new Error('Não foi possível listar os arquivos.')};}
}

export async function deleteFolder(userId: string, folder: DocumentFolder = "docs"): Promise<{ error: Error | null }> {
  try {
    const { data, error: listError } = await listFiles(userId, folder);
    if (listError) throw listError;
    if (!data || data.length === 0) return { error: null };

    // Do not guess a storage path from nested or malformed list results.
    if(data.some(file=>!legacyUploadScopeA11(userId,file.name)))throw Error('Referência de arquivo inválida.');
    await assertLegacySession(userId);
    const filePaths = data.map(file => `${userId}/${folder}/${file.name}`);
    const { error } = await supabase.storage
      .from(DEFAULT_BUCKET)
      .remove(filePaths);

    if (error) throw error;
    return { error: null };
  } catch (error) {
    return { error: new Error('Não foi possível confirmar a remoção da pasta.') };
  }
}

/** RX04 stable attachment identity. If the upload response was lost, only
 * an authenticated read of the exact same private object and identical bytes
 * can recover the locator. No overwrite, public fetch or speculative ACK. */
export async function uploadPrescriptionAttachment(userId:string,file:File,id:string):Promise<{url:string;error:Error|null}>{
 const result=await uploadLegacyFile(userId,file,"receitas",{id});
 if(!result.error&&result.url)return result;
 try{
  if(!legacyUploadScopeA11(userId,"receitas")||!crypto.subtle)throw Error("scope");
  await assertLegacySession(userId);
  const filePath=userId+"/receitas/"+legacyFileNameA11(file.name,file.type,id,false),bucket=supabase.storage.from(DEFAULT_BUCKET);
  const {data,error}=await bucket.download(filePath);if(error||!data||data.size!==file.size)throw Error("read");
  const expected=new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())),observed=new Uint8Array(await crypto.subtle.digest("SHA-256",await data.arrayBuffer()));
  if(!expected.every((v,i)=>v===observed[i]))throw Error("mismatch");
  await assertLegacySession(userId);
  const locator=bucket.getPublicUrl(filePath).data.publicUrl,target=resolveLegacyStorageObjectA11(locator,process.env.NEXT_PUBLIC_SUPABASE_URL??'',userId);
  if(!target||target.bucket!==DEFAULT_BUCKET||target.path!==filePath)throw Error("locator");
  return {url:locator,error:null};
 }catch{return {url:"",error:new Error("Envio do anexo não confirmado. Preserve o arquivo selecionado e confira novamente o mesmo envio.")};}
}

/** Recover only a known gallery object's exact bytes after an ambiguous upload.
 * No overwrite, deletion, cross-folder read or claim based on public URL alone.
 */
export async function uploadGalleryAttachment(userId:string,file:File,folder:"pessoal"|"saude",id:string,thumbnail=false):Promise<{url:string;error:Error|null}>{
 const result=await uploadLegacyFile(userId,file,folder,{id,thumbnail});
 if(!result.error&&result.url)return result;
 try{
  if(!legacyUploadScopeA11(userId,folder)||!crypto.subtle)throw Error("scope");
  await assertLegacySession(userId);
  const filePath=userId+"/"+folder+"/"+legacyFileNameA11(file.name,file.type,id,thumbnail);
  const bucket=supabase.storage.from(DEFAULT_BUCKET);
  const {data,error}=await bucket.download(filePath);
  if(error||!data||data.size!==file.size)throw Error("read");
  const expected=new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()));
  const observed=new Uint8Array(await crypto.subtle.digest("SHA-256",await data.arrayBuffer()));
  if(!expected.every((v,i)=>v===observed[i]))throw Error("mismatch");
  await assertLegacySession(userId);
  const locator=bucket.getPublicUrl(filePath).data.publicUrl;
  const target=resolveLegacyStorageObjectA11(locator,process.env.NEXT_PUBLIC_SUPABASE_URL??'',userId);
  if(!target||target.bucket!==DEFAULT_BUCKET||target.path!==filePath)throw Error("locator");
  return {url:locator,error:null};
 }catch{return {url:"",error:new Error("Envio do arquivo não confirmado. Confira novamente o mesmo envio.")};}
}

/**
 * VLT-603: Resolve legacy Supabase public-format locators against private buckets
 * via authenticated Storage download (RLS-enforced). Never makes buckets public.
 * Returns null if the URL is not a private Supabase Storage locator for this origin.
 */
export async function downloadAuthorizedAttachmentIfPrivate(url: string): Promise<Blob | null> {
  const origin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!url || !origin) return null;
  let parsed: URL;
  let expected: URL;
  try {
    parsed = new URL(url);
    expected = new URL(origin);
  } catch {
    return null;
  }
  if (parsed.origin !== expected.origin) return null;
  const match = /^\/storage\/v1\/object\/public\/(vault-attachments|avatars)\/(.+)$/.exec(parsed.pathname);
  if (!match) return null;

  const bucket = match[1];
  const objectPath = decodeURIComponent(match[2]);
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const uid = sessionData.session?.user.id;
  if (sessionError || !uid) {
    throw new Error("Sessão necessária para abrir o arquivo protegido.");
  }
  if (!objectPath.startsWith(`${uid}/`)) {
    throw new Error("Você não tem autorização para acessar este arquivo.");
  }
  const { data, error } = await supabase.storage.from(bucket).download(objectPath);
  if (error || !data) {
    throw new Error("Não foi possível carregar o arquivo protegido.");
  }
  return data;
}
