import type { Medicamento,Retirada } from "@/lib/types";

export type ReceiptWithdrawalChoice={id:string;label:string};
/** Existing public commitment identity, not an inferred receipt or stock fact. */
export function receiptWithdrawalChoicesH(rows:readonly Retirada[],medication:Medicamento|null|undefined,uid:string|undefined,pid:string|null|undefined):ReceiptWithdrawalChoice[]{
 if(!medication?.id||!uid||!pid||medication.user_id!==uid||medication.person_id!==pid)return [];
 const counts=new Map<string,number>();
 for(const row of rows)if(row.id)counts.set(row.id,(counts.get(row.id)??0)+1);
 return rows.filter(row=>row.id&&counts.get(row.id)===1&&row.user_id===uid&&row.person_id===pid&&row.medicamento_id===medication.id&&row.tipo==="sus"&&(row.status==="agendada"||row.status==="realizada")&&!row.renovacao_realizada_id)
 .sort((a,b)=>a.data.localeCompare(b.data)||String(a.id).localeCompare(String(b.id)))
 .map(row=>{
  const day=String(row.data??"");
  const valid=/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+"T12:00:00Z"))&&new Date(day+"T12:00:00Z").toISOString().slice(0,10)===day;
  const date=valid?day.split("-").reverse().join("/"):"Data a conferir";
  return {id:row.id!,label:date+" · SUS · "+(row.status==="realizada"?"Realizada, sem aquisição vinculada":"Agendada")};
 });
}
