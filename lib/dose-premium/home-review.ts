import {observedStockContext,observedStockConversion,type ScopedStockRow} from './stock-context';
import {comparableDebit} from './stock-evidence';
import {resolveWritableSlot,type ScheduledSlotScope} from './slot-write-guard';
import {verifyDoseSnapshotAck,type DoseSnapshot} from './compatibility';
import {readDoseUnit,declareDoseUnit,unknownDoseUnit,type DoseUnitCode,type DoseUnitFields} from './historical-unit';
import {validDay,validHour} from './center-view';
import {explicitStockUnit} from './stock-cycle';
import {automaticAdministrationStock} from './stock-chronology';

type ReviewRow=Omit<DoseSnapshot,'id'|'person_id'>&{id?:string;person_id?:string};
export type HomeDoseReview={scope:ScheduledSlotScope;expected:DoseSnapshot|null;blocked:string|null;suggestedQuantity:number|null;stockRow?:ScopedStockRow; habitual?:{presentation:readonly [string,string,string,string];unit:DoseUnitFields}|null; presentation?:readonly [string,string,string,string]};
export type HomeDoseDraft={quantity:string;code:DoseUnitCode|null;customLabel:string;unitReviewed:boolean;noStock:boolean};
export type HomeDoseConfirmation={quantity:number;unit:DoseUnitFields;adjustStock:boolean};
const positive=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0;
/** Collapse only repeated snapshots of the SAME record from overlapping live queries.
 * Distinct rows in a scheduled slot are always reviewed by the existing write guard. */
export function captureHomeDoseReview(scope:ScheduledSlotScope,rows:readonly ReviewRow[],plannedQuantity:unknown):HomeDoseReview{
 const fallback=positive(plannedQuantity)?plannedQuantity:null;
 try {
  if(!scope.user_id||!scope.person_id||!scope.medicamento_id||!validDay(scope.data)||!validHour(scope.horario))throw Error('Contexto da dose indisponível.');
  const candidates=rows.filter(r=>r.user_id===scope.user_id&&r.person_id===scope.person_id&&r.medicamento_id===scope.medicamento_id&&r.data===scope.data&&typeof r.horario==='string'&&r.horario.slice(0,5)===scope.horario&&r.dose_kind!=='sos'&&r.dose_kind!=='extra');
  const unique=new Map<string,DoseSnapshot>();
  for(const row of candidates){if(!row.id||!row.person_id)throw Error('Registro sem identidade verificável.');const snapshot:DoseSnapshot={...row,id:row.id,person_id:row.person_id};const prior=unique.get(row.id);if(prior&&!verifyDoseSnapshotAck(prior,snapshot))throw Error('Dados da dose mudaram durante a leitura. Atualize as pendências.');unique.set(row.id,snapshot);}
  const expected=resolveWritableSlot([...unique.values()],scope)??null;
  if(expected&&!validHour(expected.horario))throw Error('Horário histórico requer revisão individual.');
  if(expected&&(expected.tomado_em||expected.ignorado_em))throw Error('Esta dose já foi revisada.');
  if(expected&&readDoseUnit(expected).state==='invalid')throw Error('Unidade histórica inconsistente. Revise no histórico.');
  return {scope,expected,blocked:null,suggestedQuantity:expected?(positive(expected.quantidade)?expected.quantidade:null):fallback};
 }catch(e){return {scope,expected:null,blocked:e instanceof Error?e.message:'Dose indisponível para revisão.',suggestedQuantity:null};}
}
export function homeReviewKey(review:HomeDoseReview):string{
 const r=review.expected;
 return JSON.stringify([review.scope,r&&[r.id,r.user_id,r.person_id,r.medicamento_id,r.data,r.horario,r.quantidade??null,r.tomado_em??null,r.ignorado_em??null,r.dose_kind??null,r.motivo??null,r.unidade_dose??null,r.unidade_dose_rotulo??null,r.fonte_unidade??null,r.estoque_movimento??null,r.created_at??null,r.updated_at??null],review.blocked,review.suggestedQuantity,review.presentation??null]);
}
/** Index once for the bounded Home backlog; never scan the complete history per card. */
export function indexHomeReviewRows(rows:readonly ReviewRow[]):Map<string,ReviewRow[]>{
 const groups=new Map<string,ReviewRow[]>();for(const row of rows){if(typeof row.horario!=='string')continue;const key=JSON.stringify([row.user_id,row.person_id,row.medicamento_id,row.data,row.horario.slice(0,5)]);const group=groups.get(key)??[];group.push(row);groups.set(key,group);}return groups;
}
export function rowsForHomeReview(index:ReadonlyMap<string,readonly ReviewRow[]>,scope:ScheduledSlotScope):readonly ReviewRow[]{return index.get(JSON.stringify([scope.user_id,scope.person_id,scope.medicamento_id,scope.data,scope.horario]))??[];}
export function initialHomeDoseDraft(review:HomeDoseReview):HomeDoseDraft{
 const unit=readDoseUnit(review.expected??{});return {quantity:'',code:unit.fields.unidade_dose,customLabel:unit.fields.unidade_dose_rotulo??'',unitReviewed:unit.state==='known',noStock:false};
}
/** A saved unit is a suggestion scoped to the same presentation. It becomes a fact
 * only through the existing explicit confirmation and canonical writer. */
export function preferredHomeDoseDraft(review:HomeDoseReview,storage?:Pick<Storage,'getItem'>):HomeDoseDraft{
 const draft=initialHomeDoseDraft(review);
 const preference=canonicalHomeDoseDefault(review)??(review.habitual===undefined?((storage?readHomeDoseDefault(review,storage):null)??suggestedAdministrationUnit(review)):null);
 if(readDoseUnit(review.expected??{}).state==='unknown'&&preference){draft.code=preference.unidade_dose;draft.customLabel=preference.unidade_dose_rotulo??'';draft.unitReviewed=true;}
 if(review.suggestedQuantity!==null)draft.quantity=String(review.suggestedQuantity);
 return draft;
}
export function prepareHomeDoseConfirmation(review:HomeDoseReview,draft:HomeDoseDraft,older:boolean,bulk:boolean):HomeDoseConfirmation{
 if(review.blocked)throw Error(review.blocked);
 // Explicit quantity; a planned amount is displayed only as a suggestion.
 const value=draft.quantity.trim();if(!/^\d+(?:[.,]\d+)?$/.test(value))throw Error('Informe a quantidade efetivamente administrada.');
 const quantity=Number(value.replace(',','.'));if(!positive(quantity))throw Error('Quantidade inválida.');
 const previous=readDoseUnit(review.expected??{});
 if(previous.state==='invalid')throw Error('Unidade histórica inconsistente.');
 if(previous.state!=='known'&&!draft.unitReviewed)throw Error('Confira a unidade administrada.');
 const unit=previous.state==='known'?previous.fields:draft.code===null?unknownDoseUnit():declareDoseUnit(draft.code,'declared',draft.code==='custom'?draft.customLabel:undefined);
 const adjustStock=!older&&!draft.noStock;
 // No-stock is an explicit per-event choice, including within a batch.
 if(readDoseUnit(unit).state!=='known'&&(bulk||adjustStock))throw Error('Sem unidade confirmada, registre somente o histórico individual.');
 return {quantity,unit,adjustStock};
}
export function homeDoseDefaultKey(review:HomeDoseReview):string|null {
 const {user_id,person_id,medicamento_id}=review.scope;
 const row=review.stockRow;
 const presentation=review.presentation;
 return presentation&&presentation[0]&&presentation[1]&&!review.blocked&&user_id&&person_id&&medicamento_id&&row?.id===medicamento_id&&row.user_id===user_id&&row.person_id===person_id
   ? `vault:home-dose-unit:v2:${JSON.stringify([user_id,person_id,medicamento_id,...presentation])}`
   : null;
}
/** A shared setup is safe only within the exact account/person/medication/presentation.
 * Historical units are immutable; known and unknown histories cannot be merged. */
export function homeReviewConfigurationKey(review:HomeDoseReview):string {
 const base=homeDoseDefaultKey(review),unit=readDoseUnit(review.expected??{});
 return base?JSON.stringify([base,unit.state==='known'?unit.fields:null]):homeReviewKey(review);
}
/** Explicit group action fills only selected, still-empty quantities from each slot's
 * own planned amount. It never marks an event taken or chooses its inventory action. */
export function applySelectedHomeQuantities(reviews:readonly HomeDoseReview[],selected:readonly string[],draftFor:(review:HomeDoseReview)=>HomeDoseDraft):Record<string,HomeDoseDraft>{
 const result:Record<string,HomeDoseDraft>={},keys=new Set(selected);
 for(const review of reviews){
  const key=homeReviewKey(review);
  if(review.blocked||!keys.has(key)||!positive(review.suggestedQuantity))continue;
  const draft=draftFor(review);
  if(!draft.quantity.trim())result[key]={...draft,quantity:String(review.suggestedQuantity)};
 }
 return result;
}
export function canonicalHomeDoseDefault(review:HomeDoseReview):DoseUnitFields|null{
 const habit=review.habitual;
 if(!homeDoseDefaultKey(review)||!habit||!sameAdministrationPresentation(habit.presentation,review.presentation))return null;
 const unit=readDoseUnit(habit.unit??{});
 return unit.state==='known'?unit.fields:null;
}
// Only an explicitly configured countable oral presentation and matching stock
// dimension can suggest a unit. No concentration, volume or mass conversions.
export function suggestedAdministrationUnit(review:HomeDoseReview):DoseUnitFields|null{
 const row=review.stockRow;
 if(!homeDoseDefaultKey(review)||!row||review.habitual!==undefined||review.expected?.tomado_em||review.expected?.ignorado_em||!positive(row.estoque_unidade_por_dose))return null;
 const form=explicitStockUnit(row.forma_farmaceutica);
 return (form==='tablet'||form==='capsule')&&explicitStockUnit(row.estoque_unidade_medida)===form?declareDoseUnit(form,'declared'):null;
}
/** Retire the old device copy only after the canonical scoped medication is
 * marked synced by its existing transport. A confirmed null is an intentional
 * removal. An enqueued update is not a remote acknowledgement. */
export function retireAcknowledgedHomeDoseDefault(review:HomeDoseReview,storage:Pick<Storage,'removeItem'>):boolean{
 const key=homeDoseDefaultKey(review);
 if(!key||review.stockRow?.synced!==true||(review.habitual!==null&&!canonicalHomeDoseDefault(review)))return false;
 try{storage.removeItem(key);return true;}catch{return false;}
}
export function readHomeDoseDefault(review:HomeDoseReview,storage:Pick<Storage,'getItem'>):DoseUnitFields|null {
 const key=homeDoseDefaultKey(review);
 if(!key)return null;
 try {
  const presentation=review.presentation;
  const legacyKey=presentation&&presentation[2]===presentation[0]?homeDoseDefaultKey({...review,presentation:[presentation[0],presentation[1],'',presentation[3]]}):null;
  const raw=storage.getItem(key)??(legacyKey&&legacyKey!==key?storage.getItem(legacyKey):null);
  if(!raw||raw.length>500)return null;
  const unit=readDoseUnit(JSON.parse(raw));
  return unit.state==='known'?unit.fields:null;
 }catch{return null;}
}
export function writeHomeDoseDefault(review:HomeDoseReview,unit:DoseUnitFields|null,storage:Pick<Storage,'setItem'|'removeItem'>):void {
 const key=homeDoseDefaultKey(review);
 if(!key)throw Error('A pessoa ou o medicamento mudou.');
 if(!unit){storage.removeItem(key);return;}
 const state=readDoseUnit(unit);
 if(state.state!=='known')throw Error('Confirme uma unidade válida.');
 storage.setItem(key,JSON.stringify(state.fields));
}
/** Preview only. The canonical transaction rereads stock and checks its scope. */
export function homeStockReviewIssue(review:HomeDoseReview,confirmation:HomeDoseConfirmation):string|null {
 if(!confirmation.adjustStock)return null;
 const row=review.stockRow;
 const scope=review.scope;
 if(!row||row.id!==scope.medicamento_id||row.user_id!==scope.user_id||row.person_id!==scope.person_id)return 'Confira o cadastro do estoque.';
 const stock=observedStockContext(row,{user_id:scope.user_id,person_id:scope.person_id,medicationId:scope.medicamento_id});
 if(!stock.unit)return 'A unidade do estoque não está cadastrada ou não é reconhecida.';
 if(!stock.basis)return 'O saldo cadastrado ainda não tem uma contagem confirmada. Confira o estoque; nenhuma baixa será presumida.';
 if(stock.balance===null)return 'O saldo do estoque não está informado.';
 const debit=comparableDebit(confirmation.quantity,confirmation.unit,stock,observedStockConversion(row,stock));
 if(debit===null)return 'A unidade da tomada precisa ser conciliada com a unidade do estoque.';
 if(debit>stock.balance)return 'O saldo registrado é insuficiente.';
 return null;
}
export function assertHomeReviewScope(review:HomeDoseReview,current:{user_id:string;person_id:string},slot:{medicamentoId:string;data:string;horario:string}):void{
 const s=review.scope;if(review.blocked)throw Error(review.blocked);
 if(!current.user_id||!current.person_id||s.user_id!==current.user_id||s.person_id!==current.person_id||s.medicamento_id!==slot.medicamentoId||s.data!==slot.data||s.horario!==slot.horario)throw Error('Pessoa ou dose mudou. Abra uma nova revisão.');
}

/** Same durable medication preference for every administration surface. Scope and
 * exact presentation must match; stock unit/concentration alone are NOT dose evidence. */
export type AdministrationMedication=ScopedStockRow&{forma_farmaceutica?:string|null;formato?:string|null;dosagem?:string|null;catalog_snapshot?:{lookup_key?:string|null}|null;contexto_clinico_m1?:{dose_habitual_r02?:HomeDoseReview['habitual']}|null};
export function sameAdministrationPresentation(a:readonly string[]|undefined,b:readonly string[]|undefined):boolean{
 const key=(v:readonly string[]|undefined)=>v?.length===4&&v[0]&&v[1]?JSON.stringify([v[0],v[1],v[2]||v[0],v[3]]):null;
 const left=key(a);return left!==null&&left===key(b);
}
export function administrationPresentation(med:AdministrationMedication):readonly [string,string,string,string]{
 return [med.forma_farmaceutica?.trim()||med.formato?.trim()||'',med.dosagem?.trim()||'',med.formato?.trim()||med.forma_farmaceutica?.trim()||'',med.catalog_snapshot?.lookup_key??''];
}
export function administrationReview(med:AdministrationMedication|null|undefined,owner:{user_id:string;person_id:string},expected:DoseSnapshot|null=null,planned:unknown=null):HomeDoseReview{
 const scope={...owner,medicamento_id:med?.id??'',data:expected?.data??'',horario:expected?.horario??''};
 const matches=Boolean(med?.id&&owner.user_id&&owner.person_id&&med.user_id===owner.user_id&&med.person_id===owner.person_id&&(!expected||(expected.user_id===owner.user_id&&expected.person_id===owner.person_id&&expected.medicamento_id===med.id)));
 return {scope,expected:matches?expected:null,blocked:matches?null:'Medicamento fora da pessoa ativa.',suggestedQuantity:expected?positive(expected.quantidade)?expected.quantidade:null:positive(planned)?planned:null,stockRow:matches?med??undefined:undefined,presentation:matches&&med?administrationPresentation(med):undefined,habitual:matches?med?.contexto_clinico_m1?.dose_habitual_r02:undefined};
}
export function preferredAdministrationDraft(review:HomeDoseReview,storage?:Pick<Storage,'getItem'>):HomeDoseDraft{
 if(review.blocked)return {quantity:'',code:null,customLabel:'',unitReviewed:false,noStock:false};
 // A current preference can suggest a new event, but cannot backfill an old fact.
 if(review.expected?.tomado_em||review.expected?.ignorado_em){
  const draft=initialHomeDoseDraft(review);
  if(review.suggestedQuantity!==null)draft.quantity=String(review.suggestedQuantity);
  return draft;
 }
 return preferredHomeDoseDraft(review,storage);
}

/** V49: a declared countable form and matching stock dimension can identify
 * the unit of a NEW factual event, independently of habitual quantity.
 * An explicit removal, incompatible preference or contradictory presentation
 * still requires a deliberate choice. No historical inference or liquid conversion. */
export function preferredNewAdministrationDraft(review:HomeDoseReview,storage?:Pick<Storage,'getItem'>):HomeDoseDraft {
 const draft=preferredAdministrationDraft(review,storage);
 if(review.blocked||review.expected||review.habitual!==undefined||canonicalHomeDoseDefault(review)||(storage&&readHomeDoseDefault(review,storage)))return draft;
 const presentation=review.presentation, row=review.stockRow;
 if(!row||!presentation||!review.scope.user_id||!review.scope.person_id||!review.scope.medicamento_id||row.id!==review.scope.medicamento_id||row.user_id!==review.scope.user_id||row.person_id!==review.scope.person_id)return draft;
 const form=explicitStockUnit(presentation[0]),iconForm=explicitStockUnit(presentation[2]);
 const compatible=(form==='tablet'||form==='capsule')&&form===explicitStockUnit(row.estoque_unidade_medida)&&(!iconForm||iconForm===form);
 return {...draft,code:compatible?form:null,customLabel:'',unitReviewed:compatible};
}

/** V49: the stock decrement per habitual dose is only a quantity suggestion
 * in the SAME unit, never an implicit conversion or a dosage recommendation. */
export function compatibleNewDoseQuantity(review:HomeDoseReview,code:DoseUnitCode|null):number|null {
 const row=review.stockRow;
 return !review.blocked&&row&&code&&explicitStockUnit(row.estoque_unidade_medida)===code&&positive(row.estoque_unidade_por_dose)?row.estoque_unidade_por_dose:null;
}

/** DA01 forecast only for a new administration with a provable chronology.
 * The canonical writer independently rereads stock, unit, queue and scope.
 * Unknown/stale/insufficient balances and retroactive events have no forecast. */
export function previewNewAdministrationStock(review:HomeDoseReview,quantity:number,unit:DoseUnitFields,now:string):{quantity:number;unit:NonNullable<ReturnType<typeof explicitStockUnit>>}|null {
 const row=review.stockRow, scope=review.scope;
 if(review.blocked||review.expected||!row||!Number.isFinite(Date.parse(now))||!row.updated_at||!Number.isFinite(Date.parse(row.updated_at))||Date.parse(row.updated_at)>=Date.parse(now))return null;
 const stock=observedStockContext(row,{user_id:scope.user_id,person_id:scope.person_id,medicationId:scope.medicamento_id});
 if(!stock.basis||!stock.unit||stock.balance===null)return null;
 const conversion=observedStockConversion(row,stock);
 if(!automaticAdministrationStock({stock,revision:row.updated_at,actualAt:now,asOf:now,proof:null,quantity,unit,conversion}).adjustStock)return null;
 const debit=comparableDebit(quantity,unit,stock,conversion);
 if(debit===null||debit>stock.balance)return null;
 const balance=stock.balance-debit;
 return Number.isFinite(balance)?{quantity:balance,unit:stock.unit}:null;
}
