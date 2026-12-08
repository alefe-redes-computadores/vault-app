"use client";
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {Activity,ChevronRight,Dumbbell,Utensils} from 'lucide-react';
import {useVitalRuntime} from '@/hooks/useVitalRuntime';
import {localDay} from '@/lib/vital/validation';
import {withReturnTarget} from '@/lib/navigation/return-context';
import {sanitizeClinicalBackHrefUX360} from '@/lib/ui/clinical-a10-filter-session-ux360';
import {trainingDay,nutritionDay,activePlanVersions} from '@/lib/vital/projections';
import {useVitalWorkspace} from './VitalPrimitives';
import type {Scope} from '@/lib/vital/model';
import type {VitalRepository} from '@/lib/vital/repository';
/** Compact contextual read-only consumer. Does not contribute to clinical routine adherence. */
export function VitalContextCard({origin,day,returnTo}:{origin:'/'|'/hoje'|'/saude/fenix'|'/saude/brain-v7';day?:string;returnTo?:string}){
 const runtime=useVitalRuntime();if(runtime.loading||!runtime.scope)return null;
 return <VitalScopedContext key={`${runtime.scope.user_id}:${runtime.scope.person_id}`} repo={runtime.repo} scope={runtime.scope} day={day??localDay(new Date())} origin={sanitizeClinicalBackHrefUX360(returnTo||origin)}/>;
}
function VitalScopedContext({scope,repo,day,origin}:{scope:Scope;repo:VitalRepository;day:string;origin:string}){
 const [essential,setEssential]=useState(false);
 useEffect(()=>{if(origin!=='/')return;const refresh=()=>{try{setEssential(localStorage.getItem('vault:home:essential:v1')==='1')}catch{setEssential(false)}};refresh();window.addEventListener('vault:home:essential-changed',refresh);return()=>window.removeEventListener('vault:home:essential-changed',refresh)},[origin]);
 const {data,error}=useVitalWorkspace(repo,scope);if((!data||error)&&origin==='/'&&essential)return null;if(!data||error)return <Link data-vault-home-optional-p6={origin==="/"? "vital-unavailable":undefined} href={withReturnTarget('/saude/vital',sanitizeClinicalBackHrefUX360(origin))} className="flex min-h-12 min-w-0 items-center gap-3 rounded-2xl border border-teal-300/20 bg-teal-300/[.04] p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300"><Activity size={22} className="shrink-0 text-teal-300" aria-hidden="true"/><span className="min-w-0 flex-1"><strong className="block text-sm">Vital</strong><span className="block text-xs text-ink-muted">{error?'Registros indisponíveis · abrir Vital':'Consultando registros · abrir Vital'}</span></span><ChevronRight size={18} className="shrink-0 text-ink-muted" aria-hidden="true"/></Link>;
 const training=trainingDay(scope,day,data.workouts,data.trainingCheckins),nutrition=nutritionDay(scope,day,data.meals,data.nutritionCheckins);
 const plans=activePlanVersions(scope,day,data.nutritionPlans,data.nutritionVersions);const planConflict=plans.some(x=>x.conflict)||plans.filter(x=>x.active).length>1;
 const planned=data.workouts.filter(x=>x.user_id===scope.user_id&&x.person_id===scope.person_id&&!x.deleted_at&&x.day===day&&x.status==='planned').length;
 const useful=Boolean(training.sessions.length||planned||training.state==="conflict"||training.state==="rest"||training.state==="absent"||training.state==="trained"||nutrition.meals.length||planConflict||plans.some(x=>x.active));
 if(origin==='/'&&essential&&!useful)return null;
 // Empty but successfully loaded scope is still a discoverable entry in Complete, never a claim of inactivity.
 return <Link data-vault-home-optional-p6={origin==="/"&&!useful?"vital-inactive":undefined} href={withReturnTarget('/saude/vital',sanitizeClinicalBackHrefUX360(origin))} className="flex min-h-12 min-w-0 items-center gap-3 rounded-2xl border border-teal-300/20 bg-teal-300/[.04] p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300"><Activity size={22} className="shrink-0 text-teal-300" aria-hidden="true"/><div className="min-w-0 flex-1"><strong className="block text-sm">Vital</strong>{origin==='/'&&!useful?<p className="mt-1 text-xs text-ink-muted">Atividades, alimentação e registros</p>:<div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted"><span className="flex items-center gap-1"><Dumbbell size={14} className="text-ice" aria-hidden="true"/>{training.state==='conflict'?'Revisar registros':training.sessions.length?`${training.sessions.length} ${training.sessions.length===1?'sessão realizada':'sessões realizadas'}`:training.state==='rest'?'Descanso planejado':training.state==='absent'?'Ausência declarada':training.state==='trained'?'Treino declarado':planned?`${planned} ${planned===1?'sessão planejada':'sessões planejadas'}`:'Sem registro de treino'}</span><span className="flex items-center gap-1"><Utensils size={14} className="text-emerald-300" aria-hidden="true"/>{nutrition.meals.length?`${nutrition.meals.length} ${nutrition.meals.length===1?'refeição':'refeições'}`:planConflict?'Revisar planos ativos':plans.some(x=>x.active)?'Plano alimentar ativo':'Sem refeição registrada'}</span></div>}</div><ChevronRight size={18} className="shrink-0 text-ink-muted" aria-hidden="true"/></Link>;
}
