import { doseLogsRepository, runCollectiveStatusWaves, type SetDoseStatusInput } from "@/lib/repositories/doseLogs";
import { assertHomeReviewScope, type HomeDoseReview, type HomeDoseConfirmation } from "@/lib/dose-premium/home-review";
import { civilDoseInstant } from "@/lib/dose-premium/review-intent";
import { readDoseUnit, describeHistoricalDose } from "@/lib/dose-premium/historical-unit";
import { operationFeedback } from "@/lib/user-operation-feedback";
import type { TodayTimelineItem } from "@/lib/today/build-timeline-items";

export type TodayBatchEntry={item:TodayTimelineItem;review:HomeDoseReview;key:string;excluded:string|null;knownEmpty:boolean};
export type TodayBatchResult={key:string;name:string;hour:string;state:'saved'|'excluded'|'failed';detail:string};
type Shared={entries:readonly TodayBatchEntry[];scope:{user_id:string;person_id:string};day:string;stillCurrent:()=>boolean;liveItems:()=>readonly TodayTimelineItem[];onProgress?:(progress:{phase:'checking'|'writing';total:number;saved:number;failed:number})=>void};
type Input=Shared&({kind:'taken';startedAt:string;actual:string|null;confirmed:ReadonlyMap<string,HomeDoseConfirmation>;deselected:ReadonlySet<string>}|{kind:'ignored';selected:ReadonlySet<string>});

// One explicit reviewed input per occurrence. Only preparation overlaps;
// canonical transactions and local readbacks remain ordered and independent.
export async function executeTodayDoseBatch(options:Input):Promise<TodayBatchResult[]>{
  const {entries,scope,day,stillCurrent,liveItems}=options;
  const rows:TodayBatchResult[]=[],work:{value:TodayBatchEntry;input:SetDoseStatusInput}[]=[];
  const report=(entry:TodayBatchEntry,state:TodayBatchResult['state'],detail:string)=>rows.push({key:entry.key,name:entry.item.medicamentoNome||'Medicamento',hour:entry.item.horario,state,detail});
  const fail=(entry:TodayBatchEntry,error:unknown)=>report(entry,'failed',operationFeedback(error,'Não foi possível confirmar o registro')+' Confira o histórico antes de repetir.');
  for(const entry of entries){
    const {item,review,key,excluded}=entry,hour=item.horario;
    if(options.kind==='ignored'&&!options.selected.has(key)){report(entry,'excluded','Não selecionada para declaração de falta de estoque.');continue;}
    if(!stillCurrent()){report(entry,'excluded','Contexto alterado durante o lote.');continue;}
    if(options.kind==='taken'&&(excluded||!options.confirmed.has(key))){report(entry,'excluded',excluded??(options.deselected.has(key)?'Não selecionada nesta revisão.':'Quantidade, unidade ou estoque requer conferência individual.'));continue;}
    try{
      assertHomeReviewScope(review,scope,{medicamentoId:item.medicamentoId!,data:day,horario:hour});
      const common={personId:review.scope.person_id,medicamentoId:review.scope.medicamento_id,data:review.scope.data,horario:hour,expected:review.expected,onlyIfPending:true,origin:'scheduled' as const};
      if(options.kind==='taken'){
        const dose=options.confirmed.get(key)!;
        const scheduledAt=civilDoseInstant(day,hour,options.startedAt),takenAt=options.actual??scheduledAt;
        work.push({value:entry,input:{...common,status:'taken',tomadoEm:takenAt,quantidade:dose.quantity,unit:dose.unit,automaticStock:true,requireRegisteredStock:true}});
      }else{
        work.push({value:entry,input:{...common,status:'ignored',motivo:'sem_estoque',requireKnownEmptyStock:true,adjustStock:false}});
      }
    }catch(error){fail(entry,error);}
  }
  const total=work.length;
  let savedCount=0,failedCount=0;
  if(total>0)options.onProgress?.({phase:'writing',total,saved:0,failed:0});
  await runCollectiveStatusWaves(scope,work,async(entry,ticket,input)=>{
    const {item,review,key}=entry,hour=item.horario;
    if(!stillCurrent()){report(entry,'excluded','Contexto alterado durante o lote.');return;}
    assertHomeReviewScope(review,scope,{medicamentoId:item.medicamentoId!,data:day,horario:hour});
    const current=liveItems().filter(x=>x.medicamentoId===item.medicamentoId&&x.horario===hour&&!x.isAvulsa&&!x.isSintoma&&x.doseKind!=='sos'&&x.doseKind!=='extra');
    if(current.length!==1||current[0].tomada||current[0].ignorada||current[0].isDataConflict)throw Error('Ocorrência mudou. Confira individualmente.');
    const id=await doseLogsRepository.setStatus({...input,collectivePreparation:ticket});
    const saved=await doseLogsRepository.getById(id,review.scope.person_id);
    const mismatch=()=>Error('Registro local requer conferência antes de nova tentativa.');
    if(!saved||saved.id!==id||saved.user_id!==review.scope.user_id||saved.person_id!==review.scope.person_id||saved.medicamento_id!==review.scope.medicamento_id||saved.data!==review.scope.data||saved.horario.slice(0,5)!==hour)throw mismatch();
    if(options.kind==='ignored'){
      if(!saved.ignorado_em||saved.tomado_em||saved.motivo!=='sem_estoque')throw mismatch();
      report(entry,'saved','Não tomada por falta de estoque · sem débito · '+(saved.synced?'sincronizado':'aguardando sincronização'));
    }else{
      const dose=options.confirmed.get(key)!,takenAt=input.tomadoEm!,savedUnit=readDoseUnit(saved);
      if(saved.quantidade!==dose.quantity||Boolean(saved.ignorado_em)||savedUnit.state!=='known'||savedUnit.fields.unidade_dose!==dose.unit.unidade_dose||savedUnit.fields.unidade_dose_rotulo!==dose.unit.unidade_dose_rotulo||savedUnit.fields.fonte_unidade!==dose.unit.fonte_unidade||Date.parse(saved.tomado_em??'')!==Date.parse(takenAt))throw mismatch();
      report(entry,'saved',new Date(takenAt).toLocaleString('pt-BR')+' · '+describeHistoricalDose(saved)+' · '+(saved.estoque_movimento?.state==='applied'?'movimentação registrada':'estoque requer conferência')+' · '+(saved.synced?'sincronizado':'aguardando sincronização'));
    }
    savedCount++;
    options.onProgress?.({phase:'writing',total,saved:savedCount,failed:failedCount});
  },(entry,error)=>{fail(entry,error);failedCount++;options.onProgress?.({phase:'writing',total,saved:savedCount,failed:failedCount});});
  const order=new Map(entries.map((entry,index)=>[entry.key,index]));
  return rows.sort((a,b)=>order.get(a.key)!-order.get(b.key)!);
}
