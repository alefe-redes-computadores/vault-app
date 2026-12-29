import type {HealthInsightContext} from "@/lib/health-insights";
import type {getSupplyOverview} from "@/lib/repositories/healthSupplyOverview";

type Overview=NonNullable<Awaited<ReturnType<typeof getSupplyOverview>>>;
type Source={context:HealthInsightContext|null;isLoading:boolean;error:string|null};
export type SupplyReadPlanH={mode:"empty"|"pending"|"fallback"}|{mode:"ready";data:Overview};

/** A complete current-scope snapshot is already read atomically by ONE BRAIN.
 * During a scope transition, do not publish empty or previous-person data.
 * If the shared engine is absent, unavailable or still loading, the hooks retain the independent scoped local path. Warm reads reuse the complete snapshot.
 */
export function sharedSupplyReadPlanH(source:Source|null,uid:string|undefined,pid:string|null|undefined):SupplyReadPlanH{
 if(!uid||!pid)return {mode:"empty"};
 if(!source||source.error)return {mode:"fallback"};
 if(source.isLoading)return {mode:"pending"};
 const ctx=source.context;
 if(!ctx)return {mode:"fallback"};
 if(ctx.userId!==uid||ctx.personId!==pid)return {mode:"pending"};
 if(!ctx.fornecimento||!ctx.prescriptionLinks)return {mode:"fallback"};
 return {mode:"ready",data:{data:ctx.fornecimento,meds:ctx.medicamentos,withdrawals:ctx.retiradas,files:ctx.documentos,renewals:ctx.renovacoes,prescriptionLinks:ctx.prescriptionLinks}};
}
