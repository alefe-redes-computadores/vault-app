import type {RegistroSaude} from "@/lib/types";
import type {HealthDevice} from "@/lib/health-profile/types";
/** Presentation of recorded provenance; configuration is not proof of sensor identity. */
export function recordOriginPresentation(record:RegistroSaude,device:HealthDevice|undefined,userId:string,personId:string){
 if(!userId||!personId||record.user_id!==userId||record.person_id!==personId)return null;
 const linked=!!record.device_id&&!!device&&device.id===record.device_id&&device.user_id===userId&&device.person_id===personId&&device.capabilities.some(type=>type===record.tipo)&&device.name.trim()?device.name.trim():null;
 const samsung=record.source==="health_connect"&&typeof record.source_record_id==="string"&&record.source_record_id.startsWith("com.sec.android.app.shealth:"+record.tipo+":");
 const origin=record.source==="health_connect"?(samsung?"Samsung Health":"Importação de saúde conectada"):record.source==="samsung_manual"?"Samsung Health · informado manualmente":record.source==="manual"?"Registro manual":"Origem não informada";
 return {origin,linked,limitation:record.source==="health_connect"?"O aparelho físico de origem não é confirmado por este registro.":linked?"Aparelho relacionado no cadastro do registro.":null};
}
