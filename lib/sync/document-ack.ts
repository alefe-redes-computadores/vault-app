import type {Document,SyncQueueItem} from '@/lib/types';
import {exactMacro02ValueIdentity,sameMacro02JsonbWire} from '@/lib/dose-premium/cutover-storage-codec';
import {compareStockInstants} from '@/lib/dose-premium/stock-chronology';
const same=(a:unknown,b:unknown)=>exactMacro02ValueIdentity(a)===exactMacro02ValueIdentity(b);
type Row=Record<string,unknown>;
type Host={
 transaction<T>(run:()=>Promise<T>):Promise<T>;
 readQueue(id:string):Promise<SyncQueueItem|undefined>;
 readDocument(id:string):Promise<Document|undefined>;
 hasOtherQueue(key:string,id:string):Promise<boolean>;
 markSynced(id:string):Promise<number>;
 deleteQueue(id:string):Promise<void>;
 assertSession():void;
};
export const DOCUMENT_ACK_COLUMNS='id,user_id,person_id,category_id,type,title,description,metadata,attachments,is_favorite,vault_id,hospital_id,medico_id,entidade_tipo,entidade_id,created_at,updated_at';
export const DOCUMENT_REFERENCE_TABLES=['medicamentos','renovacoes','fornecimento_documentos','exames','consultas','cirurgias'] as const;
export function documentQueueScope(item:SyncQueueItem,uid:string){
 const {id,user_id,person_id}=item.payload;
 if(item.table!=='documents'||!item.id||typeof id!=='string'||!id||typeof uid!=='string'||!uid||user_id!==uid||typeof person_id!=='string'||!person_id||item.chave!=='documents:'+id||!['add','update','delete'].includes(item.operation)||item.payload.macro02_atomic!==undefined||item.payload.macro02_metadata!==undefined||item.payload.macro02_compound!==undefined)throw Error('Documento: identidade da fila não confirmada.');
 return {id,user_id:uid,person_id};
}
export function documentWire(doc:Document){
 return {id:doc.id,user_id:doc.user_id,person_id:doc.person_id,category_id:doc.category_id,type:doc.type,title:doc.title,description:doc.description||null,metadata:doc.metadata||{},attachments:doc.attachments||[],is_favorite:doc.is_favorite,vault_id:doc.vault_id||null,hospital_id:doc.hospital_id||null,medico_id:doc.medico_id||null,entidade_tipo:doc.entidade_tipo||null,entidade_id:doc.entidade_id||null,created_at:doc.created_at,updated_at:doc.updated_at};
}
export function assertDocumentAck(item:SyncQueueItem,uid:string,rows:unknown){
 const scope=documentQueueScope(item,uid);
 if(!Array.isArray(rows)||rows.length!==1||!rows[0]||typeof rows[0]!=='object')throw Error('Documento: retorno remoto não confirmado. A fila foi preservada.');
 const row=rows[0] as Row;
 if(Object.entries(scope).some(([k,v])=>row[k]!==v))throw Error('Documento: confirmação fora do contexto.');
 if(item.operation==='delete')return;
 const wire=documentWire(item.payload as unknown as Document) as Row;
 if(Object.keys(wire).some(k=>!Object.hasOwn(row,k)||(k==='created_at'||k==='updated_at'?compareStockInstants(wire[k],row[k])!==0:k==='metadata'||k==='attachments'?!sameMacro02JsonbWire(wire[k],row[k]):!same(wire[k],row[k]))))throw Error('Documento: conteúdo remoto diverge da versão enviada. A fila foi preservada.');
}
export async function finalizeDocumentAck(host:Host,item:SyncQueueItem,uid:string,rows:unknown){
 const scope=documentQueueScope(item,uid),queueId=item.id!;
 assertDocumentAck(item,uid,rows);host.assertSession();
 return host.transaction(async()=>{
  host.assertSession();
  const [queued,local]=await Promise.all([host.readQueue(queueId),host.readDocument(scope.id)]);
  if(!queued||!same(queued,item)||await host.hasOtherQueue(item.chave,queueId))return false;
  host.assertSession();
  if(item.operation==='delete'){if(local)return false;}
  else {
   if(!local)return false;
   const payload={...local} as Row;delete payload.synced;
   if(!same(payload,item.payload))return false;
   if(await host.markSynced(scope.id)!==1)throw Error('Documento: não foi possível confirmar a versão local.');
  }
  host.assertSession();await host.deleteQueue(queueId);host.assertSession();return true;
 });
}

/** One immutable outstanding request. Reopen after a lost response with
 * exactly the same content even when a subsequent edit has been staged. */
export function documentDispatch(item:SyncQueueItem,uid:string){
 const scope=documentQueueScope(item,uid);
 const sent=item.document_dispatch??{operation:item.operation,payload:item.payload};
 const request={...item,operation:sent.operation,payload:sent.payload};
 const target=documentQueueScope(request,uid);
 if(target.person_id!==scope.person_id||target.id!==scope.id||
    (sent.operation!==item.operation&&item.operation!=='delete'))
   throw Error('O envio anterior pertence a outra versão do documento.');
 return request;
}

/** Only a verified intermediate receipt can advance the comparison base.
 * Never mark a newer local edit as synced or drop its queue entry. */
export function documentSuccessor(current:SyncQueueItem,request:SyncQueueItem,uid:string,rows:unknown){
 assertDocumentAck(request,uid,rows);
 if(!current.document_dispatch||current.id!==request.id||current.chave!==request.chave||
    !same(current.document_before,request.document_before)||
    !same(current.document_dispatch,{operation:request.operation,payload:request.payload}))
   throw Error('A fila mudou durante a confirmação do documento.');
 documentQueueScope(current,uid);
 if(current.operation===request.operation&&same(current.payload,request.payload))return null;
 if(request.operation==='delete')throw Error('A exclusão anterior exige conferência.');
 return {operation:current.operation==='delete'?'delete' as const:'update' as const,
   document_before:(rows as Row[])[0],document_dispatch:undefined,retry_count:0,failed:false};
}
