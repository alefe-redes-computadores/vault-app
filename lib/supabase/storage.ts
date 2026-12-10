// lib/supabase/storage.ts
import { supabase } from "./client";
import { resolveLegacyStorageObjectA11 } from "@/lib/a11/storage-compat";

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

/**
 * Faz upload de um arquivo para o Supabase Storage direcionando para a pasta correta
 */
export async function uploadFile(
  userId: string,
  file: File,
  folder: DocumentFolder = "docs"
): Promise<{ url: string; error: Error | null }> {
  try {
    const bucketName = folder === "avatars" ? "avatars" : DEFAULT_BUCKET;

    const fileExt = file.name.split(".").pop();
    const fileName = `${generateId()}.${fileExt}`;
    
    // Organiza estruturadamente: {userId}/{categoria}/{fileName}
    // Ex: userId/receitas/uuid.jpg, userId/laudos/uuid.pdf
    const filePath = folder === "avatars" 
      ? `${userId}/${fileName}` 
      : `${userId}/${folder}/${fileName}`;

    const { error } = await supabase.storage
      .from(bucketName)
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
      });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from(bucketName)
      .getPublicUrl(filePath);

    return { url: urlData.publicUrl, error: null };
  } catch (error) {
    return { url: "", error: new Error("Não foi possível enviar o arquivo.") };
  }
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
  const { data, error } = await supabase.storage
    .from(DEFAULT_BUCKET)
    .list(`${userId}/${folder}`);

  return { data, error };
}

export async function deleteFolder(userId: string, folder: DocumentFolder = "docs"): Promise<{ error: Error | null }> {
  try {
    const { data, error: listError } = await listFiles(userId, folder);
    if (listError) throw listError;
    if (!data || data.length === 0) return { error: null };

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
