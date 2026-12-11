/** SHA-256 for M3 binary identity; no additional persistence or authority. */
export async function sha256M3(blob:Blob):Promise<string>{
  if(!globalThis.crypto?.subtle)throw Error('Criptografia SHA-256 indisponível neste aparelho.');
  const sum=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(sum)).map(n=>n.toString(16).padStart(2,'0')).join('');
}
