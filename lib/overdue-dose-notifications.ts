import { hasKnownEmptyMedicationStock } from "@/lib/medication-availability";
import { LocalNotifications } from "@capacitor/local-notifications";
import { isVaultNative } from "@/lib/native-runtime";
import { isVaultNotificationCategoryEnabled } from "@/lib/notification-preferences";
import { getVaultNotificationBrainSettings } from "@/lib/notification-brain";
import { getVaultDoseAlertMode, doseAlertOffsetsForMode } from "@/lib/dose-alert-policy-m99";
import { getVaultDosePauseUntil, shouldKeepOverdueReinforcement, getVaultDoseSlotSnoozeUntilM99P3 } from "@/lib/dose-alert-pause-m99p2";
import {
  ensureVaultNotificationChannel,
  isNotificationPreferenceEnabled,
  VAULT_NOTIFICATION_CHANNEL_ID,
} from "@/lib/notifications";
import type { DoseLog, Medicamento } from "@/lib/types";
import { buildDoseSlotIndex, doseSlotIsResolved, resolveDoseSlot } from "@/lib/dose-slot-authority";

const ACTION_TYPE_ID = "DOSE_REMINDER_ACTIONS";
const HORIZON_DAYS = 7;
const MAX_PENDING_OVERDUE = 80;
// VAULT_SMART_OVERDUE_ESCALATION_V52

function hashToId(value:string){let hash=0;for(let i=0;i<value.length;i+=1){hash=(hash<<5)-hash+value.charCodeAt(i);hash|=0;}return ((hash>>>0)%2147483646)+1;}
function normalizeHorario(value:string):string|null{const m=/^(\d{1,2}):(\d{2})$/.exec(value.trim());if(!m)return null;const h=Number(m[1]),min=Number(m[2]);if(!Number.isInteger(h)||!Number.isInteger(min)||h<0||h>23||min<0||min>59)return null;return `${String(h).padStart(2,"0")}:${String(min).padStart(2,"0")}`;}
function localDateKey(date:Date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;}
function addLocalDays(base:Date,days:number){const d=new Date(base);d.setHours(12,0,0,0);d.setDate(d.getDate()+days);return d;}
function dateAt(data:string,horario:string):Date|null{const d=/^(\d{4})-(\d{2})-(\d{2})$/.exec(data),h=/^(\d{2}):(\d{2})$/.exec(horario);if(!d||!h)return null;const result=new Date(+d[1],+d[2]-1,+d[3],+h[1],+h[2],0,0);return Number.isNaN(result.getTime())?null:result;}
function slotKey(personId:string,medicamentoId:string,data:string,horario:string){return `${personId}:${medicamentoId}:${data}:${horario}`;}
export function getOverdueDoseNotificationId(personId:string,medicamentoId:string,data:string,horario:string,offsetMinutes=30){return hashToId(`dose-overdue:v52:${slotKey(personId,medicamentoId,data,horario)}:${offsetMinutes}`);}
// isResolved preserves the V52 contract. The canonical resolver subsumes the
// former Boolean(log.tomado_em||log.ignorado_em) check and also isolates conflicts.
function isResolved(index:ReturnType<typeof buildDoseSlotIndex>,medicamentoId:string,data:string,horario:string){return doseSlotIsResolved(resolveDoseSlot(index,medicamentoId,data,horario));}
// CI360 P6 P2 R3: sem reforco de rotina perpetuo para curso com prazo; os DoseLogs planejados permanecem elegiveis.
function eligible(med:Medicamento,personId:string){return Boolean(med.id)&&med.person_id===personId&&med.status!=="descontinuado"&&med.tipo_uso!=="sos"&&med.tipo_uso!=="esporadico"&&med.tipo_uso!=="temporario"&&Array.isArray(med.estoque_horarios)&&med.estoque_horarios.length>0;}
async function cancelIds(ids:number[],pending:readonly {id:number;extra?:unknown}[]){if(!ids.length)return;await LocalNotifications.cancel({notifications:Array.from(new Set(ids)).map(id=>({id}))});const {cancelInboxFacts}=await import("@/lib/notification-inbox/native");await cancelInboxFacts(pending.filter(n=>ids.includes(n.id)));}

export async function cancelOverdueDoseNotification(input:{personId:string;medicamentoId:string;data:string;horario:string}){
  if(!isVaultNative())return;
  try{
    const pending=await LocalNotifications.getPending();
    const ids=pending.notifications.filter((n)=>{const e=n.extra as Record<string,unknown>|undefined;return (e?.type==="dose_overdue"&&e?.personId===input.personId&&e?.medicamentoId===input.medicamentoId&&e?.data===input.data&&e?.horario===input.horario)||(e?.type==="dose_overdue_group"&&e?.personId===input.personId&&e?.data===input.data&&e?.horario===input.horario&&Array.isArray(e?.medicamentoIds)&&e.medicamentoIds.includes(input.medicamentoId));}).map(n=>n.id);
    await cancelIds(ids,pending.notifications);
  }catch(error){console.error("[overdue-dose] cancel slot:",error);}
}
export async function cancelAllOverdueDoseNotifications(){if(!isVaultNative())return;try{const pending=await LocalNotifications.getPending();await cancelIds(pending.notifications.filter(n=>{const type=(n.extra as Record<string,unknown>|undefined)?.type;return type==="dose_overdue"||type==="dose_overdue_group";}).map(n=>n.id),pending.notifications);}catch(error){console.error("[overdue-dose] cancel all:",error);}}

// VAULT_GROUPED_OVERDUE_NOTIFICATIONS_V87
type OverdueDoseInput = { personId:string; medicamentos:Medicamento[]; logs:DoseLog[]; now?:Date };
let overdueDoseTail: Promise<void> = Promise.resolve();
export async function reconcileOverdueDoseNotifications(input: OverdueDoseInput){
  const next = overdueDoseTail.catch(() => {}).then(() => performOverdueDoseReconciliation(input));
  overdueDoseTail = next;
  return next;
}
async function performOverdueDoseReconciliation(input: OverdueDoseInput){
  if(!isVaultNative())return;
  const personId=input.personId.trim();if(!personId)return;
  const pending=await LocalNotifications.getPending();
  const existing=pending.notifications.filter(n=>{const extra=n.extra as Record<string,unknown>|undefined;const type=extra?.type;return extra?.personId===personId&&(type==="dose_overdue"||type==="dose_overdue_group");});
  if(!isNotificationPreferenceEnabled()||!isVaultNotificationCategoryEnabled("doses")){await cancelIds(existing.map(n=>n.id),existing);return;}
  const permission=await LocalNotifications.checkPermissions();if(permission.display!=="granted")return;
  await ensureVaultNotificationChannel();

  const now=input.now??new Date();
  const pauseUntil=getVaultDosePauseUntil(personId,now.getTime());
  const configuredOffsets=getVaultNotificationBrainSettings().doseOverdueOffsets.filter(value=>Number.isFinite(value)&&value>0).sort((a,b)=>a-b);
  const offsetMinutes=configuredOffsets[0]??30; // V87: primeiro aviso continua único no modo suave.
  const mode=getVaultDoseAlertMode(personId);
  const alertOffsets=doseAlertOffsetsForMode(mode,[offsetMinutes]);
  const maxOffsetMinutes=alertOffsets[alertOffsets.length-1]??30;

  type PendingSlot={medicamentoId:string;nome:string;data:string;horario:string;base:Date};
  const grouped=new Map<string,PendingSlot[]>();
  const slotKeys=new Set<string>();
  const resolvedIndex=buildDoseSlotIndex(input.logs,{personId});

  for(let day=0;day<HORIZON_DAYS;day+=1){
    const data=localDateKey(addLocalDays(now,day));
    for(const med of input.medicamentos.filter(m=>eligible(m,personId) && !hasKnownEmptyMedicationStock(m))){
      const medicamentoId=med.id!;
      const horarios=Array.from(new Set((med.estoque_horarios||[]).map(normalizeHorario).filter((v):v is string=>Boolean(v))));
      for(const horario of horarios){
        if(isResolved(resolvedIndex,medicamentoId,data,horario))continue;
        // M99 P3: adiar apenas ESTE slot; grupos de outros medicamentos continuam.
        if(typeof getVaultDoseSlotSnoozeUntilM99P3==="function" &&
          getVaultDoseSlotSnoozeUntilM99P3(personId,medicamentoId,data,horario,now.getTime())!==null)continue;
        const base=dateAt(data,horario);if(!base)continue;
        const at=new Date(base.getTime()+maxOffsetMinutes*60000);
        if(at<=now)continue;
        const key=`${data}|${horario}`;
        const slots=grouped.get(key)??[];
        slots.push({medicamentoId,nome:med.nome?.trim()||"Medicamento",data,horario,base});
        grouped.set(key,slots);
        slotKeys.add(slotKey(personId,medicamentoId,data,horario));
      }
    }
  }

  // V166: agendamentos avulsos usam o mesmo acompanhamento de atraso da
  // rotina, mas continuam sendo DoseLogs explícitos e não viram prescrição.
  const medicationById=new Map(input.medicamentos.filter(m=>m.person_id===personId&&Boolean(m.id)).map(m=>[m.id!,m]));
  for(const log of input.logs){
    if(log.person_id!==personId||log.dose_kind!=="planned"||log.tomado_em||log.ignorado_em)continue;
    const medicamentoId=log.medicamento_id?.trim();
    const horario=normalizeHorario(log.horario||"");
    const med=medicamentoId?medicationById.get(medicamentoId):undefined;
    if(!medicamentoId||!horario||!med||slotKeys.has(slotKey(personId,medicamentoId,log.data,horario)))continue;
    if(typeof getVaultDoseSlotSnoozeUntilM99P3==="function" &&
      getVaultDoseSlotSnoozeUntilM99P3(personId,medicamentoId,log.data,horario,now.getTime())!==null)continue;
    const base=dateAt(log.data,horario);if(!base)continue;
    const at=new Date(base.getTime()+maxOffsetMinutes*60000);
    const horizonEnd=addLocalDays(now,HORIZON_DAYS);
    if(at<=now||at>=horizonEnd)continue;
    const key=`${log.data}|${horario}`;
    const slots=grouped.get(key)??[];
    slots.push({medicamentoId,nome:med.nome?.trim()||"Medicamento",data:log.data,horario,base});
    grouped.set(key,slots);
    slotKeys.add(slotKey(personId,medicamentoId,log.data,horario));
  }

  // M99: uma sequência limitada por slot, nunca um registro de tomada.
  type PendingCandidate={id:number;title:string;body:string;at:Date;personId:string;medicamentoIds:string[];data:string;horario:string;offsetMinutes:number};
  const candidates:PendingCandidate[]=[];
  for(const slots of grouped.values()){
    const first=slots[0];
    const medicamentoIds=slots.map(slot=>slot.medicamentoId).sort();
    const signature=medicamentoIds.join(",");
    const title=slots.length===1?`Dose pendente: ${first.nome}`:`${slots.length} doses continuam pendentes`;
    const names=slots.map(slot=>slot.nome).join(" · ");
    const body=slots.length===1?`A dose de ${first.horario} ainda não foi resolvida. Toque para registrar.`:`${names} — toque para revisar as doses de ${first.horario}.`;
    for(const offsetMinutes of alertOffsets){
      const at=new Date(first.base.getTime()+offsetMinutes*60000);
      if(!shouldKeepOverdueReinforcement(at,now,pauseUntil))continue;
      const id=hashToId(`dose-overdue-group:m99:${personId}:${first.data}:${first.horario}:${signature}:${offsetMinutes}`);
      candidates.push({id,title,body,at,personId,medicamentoIds,data:first.data,horario:first.horario,offsetMinutes});
    }
  }
  // Protege o presente: limite global de lembretes por pessoa, ordenados por disparo.
  candidates.sort((left,right)=>left.at.getTime()-right.at.getTime()||left.id-right.id);
  const desired=new Map<number,PendingCandidate>(candidates.slice(0,MAX_PENDING_OVERDUE).map(item=>[item.id,item]));

  await cancelIds(existing.filter(n=>!desired.has(n.id)).map(n=>n.id),existing);
  const existingIds=new Set(existing.map(n=>n.id));
  const fresh=Array.from(desired.values()).filter(item=>!existingIds.has(item.id));
  if(!fresh.length)return;
  const {scheduleWithInbox}=await import("@/lib/notification-inbox/native");
  await scheduleWithInbox(fresh.map(item=>({
    id:item.id,
    title:item.title,
    body:item.body,
    channelId:VAULT_NOTIFICATION_CHANNEL_ID,
    schedule:{at:item.at,allowWhileIdle:true},
    extra:{
      type:"dose_overdue_group",
      personId:item.personId,
      medicamentoIds:item.medicamentoIds,
      horario:item.horario,
      data:item.data,
      offsetMinutes:item.offsetMinutes,
      targetRoute:"/hoje",
    },
  })),notifications=>LocalNotifications.schedule({notifications}));
}
