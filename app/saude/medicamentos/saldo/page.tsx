"use client";

import { operationFeedback } from "@/lib/user-operation-feedback";
import { Suspense, useLayoutEffect, useRef, useState } from "react";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import {DecimalField} from "@/components/ui/DecimalField";
import {Button} from "@/components/ui/Button";
import {parseNonnegativeDecimal} from "@/lib/forms/decimal-draft";
import {safeReturnTarget} from "@/lib/navigation/return-context";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Package } from "lucide-react";
import { useMedicamentos } from "@/hooks/useMedicamentos";
import { useHapticFeedback } from "@/lib/haptics";
import { useToast } from "@/components/ToastProvider";
import { captureStockCount, type StockCountSnapshot } from "@/lib/dose-premium/stock-cycle";
import { getClinicalStockSnapshot } from "@/lib/health-intelligence/clinical-stock";
import { PageTransition } from "@/components/PageTransition";

/** A stock count is a correction, not a simulated acquisition or dose. */
function Conteudo(){
  const {user}=useAuth();
  const {activePersonId}=useActivePersonId();
  const id=useSearchParams().get("id")||"";
  return <ScopedCount key={JSON.stringify([user?.id,activePersonId,id])} owner={user?.id} personId={activePersonId} id={id}/>;
}
function ScopedCount({owner,personId,id}:{owner?:string;personId:string|null;id:string}){
  const router=useRouter();
  const params=useSearchParams();
  const alive=useRef(false);
  useLayoutEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const fallback = `/saude/medicamentos/detalhes?id=${encodeURIComponent(id)}`;
  const rawReturn = params.get("return_to");
  const returnTo = safeReturnTarget(rawReturn,fallback);
  const { medicamentos, confirmStockCount,isLoading } = useMedicamentos();
  const { trigger } = useHapticFeedback();
  const { showToast } = useToast();
  const med = owner&&personId?medicamentos.find(item=>item.id===id&&item.user_id===owner&&item.person_id===personId):undefined;
  const stock = med ? getClinicalStockSnapshot(med) : null;
  const [countText, setCountText] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const expectedRef=useRef<{id:string;snapshot:StockCountSnapshot}|null>(null);
  const [error, setError] = useState("");
  const [needsReview,setNeedsReview]=useState(false);
  const parsed=parseNonnegativeDecimal(countText);

  async function confirm() {
    if (busyRef.current || !alive.current || !med?.id || needsReview) return;
    if (parsed.state!=="valid") {
      setError("Informe uma contagem válida (zero é permitido quando confirmado).");
      trigger("error");
      return;
    }
    const count=parsed.value;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      if(!expectedRef.current||expectedRef.current.id!==med.id)throw Error("Confira a contagem novamente.");
      await confirmStockCount(med.id,count,expectedRef.current.snapshot);
      if(!alive.current)return;
      trigger("success");
      showToast("Contagem física salva neste aparelho. Aguardando sincronização.", "info");
      router.replace(returnTo);
    } catch (cause) {
      if(!alive.current)return;
      trigger("error");
      setError(operationFeedback(cause, "Não foi possível confirmar o saldo", true));
      expectedRef.current=null;
      setNeedsReview(true);
    }finally{
      busyRef.current=false;
      if(alive.current)setBusy(false);
    }
  }

  return <PageTransition><main className="min-h-screen bg-void pb-32 text-ink-primary">
    <header className="flex items-center gap-3 border-b border-surface-border/50 px-4 py-4 header-safe-top">
      <button type="button" aria-label="Voltar" onClick={() => router.push(returnTo)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border bg-surface-raised"><ArrowLeft size={18}/></button>
      <div className="min-w-0"><p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">Controle de estoque</p><h1 className="font-display text-lg font-bold">Informar saldo</h1></div>
    </header>
    <section className="mx-auto max-w-xl space-y-4 px-4 pt-5">
      <div className="rounded-[22px] border border-surface-border bg-surface p-4">
        <div className="flex items-center gap-3"><Package size={20} className="shrink-0 text-ice"/><div className="min-w-0"><h2 className="truncate text-base font-bold">{med?.nome || (isLoading ? "Carregando medicamento..." : "Medicamento não encontrado")}</h2><p className="text-xs text-ink-muted">{med?.dosagem || "Contagem manual"}</p></div></div>
        {stock && <p className="mt-3 rounded-xl bg-surface-raised p-3 text-xs text-ink-muted">{stock.state === "unknown" ? "Saldo anterior: não informado" : `Saldo anterior registrado: ${stock.registeredQuantity} ${med?.estoque_unidade_medida || "unidades"}`}</p>}
      </div>
      <div className="rounded-[22px] border border-surface-border bg-surface p-4">
        <DecimalField label="Quantidade disponível agora" value={countText} unit={med?.estoque_unidade_medida||undefined} disabled={!med?.id||busy||needsReview} required placeholder="Ex.: 30 (ou 0, se confirmado)" error={error} onChange={raw=>{if(med?.id&&expectedRef.current?.id!==med.id)expectedRef.current={id:med.id,snapshot:captureStockCount(med)};setCountText(raw);setError("");}}/>
        <p className="mt-2 text-xs leading-relaxed text-ink-muted">Registre a contagem que você verificou. Isso corrige apenas o saldo, não cria compra, retirada ou receita. Se comprou ou retirou unidades, utilize Repor estoque para registrar o evento real.</p>
        {needsReview&&<div className="mt-3 space-y-2"><p role="status" className="text-xs text-ink-muted">Confira o saldo registrado acima antes de repetir a operação.</p><Button type="button" variant="secondary" fullWidth disabled={!med?.id||busy} onClick={()=>{if(!med?.id)return;expectedRef.current={id:med.id,snapshot:captureStockCount(med)};setNeedsReview(false);setError("");}}>Rever saldo atual</Button></div>}
      </div>
      <Button type="button" fullWidth loading={busy} disabled={!med?.id||parsed.state!=="valid"||needsReview} onClick={confirm}><CheckCircle2 size={18}/> Confirmar contagem</Button>
    </section>
  </main></PageTransition>;
}

export default function InformarSaldoPage() {
  return <Suspense fallback={<main className="min-h-screen bg-void p-5 text-ink-muted">Carregando controle de estoque...</main>}><Conteudo/></Suspense>;
}
