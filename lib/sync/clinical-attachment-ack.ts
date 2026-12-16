import type {SyncQueueItem} from "@/lib/types";
import {exactMacro02ValueIdentity,sameMacro02JsonbWire} from "@/lib/dose-premium/cutover-storage-codec";
import {compareStockInstants} from "@/lib/dose-premium/stock-chronology";
const same=(a:unknown,b:unknown)=>exactMacro02ValueIdentity(a)===exactMacro02ValueIdentity(b);
type Row=Record<string,unknown>;
type Host={
 assertSession():void;
 transaction<T>(run:()=>Promise<T>):Promise<T>;
 readQueue(id:string):Promise<SyncQueueItem|undefined>;
 readAttachment(id:string):Promise<Row|undefined>;
 hasOtherQueue(key:string,id:string):Promise<boolean>;
 markSynced(id:string):Promise<number>;
 deleteQueue(id:string):Promise<void>;
};
const fail=()=>Error("Anexo: confirmação não corresponde ao envio. O registro local e a fila foram preservados.");
export const CLINICAL_ATTACHMENT_ACK_COLUMNS="id,user_id,person_id,tratamento_id,medicamento_id,titulo,tipo,url,thumbnail,tags,created_at,updated_at";
export function clinicalAttachmentAddScope(item:SyncQueueItem,uid:string){
 const p=item.payload,{id,user_id,person_id}=p;
 if(item.table!=="anexos_clinicos"||item.operation!=="add"||!item.id||typeof id!=="string"||!id||
  !uid||user_id!==uid||typeof person_id!=="string"||!person_id||item.chave!=="anexos_clinicos:"+id||
  p.macro02_atomic!==undefined||p.macro02_metadata!==undefined||p.macro02_compound!==undefined)throw fail();
 return {id,user_id:uid,person_id};
}
export function clinicalAttachmentAddWire(item:SyncQueueItem,uid:string){
 const scope=clinicalAttachmentAddScope(item,uid),p=item.payload;
 const titulo=(typeof p.titulo==="string"?p.titulo.trim():"")||(typeof p.nome==="string"?p.nome.trim():"");
 if(!titulo||typeof p.tipo!=="string"||!p.tipo.trim()||typeof p.url!=="string"||!p.url.trim()||
  typeof p.created_at!=="string"||typeof p.updated_at!=="string"||
  compareStockInstants(p.created_at,p.created_at)!==0||compareStockInstants(p.updated_at,p.updated_at)!==0||
  (p.tags!=null&&(!Array.isArray(p.tags)||p.tags.some(v=>typeof v!=="string"))))throw fail();
 return {...scope,tratamento_id:p.tratamento_id||null,medicamento_id:p.medicamento_id||null,
  titulo,tipo:p.tipo,url:p.url,thumbnail:p.thumbnail_url||null,tags:p.tags??[],created_at:p.created_at,updated_at:p.updated_at};
}
export function assertClinicalAttachmentAddAck(item:SyncQueueItem,uid:string,rows:unknown){
 const wire=clinicalAttachmentAddWire(item,uid) as Row;
 if(!Array.isArray(rows)||rows.length!==1||!rows[0]||typeof rows[0]!=="object")throw fail();
 const row=rows[0] as Row;
 if(Object.keys(wire).some(k=>!Object.hasOwn(row,k)||(k==="created_at"||k==="updated_at"?compareStockInstants(wire[k],row[k])!==0:
  k==="tags"?!sameMacro02JsonbWire(wire[k],row[k]):!same(wire[k],row[k]))))throw fail();
}
/** Exact read-back and local outbox removal share one transaction. An
 * unconfirmed remote response never advances local state, including on retry.
 */
export async function finalizeClinicalAttachmentAdd(host:Host,item:SyncQueueItem,uid:string,rows:unknown){
 const scope=clinicalAttachmentAddScope(item,uid),queueId=item.id!;
 assertClinicalAttachmentAddAck(item,uid,rows);host.assertSession();
 return host.transaction(async()=>{
  host.assertSession();
  const [queued,local]=await Promise.all([host.readQueue(queueId),host.readAttachment(scope.id)]);
  if(!queued||!local||!same(queued,item)||await host.hasOtherQueue(item.chave,queueId))return false;
  const payload={...local};delete payload.synced;
  if(!same(payload,item.payload))return false;
  host.assertSession();
  if(await host.markSynced(scope.id)!==1)throw fail();
  host.assertSession();await host.deleteQueue(queueId);host.assertSession();
  return true;
 });
}
