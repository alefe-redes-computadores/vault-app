"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {useLiveQuery} from "dexie-react-hooks";
import {ArrowLeft,FileSearch,ShieldCheck} from "lucide-react";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import {useSubmitAction} from "@/hooks/useSubmitAction";
import {db} from "@/lib/db";
import {supabaseMedicationCatalogProvider,type MedicationCatalogSearchResult} from "@/lib/medication-catalog";
import type {MedicationCatalogQuickSearchResult} from "@/lib/medication-catalog/supabase-provider";
import type {MedicationReference} from "@/lib/medication-intelligence/types";
import {catalogRegistrationProofSTB,matchesCatalogRegistrationProofSTB,catalogScopeSTB,catalogAuthorityForMedicationSTB,catalogReferenceUsableSTB} from "@/lib/health/medication-reference-fit-stb";
import {selectedMedicationCatalogSnapshot,canRefreshSavedCatalogReference} from "@/lib/medication-catalog/selected-reference";
import {persistMedicationCatalogSnapshot} from "@/lib/medication-catalog/persisted-snapshot";
import {sameMacro02JsonbWire} from "@/lib/dose-premium/cutover-storage-codec";
import {invalidateEditedCatalogReference} from "@/hooks/useMedicationRegulatoryProfiles";
import {safeReturnTarget} from "@/lib/navigation/return-context";
import {PageTransition} from "@/components/PageTransition";
import {Button} from "@/components/ui/Button";
import {MedicationCatalogQuickOption} from "@/components/saude/MedicationCatalogQuickOption";
import {MedicationCatalogIdentitySummary} from "@/components/saude/MedicationCatalogIdentitySummary";

/** H03: dedicated route within the existing medication editor. A catalogue
 * identity review cannot invoke the full regimen/stock/document editor. */
export function MedicationCatalogDocumentaryReview({medicationId}:{medicationId:string}){
 const {user}=useAuth(),{activePersonId}=useActivePersonId();
 const params=useSearchParams();
 const fallback="/saude/medicamentos/detalhes?id="+encodeURIComponent(medicationId);
 const back=safeReturnTarget(params.get("return_to"),fallback);
 return <ScopedReview key={JSON.stringify([user?.id,activePersonId,medicationId])} owner={user?.id||""} person={activePersonId||""} id={medicationId} back={back}/>;
}
// Use the exact persisted row for compare-and-set scope; the visual projection
// may normalize legacy form fields and must not alter the write precondition.
async function readScoped(owner:string,person:string,id:string){
 if(!owner||!person||!id)return undefined;
 const row=await db.medicamentos.get(id);
 return row?.user_id===owner&&row.person_id===person?row:undefined;
}
function ScopedReview({owner,person,id,back}:{owner:string;person:string;id:string;back:string}){
 const router=useRouter(),{run,isSubmitting}=useSubmitAction();
 const observed=useLiveQuery(async()=>{
  try{return {row:await readScoped(owner,person,id),error:false};}
  catch{return {row:undefined,error:true};}
 },[owner,person,id]);
 const med=observed?.row;
 const [proof,setProof]=useState(""),[results,setResults]=useState<MedicationCatalogQuickSearchResult[]>([]);
 const [candidate,setCandidate]=useState<{result:MedicationCatalogSearchResult;revision:string|null;scope:string;previous:string;proof:string}|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[confirmed,setConfirmed]=useState(false);
 const epoch=useRef(0),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;++epoch.current;};},[]);
 const previous=med?.catalog_snapshot?.reference as MedicationReference|undefined;
 const savedRegistration=previous?.regulatoryIdentity?.referenceType==="product"?previous.regulatoryIdentity.registrationNumber:undefined;
 const selected=candidate?.result.reference;
 const normalized=catalogRegistrationProofSTB(proof);
 const currentSelection=Boolean(candidate&&med&&candidate.proof===normalized&&candidate.revision===(med.updated_at??null)&&candidate.scope===catalogScopeSTB(med)&&candidate.previous===(med.catalog_snapshot?JSON.stringify(med.catalog_snapshot):""));
 const usable=Boolean(med&&selected&&currentSelection&&catalogReferenceUsableSTB(med,selected));
 const authority=med&&selected?catalogAuthorityForMedicationSTB(med,selected):null;
 const reset=()=>{++epoch.current;setResults([]);setCandidate(null);setConfirmed(false);setBusy(false);setMessage("");};
 const lookup=async()=>{
  if(!med||!normalized||busy||isSubmitting)return;
  const op=++epoch.current;
  setBusy(true);setMessage("");setCandidate(null);setConfirmed(false);setResults([]);
  try{
   const found=await supabaseMedicationCatalogProvider.searchLight(normalized,{limit:5});
   if(!alive.current||epoch.current!==op)return;
   const exact=found.filter(row=>row.referenceType==="product"&&row.registrationLocator===normalized);
   if(exact.length!==1){setMessage("Não foi localizada uma identidade oficial única para esse registro. A referência anterior permanece preservada.");return;}
   setResults(exact);
  }catch{if(alive.current&&epoch.current===op)setMessage("Não foi possível consultar o catálogo oficial. A referência anterior permanece preservada.");}
  finally{if(alive.current&&epoch.current===op)setBusy(false);}
 };
 const choose=async(row:MedicationCatalogQuickSearchResult)=>{
  if(!med||!normalized||busy||isSubmitting||row.registrationLocator!==normalized)return;
  const op=++epoch.current;setBusy(true);setCandidate(null);setConfirmed(false);setMessage("");
  const revision=med.updated_at??null,scope=catalogScopeSTB(med),saved=med.catalog_snapshot?JSON.stringify(med.catalog_snapshot):"";
  try{
   const result=await supabaseMedicationCatalogProvider.hydrateQuickResult(row);
   if(!alive.current||epoch.current!==op)return;
   if(!result||result.reference.id!==row.referenceId||!matchesCatalogRegistrationProofSTB(normalized,result.reference)){
    setMessage("A identidade oficial não foi comprovada para este registro. Nenhuma referência foi alterada.");return;
   }
   setCandidate({result,revision,scope,previous:saved,proof:normalized});
  }catch{if(alive.current&&epoch.current===op)setMessage("Não foi possível conferir a referência oficial.");}
  finally{if(alive.current&&epoch.current===op)setBusy(false);}
 };
 const save=()=>{
  if(!candidate||!selected||!usable||!confirmed||busy||isSubmitting)return;
  const selection=candidate,op=epoch.current;
  void run(async()=>{
   const current=await readScoped(owner,person,id);
   if(!alive.current||epoch.current!==op||!current||current.user_id!==owner||current.person_id!==person||catalogScopeSTB(current)!==selection.scope||(current.updated_at??null)!==selection.revision||(current.catalog_snapshot?JSON.stringify(current.catalog_snapshot):"")!==selection.previous)throw Error("Cadastro mudou. Confira novamente a identidade.");
   if(!matchesCatalogRegistrationProofSTB(selection.proof,selection.result.reference))throw Error("Identidade documental não confirmada.");
   const prior=current.catalog_snapshot?.reference as MedicationReference|undefined;
   // Same-ID refresh must not erase established source/presentation evidence.
   if(prior?.id===selection.result.reference.id&&prior.regulatoryIdentity&&!canRefreshSavedCatalogReference(prior,selection.result.reference))throw Error("A atualização não preserva a evidência anterior. Confira a referência.");
   const next=selectedMedicationCatalogSnapshot(current,selection.result,selection.result.reference.id);
   const snapshot=JSON.parse(JSON.stringify(next)) as typeof next;
   if(!sameMacro02JsonbWire(next,snapshot))throw Error("Referência incompatível com a gravação clínica.");
   if(!alive.current||epoch.current!==op)throw Error("Contexto alterado. Reabra a conferência.");
   // Reuse the one established catalog metadata writer; no full edit, stock,
   // schedule, attachment, dose log, or notification reconciliation.
   await persistMedicationCatalogSnapshot(id,person,snapshot,selection.scope,selection.previous,selection.revision);
   const saved=await readScoped(owner,person,id);
   if(!saved||!sameMacro02JsonbWire(saved.catalog_snapshot,snapshot))throw Error("A referência não foi confirmada no cadastro local. Confira antes de repetir.");
   invalidateEditedCatalogReference(saved);
  },{successMessage:"Referência confirmada no cadastro local",errorMessage:"Não foi possível confirmar a referência",successUrl:back});
 };
 return <PageTransition><main className="min-h-screen bg-void pb-safe pt-safe text-ink-primary">
  <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-surface-border/45 bg-void/90 px-4 py-4 header-safe-top backdrop-blur-xl">
   <button type="button" aria-label="Voltar" disabled={isSubmitting} onClick={()=>router.replace(back)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border bg-surface"><ArrowLeft size={18}/></button>
   <div className="min-w-0"><p className="text-xs font-semibold text-ice">Catálogo e procedência</p><h1 className="break-words text-xl font-semibold">Conferir identidade do produto</h1></div>
  </header>
  <section className="mx-auto max-w-xl space-y-4 px-4 pb-8 pt-4">
   {!observed?<p role="status" className="text-sm text-ink-muted">Consultando cadastro local…</p>:observed.error?<p role="alert" className="text-sm text-amber-200">Não foi possível consultar o cadastro local.</p>:!med?<p role="status" className="text-sm text-ink-muted">Medicamento não localizado nesta pessoa.</p>:<>
    <div className="rounded-2xl border border-surface-border bg-surface p-4 text-sm"><p className="text-xs text-ink-muted">Cadastro atual</p><h2 className="mt-1 break-words font-semibold">{med.nome}</h2><p className="text-xs text-ink-muted">{med.dosagem}</p>
     {previous&&<p className="mt-2 break-words text-xs text-ink-secondary">Referência anterior: {previous.canonicalName||"Identidade não estabelecida"}{savedRegistration?" · Registro "+savedRegistration:""}. O vínculo registrado não comprova a aplicabilidade.</p>}
    </div>
    <div aria-label="Conferência documental da referência" className="space-y-3 rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4 text-xs text-ink-secondary">
     <p>Use o registro oficial constante na documentação do produto. Nome igual ou catálogo mais completo não comprovam identidade. Sem essa evidência, mantenha a referência anterior.</p>
     <label htmlFor="catalog-proof" className="block font-semibold text-ink-primary">Registro oficial documentado</label>
     <input id="catalog-proof" value={proof} inputMode="numeric" autoComplete="off" maxLength={16} disabled={isSubmitting} onChange={event=>{reset();setProof(event.target.value);}} className="min-h-11 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-sm text-ink-primary" placeholder="Número de registro"/>
     {proof&&!normalized&&<p className="text-amber-200">Informe os nove dígitos do registro do produto, sem usar código de barras ou registro de apresentação.</p>}
     <Button fullWidth type="button" variant="secondary" disabled={!normalized||isSubmitting} loading={busy&&!results.length} onClick={()=>void lookup()}><span className="inline-flex items-center gap-2"><FileSearch size={16}/>Consultar registro</span></Button>
     {message&&<p role="alert" className="break-words text-amber-200">{message}</p>}
     {results.length>0&&<div className="overflow-hidden rounded-xl border border-surface-border bg-surface-raised" aria-label="Referências localizadas">{results.map(row=><MedicationCatalogQuickOption key={row.referenceId} result={row} selected={selected?.id===row.referenceId&&currentSelection} onSelect={()=>void choose(row)}/>)}</div>}
     {busy&&results.length>0&&<p role="status">Conferindo identidade oficial…</p>}
    </div>
    {selected&&<div className="space-y-3 rounded-2xl border border-surface-border bg-surface p-4">
     <MedicationCatalogIdentitySummary canonicalName={selected.canonicalName} referenceType={selected.regulatoryIdentity?.referenceType} registrationNumber={selected.regulatoryIdentity?.referenceType==="product"?selected.regulatoryIdentity.registrationNumber:undefined} manufacturer={selected.registeredManufacturer} activeIngredients={selected.activeIngredients} activeIngredient={selected.activeIngredient} presentations={Array.from(new Set((selected.presentations??[]).map(row=>row.label)))} authorityLabel={authority?.label||"Identidade documental"} divergent={!usable}/>
     {!currentSelection?<p role="alert" className="text-xs text-amber-200">O cadastro mudou durante a conferência. Consulte novamente.</p>:!usable?<p role="alert" className="text-xs text-amber-200">A referência não é compatível com o cadastro atual. Nenhuma identidade será substituída.</p>:<>
      <label className="flex min-h-11 items-start gap-3 rounded-xl border border-surface-border p-3 text-xs text-ink-secondary"><input type="checkbox" checked={confirmed} disabled={isSubmitting} onChange={event=>setConfirmed(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-emerald-400"/><span>Confirmo que este registro oficial corresponde ao produto da minha documentação.</span></label>
      <Button fullWidth type="button" loading={isSubmitting} disabled={!confirmed||busy} onClick={save}><span className="inline-flex items-center gap-2"><ShieldCheck size={16}/>Confirmar e salvar referência</span></Button>
     </>}
    </div>}
    <p className="text-xs leading-relaxed text-ink-muted">A confirmação altera somente a referência do catálogo. Não confirma apresentação exata, classificação aplicável ou receita pessoal; não altera dose, estoque, horários ou documentos.</p>
    <Button fullWidth type="button" variant="ghost" disabled={isSubmitting} onClick={()=>router.replace(back)}>Manter referência anterior</Button>
   </>}
  </section>
 </main></PageTransition>;
}
