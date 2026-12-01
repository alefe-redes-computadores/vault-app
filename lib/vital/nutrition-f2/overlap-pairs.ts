/** Explicit, content-bound evidence; no wall-clock ordering grants authority. */
import {SHA256} from 'crypto-js';
import type {MealRow,Scope} from '../model';
import {own,requireScope,requireId} from '../validation';
import {externalEvidenceOf,externalIdentity,type ExternalMealEvidence} from './external-meal';
export type MealPairRef={id:string;digest:string};
export const MAX_OVERLAP_PAIRS=40;
function decimal(n:number):string{
 if(!Number.isFinite(n))throw Error('Valor não serializável.');
 const s=String(n),m=s.match(/^(-?)(\d+)(?:\.(\d+))?e([+-]?\d+)$/i);if(!m)return s;
 const digits=m[2]+(m[3]??''),point=m[2].length+Number(m[4]);
 return m[1]+(point<=0?'0.'+'0'.repeat(-point)+digits:point>=digits.length?digits+'0'.repeat(point-digits.length):digits.slice(0,point)+'.'+digits.slice(point));
}
export function canonicalPairJson(v:unknown):string{
 if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
 if(typeof v==='number')return decimal(v);
 if(Array.isArray(v))return '['+v.map(canonicalPairJson).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().filter(k=>Reflect.get(v,k)!==undefined).map(k=>JSON.stringify(k)+':'+canonicalPairJson(Reflect.get(v,k))).join(',')+'}';
 throw Error('Pré-imagem não serializável.');
}
const stable=canonicalPairJson;
export function validateMealPairRefs(value:unknown):MealPairRef[]{
 if(!Array.isArray(value)||value.length>MAX_OVERLAP_PAIRS)throw Error('Pares de revisão inválidos.');
 const ids=new Set<string>();return value.map(x=>{
  if(!x||typeof x!=='object'||Object.keys(x).length!==2||typeof x.id!=='string'||requireId(x.id)!==x.id||typeof x.digest!=='string'||!/^[a-f0-9]{64}$/.test(x.digest)||ids.has(x.id))throw Error('Identidade de par inválida.');
  ids.add(x.id);return {id:x.id,digest:x.digest};
 }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
/** External review-only revisions do not change the fact being compared. Manual corrections are new facts.
 * IDs, scope, source record/version and actual composition bind the proof, not updated_at or sync state. */
export function mealFactRef(scope:Scope,row:MealRow):MealPairRef{
 const s=requireScope(scope);if(!own(row,s)||row.deleted_at)throw Error('Refeição indisponível para revisão.');
 const id=requireId(row.id),e=externalEvidenceOf(row);
 const fact=e?['external',id,s,row.day,row.time,row.kind,row.custom_label,row.items.map(x=>x.id),e.record,e.offsetMinutes,e.civilDay,e.civilTime]:['manual',id,s,row.revision,row.day,row.time,row.kind,row.custom_label,row.plan_version_id,row.items,row.notes,row.nutrition_f2??null];
 return {id,digest:SHA256(stable(fact)).toString()};
}
export function mealsMayOverlap(a:MealRow,b:MealRow):boolean{
 if(a.id===b.id||a.deleted_at||b.deleted_at||!own(a,b))return false;
 const ea=externalEvidenceOf(a),eb=externalEvidenceOf(b);if(!ea&&!eb)return false;
 if(ea&&eb)return externalIdentity(ea)===externalIdentity(eb)||Date.parse(ea.record.start)<Date.parse(eb.record.end)&&Date.parse(eb.record.start)<Date.parse(ea.record.end);
 const external=ea?a:b,other=ea?b:a;
 return external.day===other.day&&(external.kind===other.kind||other.time===null||other.kind==='custom'||external.kind==='custom');
}
export function exactOverlapRefs(scope:Scope,row:MealRow,rows:readonly MealRow[]):MealPairRef[]{
 return validateMealPairRefs(rows.filter(x=>own(x,scope)&&mealsMayOverlap(row,x)).map(x=>mealFactRef(scope,x)));
}
export function samePairRefs(a:readonly MealPairRef[],b:readonly MealPairRef[]){return stable(validateMealPairRefs(a))===stable(validateMealPairRefs(b));}
export function pairReviewed(scope:Scope,a:MealRow,b:MealRow):boolean{
 const ea=externalEvidenceOf(a),eb=externalEvidenceOf(b);
 if(ea&&eb&&externalIdentity(ea)===externalIdentity(eb))return false;
 const has=(e:ExternalMealEvidence|null,other:MealRow)=>{if(e?.schema!==2||!e.overlapPairs)return false;const ref=mealFactRef(scope,other);return e.overlapPairs.some(x=>x.id===ref.id&&x.digest===ref.digest);};
 return has(ea,b)||has(eb,a);
}

/** This audit reason is reserved for the canonical paired archive, never an automatic duplicate. */
export const PAIR_ARCHIVE_MARKER=' | Revisão de par v2:';
export function parseMealPairArchive(reason:unknown):{keep:MealPairRef;archive:MealPairRef}|null{
 if(typeof reason!=='string'||!reason.includes(PAIR_ARCHIVE_MARKER))return null;
 const m=reason.match(/^(.+) \| Revisão de par v2: manter ([a-f0-9-]{36}) ([a-f0-9]{64}); arquivar ([a-f0-9-]{36}) ([a-f0-9]{64})$/u);
 if(!m||!m[1].trim()||m[1].includes(PAIR_ARCHIVE_MARKER))throw Error('Recibo de arquivamento por par inválido.');
 const keep={id:m[2],digest:m[3]},archive={id:m[4],digest:m[5]};validateMealPairRefs([keep,archive]);return {keep,archive};
}
