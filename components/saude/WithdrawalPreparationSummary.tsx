"use client";
import { stripManufacturerMetadata } from "@/lib/medications/manufacturer-experience";
import Link from "next/link";
import { ClipboardCheck, FileText, ArrowUpRight } from "lucide-react";
import { useSupplyOverview } from "@/hooks/useSupplyOverview";
import {
  withdrawalPreparation,
  withdrawalSourceNote,
} from "@/lib/health-supply/overview";
import { projectSupplyPrescriptionEvidence } from "@/lib/health-supply/prescription-evidence";
import { getLocalTodayISO } from "@/lib/health-utils";
import type { Renovacao } from "@/lib/types";
export function WithdrawalPreparationSummary({
  withdrawalId,
  compact = false,
}: {
  withdrawalId: string;
  compact?: boolean;
}) {
  const overview = useSupplyOverview();
  return (
    <WithdrawalPreparationView
      withdrawalId={withdrawalId}
      compact={compact}
      overview={overview}
    />
  );
}
export function WithdrawalPreparationView({
  withdrawalId,
  compact = false,
  overview,
  sourceNotesById,
}: {
  withdrawalId: string;
  compact?: boolean;
  overview: ReturnType<typeof useSupplyOverview>;
  sourceNotesById?: Map<string, Renovacao>;
}) {
  if (!overview) return null;
  const r = overview.withdrawals.find((x) => x.id === withdrawalId);
  if (!r) return null;
  const source = stripManufacturerMetadata(withdrawalSourceNote(r, overview.renewals, sourceNotesById)),
    own = stripManufacturerMetadata(r.observacoes);
  const isPublicSupply = r.tipo === "sus";
  const med = overview.meds.find(m=>m.id===r.medicamento_id&&m.user_id===r.user_id&&m.person_id===r.person_id);
  const today=getLocalTodayISO();
  const evidence=projectSupplyPrescriptionEvidence({medication:med,documents:overview.files,renewals:overview.renewals,withdrawals:overview.withdrawals,links:overview.prescriptionLinks,withdrawal:r,today});
  const prep=withdrawalPreparation(r,med,overview.data,overview.files,today,evidence);
  if (compact)
    return (
      <span className="mt-2 block space-y-1 text-[10px] leading-relaxed">
        {r.status === "agendada" && isPublicSupply ? (
          <span
            className={`block ${
              prep.tone === "important"
                ? "text-coral"
                : prep.tone === "attention"
                ? "text-amber-300"
                : "text-ink-muted"
            }`}
          >
            <ClipboardCheck size={12} className="mr-1 inline" />
            {prep.pending.length ? prep.pending.join(" · ") : prep.label}
          </span>
        ) : null}
        {own || source ? (
          <span className="line-clamp-2 block text-ink-muted">
            {own || source}
          </span>
        ) : null}
      </span>
    );
  const sourceRx=evidence.sourceRx;
  const existingRecipes=evidence.candidates;
  const needsRecipeLink=!prep.prescriptionLinked&&(prep.needsPrescription||prep.pending.some(item=>/receita/i.test(item)));
  const supplyHref=`/saude/fornecimento?medicamento_id=${encodeURIComponent(r.medicamento_id)}&retirada_id=${encodeURIComponent(r.id!)}&aba=documentos${prep.process?`&id=${encodeURIComponent(prep.process.id)}`:r.fornecimento_id?`&id=${encodeURIComponent(r.fornecimento_id)}`:""}${prep.cycle?`&ciclo_id=${encodeURIComponent(prep.cycle.id)}`:r.fornecimento_ciclo_id?`&ciclo_id=${encodeURIComponent(r.fornecimento_ciclo_id)}`:""}`;
  if (!isPublicSupply && !sourceRx) return null;
  return (
    <section className="space-y-3 rounded-[24px] border border-surface-border/60 bg-surface p-4">
      <h2 className="flex items-center gap-2 text-sm font-bold text-ink-primary">
        <ClipboardCheck size={17} className="text-ink-primary" />{r.status==="agendada" ? "Preparação da retirada" : "Documentos e histórico"}
      </h2>
      {sourceRx && <div className="rounded-xl border border-surface-border bg-surface-raised p-3"><p className="text-xs font-semibold text-ink-primary">Receita vinculada à retirada</p><p className="mt-1 text-xs text-ink-muted">Emissão: {sourceRx.issued?.split("-").reverse().join("/") || "Não informada"}</p><p className="mt-1 text-xs text-ink-muted">Validade registrada: {sourceRx.expires?.split("-").reverse().join("/") || "Não comprovada"}</p><p className="mt-1 text-[11px] text-ink-muted">{sourceRx.documentId ? "Documento vinculado" : "Documento não localizado"} · {sourceRx.validity==="expired" ? "Data registrada expirada" : sourceRx.validity==="near_expiry" ? "Data registrada próxima do vencimento" : "Conferir conteúdo e condições de uso"}</p><Link href={sourceRx.href} className="mt-2 flex min-h-11 items-center gap-2 text-xs font-semibold text-ice">Abrir receita vinculada <ArrowUpRight size={14}/></Link></div>}
      {isPublicSupply && (r.status === "agendada" ? (
        <>
          <p
            className={`text-xs font-semibold ${
              prep.tone === "important"
                ? "text-coral"
                : prep.tone === "attention"
                ? "text-amber-300"
                : "text-ink-muted"
            }`}
          >
            {prep.label}
          </p>
          {prep.pending.length ? (
            <ul aria-label="Pendências documentais desta retirada" className="space-y-1 text-xs text-ink-muted">
              {prep.pending.map((x) => (
                <li key={x}>• {x}</li>
              ))}
            </ul>
          ) : null}
          {prep.recipe ? (
            <p className="text-[11px] text-ink-muted">{prep.recipe}</p>
          ) : null}
          <p className="text-[10px] leading-relaxed text-ink-faint">Conferir documentos não registra retirada, não altera estoque e não substitui a confirmação do atendimento.</p>
          {needsRecipeLink && existingRecipes.length>0 && <div className="space-y-2 rounded-xl border border-surface-border bg-surface-raised p-3">
            <p className="text-xs font-semibold text-ink-primary">Receita já cadastrada</p>
            <p className="text-xs text-ink-muted">Confira o documento e o vínculo antes de anexar outro. A existência do arquivo não confirma sua aplicabilidade.</p>
            {existingRecipes.filter(item=>item.document.id!==sourceRx?.documentId).slice(0,2).map(item=><Link key={item.document.id} href={`/saude/documentos/detalhes?id=${encodeURIComponent(item.document.id!)}`} className="block min-h-11 rounded-lg border border-surface-border p-2 text-xs"><span className="block break-words font-semibold text-ice">{item.document.title}</span><span className="block text-ink-muted">{item.review}</span></Link>)}
            <Link href={supplyHref} className="flex min-h-11 items-center justify-between gap-2 text-xs font-semibold text-ice">Conferir e vincular documento existente <ArrowUpRight size={15}/></Link>
          </div>}
          {needsRecipeLink && (
            <details open={existingRecipes.length===0?true:undefined} className="space-y-2">
              <summary className="min-h-11 cursor-pointer py-2 text-xs text-ink-muted">{existingRecipes.length?"Registrar outra receita, se necessário":"Opções de receita"}</summary>
            <div className="grid gap-2">
              <span className="sr-only">Solicitar ou renovar receita</span>
              <Link
                href={`/saude/renovacao/nova-receita?medicamento_id=${encodeURIComponent(r.medicamento_id)}&retirada_id=${encodeURIComponent(r.id!)}&return_to=${encodeURIComponent(`/saude/retiradas/detalhes?id=${r.id}`)}`}
                className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[.07] px-3 py-3 text-xs font-bold text-emerald-200"
              >
                <span>Tenho a receita · anexar e vincular</span><ArrowUpRight size={15}/>
              </Link>
              <Link
                href={`/saude/renovacao/nova-receita?medicamento_id=${encodeURIComponent(r.medicamento_id)}&retirada_id=${encodeURIComponent(r.id!)}&mode=plan&return_to=${encodeURIComponent(`/saude/retiradas/detalhes?id=${r.id}`)}`}
                className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[.07] px-3 py-3 text-xs font-bold text-amber-200"
              >
                <span>Ainda não tenho · planejar solicitação</span><ArrowUpRight size={15}/>
              </Link>
            </div></details>
          )}
          <Link
            href={supplyHref}
            className="flex min-h-[44px] items-center justify-between rounded-xl bg-surface-raised p-3 text-xs font-bold text-ink-primary"
          >
            {prep.process
              ? "Conferir documentos e autorização"
              : "Organizar fornecimento"}
            <ArrowUpRight size={15} />
          </Link>
        </>
      ) : (
        <p className="text-xs text-ink-muted">
          Retirada encerrada · documentos e anotações permanecem no histórico.
        </p>
      ))}
      {isPublicSupply && r.status !== "agendada" ? (
        <Link
          href={`/saude/fornecimento?medicamento_id=${encodeURIComponent(
            r.medicamento_id
          )}&retirada_id=${encodeURIComponent(r.id!)}${
            r.fornecimento_id
              ? `&id=${encodeURIComponent(r.fornecimento_id)}`
              : ""
          }${
            r.fornecimento_ciclo_id
              ? `&ciclo_id=${encodeURIComponent(r.fornecimento_ciclo_id)}`
              : ""
          }`}
          className="flex min-h-[44px] items-center justify-between rounded-xl bg-surface-raised p-3 text-xs font-bold text-ink-primary"
        >
          Ver fornecimento e documentos deste histórico
          <ArrowUpRight size={15} />
        </Link>
      ) : null}
      {source && source !== own ? (
        <div className="rounded-2xl bg-surface-raised p-3">
          <p className="flex items-center gap-2 text-[10px] font-bold text-ink-primary">
            <FileText size={13} />
            Observação da aquisição de origem
          </p>
          <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-muted">
            {source}
          </p>
          <Link
            href={`/saude/renovacao/detalhes?id=${encodeURIComponent(
              r.renovacao_origem_id!
            )}`}
            className="mt-2 inline-block text-[11px] font-semibold text-ink-primary"
          >
            Ver aquisição de origem
          </Link>
        </div>
      ) : null}
    </section>
  );
}
