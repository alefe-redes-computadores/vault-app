import type {BrainV5Alert} from './brain-v5';
import type {HealthInsightContext} from '@/lib/health-insights';
type Named={id?:string;user_id?:string;person_id?:string;nome?:string;especialidade?:string;titulo?:string};
const normalized=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const contains=(text:string,name:string)=>(' '+normalized(text)+' ').includes(' '+normalized(name)+' ');
/** Presentation only. IDs must be explicit, scope exact, and name corroborated
 * by the original alert. No title inference from a clinical category or relation. */
export function brainContextTitle(alert:BrainV5Alert,ctx:HealthInsightContext|null|undefined,ownerId:string|null|undefined,personId:string|null|undefined){
 const s=alert.snapshot, original=s.titulo;
 if(!ownerId||!personId||alert.person_id!==personId||ctx?.userId!==ownerId||ctx.personId!==personId)return original;
 const sources:Record<string,readonly Named[]>={medicamento:ctx.medicamentos,tratamento:ctx.tratamentos,consulta:ctx.consultas,exame:ctx.exames,cirurgia:ctx.cirurgias};
 const kind=s.entidade_tipo||'';
 const rows=Object.prototype.hasOwnProperty.call(sources,kind)?sources[kind]:[];
 const ids=[...new Set([s.entidade_id,...(s.entidade_ids||[])].filter((id):id is string=>typeof id==='string'&&!!id))];
 const evidence=[s.titulo,s.mensagem,...s.evidencias].join(' ');
 const missing=new Set<string>();
 for(const id of ids){
   const matches=rows.filter(row=>row.id===id&&row.user_id===ownerId&&row.person_id===personId);
   if(matches.length!==1)continue;
   const name=(matches[0].nome||matches[0].especialidade||matches[0].titulo||'').trim();
   if(name&&normalized(name)&&contains(evidence,name)&&!contains(original,name))missing.add(name);
 }
 return missing.size?original+' — '+[...missing].join(' · '):original;
}

/** Timestamp of the persisted analysis, not the inferred time of a clinical event. */
export function brainContextAnalysisDate(iso:string){const date=new Date(iso);return Number.isFinite(date.getTime())?date.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Data indisponível';}
