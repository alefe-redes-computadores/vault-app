import type {MetadataChange} from './cutover-metadata-intent';
import {exactMacro02ValueIdentity} from './cutover-storage-codec';
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
type Row=Record<string,unknown>;
const same=(a:unknown,b:unknown)=>exactMacro02ValueIdentity(a??null)===exactMacro02ValueIdentity(b??null);
export const pureRx04=(r:Row)=>['data_aquisicao','tipo_aquisicao','quantidade','preco','lote','validade_produto'].every(k=>r[k]==null);
/** Matches the narrow R5 server candidate; no authority, stock or writes. */
export function validCurrentPointerDeltaRX04(med:MetadataChange,rx:MetadataChange):boolean{
 const a=med.before,b=med.after,r=rx.before,s=rx.after;
 if(med.kind!=='medication-metadata'||rx.kind!=='prescription-edit'||!a||!b||!r||!s||!pureRx04(r)||!pureRx04(s))return false;
 return !same(a.document_id,b.document_id)&&(a.document_id===null||uuid(a.document_id))&&(b.document_id===null||uuid(b.document_id))&&same(a.document_id,r.document_id)&&same(b.document_id,s.document_id)&&a.data_receita===r.data&&r.data===s.data&&b.id===s.medicamento_id&&b.person_id===s.person_id&&b.user_id===s.user_id&&(b.document_id!==null||s.anexo_url===null)&&Object.keys(b).every(k=>['document_id','updated_at'].includes(k)||same(a[k],b[k]));
}
/** An older receipt never promotes itself based only on its date. Both the
 * existing pointer and the current issue date must be exact. */
export function isCurrentPointerChangeRX04(m:Row,r:Row,s:Row):boolean{
 return !same(r.document_id,s.document_id)&&pureRx04(r)&&m.id===r.medicamento_id&&m.user_id===r.user_id&&m.person_id===r.person_id&&!!m.data_receita&&m.data_receita===r.data&&same(m.document_id,r.document_id);
}

/** Immutable before/after references survive until their exact ACK. */
export function queuedDocumentReferenceRX04(value:unknown,documentId:string):boolean{
 if(!value||typeof value!=='object')return false;
 if(Array.isArray(value))return value.some(v=>queuedDocumentReferenceRX04(v,documentId));
 return Object.entries(value).some(([k,v])=>k==='document_id'&&v===documentId||queuedDocumentReferenceRX04(v,documentId));
}
